import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Settings                                                             */
/* ------------------------------------------------------------------ */

/** The learning-input pipeline. Runs inside this daemon; model calls use dsh's Bailian key. */
export const inputSettings = defineSettings({
  id: "input",
  scope: "host",
  version: 1,
  schema: z.object({
    autoUpdate: z.boolean().default(true),
    /** Empty means dsh's DASHSCOPE_API_KEY from ~/.dsh/.credentials.yaml. */
    apiKey: z.string().default(""),
    /** Empty means DashScope's OpenAI-compatible endpoint. */
    apiBaseUrl: z.string().default(""),
    /** Empty means ~/haoceanlab-input. */
    folder: z.string().default(""),
    fastModel: z.string().default("qwen3.8-flash"),
    writerModel: z.string().default("qwen3.8-max"),
    briefTime: z.string().default("08:00"),
    ieltsTime: z.string().default("06:30"),
    /** Public 知乎 collections followed by the reading log (读过 → 已读, 稍后读 → 待读). */
    zhihuCollections: z.array(z.object({ url: z.string(), status: z.enum(["待读", "已读"]) })).default([]),
    /** Pull new articles of the 公众号 on the 微信读书 shelf three times a day. */
    wereadSync: z.boolean().default(true),
  }),
});

/* ------------------------------------------------------------------ */
/* AI hot                                                               */
/* ------------------------------------------------------------------ */

export const tierSchema = z.enum(["T1", "T1_5", "T2", "R"]);
export type Tier = z.infer<typeof tierSchema>;

export const aiItemSchema = z.object({
  id: z.string(),
  sourceId: z.string(),
  sourceName: z.string(),
  tier: tierSchema,
  url: z.string(),
  title: z.string(),
  publishedAt: z.string(),
  fetchedAt: z.string(),
  excerpt: z.string(),
  /** null until scored; scores are the two independent passes. */
  scores: z.array(z.number()).default([]),
  score: z.number().nullable().default(null),
  prefilter: z.enum(["PASS", "BLOCK", "UNKNOWN", "SKIP"]).default("SKIP"),
  titleZh: z.string().default(""),
  summaryZh: z.string().default(""),
  why: z.string().default(""),
  selected: z.boolean().default(false),
  feedback: z.enum(["up", "down"]).nullable().default(null),
});
export type AiItem = z.infer<typeof aiItemSchema>;

export const briefItemSchema = z.object({
  title: z.string(),
  summary: z.string(),
  why: z.string().default(""),
  links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
  sources: z.number().default(1),
  /** og:image of the first link, filled in after the brief is written. */
  image: z.string().default(""),
});

export const briefSchema = z.object({
  date: z.string(),
  generatedAt: z.string(),
  model: z.string(),
  headline: z.string(),
  overview: z.string(),
  mustRead: z.object({ title: z.string(), reason: z.string(), url: z.string(), image: z.string().default("") }).nullable().default(null),
  sections: z.array(z.object({ title: z.string(), items: z.array(briefItemSchema) })),
  candidates: z.number().default(0),
  editedBy: z.string().default(""),
  /** When pictures were last looked up for this brief; empty means not yet. */
  imagesAt: z.string().default(""),
});
export type Brief = z.infer<typeof briefSchema>;

export const sourceStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  tier: tierSchema,
  enabled: z.boolean(),
  lastOkAt: z.string().default(""),
  lastError: z.string().default(""),
  lastNew: z.number().default(0),
});

/* ------------------------------------------------------------------ */
/* IELTS                                                                */
/* ------------------------------------------------------------------ */

export const ieltsProfileSchema = z.object({
  testType: z.enum(["Academic", "General Training"]).default("Academic"),
  targetBand: z.number().default(7),
  currentBand: z.string().default("未测"),
  examDate: z.string().default(""),
  dailyMinutes: z.number().default(60),
  weakSkills: z.array(z.string()).default([]),
  notes: z.string().default(""),
});
export type IeltsProfile = z.infer<typeof ieltsProfileSchema>;

export const skillSchema = z.enum(["listening", "reading", "writing", "speaking", "vocab", "review"]);

export const ieltsTaskSchema = z.object({
  id: z.string(),
  skill: skillSchema,
  title: z.string(),
  minutes: z.number(),
  detail: z.string(),
  resource: z.object({ label: z.string(), url: z.string() }).nullable().default(null),
  done: z.boolean().default(false),
});

