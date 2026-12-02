import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** Where the Haoceanlab web app runs (the Mac, over Tailscale) and its passcode. */
export const connectionSettings = defineSettings({
  id: "connection",
  scope: "host",
  version: 1,
  schema: z.object({
    baseUrl: z.string().default("http://127.0.0.1:3080"),
    passcode: z.string().default(""),
  }),
});

const task = z.object({ text: z.string(), done: z.boolean() });

export const WORK_STAGES = ["灵感池", "撰写中", "待发布", "已发布"] as const;
export const workSchema = z.object({
  id: z.string(),
  title: z.string(),
  platforms: z.array(z.string()).default([]),
  stage: z.enum(WORK_STAGES).default("灵感池"),
  scheduledDate: z.string().default(""),
  url: z.string().default(""),
  notes: z.string().default(""),
  publishedAt: z.string().default(""),
});
export type Work = z.infer<typeof workSchema>;

export const distillPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string().default(""),
  focus: z.string().default(""),
  url: z.string().default(""),
  notes: z.array(z.object({ date: z.string(), text: z.string() })).default([]),
  createdAt: z.string().default(""),
});
export type DistillPerson = z.infer<typeof distillPersonSchema>;

export const distillLearningSchema = z.object({
  id: z.string(),
  topic: z.string(),
  from: z.string().default(""),
  takeaway: z.string().default(""),
  stage: z.enum(["学", "懂", "用"]).default("学"),
  url: z.string().default(""),
  createdAt: z.string().default(""),
  updatedAt: z.string().default(""),
});
export type DistillLearning = z.infer<typeof distillLearningSchema>;

export const overviewSchema = z.object({
  today: z.string(),
  owner: z.object({ name: z.string(), heroLyric: z.string() }),
  plan: z
    .object({ date: z.string(), isToday: z.boolean(), tasks: z.array(task), notes: z.array(z.string()) })
    .nullable(),
  diary: z.object({ url: z.string(), syncedAt: z.string(), error: z.string(), days: z.number() }),
  finance: z.object({
    netWorth: z.number(),
    monthIncome: z.number(),
    monthExpense: z.number(),
    budget: z.number(),
    budgetLeft: z.number(),
    subscriptionsMonthly: z.number(),
    accounts: z.array(z.object({ id: z.string(), name: z.string(), type: z.string(), balance: z.number() })),
    expenseCategories: z.array(z.string()),
    incomeCategories: z.array(z.string()),
    recent: z.array(
      z.object({
        id: z.string(),
        date: z.string(),
        type: z.enum(["income", "expense"]),
        category: z.string(),
        amount: z.number(),
        note: z.string(),
      })
    ),
  }),
  me: z.object({
    nameZh: z.string(),
    nameEn: z.string(),
    headline: z.string(),
    thesis: z.string(),
    facts: z.array(z.object({ label: z.string(), value: z.string() })),
    memories: z.number(),
  }),
  counts: z.object({
    diary: z.number(),
    feishuDays: z.number(),
    knowledge: z.number(),
    distill: z.number(),
    activeProjects: z.number(),
    followers: z.number(),
  }),
  projects: z.array(z.object({ name: z.string(), status: z.string(), next: z.string(), url: z.string() })),
  home: z.object({
    tagline: z.string(),
    homepageUrl: z.string(),
    homepageChecklist: z.object({ done: z.number(), total: z.number() }),
    checklist: z.array(z.object({ id: z.string(), title: z.string(), done: z.boolean() })),
    quickLinks: z.array(z.object({ label: z.string(), url: z.string() })),
    integration: z.array(z.object({ label: z.string(), done: z.boolean() })),
    distill: z.object({
      stages: z.array(z.number()),
      quota: z.object({
        candidatesTarget: z.number(),
        verifiedTarget: z.number(),
        notesTarget: z.number(),
        actionsTarget: z.number(),
      }),
    }),
    social: z.object({
      platforms: z.array(
        z.object({
          id: z.string().default(""),
          name: z.string(),
          handle: z.string().default(""),
          profileUrl: z.string().default(""),
          role: z.string().default(""),
          followers: z.number(),
          delta7d: z.number().default(0),
          connected: z.boolean(),
          history: z.array(z.object({ date: z.string(), count: z.number() })).default([]),
        })
      ),
      posts: z.number(),
      works: z.array(workSchema).default([]),
    }),
    distillTracks: z
      .object({ people: z.array(distillPersonSchema), learning: z.array(distillLearningSchema) })
      .default({ people: [], learning: [] }),
    markedDates: z.array(z.string()),
    latestJournal: z.object({ date: z.string(), title: z.string(), next: z.string() }).nullable(),
    repos: z.array(
      z.object({
        name: z.string(),
        url: z.string(),
        category: z.string(),
        language: z.string(),
        updatedAt: z.string(),
        status: z.string(),
        pinned: z.boolean(),
        visibility: z.string(),
        next: z.string(),
        description: z.string(),
      })
    ),
  }),
});
export type Overview = z.infer<typeof overviewSchema>;

