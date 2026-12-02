import { defineAgentTool, type AgentToolDefinition } from "@getpaseo/plugin/server";
import { z } from "zod";
import { briefSchema, ieltsProfileSchema, ieltsTaskSchema, lessonContentSchema, tierSchema, wordSchema } from "../../shared/input";
import type { InputService } from "./service";

const json = (value: unknown) => ({ text: JSON.stringify(value, null, 2), structuredContent: value });

/** Tools for the daily Paseo session that tends the input module. */
export function inputTools(service: () => InputService): AgentToolDefinition[] {
  return [
    defineAgentTool({
      name: "hao_input_status",
      title: "输入模块：今日状态",
      description: "读 我的输入模块（AI 早报、雅思、乐理）今天的整体状态：早报标题、入选数、点赞点踩、出错信源、雅思任务完成情况、乐理进度、最近运行记录。每次会话先调用它。",
      input: z.object({}),
      execute: () => json(service().statusForAgent()),
    }),
    defineAgentTool({
      name: "hao_input_get",
      title: "输入模块：读取详细数据",
      description: "读取某一块的完整数据用于修改。section: brief（某天早报，默认今天）、items（AI 条目，含分数和中文卡片）、prefs（选题口味：读者画像、关注方向、门槛、额外信源）、sources（信源状态）、ielts（雅思档案、今日计划、到期单词、日志）、music（课程表、当前课内容）。",
      input: z.object({
        section: z.enum(["brief", "items", "prefs", "sources", "ielts", "music"]),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD，北京时间；brief 和 items 可用"),
      }),
      execute: (input) => json(service().getSection(input.section, input.date)),
    }),
    defineAgentTool({
      name: "hao_input_run",
      title: "输入模块：立即运行",
      description: "立即运行一步流水线并等待完成：collect（拉取信源并打分写卡片）、brief（拉取后重写今天的早报）、ielts（重新生成今天的雅思计划）、music（准备当前乐理课）、all（全部）。会调用百炼模型，collect/brief 大约 1–3 分钟。",
      input: z.object({ task: z.enum(["collect", "brief", "ielts", "music", "projects", "zhihu", "weread", "all"]) }),
      execute: async (input) => json(await service().run(input.task)),
    }),
    defineAgentTool({
      name: "hao_input_update_brief",
      title: "输入模块：改写早报",
      description: "写回优化后的早报（会标记为 AI 会话编辑）。可只传要改的字段：headline、overview、mustRead、sections（整体替换，每条含 title、summary、why、links[{label,url}]、sources）。链接只能用 hao_input_get 里出现过的 url。",
      input: z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        brief: briefSchema.pick({ headline: true, overview: true, mustRead: true, sections: true }).partial(),
      }),
      execute: (input) => json(service().updateBrief(input.date, input.brief)),
    }),
    defineAgentTool({
      name: "hao_input_set_prefs",
      title: "输入模块：调整选题口味",
      description: "调整 AI 热点的选题：reader（读者画像，一段话）、interests（关注方向列表）、thresholds（各级入选门槛 0–100：T1 官方一手、T1_5 精选源、T2 媒体与个人、R 论文）、addSources（新增 RSS 信源）、enableSourceIds / disableSourceIds（开关信源）。改完下次 collect 生效。",
      input: z.object({
        reader: z.string().optional(),
        interests: z.array(z.string()).optional(),
        thresholds: z.object({ T1: z.number(), T1_5: z.number(), T2: z.number(), R: z.number() }).partial().optional(),
        addSources: z
          .array(
            z.object({
              id: z.string().regex(/^[a-z0-9-]+$/),
              name: z.string(),
              tier: tierSchema,
              kind: z.literal("rss"),
              url: z.string().url(),
              prefilter: z.boolean().optional(),
              minScore: z.number().optional(),
            })
          )
          .optional(),
        enableSourceIds: z.array(z.string()).optional(),
        disableSourceIds: z.array(z.string()).optional(),
      }),
      execute: (input) => json(service().setPrefs(input)),
    }),
    defineAgentTool({
      name: "hao_input_update_ielts",
      title: "输入模块：更新雅思",
      description: "更新雅思：profile（目标分、考试日期 YYYY-MM-DD、当前水平、每天分钟数、薄弱项）、plan（改今天计划的 summary、tasks 整体替换、writing、speaking）、addWords（补充生词，进入间隔复习）、journal（记一条进度或反馈）。",
      input: z.object({
        profile: ieltsProfileSchema.partial().optional(),
        plan: z
          .object({
            summary: z.string().optional(),
            tasks: z.array(ieltsTaskSchema).optional(),
            writing: z.object({ task: z.string(), prompt: z.string(), tips: z.array(z.string()) }).optional(),
            speaking: z.object({ part: z.string(), cue: z.string(), points: z.array(z.string()), followUps: z.array(z.string()) }).optional(),
          })
          .optional(),
        addWords: z.array(wordSchema).optional(),
        journal: z.string().optional(),
      }),
      execute: (input) => json(service().updateIelts(input)),
    }),
    defineAgentTool({
      name: "hao_input_update_music",
      title: "输入模块：更新乐理",
      description: "更新乐理：currentId（切换当前课，如 p2、h3）、lessonId + content（用改写后的课程内容替换，字段同 hao_input_get music 的 current）、regenerate（让模型重写这一课）、note（记一条学习笔记）。",
      input: z.object({
        currentId: z.string().optional(),
        lessonId: z.string().optional(),
        content: lessonContentSchema.omit({ generatedAt: true, model: true }).optional(),
        regenerate: z.boolean().optional(),
        note: z.string().optional(),
      }),
      execute: async (input) => json(await service().updateMusic(input)),
    }),
  ];
}

export const SESSION_PROMPT = `你在 我的「输入模块」数据目录里工作。可以用 hao_input_* 工具读写他的 AI 早报、雅思计划和乐理课程。
每次会话：先 hao_input_status；按他的要求优化早报、调整选题口味、改雅思计划或乐理课；改完简要告诉他改了什么。
不要直接编辑 data/ 下的 JSON；不编造链接、数字和歌曲分析；用中文回复。`;
