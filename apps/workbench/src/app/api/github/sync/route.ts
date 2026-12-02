import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { computeDelta7d, upsertSnapshot } from "@/lib/metrics";
import { readCollection, writeCollection } from "@/lib/store";
import type { IntegrationConfig, ProjectItem, SocialStore } from "@/lib/types";

const execFileAsync = promisify(execFile);

/** GitHub login to sync: GITHUB_USER, else the owner's GitHub profile URL or handle in data/workspace.json. */
async function githubLogin(): Promise<string> {
  if (process.env.GITHUB_USER) return process.env.GITHUB_USER;
  const ws = await readCollection<IntegrationConfig>("workspace").catch(() => null);
  const fromUrl = ws?.owner.githubProfileUrl?.match(/github\.com\/([^/?#]+)/i)?.[1];
  const login = fromUrl || ws?.owner.handle?.replace(/^@/, "");
  if (!login) throw new Error("Set GITHUB_USER, or owner.githubProfileUrl in data/workspace.json");
  return login;
}

function localDateYmd(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface GhRepoRaw {
  name: string;
  full_name?: string;
  description: string | null;
  isPrivate?: boolean;
  private?: boolean;
  url?: string;
  html_url?: string;
  updatedAt?: string;
  updated_at?: string;
  primaryLanguage?: { name: string } | null;
  language?: string | null;
}

async function fetchGitHubData(username: string) {
  const token = process.env.GITHUB_TOKEN;
  if (token) {
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "Haoceanlab-Workbench",
    };
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, { headers }),
      fetch(
        `https://api.github.com/user/repos?sort=updated&per_page=30&affiliation=owner`,
        { headers }
      ),
    ]);
    if (!userRes.ok || !reposRes.ok) {
      throw new Error(`GitHub REST API failed (${userRes.status}/${reposRes.status})`);
    }
    const user = (await userRes.json()) as { followers: number };
    const repos = (await reposRes.json()) as GhRepoRaw[];
    return { followers: user.followers, repos, source: "github-token" };
  }

  // Local workbench fallback: use authenticated `gh` CLI if available.
  try {
    const [{ stdout: userOut }, { stdout: reposOut }] = await Promise.all([
      execFileAsync("gh", ["api", `users/${username}`], { timeout: 10000 }),
      execFileAsync(
        "gh",
        [
          "repo",
          "list",
          username,
          "--limit",
          "25",
          "--json",
          "name,description,isPrivate,url,updatedAt,primaryLanguage",
        ],
        { timeout: 10000 }
      ),
    ]);
    const user = JSON.parse(userOut) as { followers: number };
    const repos = JSON.parse(reposOut) as GhRepoRaw[];
    return { followers: user.followers, repos, source: "gh-cli" };
  } catch {
    // Final fallback: public REST API (public repos & follower count)
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, {
        headers: { "User-Agent": "Haoceanlab-Workbench" },
      }),
      fetch(
        `https://api.github.com/users/${username}/repos?sort=updated&per_page=25`,
        { headers: { "User-Agent": "Haoceanlab-Workbench" } }
      ),
    ]);
    if (!userRes.ok || !reposRes.ok) {
      throw new Error("Unable to reach GitHub API");
    }
    const user = (await userRes.json()) as { followers: number };
    const repos = (await reposRes.json()) as GhRepoRaw[];
    return { followers: user.followers, repos, source: "public-api" };
  }
}

export async function POST() {
  try {
    const today = localDateYmd();
    const { followers, repos, source } = await fetchGitHubData(await githubLogin());

    const [existingProjects, social] = await Promise.all([
      readCollection<ProjectItem[]>("projects"),
      readCollection<SocialStore>("social"),
    ]);

    const byName = new Map(existingProjects.map((p) => [p.name.toLowerCase(), p]));
    let updatedCount = 0;
    let addedCount = 0;

    for (const raw of repos) {
      const key = raw.name.toLowerCase();
      const isoDate = (raw.updatedAt || raw.updated_at || today).slice(0, 10);
      const repoUrl = raw.url || raw.html_url || `https://github.com/${raw.full_name ?? raw.name}`;
      const visibility: "PRIVATE" | "PUBLIC" =
        raw.isPrivate ?? raw.private ? "PRIVATE" : "PUBLIC";
      const language = raw.primaryLanguage?.name || raw.language || "Markdown";

      const prev = byName.get(key);
      if (prev) {
        prev.updatedAt = isoDate;
        prev.visibility = visibility;
        prev.language = language;
        if (raw.description && !prev.description) {
          prev.description = raw.description;
        }
        updatedCount += 1;
      } else if (existingProjects.length + addedCount < 18) {
        existingProjects.push({
          id: `proj-${raw.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          name: raw.name,
          repoUrl,
          visibility,
          category: "Agent / 工程",
          status: "维护中",
          language,
          updatedAt: isoDate,
          description: raw.description || "GitHub 自动同步仓库",
          nextMilestone: "待整理",
          pinned: false,
        });
        addedCount += 1;
      }
    }

    // Update GitHub followers in social.json using the same 7d snapshot metric
    const ghPlatform = social.platforms.find((p) => p.id === "github");
    if (ghPlatform) {
      ghPlatform.followers = followers;
      ghPlatform.connected = true;
      ghPlatform.history = upsertSnapshot(ghPlatform.history, today, followers);
      ghPlatform.delta7d = computeDelta7d(ghPlatform.history, today, followers);
    }
    social.lastUpdated = today;

    await Promise.all([
      writeCollection("projects", existingProjects),
      writeCollection("social", social),
    ]);

    return NextResponse.json({
      ok: true,
      source,
      followers,
      updatedCount,
      addedCount,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
