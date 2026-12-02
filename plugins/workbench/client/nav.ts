import type { PluginOpenScreenInput } from "@getpaseo/plugin/client";

/** In-app pages of the workbench screen; they travel as the screen's `view` param. */
export type View = "home" | "brief" | "ielts" | "music" | "settings" | "blog" | "blog-edit" | "people" | "knowledge" | "works" | "reading";

export const VIEW_TITLES: Record<View, string> = {
  home: "我的工作台",
  brief: "AI 早报",
  ielts: "雅思",
  music: "乐理",
  settings: "工作台设置",
  blog: "博客",
  "blog-edit": "写博客",
  people: "蒸馏 · 人",
  knowledge: "知识库",
  works: "作品与发布计划",
  reading: "每日输入",
};

let opener: ((input: PluginOpenScreenInput) => void) | null = null;

/** Called once from the client entry with Paseo's own screen opener. */
export function setOpener(fn: (input: PluginOpenScreenInput) => void) {
  opener = fn;
}

export function go(view: View, extra: Record<string, string> = {}) {
  opener?.({ screenId: "home", params: view === "home" ? {} : { view, ...extra } });
}

export function viewOf(params: Record<string, string> | undefined): View {
  const v = params?.view;
  return v === "brief" || v === "ielts" || v === "music" || v === "settings" || v === "blog" || v === "blog-edit" || v === "people" || v === "knowledge" || v === "works" || v === "reading" ? v : "home";
}
