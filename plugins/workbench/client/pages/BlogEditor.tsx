import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from "react-native";
import { blogActionRpc, type BlogItem } from "../../shared/contracts";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { BLOG_QUERY, useBlogList } from "../home/Blog";
import { HtmlView } from "../home/HtmlView";
import { Panel, type Theme } from "../home/ui";
import { PageFrame } from "./Frame";

type Fields = { title: string; summary: string; tags: string; date: string; slug: string; body: string };
type Status = { kind: "loading" | "new" | "saved" | "dirty" | "saving" | "local" | "error"; text: string };

function slugify(v: string) {
  return v.trim().toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}

function hm(d = new Date()) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function fieldsOf(item: BlogItem): Fields {
  return { title: item.title, summary: item.summary, tags: item.tags.join(", "), date: item.date, slug: item.slug, body: item.body };
}

/** Markdown shortcuts: [label, icon, text before, text after, placeholder when nothing is selected]. */
const TOOLS: Array<[string, string, string, string, string]> = [
  ["小标题", "Heading2", "\n## ", "\n", "小标题"],
  ["加粗", "Bold", "**", "**", "加粗"],
  ["斜体", "Italic", "*", "*", "斜体"],
  ["链接", "Link", "[", "](https://)", "链接文字"],
  ["图片", "Image", "![", "](https://)", "图片说明"],
  ["引用", "Quote", "\n> ", "\n", "引用"],
  ["列表", "List", "\n- ", "\n", "要点"],
  ["代码", "Code", "\n```\n", "\n```\n", "code"],
  ["公式", "Sigma", "$$ ", " $$", "E = mc^2"],
];

