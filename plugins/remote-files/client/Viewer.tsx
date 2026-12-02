import { type PluginWorkspacePanelProps, useRpc, useTabState, useWorkspace } from "@getpaseo/plugin/client";
import { FlatList, Loading, Markdown, ScrollView, TextInput, copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image, Pressable, Text, View, type FlatList as NativeFlatList } from "react-native";
import { z } from "zod";
import { listRpc, readRpc, type Entry, type ReadResult } from "../shared/contracts";
import { basename, formatSize, formatTarget, formatTime, isAbsoluteLike, isMarkdown, parsePathTarget, remoteEditorUrl, type PathTarget } from "./paths";
import { HostPicker } from "./HostPicker";
import {
  goBack,
  goForward,
  navigate,
  revealInExplorer,
  setResolvedPath,
  setWrap,
  useHostInfo,
  useViewer,
  useWrap,
} from "./runtime";
import { MONO, Notice, ToolButton, withAlpha } from "./ui-bits";
import { clientPlatform, openAppLink } from "./web";

const savedTarget = z.object({ path: z.string(), line: z.number().optional(), host: z.string().optional() }).nullable();

const strip = (t: PathTarget): PathTarget => ({ path: t.path, ...(t.line ? { line: t.line } : {}), ...(t.host ? { host: t.host } : {}) });