/** Mirrors /api/settings on the web app: what its settings page edits. */
export const workbenchSettingsSchema = z.object({
  tagline: z.string(),
  heroLyric: z.string(),
  diaryUrl: z.string(),
  wikiUrl: z.string(),
  projectsUrl: z.string().default(""),
  homepageUrl: z.string(),
  homepageRepoUrl: z.string(),
  syncMode: z.enum(["manual-link", "lark-cli", "openapi"]),
  monthlyBudget: z.number(),
});
export type WorkbenchSettings = z.infer<typeof workbenchSettingsSchema>;

export const readWorkbenchSettingsRpc = defineRpc({
  name: "haoceanlab.settings-read",
  input: z.object({}),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), settings: workbenchSettingsSchema }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});

export const saveWorkbenchSettingsRpc = defineRpc({
  name: "haoceanlab.settings-save",
  input: workbenchSettingsSchema.partial(),
  output: z.object({ ok: z.boolean(), message: z.string() }),
});

const result = z.object({ ok: z.boolean(), message: z.string() });

export const overviewRpc = defineRpc({
  name: "haoceanlab.overview",
  input: z.object({}),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), data: overviewSchema, baseUrl: z.string() }),
    z.object({ ok: z.literal(false), message: z.string(), baseUrl: z.string() }),
  ]),
});

export const quickMoneyRpc = defineRpc({
  name: "haoceanlab.quick-money",
  input: z.object({ type: z.enum(["expense", "income"]), text: z.string().min(1).max(200) }),
  output: result,
});

export const captureRpc = defineRpc({
  name: "haoceanlab.capture",
  input: z.object({ mode: z.enum(["diary", "distill"]), text: z.string().min(1).max(2000) }),
  output: result,
});

export const syncDiaryRpc = defineRpc({
  name: "haoceanlab.sync-diary",
  input: z.object({}),
  output: result,
});

/** Keeps the Paseo boot-animation overlay faded out while the workbench is on screen. */
export const overlayQuietRpc = defineRpc({
  name: "haoceanlab.overlay-quiet",
  input: z.object({}),
  output: z.object({ ok: z.boolean() }),
});

/* ---------------- calendar ---------------- */

export const calendarEventSchema = z.object({
  id: z.string(),
  date: z.string(),
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
  title: z.string(),
  location: z.string().default(""),
  meetingUrl: z.string().default(""),
  appLink: z.string().default(""),
  organizer: z.string().default(""),
  declined: z.boolean().default(false),
});
export type CalendarEvent = z.infer<typeof calendarEventSchema>;

export const calendarDaySchema = z.object({ date: z.string(), tasks: z.array(task), notes: z.array(z.string()) });
export type CalendarDay = z.infer<typeof calendarDaySchema>;

/** Feishu calendar events plus the Feishu diary's to-dos, for one range of days (Beijing time). */
export const calendarRpc = defineRpc({
  name: "haoceanlab.calendar",
  input: z.object({ from: z.string(), to: z.string(), refresh: z.boolean().optional() }),
  output: z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      today: z.string(),
      days: z.array(calendarDaySchema),
      events: z.array(calendarEventSchema),
      eventsError: z.string(),
      diaryUrl: z.string().default(""),
      works: z.array(z.object({ id: z.string(), date: z.string(), title: z.string(), stage: z.string(), platforms: z.array(z.string()) })).default([]),
    }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});

/* ---------------- distill (people & learning) ---------------- */

export const distillActionRpc = defineRpc({
  name: "haoceanlab.distill-action",
  input: z.object({
    action: z.enum(["add-person", "update-person", "note", "add-learning", "update-learning", "remove"]),
    id: z.string().optional(),
    name: z.string().optional(),
    role: z.string().optional(),
    focus: z.string().optional(),
    url: z.string().optional(),
    text: z.string().optional(),
    topic: z.string().optional(),
    from: z.string().optional(),
    takeaway: z.string().optional(),
    stage: z.enum(["学", "懂", "用"]).optional(),
  }),
  output: result,
});

