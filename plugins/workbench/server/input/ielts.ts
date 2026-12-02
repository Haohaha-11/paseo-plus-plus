import type { IeltsPlan, IeltsProfile, VocabEntry, Word } from "../../shared/input";
import { ieltsProfileSchema } from "../../shared/input";
import { fetchText, parseFeed } from "./feeds";
import { chatJson } from "./llm";
import { addDays, cnDate, cnWeekday, daysBetween, type Store } from "./store";

export interface IeltsData {
  profile: IeltsProfile;
  plans: IeltsPlan[];
  vocab: VocabEntry[];
  /** Free-form notes the daily AI session keeps about progress. */
  journal: Array<{ date: string; note: string }>;
}

/** Spaced repetition: days until the next review at each stage; past the end counts as mastered. */
const INTERVALS = [1, 2, 4, 7, 15, 30];

/** Official and well-known free materials (checked 2026-11). */
export const IELTS_RESOURCES = [
  { label: "British Council 免费模考", url: "https://takeielts.britishcouncil.org/take-ielts/prepare/free-practice-tests", note: "真题风格的听说读写全套模考，Academic / General 都有" },
  { label: "IELTS Ready（British Council）", url: "https://takeielts.britishcouncil.org/take-ielts/prepare/ielts-ready/member", note: "免费版含 50 分钟迷你模考 + AI 反馈和两套完整模考" },
  { label: "IELTS Prepare（IDP）", url: "https://ielts.idp.com/prepare/article-top-10-resources-in-the-ielts-prepare-hub", note: "IDP 官方备考资源汇总、机考熟悉测试" },
  { label: "ielts.org 样题", url: "https://www.ielts.org/", note: "官方样题 PDF 与机考样题" },
  { label: "BBC 6 Minute English", url: "https://www.bbc.co.uk/learningenglish/english/features/6-minute-english", note: "每周更新的 6 分钟听力 + 文稿，适合精听和词汇" },
  { label: "IELTS Liz", url: "https://ieltsliz.com/", note: "前考官整理的各题型技巧、范文和话题词汇" },
];

export function emptyIelts(): IeltsData {
  return { profile: ieltsProfileSchema.parse({}), plans: [], vocab: [], journal: [] };
}

export function readIelts(store: Store): IeltsData {
  const raw = store.read<Partial<IeltsData>>("ielts", () => ({}));
  return {
    profile: ieltsProfileSchema.parse(raw.profile ?? {}),
    plans: raw.plans ?? [],
    vocab: raw.vocab ?? [],
    journal: raw.journal ?? [],
  };
}

export function dueWords(data: IeltsData, today = cnDate()): VocabEntry[] {
  return data.vocab.filter((w) => w.stage < INTERVALS.length && w.due <= today).sort((a, b) => a.due.localeCompare(b.due));
}

export function reviewWord(data: IeltsData, word: string, result: "know" | "forgot", today = cnDate()): IeltsData {
  return {
    ...data,
    vocab: data.vocab.map((w) => {
      if (w.word.toLowerCase() !== word.toLowerCase()) return w;
      if (result === "forgot") return { ...w, stage: 0, lapses: w.lapses + 1, due: addDays(today, 1) };
      const stage = w.stage + 1;
      return { ...w, stage, due: stage < INTERVALS.length ? addDays(today, INTERVALS[stage]) : "9999-12-31" };
    }),
  };
}

