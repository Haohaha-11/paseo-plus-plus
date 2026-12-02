import type { LessonContent, LessonOutline } from "../../shared/input";
import { chatJson } from "./llm";
import type { Store } from "./store";

/**
 * A theory path for rap / trap beats in FL Studio. Units follow the ForBeats pipeline
 * (方向 → 旋律 → 音色 → 鼓 → 808 → Loop → 编排 → 混音), so each lesson lands in a real step.
 */
export const CURRICULUM: LessonOutline[] = [
  { id: "r1", unit: "一 · 节奏与律动", title: "BPM、拍号与网格", goal: "能为一首 beat 定速度并在 16 分网格上思考", pipelineStep: "设置工程", points: ["Boom bap 85–95 BPM、Trap 130–160 BPM 与「半速感」", "4/4 拍、小节、拍、16 分音符的位置编号", "FL Studio 的 Snap、Pattern 长度与 Tempo"] },
  { id: "r2", unit: "一 · 节奏与律动", title: "鼓组角色与基本型", goal: "写出 boom bap 和 trap 两种基本鼓型", pipelineStep: "写鼓", points: ["Kick / Snare / Clap / Hi-hat 各自的职责", "Boom bap：军鼓在 2、4 拍；Trap：半速下军鼓在第 3 拍", "留白：底鼓不要把每个空隙填满"] },
  { id: "r3", unit: "一 · 节奏与律动", title: "Hi-hat 的三连音与滚奏", goal: "让踩镲有呼吸和推进感", pipelineStep: "写鼓", points: ["1/8、1/16、1/32 与三连音（1/12、1/24）", "滚奏放在乐句结尾做推进", "Velocity 起伏与开镲的位置"] },
  { id: "r4", unit: "一 · 节奏与律动", title: "Groove：Swing 与人性化", goal: "把机械的鼓变成有律动的鼓", pipelineStep: "检查 Loop", points: ["Swing 百分比与偶数 16 分音符的后移", "Ghost note 与力度层次", "微调起音：军鼓稍晚、踩镲稍早的听感"] },
  { id: "p1", unit: "二 · 音高与调性", title: "音名、半音与八度", goal: "在 Piano Roll 上不看标签也能找到音", pipelineStep: "写主旋律", points: ["十二个半音与黑白键", "全音 / 半音、八度与 MIDI 音高", "音程的听感：小三度、纯五度、小六度"] },
  { id: "p2", unit: "二 · 音高与调性", title: "小调音阶：自然小调与和声小调", goal: "用 C 小调写一条 4 小节旋律", pipelineStep: "写主旋律", points: ["自然小调的全半音结构", "和声小调升高的第 7 级为什么带「紧张感」", "FL 的 Scale Highlighting 辅助"] },
  { id: "p3", unit: "二 · 音高与调性", title: "调式色彩：Phrygian、Dorian", goal: "知道暗黑、Lo-fi、异域感从哪里来", pipelineStep: "确定方向", points: ["Phrygian 的降二级（暗黑 trap 常见）", "Dorian 的大六度（Lo-fi、爵士味）", "同一组鼓换调式后的情绪变化"] },
  { id: "p4", unit: "二 · 音高与调性", title: "五声音阶与 Blues 音阶", goal: "写出不容易出错、好记的旋律", pipelineStep: "写主旋律", points: ["小调五声：去掉容易冲突的音", "Blue note（降五级）的点缀", "五声在说唱 Hook 里的用法"] },
  { id: "h1", unit: "三 · 和弦与和声", title: "三和弦与调内和弦", goal: "从小调音阶里搭出 7 个和弦", pipelineStep: "加铺底与点缀", points: ["大三、小三、减三和弦的构成", "小调里的 i、ii°、III、iv、v、VI、VII", "和弦功能：稳定、离开、回来"] },
  { id: "h2", unit: "三 · 和弦与和声", title: "说唱常用和弦进行", goal: "能写出 3 种常见 4 和弦循环", pipelineStep: "写主旋律", points: ["i–VI–III–VII 与 i–iv–v", "两和弦循环（i–VI）的「催眠感」", "进行的节奏：一小节一个还是半小节一个"] },
  { id: "h3", unit: "三 · 和弦与和声", title: "七和弦与延伸音", goal: "让铺底有 R&B / Lo-fi 的味道", pipelineStep: "加铺底与点缀", points: ["m7、maj7、dom7 的颜色", "add9、sus2 的空气感", "Voicing：密集与开放排列"] },
  { id: "h4", unit: "三 · 和弦与和声", title: "转位与声部进行", goal: "让和弦之间移动最少、Loop 更顺", pipelineStep: "检查 Loop", points: ["第一、第二转位", "共同音保留、就近移动", "低音线与和弦根音分离"] },
  { id: "m1", unit: "四 · 旋律与动机", title: "动机：重复与变化", goal: "用一个 2 小节动机撑起 8 小节", pipelineStep: "写主旋律", points: ["动机的节奏型比音高更重要", "重复、模进、呼应（问答句）", "第 4、8 小节的终止感"] },
  { id: "m2", unit: "四 · 旋律与动机", title: "节奏型旋律与留白", goal: "旋律给人声留出空间", pipelineStep: "写主旋律", points: ["切分与反拍起句", "Pluck / Bell 短音的密度控制", "人声频段与旋律音域错开"] },
  { id: "m3", unit: "四 · 旋律与动机", title: "副旋律与层次", goal: "主旋律、副旋律、铺底分工清楚", pipelineStep: "加铺底与点缀", points: ["对位：主旋律动时副旋律停", "八度叠加与音色区分", "结合 MusicHome 读谱笔记看真实编曲"] },
  { id: "m4", unit: "四 · 旋律与动机", title: "采样思路：切片、变调、对齐", goal: "把一段素材变成可用的 Loop", pipelineStep: "定音色", points: ["Slicex / Fruity Slicer 切片", "变调到目标调：半音数怎么算", "只用有授权或免版税的素材"] },
  { id: "b1", unit: "五 · 808 与低频", title: "808 跟着根音走", goal: "写出和和弦匹配的 808 线", pipelineStep: "写 808", points: ["808 的基频与调音（Root note）", "跟和弦根音还是跟底鼓", "音长：长音铺底 vs 短音打点"] },
  { id: "b2", unit: "五 · 808 与低频", title: "Slide、Glide 与八度跳", goal: "做出 trap 典型的 808 滑音", pipelineStep: "写 808", points: ["FL 的 Slide 音符与 Portamento", "八度跳与五度跳", "滑音放在哪一拍最有推进"] },
  { id: "b3", unit: "五 · 808 与低频", title: "Kick 与 808 的关系", goal: "低频不打架", pipelineStep: "混音", points: ["谁主导：Kick 和 808 同时出现的取舍", "Sidechain 的乐理侧理解：时间上的让位", "低频单声道与音高的冲突"] },
  { id: "a1", unit: "六 · 编排与段落", title: "段落结构与能量曲线", goal: "把 8 小节 Loop 展开成完整编排", pipelineStep: "展开编排", points: ["Intro 4–8、Hook 8、Verse 16 的常见长度", "能量曲线：哪一段最满，哪一段最空", "Hook 和 Verse 的密度差"] },
  { id: "a2", unit: "六 · 编排与段落", title: "段落变化技巧", goal: "每 8 小节有一个新东西", pipelineStep: "做段落变化", points: ["减鼓、Drum fill、Riser、反向", "滤波扫频与静音一拍", "变化的预告：提前一小节"] },
  { id: "a3", unit: "六 · 编排与段落", title: "为人声留空间", goal: "让 beat 适合说唱", pipelineStep: "做段落变化", points: ["人声频段（约 200 Hz–4 kHz）与旋律让位", "Verse 里减少旋律音、Hook 里加回", "Flow 与鼓的咬合"] },
  { id: "x1", unit: "七 · 收尾", title: "调性检查与转调", goal: "知道什么时候、怎么转调", pipelineStep: "检查 Loop", points: ["用相对大小调切换情绪", "Hook 升半音 / 全音", "检查所有音色是否在调内"] },
  { id: "x2", unit: "七 · 收尾", title: "整首实践与复盘", goal: "按 ForBeats Pipeline 完成一首 beat 并写复盘", pipelineStep: "导出检查", points: ["把前 23 课串起来做一首", "用 beat-project 模板记录", "列出下一轮要补的乐理点"] },
];