/* ---------------- social accounts ---------------- */

export const socialAccountRpc = defineRpc({
  name: "haoceanlab.social-account",
  input: z.object({
    id: z.string(),
    handle: z.string().optional(),
    profileUrl: z.string().optional(),
    followers: z.number().optional(),
  }),
  output: result,
});

/* ---------------- blog (personal homepage) ---------------- */

const blogMeta = {
  title: z.string(),
  date: z.string(),
  summary: z.string().default(""),
  tags: z.array(z.string()).default([]),
  slug: z.string().default(""),
};

export const blogPostSchema = z.object({ ...blogMeta, id: z.string(), file: z.string(), url: z.string(), words: z.number().default(0) });
export type BlogPost = z.infer<typeof blogPostSchema>;

export const blogDraftMetaSchema = z.object({ ...blogMeta, id: z.string(), sourceFile: z.string().default(""), updatedAt: z.string().default(""), words: z.number().default(0) });
export type BlogDraftMeta = z.infer<typeof blogDraftMetaSchema>;

export const blogItemSchema = z.object({ ...blogMeta, id: z.string(), body: z.string(), sourceFile: z.string().default(""), updatedAt: z.string().default("") });
export type BlogItem = z.infer<typeof blogItemSchema>;

export const blogListRpc = defineRpc({
  name: "haoceanlab.blog-list",
  input: z.object({}),
  output: z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      siteUrl: z.string(),
      posts: z.array(blogPostSchema),
      drafts: z.array(blogDraftMetaSchema),
      deploy: z.object({ status: z.string(), conclusion: z.string(), title: z.string(), url: z.string(), at: z.string() }).nullable(),
    }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});

export const blogActionRpc = defineRpc({
  name: "haoceanlab.blog-action",
  input: z.object({
    action: z.enum(["get", "save", "delete", "preview", "publish"]),
    id: z.string().optional(),
    title: z.string().optional(),
    date: z.string().optional(),
    summary: z.string().optional(),
    tags: z.array(z.string()).optional(),
    slug: z.string().optional(),
    body: z.string().optional(),
    sourceFile: z.string().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
    message: z.string().default(""),
    item: blogItemSchema.optional(),
    html: z.string().optional(),
    url: z.string().optional(),
    /** Saved only on this computer because the Mac could not be reached. */
    localOnly: z.boolean().optional(),
  }),
});

/* ---------------- knowledge base (Feishu wiki, read-only) ---------------- */

export const kbNodeSchema = z.object({
  token: z.string(),
  title: z.string(),
  depth: z.number(),
  parent: z.string(),
  hasChild: z.boolean(),
  objType: z.string(),
  url: z.string(),
});
export type KbNode = z.infer<typeof kbNodeSchema>;

export const kbTreeRpc = defineRpc({
  name: "haoceanlab.kb-tree",
  input: z.object({ refresh: z.boolean().optional() }),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), title: z.string(), url: z.string(), nodes: z.array(kbNodeSchema) }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});

export const kbDocRpc = defineRpc({
  name: "haoceanlab.kb-doc",
  input: z.object({ token: z.string(), refresh: z.boolean().optional() }),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), title: z.string(), html: z.string(), url: z.string() }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});

/* ---------------- works (作品管理 / 发布计划) ---------------- */

export const workActionRpc = defineRpc({
  name: "haoceanlab.work-action",
  input: z.object({
    action: z.enum(["add", "update", "remove"]),
    id: z.string().optional(),
    title: z.string().optional(),
    platforms: z.array(z.string()).optional(),
    stage: z.enum(WORK_STAGES).optional(),
    scheduledDate: z.string().optional(),
    url: z.string().optional(),
    notes: z.string().optional(),
  }),
  output: result,
});

/* ---------------- projects (mirrored from 《我的Projects》 in Feishu) ---------------- */

export const feishuProjectSchema = z.object({ name: z.string(), done: z.boolean(), stars: z.number(), notes: z.array(z.string()).default([]) });
export type FeishuProject = z.infer<typeof feishuProjectSchema>;
export const projectSectionSchema = z.object({ title: z.string(), items: z.array(feishuProjectSchema), notes: z.array(z.string()).default([]) });
export type ProjectSection = z.infer<typeof projectSectionSchema>;

export const projectsRpc = defineRpc({
  name: "haoceanlab.projects",
  input: z.object({ refresh: z.boolean().optional() }),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), url: z.string(), title: z.string(), syncedAt: z.string(), error: z.string(), sections: z.array(projectSectionSchema) }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
});
