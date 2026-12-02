export interface IntegrationConfig {
  owner: {
    name: string;
    handle: string;
    tagline: string;
    /** Handwritten line shown on the home banner; "，" starts a new line. */
    heroLyric?: string;
    githubProfileUrl: string;
    workbenchRepoUrl: string;
  };
  homepage: {
    liveUrl: string;
    repoUrl: string;
    resumeRepoUrl: string;
    deployBranch: string;
    lastChecked: string;
    checklist: Array<{
      id: string;
      label: string;
      done: boolean;
      section: string;
    }>;
  };
  feishu: {
    diaryTitle: string;
    diaryUrl: string;
    diaryDocToken: string;
    wikiTitle: string;
    wikiUrl: string;
    /** 《我的Projects》: the project list the workbench mirrors (read-only). */
    projectsUrl?: string;
    wikiSpaceId: string;
    syncMode: "manual-link" | "lark-cli" | "openapi";
  };
  quickLinks: Array<{
    id: string;
    label: string;
    category: "主页" | "飞书" | "科研" | "算力" | "社媒";
    url: string;
    note: string;
  }>;
  tomorrowChecklist: Array<{
    id: string;
    title: string;
    module: string;
    done: boolean;
  }>;
}

export interface DiaryEntry {
  id: string;
  date: string;
  title: string;
  mood: "focus" | "spark" | "calm" | "tired";
  tags: string[];
  summary: string;
  nextAction: string;
  syncedToFeishu: boolean;
}

export interface KnowledgeItem {
  id: string;
  title: string;
  category: "飞书文档" | "论文笔记" | "方法论" | "代码与工具" | "会议纪要";
  sourceUrl: string;
  tags: string[];
  status: "核心沉淀" | "整理中" | "待归档";
  updatedAt: string;
  summary: string;
}

export type DistillStage = "discover" | "filter" | "verify" | "transform";

export interface DistillSource {
  id: string;
  name: string;
  channel: "X" | "微信公众号" | "arXiv / 论文" | "飞书" | "GitHub";
  tier: "核心池" | "观察池";
  score: number;
  cadence: string;
  url: string;
  note: string;
}

export interface DistillItem {
  id: string;
  title: string;
  sourceChannel: "X" | "微信公众号" | "arXiv / 论文" | "飞书" | "GitHub";
  sourceUrl: string;
  stage: DistillStage;
  signalScore: number;
  insight: string;
  targetOutput: "知识库" | "我的日记" | "社媒选题" | "项目实验";
  createdAt: string;
}

/** 蒸馏 · 人：值得学的人，以及从他们身上蒸馏出来的东西。 */
export interface DistillPerson {
  id: string;
  name: string;
  /** 一句话身份，例如「XX 实验室 PI」「说唱制作人」 */
  role: string;
  /** 学他什么 */
  focus: string;
  url: string;
  notes: Array<{ date: string; text: string }>;
  createdAt: string;
}