export const wordSchema = z.object({
  word: z.string(),
  phonetic: z.string().default(""),
  pos: z.string().default(""),
  meaningZh: z.string(),
  collocation: z.string().default(""),
  example: z.string().default(""),
});
export type Word = z.infer<typeof wordSchema>;

export const vocabEntrySchema = wordSchema.extend({
  addedOn: z.string(),
  due: z.string(),
  stage: z.number(),
  lapses: z.number().default(0),
});
export type VocabEntry = z.infer<typeof vocabEntrySchema>;

export const ieltsPlanSchema = z.object({
  date: z.string(),
  generatedAt: z.string(),
  focus: z.string(),
  summary: z.string(),
  tasks: z.array(ieltsTaskSchema),
  writing: z.object({ task: z.string(), prompt: z.string(), tips: z.array(z.string()) }),
  speaking: z.object({ part: z.string(), cue: z.string(), points: z.array(z.string()), followUps: z.array(z.string()) }),
  newWords: z.array(wordSchema),
});
export type IeltsPlan = z.infer<typeof ieltsPlanSchema>;

/* ------------------------------------------------------------------ */
/* Music theory                                                         */
/* ------------------------------------------------------------------ */

export const lessonContentSchema = z.object({
  intro: z.string(),
  concepts: z.array(z.object({ title: z.string(), body: z.string(), example: z.string().default("") })),
  exercise: z.object({ title: z.string(), steps: z.array(z.string()) }),
  listening: z.string().default(""),
  drill: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  generatedAt: z.string(),
  model: z.string(),
});
export type LessonContent = z.infer<typeof lessonContentSchema>;

export const lessonOutlineSchema = z.object({
  id: z.string(),
  unit: z.string(),
  title: z.string(),
  goal: z.string(),
  pipelineStep: z.string(),
  points: z.array(z.string()),
});
export type LessonOutline = z.infer<typeof lessonOutlineSchema>;

/* ------------------------------------------------------------------ */
/* State for the screen                                                 */
/* ------------------------------------------------------------------ */

export const inputStateSchema = z.object({
  folder: z.string(),
  keyFound: z.boolean(),
  autoUpdate: z.boolean(),
  running: z.string().nullable(),
  lastError: z.string(),
  log: z.array(z.object({ at: z.string(), task: z.string(), ok: z.boolean(), message: z.string() })),
  ai: z.object({
    brief: briefSchema.nullable(),
    briefDates: z.array(z.string()),
    lastCollectAt: z.string(),
    items: z.array(aiItemSchema),
    sources: z.array(sourceStatusSchema),
  }),
  ielts: z.object({
    profile: ieltsProfileSchema,
    plan: ieltsPlanSchema.nullable(),
    due: z.array(vocabEntrySchema),
    stats: z.object({
      daysToExam: z.number().nullable(),
      streak: z.number(),
      wordsLearning: z.number(),
      wordsMastered: z.number(),
    }),
    resources: z.array(z.object({ label: z.string(), url: z.string(), note: z.string() })),
  }),
  music: z.object({
    curriculum: z.array(lessonOutlineSchema.extend({ done: z.boolean() })),
    currentId: z.string(),
    content: lessonContentSchema.nullable(),
    stepsDone: z.array(z.number()),
    completed: z.number(),
    resources: z.array(z.object({ label: z.string(), url: z.string(), note: z.string() })),
  }),
});
export type InputState = z.infer<typeof inputStateSchema>;

const ok = z.object({ ok: z.boolean(), message: z.string() });

export const inputStateRpc = defineRpc({
  name: "haoceanlab.input-state",
  input: z.object({ briefDate: z.string().optional() }),
  output: inputStateSchema,
});

export const inputRunRpc = defineRpc({
  name: "haoceanlab.input-run",
  input: z.object({ task: z.enum(["collect", "brief", "ielts", "music", "projects", "zhihu", "weread", "all"]) }),
  output: ok,
});

export const ieltsTaskRpc = defineRpc({
  name: "haoceanlab.ielts-task",
  input: z.object({ taskId: z.string(), done: z.boolean() }),
  output: ok,
});

export const ieltsWordRpc = defineRpc({
  name: "haoceanlab.ielts-word",
  input: z.object({ word: z.string(), result: z.enum(["know", "forgot"]) }),
  output: ok,
});

export const ieltsProfileRpc = defineRpc({
  name: "haoceanlab.ielts-profile",
  input: ieltsProfileSchema.partial(),
  output: ok,
});