export const MUSIC_RESOURCES = [
  { label: "Ableton Learning Music", url: "https://learningmusic.ableton.com/", note: "免费交互式入门：节奏、音阶、和弦、旋律，浏览器里直接点" },
  { label: "musictheory.net", url: "https://www.musictheory.net/lessons", note: "免费乐理课与练耳练习，适合查概念" },
  { label: "Hooktheory TheoryTab", url: "https://www.hooktheory.com/theorytab", note: "看流行和说唱歌曲的和弦与旋律分析" },
  { label: "ForBeats（beat 制作流程）", url: "https://github.com/Haohaha-11/ForBeats", note: "12 步制作流程与项目记录模板" },
];

export interface MusicData {
  currentId: string;
  done: Array<{ id: string; date: string; note: string }>;
  stepsDone: Record<string, number[]>;
  content: Record<string, LessonContent>;
}

export function readMusic(store: Store): MusicData {
  const raw = store.read<Partial<MusicData>>("music", () => ({}));
  return {
    currentId: raw.currentId && CURRICULUM.some((l) => l.id === raw.currentId) ? raw.currentId : CURRICULUM[0].id,
    done: raw.done ?? [],
    stepsDone: raw.stepsDone ?? {},
    content: raw.content ?? {},
  };
}

const LESSON_SYSTEM = `你是说唱 beat 制作老师，学生在用 FL Studio 做 trap / boom bap，已经有一套 12 步制作流程，也在读钢琴谱学编曲。
给一节乐理课写内容，要求：
- intro：2–3 句，这节课解决制作里的什么问题。
- concepts：3–4 个概念，每个 body 用 2–4 句讲清楚，example 给具体音名、和弦或网格位置（例如「C 小调：C D E♭ F G A♭ B♭」「第 1 小节第 3 拍」）。不要泛泛而谈。
- exercise：一个 20–30 分钟、在 FL Studio Piano Roll / Channel Rack 里能直接做的练习，steps 4–7 步，每步写清楚操作和要达到的效果。
- listening：一个听辨或读谱任务（可以说「找一首你喜欢的 trap，数它的 hi-hat 滚奏出现在第几拍」这类），不要虚构具体歌曲的乐理分析。
- drill：3 道快问快答，检查是否掌握。
所有音名、和弦构成和数字必须正确。写音高时按 FL Studio 的标法：Piano Roll 把 MIDI 60 显示为 C5（不是 C4），需要时写成「C5（MIDI 60）」。只输出 JSON：{"intro":"…","concepts":[{"title":"…","body":"…","example":"…"}],"exercise":{"title":"…","steps":["…"]},"listening":"…","drill":[{"q":"…","a":"…"}]}`;