export function ViewerPanel({ theme, layout, workspaceId, tab }: PluginWorkspacePanelProps) {
  const directory = useWorkspace(workspaceId, (w) => w.directory) ?? "";
  const viewer = useViewer(workspaceId);
  const [saved, setSaved] = useTabState(tab, savedTarget, null);
  const hostInfo = useHostInfo();
  const toast = useToast();
  const queryClient = useQueryClient();
  const read = useRpc(readRpc);

  // A reopened tab shows what it showed before the app restarted.
  useEffect(() => {
    if (!viewer.target && saved) navigate(workspaceId, saved, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (viewer.target) setSaved(strip(viewer.target));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer.target]);

  const target: PathTarget | null = viewer.target ?? saved ?? (directory ? { path: directory } : null);
  const host = target?.host ?? "";
  const [picking, setPicking] = useState(false);
  const [fullImage, setFullImage] = useState(false);
  useEffect(() => {
    setFullImage(false);
  }, [host, target?.path]);
  const query = useQuery({
    queryKey: ["remote-files", "read", host, target?.path ?? "", directory, fullImage],
    queryFn: () =>
      read({
        host: host || undefined,
        path: target!.path,
        cwd: host ? undefined : directory || undefined,
        full: fullImage || undefined,
      }),
    enabled: !!target,
    staleTime: 60_000,
    retry: false,
  });
  const data = query.data;
  const resolvedPath = data?.path ?? target?.path ?? "";
  useEffect(() => {
    if (data?.path) setResolvedPath(workspaceId, formatTarget({ host, path: data.path }, false));
  }, [workspaceId, host, data?.path]);

  const [draft, setDraft] = useState("");
  useEffect(() => {
    setDraft(resolvedPath ? formatTarget({ host, path: resolvedPath, line: target?.line }) : "");
  }, [host, resolvedPath, target?.line]);

  const submit = () => {
    const next = parsePathTarget(draft);
    if (next) navigate(workspaceId, next);
  };
  const reload = () => void queryClient.invalidateQueries({ queryKey: ["remote-files"] });
  const up = () => {
    if (data?.parent) navigate(workspaceId, { host: host || undefined, path: data.parent });
  };
  const copyPath = () =>
    copyText(resolvedPath).then(
      () => toast.show("已复制路径"),
      () => toast.error("复制失败"),
    );
  const alias = host || (hostInfo?.settings.sshAlias.trim() ?? "");
  const openEditor = () => {
    if (!alias && hostInfo && clientPlatform() !== hostInfo.platform) {
      toast.show("先在 设置 → 插件 → 远程文件 里填这台主机的 SSH 别名");
      return;
    }
    const url = remoteEditorUrl({ editor: hostInfo?.settings.editor ?? "vscode", sshAlias: alias, path: resolvedPath, line: target?.line });
    if (!openAppLink(url)) void copyText(url).then(() => toast.show("这个客户端打不开编辑器链接，已复制"));
  };

  const c = theme.colors;
  const compact = layout.compact;
  return (
    <View style={{ flex: 1, backgroundColor: c.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          paddingHorizontal: 8,
          paddingVertical: 6,
          borderBottomWidth: 1,
          borderBottomColor: c.border,
          backgroundColor: c.surface1,
        }}
      >
        <ToolButton theme={theme} icon="ArrowLeft" label="后退" onPress={() => goBack(workspaceId)} disabled={!viewer.back.length} />
        <ToolButton theme={theme} icon="ArrowRight" label="前进" onPress={() => goForward(workspaceId)} disabled={!viewer.forward.length} />
        <ToolButton theme={theme} icon="ArrowUp" label="上一级" onPress={up} disabled={!data?.parent} />
        <ToolButton
          theme={theme}
          icon={host ? "Server" : "Monitor"}
          label={host ? host : "本机"}
          showLabel
          active={picking}
          onPress={() => setPicking(!picking)}
        />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={submit}
          placeholder="输入路径，可带 :行号，回车打开"
          placeholderTextColor={c.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            flex: 1,
            minWidth: 80,
            color: c.foreground,
            fontFamily: MONO,
            fontSize: 12,
            paddingHorizontal: 8,
            paddingVertical: 5,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface0,
          }}
        />
        <ToolButton theme={theme} icon="RefreshCw" label="刷新" onPress={reload} />
        <ToolButton theme={theme} icon="Copy" label="复制路径" onPress={copyPath} disabled={!resolvedPath} />
        {!compact ? (
          <ToolButton
            theme={theme}
            icon="FolderTree"
            label="在侧栏文件树中显示"
            onPress={() => revealInExplorer(workspaceId, { host, root: data?.kind === "dir" ? resolvedPath : data?.parent ?? resolvedPath })}
            disabled={!resolvedPath}
          />
        ) : null}
        {!compact ? (
          <ToolButton theme={theme} icon="Code" label={hostInfo?.settings.editor === "cursor" ? "在 Cursor 打开" : "在 VS Code 打开"} onPress={openEditor} disabled={!resolvedPath} />
        ) : null}
      </View>
      {picking ? (
        <View style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: c.border, backgroundColor: c.surface1 }}>
          <HostPicker
            theme={theme}
            current={host}
            title="在另一台主机上打开同一路径（SSH 主机来自 Paseo 主机的 ssh_config）"
            onSelect={(alias) => {
              setPicking(false);
              // Carry the path as given: the host may have rewritten it (e.g. `/a/b` → `\\a\\b` on Windows).
              if (target) navigate(workspaceId, { path: isAbsoluteLike(target.path) ? target.path : resolvedPath || target.path, line: target.line, host: alias || undefined });
            }}
          />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {!target ? (
          <Notice theme={theme} title="在上面输入路径，或者点聊天里的路径、侧栏「远程文件」里的文件。" />
        ) : query.isLoading ? (
          <View style={{ flex: 1 }}>
            {host ? (
              <StatusLine
                theme={theme}
                left={basename(target.path) || target.path}
                right={`SSH · ${host} · ${fullImage ? "正在加载原图…" : "正在读取…"}`}
              />
            ) : null}
            <Loading />
          </View>
        ) : query.isError ? (
          <View style={{ alignItems: "flex-start" }}>
            <Notice theme={theme} tone="danger" title="读取失败" detail={String((query.error as Error)?.message ?? query.error)} />
            <View style={{ paddingHorizontal: 20 }}>
              <ToolButton theme={theme} icon="RefreshCw" label="重试" showLabel onPress={reload} />
            </View>
          </View>
        ) : data ? (
          <Body
            theme={theme}
            data={data}
            target={target}
            nonce={viewer.nonce}
            workspaceId={workspaceId}
            showHidden={hostInfo?.settings.showHidden ?? false}
            onLoadFull={() => setFullImage(true)}
            onRetry={reload}
          />
        ) : null}
      </View>
    </View>
  );
}