export function BlogEditor({ theme, compact, initialId }: { theme: Theme; compact: boolean; initialId: string }) {
  const action = useRpc(blogActionRpc);
  const actionRef = useRef(action);
  actionRef.current = action;
  const queryClient = useQueryClient();

  const [f, setF] = useState<Fields>({ title: "", summary: "", tags: "", date: "", slug: "", body: "" });
  const [status, setStatus] = useState<Status>({ kind: "loading", text: "读取中…" });
  const [html, setHtml] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [confirm, setConfirm] = useState(false);
  const [published, setPublished] = useState<{ url: string; message: string } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");

  const latest = useRef(f);
  latest.current = f;
  const idRef = useRef("");
  const sourceRef = useRef("");
  const dirty = useRef(false);
  const saving = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sel = useRef({ start: 0, end: 0 });

  useEffect(() => {
    void actionRef.current({ action: "get", id: initialId }).then(
      (r) => {
        if (!r.ok || !r.item) return setStatus({ kind: "error", text: r.message || "读不到这篇文章" });
        setF(fieldsOf(r.item));
        idRef.current = r.item.id;
        sourceRef.current = r.item.sourceFile;
        setStatus(r.item.id ? { kind: "saved", text: "已保存" } : { kind: "new", text: r.item.sourceFile ? "正在修改已发布的文章" : "新文章" });
      },
      (err) => setStatus({ kind: "error", text: String(err) })
    );
  }, [initialId]);

  const save = useCallback(async (): Promise<boolean> => {
    if (saving.current) {
      again.current = true;
      return saving.current;
    }
    const run = (async () => {
      dirty.current = false;
      setStatus({ kind: "saving", text: "保存中…" });
      const v = latest.current;
      try {
        const r = await actionRef.current({
          action: "save",
          id: idRef.current || undefined,
          sourceFile: sourceRef.current,
          title: v.title,
          summary: v.summary,
          date: v.date,
          slug: v.slug,
          body: v.body,
          tags: v.tags.split(/[,，\s]+/).filter(Boolean),
        });
        if (r.ok && r.item) {
          idRef.current = r.item.id;
          setStatus({ kind: "saved", text: `已保存 ${hm()}` });
          void queryClient.invalidateQueries({ queryKey: BLOG_QUERY });
          return true;
        }
        dirty.current = true;
        setStatus({ kind: r.localOnly ? "local" : "error", text: r.message || "保存失败" });
        return false;
      } catch (err) {
        dirty.current = true;
        setStatus({ kind: "error", text: String(err) });
        return false;
      }
    })();
    saving.current = run;
    const ok = await run;
    saving.current = null;
    if (again.current) {
      again.current = false;
      return save();
    }
    return ok;
  }, [queryClient]);

  const saveRef = useRef(save);
  saveRef.current = save;
  // Leaving the page saves whatever is still unsaved.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (dirty.current) void saveRef.current();
    },
    []
  );

  const edit = (k: keyof Fields) => (v: string) => {
    setF((prev) => ({ ...prev, [k]: v }));
    dirty.current = true;
    setStatus({ kind: "dirty", text: "未保存" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), 2000);
  };

  // Live preview, rendered by the workbench the same way the site's Markdown is.
  useEffect(() => {
    if (status.kind === "loading") return;
    const t = setTimeout(() => {
      void actionRef.current({ action: "preview", body: f.body }).then((r) => r.ok && setHtml(r.html ?? ""), () => undefined);
    }, 600);
    return () => clearTimeout(t);
  }, [f.body, status.kind]);

  const insert = (before: string, after: string, placeholder: string) => {
    const { start, end } = sel.current;
    const b = latest.current.body;
    const s = Math.min(start, b.length);
    const e = Math.min(Math.max(end, s), b.length);
    edit("body")(b.slice(0, s) + before + (b.slice(s, e) || placeholder) + after + b.slice(e));
  };

  const slug = slugify(f.slug || f.title);
  const [y, mo, d] = (f.date || "").split("-");
  const list = useBlogList();
  const site = list.data?.ok ? list.data.siteUrl : "";
  const url = site && slug && y ? `${site}/blog/${y}/${mo}/${d}/${slug}/` : "";
  const words = f.body.replace(/\s+/g, "").length;

  async function doPublish() {
    setPublishing(true);
    setPublishError("");
    if (timer.current) clearTimeout(timer.current);
    const ok = dirty.current || !idRef.current ? await save() : true;
    if (!ok) {
      setPublishing(false);
      return setPublishError("没保存上，先别发布：" + status.text);
    }
    const r = await actionRef.current({ action: "publish", id: idRef.current }).catch((err) => ({ ok: false, message: String(err), url: "" }));
    setPublishing(false);
    if (!r.ok) return setPublishError(r.message || "发布失败");
    setConfirm(false);
    setPublished({ url: r.url ?? url, message: r.message });
    void queryClient.invalidateQueries({ queryKey: BLOG_QUERY });
  }

  const statusColor =
    status.kind === "saved" ? theme.colors.statusSuccess : status.kind === "error" ? theme.colors.statusDanger : status.kind === "local" ? theme.colors.statusWarning : theme.colors.foregroundMuted;

  const input = (k: keyof Fields, placeholder: string, extra: object = {}) => (
    <TextInput
      value={f[k]}
      onChangeText={edit(k)}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      style={[{ color: theme.colors.foreground, fontSize: 13.5, backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 9 }, extra]}
    />
  );

  const editor = (
    <View style={{ flex: 1, gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {TOOLS.map(([label, icon, before, after, ph]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => insert(before, after, ph)}
            style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: theme.colors.surface2 }}
          >
            <Icon name={icon} size={13} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: 11.5 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={f.body}
        onChangeText={edit("body")}
        onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => (sel.current = e.nativeEvent.selection)}
        multiline
        placeholder={"开始写正文（Markdown）。\n\n## 小标题\n\n一段话……"}
        placeholderTextColor={theme.colors.foregroundMuted}
        accessibilityLabel="正文"
        style={{
          height: compact ? 420 : 640,
          color: theme.colors.foreground,
          fontSize: 15,
          lineHeight: 26,
          backgroundColor: theme.colors.surface1,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: 18,
          textAlignVertical: "top",
        }}
      />
    </View>
  );

  const preview = (
    <Panel theme={theme} style={{ flex: 1, padding: 0, height: compact ? 460 : 680, overflow: "hidden" }}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        {f.title ? <Text style={{ color: theme.colors.foreground, fontSize: 26, fontWeight: "700", marginBottom: 6 }}>{f.title}</Text> : null}
        {f.summary ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 15, marginBottom: 12 }}>{f.summary}</Text> : null}
        <HtmlView html={html} fallback={f.body} />
        {!f.body ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>这里是预览，和个人主页上的排版一致。</Text> : null}
      </ScrollView>
    </Panel>
  );

  return (
    <PageFrame
      theme={theme}
      en="Writing"
      quote="文章本天成，妙手偶得之"
      marker={BLOCKS.lemon.bg}
      backTo="blog"
      backLabel="博客"
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={{ color: statusColor, fontSize: 12 }}>{status.text}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={status.kind === "loading" || status.kind === "saving"}
            onPress={() => void save()}
            style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: "center", backgroundColor: theme.colors.surface2 }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>保存草稿</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={status.kind === "loading" || !f.title.trim() || !f.body.trim()}
            onPress={() => {
              setPublishError("");
              setConfirm(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, height: 34, borderRadius: 17, backgroundColor: BLOCKS.onyx.bg, opacity: !f.title.trim() || !f.body.trim() ? 0.4 : 1 }}
          >
            <Icon name="Send" size={13} color={BLOCKS.onyx.ink} />
            <Text style={{ color: BLOCKS.onyx.ink, fontSize: 12.5, fontWeight: "700" }}>{sourceRef.current ? "更新文章" : "发布"}</Text>
          </Pressable>
        </View>
      }
    >
      {status.kind === "error" && !idRef.current && !f.body ? <Text style={{ color: theme.colors.statusDanger }}>{status.text}</Text> : null}

      <Panel theme={theme} style={{ gap: 12 }}>
        <TextInput
          value={f.title}
          onChangeText={edit("title")}
          placeholder="标题"
          placeholderTextColor={theme.colors.foregroundMuted}
          accessibilityLabel="标题"
          style={{ color: theme.colors.foreground, fontSize: 26, fontWeight: "700", paddingVertical: 4 }}
        />
        {input("summary", "一句话摘要（列表页和分享时显示）")}
        <View style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
          <View style={{ width: compact ? undefined : 150 }}>{input("date", "YYYY-MM-DD")}</View>
          <View style={{ flex: 1 }}>{input("tags", "标签，用逗号分开：research, world-model")}</View>
          <View style={{ flex: 1 }}>{input("slug", slugify(f.title) ? `链接名：${slugify(f.title)}` : "链接名（英文更好看，例如 memory-notes）")}</View>
        </View>
        <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
          {words} 字{url ? ` · 发布后地址 ${url}` : ""}
          {sourceRef.current ? ` · 修改 ${sourceRef.current}` : ""}
        </Text>
      </Panel>

      {compact ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["write", "preview"] as const).map((t) => (
              <Pressable key={t} onPress={() => setTab(t)} style={{ paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: "center", backgroundColor: tab === t ? theme.colors.foreground : theme.colors.surface2 }}>
                <Text style={{ color: tab === t ? theme.colors.surface1 : theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "600" }}>{t === "write" ? "写作" : "预览"}</Text>
              </Pressable>
            ))}
          </View>
          {tab === "write" ? editor : preview}
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start" }}>
          {editor}
          {preview}
        </View>
      )}

      {confirm ? (
        <Modal title={sourceRef.current ? "更新这篇文章" : "发布到个人主页"} open onOpenChange={(v) => !v && !publishing && setConfirm(false)}>
          <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700" }}>{f.title}</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 }}>
              会写进个人主页仓库的 _posts，推送到 GitHub 后 1–2 分钟上线，所有人都能看到。{"\n"}地址：{url}
            </Text>
            {publishError ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12.5 }}>{publishError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
              <Pressable disabled={publishing} onPress={() => setConfirm(false)} style={{ paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: theme.colors.surface2 }}>
                <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>再改改</Text>
              </Pressable>
              <Pressable disabled={publishing} onPress={() => void doPublish()} style={{ paddingHorizontal: 18, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: BLOCKS.lemon.bg, opacity: publishing ? 0.6 : 1 }}>
                <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>{publishing ? "发布中…" : "确认发布"}</Text>
              </Pressable>
            </View>
          </Modal.Content>
        </Modal>
      ) : null}

      {published ? (
        <Modal title="已发布" open onOpenChange={(v) => !v && go("blog")}>
          <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 14, lineHeight: 21 }}>{published.message}</Text>
            <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
              <Pressable onPress={() => go("blog")} style={{ paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: theme.colors.surface2 }}>
                <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>回到博客列表</Text>
              </Pressable>
              <Pressable onPress={() => void openExternalUrl(published.url)} style={{ paddingHorizontal: 18, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: BLOCKS.lemon.bg }}>
                <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>打开文章 ↗</Text>
              </Pressable>
            </View>
          </Modal.Content>
        </Modal>
      ) : null}
    </PageFrame>
  );
}