/** Consecutive days, ending today or yesterday, with at least one finished task. */
export function streak(data: IeltsData, today = cnDate()): number {
  const active = new Set(data.plans.filter((p) => p.tasks.some((t) => t.done)).map((p) => p.date));
  let day = active.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (active.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

const FOCUS_BY_WEEKDAY = [
  "复习与模考（周日）：做一套完整模考的一个部分，复盘错题和一周词汇",
  "听力",
  "阅读",
  "写作",
  "口语",
  "听力 + 阅读",
  "写作 + 口语",
];

async function latestMaterials() {
  const out: { listening: { title: string; url: string; summary: string } | null; tips: Array<{ title: string; url: string }> } = {
    listening: null,
    tips: [],
  };
  try {
    const bbc = parseFeed(await fetchText("https://podcasts.files.bbci.co.uk/p02pc9tn.rss"));
    if (bbc[0]) out.listening = { title: bbc[0].title, url: bbc[0].url.replace(/^http:/, "https:"), summary: bbc[0].excerpt.slice(0, 300) };
  } catch {
    /* plan still works without it */
  }
  try {
    out.tips = parseFeed(await fetchText("https://ieltsliz.com/feed/"))
      .filter((e) => !/discount|sale|offer|%|coupon|e-?book/i.test(e.title))
      .slice(0, 4)
      .map((e) => ({ title: e.title, url: e.url }));
  } catch {
    /* optional */
  }
  return out;
}

const PLAN_SYSTEM = `你是雅思备考教练，给一位中国大学生（数理/AI 方向科研，英语读写基础较好，CET-6 561）排今天的学习计划。
要求：
- 总时长贴近他每天可用的分钟数；任务 3–6 个，每个都具体到"做什么、做多少、做到什么程度算完成"。
- 今天的主攻技能按给定的 focus；每天都要有一个 10–15 分钟的词汇任务（复习到期单词 + 学新词）。
- 听力优先用给定的 BBC 6 Minute English 最新一期（精听、跟读、记生词）；技巧学习可以用给定的 IELTS Liz 文章；模考用 British Council 免费模考。资源链接只能用输入里给的，不要编造网址。
- writing：给一道当天的写作题（周一到周六 Task 2 为主，可穿插 Academic Task 1 图表描述），附 2–3 条针对性提示。
- speaking：一张 Part 2 话题卡（cue + 3–4 个要点）和 2–3 个 Part 3 追问。
- newWords：10 个雅思高频学术词或话题词，避开输入里已学过的词；给音标、词性、中文释义、常用搭配和一个与科研/校园/社会话题相关的例句。
- 参考最近几天的完成情况：没完成的技能今天适当补上，不要堆量。
只输出 JSON：{"focus":"…","summary":"一句话说明今天的重点和原因","tasks":[{"skill":"listening|reading|writing|speaking|vocab|review","title":"…","minutes":数字,"detail":"…","resource":{"label":"…","url":"…"}或null}],"writing":{"task":"Task 2","prompt":"…","tips":["…"]},"speaking":{"part":"Part 2","cue":"…","points":["…"],"followUps":["…"]},"newWords":[{"word":"…","phonetic":"…","pos":"…","meaningZh":"…","collocation":"…","example":"…"}]}`;

export async function generatePlan(store: Store, model: string, log: (m: string) => void, force = false): Promise<IeltsPlan | null> {
  const data = readIelts(store);
  const today = cnDate();
  if (!force && data.plans.some((p) => p.date === today)) return data.plans.find((p) => p.date === today) ?? null;
  const materials = await latestMaterials();
  const recent = data.plans.slice(0, 4).map((p) => ({
    date: p.date,
    focus: p.focus,
    done: p.tasks.filter((t) => t.done).map((t) => t.skill),
    missed: p.tasks.filter((t) => !t.done).map((t) => t.skill),
  }));
  const due = dueWords(data, today);
  const daysToExam = data.profile.examDate ? daysBetween(today, data.profile.examDate) : null;
  const res = (await chatJson({
    model,
    system: PLAN_SYSTEM,
    user: JSON.stringify({
      today,
      focus: FOCUS_BY_WEEKDAY[cnWeekday()],
      profile: data.profile,
      daysToExam,
      dueWordsCount: due.length,
      knownWords: data.vocab.map((w) => w.word).slice(-400),
      recent,
      journal: data.journal.slice(0, 3),
      materials: {
        listening: materials.listening,
        tips: materials.tips,
        mockTests: { label: "British Council 免费模考", url: IELTS_RESOURCES[0].url },
      },
    }),
    maxTokens: 3500,
    temperature: 0.5,
    timeoutMs: 180_000,
  })) as Omit<IeltsPlan, "date" | "generatedAt" | "tasks"> & { tasks?: Array<Omit<IeltsPlan["tasks"][number], "id" | "done">> };

  const plan: IeltsPlan = {
    date: today,
    generatedAt: new Date().toISOString(),
    focus: res.focus ?? FOCUS_BY_WEEKDAY[cnWeekday()],
    summary: res.summary ?? "",
    tasks: (res.tasks ?? []).map((t, i) => ({
      id: `${today}-${i + 1}`,
      skill: ["listening", "reading", "writing", "speaking", "vocab", "review"].includes(t.skill) ? t.skill : "review",
      title: t.title ?? "",
      minutes: Number(t.minutes) || 15,
      detail: t.detail ?? "",
      resource: t.resource && /^https?:\/\//.test(t.resource.url ?? "") ? t.resource : null,
      done: false,
    })),
    writing: res.writing ?? { task: "Task 2", prompt: "", tips: [] },
    speaking: res.speaking ?? { part: "Part 2", cue: "", points: [], followUps: [] },
    newWords: (res.newWords ?? []).filter((w: Word) => w.word && w.meaningZh).slice(0, 12),
  };

  const known = new Set(data.vocab.map((w) => w.word.toLowerCase()));
  const added: VocabEntry[] = plan.newWords
    .filter((w) => !known.has(w.word.toLowerCase()))
    .map((w) => ({ ...w, addedOn: today, due: addDays(today, 1), stage: 0, lapses: 0 }));

  store.write("ielts", {
    ...data,
    plans: [plan, ...data.plans.filter((p) => p.date !== today)].slice(0, 45),
    vocab: [...data.vocab, ...added],
  } satisfies IeltsData);
  log(`雅思计划已生成：${plan.focus}，${plan.tasks.length} 个任务，新词 ${added.length} 个`);
  return plan;
}