function Body(props: {
  theme: PluginTheme;
  data: ReadResult;
  target: PathTarget;
  nonce: number;
  workspaceId: string;
  showHidden: boolean;
  onLoadFull(): void;
  onRetry(): void;
}) {
  const { theme, data, target, nonce, workspaceId, showHidden, onLoadFull, onRetry } = props;
  const line = target.line;
  const host = target.host ?? "";
  const c = theme.colors;
  const meta = `${formatSize(data.size)} · ${formatTime(data.mtimeMs)}`;
  switch (data.kind) {
    case "dir":
      return <DirectoryView theme={theme} host={host} path={data.path} workspaceId={workspaceId} showHidden={showHidden} />;
    case "text":
      return <TextView theme={theme} data={data} line={line} nonce={nonce} meta={meta} />;
    case "image": {
      const right = data.preview
        ? `预览 ${formatSize(data.previewSize ?? 0)} / 原图 ${meta}`
        : meta;
      return (
        <View style={{ flex: 1 }}>
          <StatusLine theme={theme} left={basename(data.path)} right={right}>
            {data.preview ? (
              <ToolButton theme={theme} icon="Maximize2" label="加载原图" showLabel onPress={onLoadFull} />
            ) : null}
          </StatusLine>
          <Image source={{ uri: data.dataUri }} resizeMode="contain" style={{ flex: 1, margin: 12 }} />
        </View>
      );
    }
    case "missing":
      return (
        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
          <Notice theme={theme} tone="danger" title={`${host || "本机"} 上没有这个路径`} detail={data.path} />
          <View style={{ paddingHorizontal: 20 }}>
            <HostPicker
              theme={theme}
              current={host}
              title="可能在别的机器上？选一台主机打开同一路径："
              onSelect={(alias) => navigate(workspaceId, { path: isAbsoluteLike(target.path) ? target.path : data.path, line, host: alias || undefined })}
            />
          </View>
        </ScrollView>
      );
    case "binary":
      return <Notice theme={theme} title={data.message || "二进制文件，不预览"} detail={`${data.path}\n${meta}`} />;
    default:
      return (
        <View style={{ alignItems: "flex-start" }}>
          <Notice theme={theme} tone="danger" title={data.message || "读取失败"} detail={data.path} />
          {data.size ? <Text style={{ color: c.foregroundMuted, paddingHorizontal: 20, marginBottom: 8 }}>{meta}</Text> : null}
          <View style={{ paddingHorizontal: 20 }}>
            <ToolButton theme={theme} icon="RefreshCw" label="重试" showLabel onPress={onRetry} />
          </View>
        </View>
      );
  }
}

function StatusLine(props: { theme: PluginTheme; left: string; right: string; children?: ReactNode }) {
  const c = props.theme.colors;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
      }}
    >
      <Text numberOfLines={1} style={{ flex: 1, color: c.foreground, fontSize: 12, fontWeight: "600" }}>
        {props.left}
      </Text>
      {props.children}
      <Text style={{ color: c.foregroundMuted, fontSize: 11 }}>{props.right}</Text>
    </View>
  );
}

const LINE_HEIGHT = 19;

