// Per-workspace category tables: the first whose test matches the workspace path wins.
// These are examples; edit them to match your own folders.
const DOMAIN_TABLES = [
  {
    test: (cwd) => /(^|[\\/])research([\\/]|$)/i.test(cwd),
    label: 'research 科研工作区',
    cats: ['科研', '代码', '实验/评测', '文献/调研', '论文/写作', '问题排查', '远控/设备', '工具'],
  },
  {
    test: (cwd) => /(^|[\\/])learning([\\/]|$)/i.test(cwd),
    label: 'learning 学习与课程工作区',
    cats: ['课程', '代码', '笔记/整理', '实验', '工具', '源码'],
  },
];
const GENERAL_CATS = ['科研', '代码', '论文/写作', '文献/调研', '实验/评测', '插件/前端', '技能/配置', '问题排查', '远控/设备', '课程', '笔记/整理', '源码', '网络/账号', '系统', '工具', '文案/稿件', '调研'];

function buildSystemPrompt(cwd, targetCjk) {
  const table = DOMAIN_TABLES.find((t) => t.test(cwd ?? ''));
  const cats = (table ? table.cats : GENERAL_CATS).map((c) => `[${c}]`).join('、');
  const lines = [
    '你在为 AI 编程助手的会话生成侧边栏标题。用户消息以 JSON 数组给出，形如 [{"role":"user","text":"..."}]。',
  ];
  if (table) lines.push(`当前会话工作区：${table.label}。`);
  lines.push(
    `分类只能从这张表里选一个，方括号原样保留：${cats}`,
    '输出且仅输出一行标题，格式：`[分类] 对象：核心动作或结论`。',
    `整体 UTF-8 不超过 80 字节；中文标题全长 ${targetCjk} 个汉字上下（含前缀）；语言跟随用户消息（中文消息出中文标题）。`,
    '「对象」用 2-6 个字点明主题、文件或项目；「：」之后用一句话点明核心动作或结论。',
    '不要引号、不要解释、不要 Markdown、不要换行。',
  );
  return lines.join('\n');
}

/** 折叠空白、去包裹引号；服务侧还会再按 80 字节预算归一化一次。 */
function normalizeTitle(text) {
  let t = String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/^[“”"‘’'「『]+/, '').replace(/[“”"‘’'」』]+$/, '').trim();
  return t;
}


export { buildSystemPrompt, normalizeTitle, DOMAIN_TABLES, GENERAL_CATS };