export async function ensureLesson(store: Store, model: string, lessonId: string, log: (m: string) => void, force = false): Promise<LessonContent | null> {
  const data = readMusic(store);
  if (!force && data.content[lessonId]) return data.content[lessonId];
  const outline = CURRICULUM.find((l) => l.id === lessonId);
  if (!outline) return null;
  const index = CURRICULUM.indexOf(outline);
  const res = (await chatJson({
    model,
    system: LESSON_SYSTEM,
    user: JSON.stringify({
      lesson: outline,
      position: `第 ${index + 1}/${CURRICULUM.length} 课`,
      learnedBefore: CURRICULUM.slice(0, index).map((l) => l.title),
      studentNotes: data.done.slice(-3).map((d) => d.note).filter(Boolean),
    }),
    maxTokens: 3500,
    temperature: 0.4,
    timeoutMs: 180_000,
  })) as Omit<LessonContent, "generatedAt" | "model">;
  const content: LessonContent = {
    intro: res.intro ?? "",
    concepts: (res.concepts ?? []).map((c) => ({ title: c.title, body: c.body, example: c.example ?? "" })),
    exercise: res.exercise ?? { title: "", steps: [] },
    listening: res.listening ?? "",
    drill: res.drill ?? [],
    generatedAt: new Date().toISOString(),
    model,
  };
  store.update("music", () => readMusic(store), (prev) => ({ ...readMusic(store), ...prev, content: { ...prev.content, [lessonId]: content } }));
  log(`乐理第 ${index + 1} 课已备好：${outline.title}`);
  return content;
}
