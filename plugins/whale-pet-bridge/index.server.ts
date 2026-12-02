import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Live = { id: string; title: string | null; provider: string; cwd: string; startedAt: string; waiting: number };
type Last = { id: string; title: string | null; provider: string; outcome: "completed" | "failed"; error?: string; startedAt: string | null; finishedAt: string };

const dir = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "whale-pet");
const file = join(dir, "state.json");

export default function contribute(server: any) {
  const live = new Map<string, Live>();
  let last: Last | null = null;
  let seq = 0;

  const write = () => {
    const agents = [...live.values()];
    const state = {
      version: 1,
      seq: ++seq,
      pid: process.pid,
      daemonPid: process.ppid,
      heartbeat: new Date().toISOString(),
      running: agents.length,
      waiting: agents.filter(a => a.waiting > 0).length,
      agents,
      last,
    };
    try {
      mkdirSync(dir, { recursive: true });
      const tmp = file + "." + process.pid + ".tmp";
      writeFileSync(tmp, JSON.stringify(state, null, 1));
      renameSync(tmp, file);
    } catch (error) {
      console.error("whale-pet state write failed", error);
    }
  };

  const track = (agent: any) => {
    let entry = live.get(agent.id);
    if (!entry) {
      entry = { id: agent.id, title: agent.title ?? null, provider: agent.provider, cwd: agent.cwd, startedAt: new Date().toISOString(), waiting: 0 };
      live.set(agent.id, entry);
    }
    entry.title = agent.title ?? entry.title;
    return entry;
  };

  const skip = (agent: any) => agent.background === true;

  const removers = [
    server.addHook("agent.turn.before", async ({ agent }: any) => {
      if (skip(agent)) return;
      track(agent);
      write();
    }),
    server.addHook("agent.turn.after", async ({ agent, outcome }: any) => {
      if (skip(agent)) return;
      const entry = live.get(agent.id);
      live.delete(agent.id);
      if (outcome?.kind === "completed" || outcome?.kind === "failed") {
        last = {
          id: agent.id,
          title: agent.title ?? entry?.title ?? null,
          provider: agent.provider,
          outcome: outcome.kind,
          error: outcome.kind === "failed" ? String(outcome.error?.message ?? "").slice(0, 200) : undefined,
          startedAt: entry?.startedAt ?? null,
          finishedAt: new Date().toISOString(),
        };
      }
      write();
    }),
    server.addHook("agent.permission.before", async ({ agent }: any) => {
      if (skip(agent)) return;
      track(agent).waiting++;
      write();
    }),
    server.addHook("agent.permission.after", async ({ agent }: any) => {
      const entry = live.get(agent.id);
      if (entry) entry.waiting = Math.max(0, entry.waiting - 1);
      write();
    }),
    server.addHook("agent.close.after", async ({ agent }: any) => {
      if (live.delete(agent.id)) write();
    }),
    server.addHook("agent.archive.after", async ({ agent }: any) => {
      if (live.delete(agent.id)) write();
    }),
  ];

  write();
  const timer = setInterval(write, 5000);
  return () => {
    clearInterval(timer);
    for (const remove of removers) remove();
  };
}