/** 蒸馏 · 学：正在学的主题，从「学」走到「懂」再到「用」。 */
export interface DistillLearning {
  id: string;
  topic: string;
  /** 从哪学：人 / 课 / 论文 / 书 */
  from: string;
  takeaway: string;
  stage: "学" | "懂" | "用";
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface DistillStore {
  people?: DistillPerson[];
  learning?: DistillLearning[];
  weeklyQuota: {
    candidatesTarget: number;
    verifiedTarget: number;
    notesTarget: number;
    actionsTarget: number;
  };
  sources: DistillSource[];
  items: DistillItem[];
}

export interface ProjectItem {
  id: string;
  name: string;
  repoUrl: string;
  visibility: "PRIVATE" | "PUBLIC";
  category: "核心科研" | "Agent / 工程" | "基础设施" | "主页与简历" | "创意项目";
  status: "进行中" | "维护中" | "规划中" | "已归档";
  language: string;
  updatedAt: string;
  description: string;
  nextMilestone: string;
  pinned: boolean;
}

export interface SocialPlatform {
  id: string;
  name: string;
  handle: string;
  profileUrl: string;
  followers: number;
  delta7d: number;
  connected: boolean;
  role: string;
  history: Array<{ date: string; count: number }>;
}

export interface ContentPost {
  id: string;
  title: string;
  /** First platform, kept for older readers; `platforms` is the full list (一稿多发). */
  platformId: string;
  platformName: string;
  platforms?: string[];
  stage: "灵感池" | "撰写中" | "待发布" | "已发布";
  scheduledDate: string;
  url: string;
  notes: string;
  publishedAt?: string;
}

export interface SocialStore {
  lastUpdated: string;
  platforms: SocialPlatform[];
  posts: ContentPost[];
}

/* ---------- Digital Me ---------- */

export type MeMemoryCategory =
  | "身份"
  | "研究"
  | "技能"
  | "习惯"
  | "兴趣"
  | "目标"
  | "生活";

export interface MeMemory {
  id: string;
  category: MeMemoryCategory;
  text: string;
  /** Where this fact came from, e.g. "个人主页" / "手动添加". */
  source: string;
  createdAt: string;
}

export interface MeStore {
  collectedAt: string;
  identity: {
    nameZh: string;
    nameEn: string;
    handle: string;
    headline: string;
    thesis: string;
    bio: string;
    location: string;
    school: string;
    program: string;
    period: string;
  };
  facts: Array<{ id: string; label: string; value: string; hint: string }>;
  timeline: Array<{
    id: string;
    period: string;
    title: string;
    org: string;
    detail: string;
    kind: "教育" | "科研" | "奖项" | "里程碑";
  }>;
  publications: Array<{
    id: string;
    title: string;
    venue: string;
    status: "已发表" | "在投" | "预印本" | "撰写中";
    role: string;
    year: string;
    url: string;
  }>;
  interests: string[];
  learning: string[];
  skills: Array<{ id: string; group: string; items: string[] }>;
  links: Array<{ id: string; label: string; value: string; url: string }>;
  github: {
    repos: number;
    privateRepos: number;
    publicRepos: number;
    followers: number;
    since: string;
    languages: Array<{ name: string; count: number }>;
  };
  memories: MeMemory[];
  sources: Array<{ id: string; name: string; detail: string; collectedAt: string }>;
  gaps: string[];
}

/* ---------- Finance ---------- */

export type FinanceAccountType = "现金" | "储蓄" | "投资" | "负债";

export interface FinanceAccount {
  id: string;
  name: string;
  type: FinanceAccountType;
  /** Positive number; accounts of type 负债 are subtracted from net worth. */
  balance: number;
  note: string;
  updatedAt: string;
}

export interface FinanceTransaction {
  id: string;
  date: string;
  type: "income" | "expense";
  category: string;
  amount: number;
  accountId: string;
  note: string;
}

export interface FinanceSubscription {
  id: string;
  name: string;
  amount: number;
  cycle: "月付" | "年付";
  nextDate: string;
  active: boolean;
}

export interface FinanceGoal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: string;
}

export interface FinanceStore {
  currency: "CNY";
  monthlyBudget: number;
  expenseCategories: string[];
  incomeCategories: string[];
  accounts: FinanceAccount[];
  transactions: FinanceTransaction[];
  subscriptions: FinanceSubscription[];
  goals: FinanceGoal[];
  /** Net-worth history, one point per day an account balance changed. */
  snapshots: Array<{ date: string; netWorth: number }>;
}

/* ---------- Feishu diary (read-only mirror) ---------- */

export interface FeishuDiaryDay {
  date: string; // YYYY-MM-DD
  title: string;
  tasks: Array<{ text: string; done: boolean }>;
  notes: string[];
}

export interface FeishuDiaryStore {
  docUrl: string;
  docTitle: string;
  /** ISO time of the last successful sync. */
  syncedAt: string;
  /** Last sync failure, empty when the last attempt succeeded. */
  error: string;
  days: FeishuDiaryDay[];
}

export type CollectionName =
  | "workspace"
  | "diary"
  | "knowledge"
  | "distill"
  | "projects"
  | "social"
  | "me"
  | "finance"
  | "feishuDiary";