function TextView(props: { theme: PluginTheme; data: ReadResult; line?: number; nonce: number; meta: string }) {
  const { theme, data, line, nonce, meta } = props;
  const c = theme.colors;
  const wrap = useWrap();
  const markdown = isMarkdown(data.path);
  const [rendered, setRendered] = useState(markdown && !line);
  const lines = useMemo(() => data.text.split(/\r?\n/), [data.text]);
  const listRef = useRef<NativeFlatList<string>>(null);
  const gutter = String(lines.length).length * 8 + 16;
  const highlight = withAlpha(c.accent, 0.18);
  const index = line ? Math.min(Math.max(line - 1, 0), lines.length - 1) : -1;

  // Jump again when the same file is opened at another line.
  useEffect(() => {
    if (index < 0 || rendered) return;
    const t = setTimeout(() => {
      listRef.current?.scrollToIndex({ index, viewPosition: 0.3, animated: false });
    }, 30);
    return () => clearTimeout(t);
  }, [index, nonce, rendered, wrap]);

  const toggles = (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {markdown ? (
        <ToolButton theme={theme} icon={rendered ? "Code" : "BookOpen"} label={rendered ? "源码" : "渲染"} showLabel onPress={() => setRendered(!rendered)} />
      ) : null}
      {!rendered ? <ToolButton theme={theme} icon="WrapText" label={wrap ? "不换行" : "换行"} showLabel onPress={() => setWrap(!wrap)} active={wrap} /> : null}
    </View>
  );
  const status = (
    <StatusLine
      theme={theme}
      left={`${basename(data.path)}${line ? `  :${line}` : ""}`}
      right={`${lines.length} 行 · ${meta}${data.truncated ? " · 只显示前 2 MB" : ""}`}
    >
      {toggles}
    </StatusLine>
  );

  if (rendered) {
    return (
      <View style={{ flex: 1 }}>
        {status}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
          <Markdown>{data.text}</Markdown>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {status}
      <FlatList
        ref={listRef}
        data={lines}
        keyExtractor={(_, i) => String(i)}
        initialNumToRender={80}
        windowSize={15}
        initialScrollIndex={!wrap && index > 0 ? Math.max(index - 8, 0) : undefined}
        getItemLayout={wrap ? undefined : (_, i) => ({ length: LINE_HEIGHT, offset: LINE_HEIGHT * i, index: i })}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.3, animated: false }), 60);
        }}
        renderItem={({ item, index: i }) => (
          <View
            style={{
              flexDirection: "row",
              minHeight: LINE_HEIGHT,
              height: wrap ? undefined : LINE_HEIGHT,
              backgroundColor: i === index ? highlight : undefined,
            }}
          >
            <Text
              selectable={false}
              style={{
                width: gutter,
                paddingRight: 8,
                textAlign: "right",
                color: c.foregroundMuted,
                fontFamily: MONO,
                fontSize: 12,
                lineHeight: LINE_HEIGHT,
              }}
            >
              {i + 1}
            </Text>
            <Text
              selectable
              numberOfLines={wrap ? undefined : 1}
              style={{ flex: 1, color: c.foreground, fontFamily: MONO, fontSize: 12, lineHeight: LINE_HEIGHT, paddingRight: 12 }}
            >
              {item.length ? item : " "}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

function DirectoryView(props: { theme: PluginTheme; host: string; path: string; workspaceId: string; showHidden: boolean }) {
  const { theme, host, path, workspaceId } = props;
  const c = theme.colors;
  const [hidden, setHidden] = useState(props.showHidden);
  const list = useRpc(listRpc);
  const query = useQuery({
    queryKey: ["remote-files", "list", host, path, hidden],
    queryFn: () => list({ host: host || undefined, path, hidden }),
    staleTime: 60_000,
    retry: false,
  });
  if (query.isLoading) return <Loading />;
  if (query.isError) return <Notice theme={theme} tone="danger" title="列目录失败" detail={String((query.error as Error)?.message)} />;
  const data = query.data;
  if (!data) return null;
  if (!data.ok) return <Notice theme={theme} tone="danger" title={data.message} detail={data.path} />;
  const count = data.truncated ? `前 ${data.entries.length} / 共 ${data.total} 项` : `${data.total} 项`;
  return (
    <View style={{ flex: 1 }}>
      <StatusLine theme={theme} left={basename(data.path) || data.path} right={count}>
        <ToolButton theme={theme} icon={hidden ? "EyeOff" : "Eye"} label={hidden ? "隐藏点文件" : "显示点文件"} showLabel onPress={() => setHidden(!hidden)} active={hidden} />
      </StatusLine>
      <FlatList
        data={data.entries}
        keyExtractor={(e: Entry) => e.path}
        initialNumToRender={60}
        renderItem={({ item }: { item: Entry }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigate(workspaceId, { host: host || undefined, path: item.path })}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 5,
              backgroundColor: pressed ? c.surface2 : undefined,
            })}
          >
            <Text style={{ width: 18, color: item.kind === "dir" ? c.accent : c.foregroundMuted, fontSize: 13 }}>
              {item.kind === "dir" ? "▸" : "·"}
            </Text>
            <Text numberOfLines={1} style={{ flex: 1, color: c.foreground, fontSize: 13 }}>
              {item.name}
              {item.kind === "dir" ? "/" : ""}
              {item.link ? "  ↪" : ""}
            </Text>
            <Text style={{ color: c.foregroundMuted, fontSize: 11, width: 72, textAlign: "right" }}>
              {item.kind === "dir" ? "" : formatSize(item.size)}
            </Text>
            <Text style={{ color: c.foregroundMuted, fontSize: 11, width: 116, textAlign: "right" }}>{formatTime(item.mtimeMs)}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