export const musicActionRpc = defineRpc({
  name: "haoceanlab.music-action",
  input: z.discriminatedUnion("action", [
    z.object({ action: z.literal("complete"), lessonId: z.string(), note: z.string().default("") }),
    z.object({ action: z.literal("goto"), lessonId: z.string() }),
    z.object({ action: z.literal("step"), lessonId: z.string(), index: z.number(), done: z.boolean() }),
  ]),
  output: ok,
});

export const aiFeedbackRpc = defineRpc({
  name: "haoceanlab.ai-feedback",
  input: z.object({ itemId: z.string(), value: z.enum(["up", "down"]).nullable() }),
  output: ok,
});

/** What the settings page pre-fills: the defaults the pipeline falls back to. */
export const llmInfoRpc = defineRpc({
  name: "haoceanlab.llm-info",
  input: z.object({}),
  output: z.object({
    dshKey: z.string(),
    envKey: z.boolean(),
    defaultBaseUrl: z.string(),
    folder: z.string(),
  }),
});

export const llmTestRpc = defineRpc({
  name: "haoceanlab.llm-test",
  input: z.object({ apiKey: z.string(), baseUrl: z.string(), model: z.string() }),
  output: ok,
});

/** Fetches a picture on the daemon for sites that refuse browser requests (e.g. aihot.news). */
export const imageProxyRpc = defineRpc({
  name: "haoceanlab.image-proxy",
  input: z.object({ url: z.string().url() }),
  output: z.object({ ok: z.boolean(), dataUri: z.string() }),
});

/* ------------------------------------------------------------------ */
/* Reading log: 公众号 / 小红书 / 知乎                                   */
/* ------------------------------------------------------------------ */

export const readingPlatformSchema = z.enum(["wechat", "xhs", "zhihu", "other"]);
export type ReadingPlatform = z.infer<typeof readingPlatformSchema>;
export const READING_STATUSES = ["待读", "已读", "已整理"] as const;
export const readingStatusSchema = z.enum(READING_STATUSES);
export type ReadingStatus = z.infer<typeof readingStatusSchema>;

export const readingEntrySchema = z.object({
  id: z.string(),
  platform: readingPlatformSchema,
  url: z.string(),
  title: z.string(),
  author: z.string().default(""),
  summary: z.string().default(""),
  image: z.string().default(""),
  takeaway: z.string().default(""),
  status: readingStatusSchema.default("已读"),
  tags: z.array(z.string()).default([]),
  date: z.string(),
  createdAt: z.string(),
  source: z.enum(["manual", "feishu", "zhihu", "browser", "weread", "xhs-fav"]).default("manual"),
});
export type ReadingEntry = z.infer<typeof readingEntrySchema>;

const sourceStatus = z.object({ lastRunAt: z.string().default(""), lastError: z.string().default(""), added: z.number().default(0) });

export const readingListRpc = defineRpc({
  name: "haoceanlab.reading-list",
  input: z.object({}),
  output: z.object({
    entries: z.array(readingEntrySchema),
    today: z.string(),
    sources: z
      .object({
        zhihu: sourceStatus.extend({ collections: z.number().default(0) }),
        weread: sourceStatus.extend({
          accounts: z.number().default(0),
          cookie: z.boolean().default(false),
          follow: z.number().default(0),
          resolved: z.number().default(0),
          searchError: z.string().default(""),
          latestOnly: z.boolean().default(false),
        }),
        xhs: z.object({ lastImportAt: z.string().default(""), lastResult: z.string().default("") }),
      })
      .optional(),
  }),
});

/** Merges the newest 小红书 favourites export found in Downloads. */
export const readingImportXhsRpc = defineRpc({
  name: "haoceanlab.reading-import-xhs",
  input: z.object({}),
  output: z.object({ ok: z.boolean(), message: z.string() }),
});

export const readingActionRpc = defineRpc({
  name: "haoceanlab.reading-action",
  input: z.discriminatedUnion("action", [
    z.object({
      action: z.literal("add"),
      text: z.string().max(4000),
      platform: readingPlatformSchema.optional(),
      takeaway: z.string().optional(),
      title: z.string().optional(),
      status: readingStatusSchema.optional(),
      tags: z.array(z.string()).optional(),
    }),
    z.object({
      action: z.literal("update"),
      id: z.string(),
      title: z.string().optional(),
      takeaway: z.string().optional(),
      platform: readingPlatformSchema.optional(),
      status: readingStatusSchema.optional(),
      tags: z.array(z.string()).optional(),
    }),
    z.object({ action: z.literal("remove"), id: z.string() }),
  ]),
  output: z.object({ ok: z.boolean(), message: z.string(), entry: readingEntrySchema.optional() }),
});
