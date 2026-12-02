import { useRpc } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { inputRunRpc, inputStateRpc } from "../../shared/input";
import { BLOCKS } from "../palette";
import { Panel, Pill, type Theme } from "../home/ui";
import { AiTab } from "./AiTab";
import { IeltsTab } from "./IeltsTab";
import { MusicTab } from "./MusicTab";

export type InputTab = "ai" | "ielts" | "music";
type Tab = InputTab;

export const INPUT_QUERY = ["haoceanlab", "input"] as const;

export function useInputState(briefDate?: string) {
  const read = useRpc(inputStateRpc);
  return useQuery({
    queryKey: [...INPUT_QUERY, briefDate ?? "latest"],
    queryFn: () => read({ briefDate }),
    // Poll quickly while a run is in progress, slowly otherwise.
    refetchInterval: (q) => (q.state.data?.running ? 4000 : 5 * 60_000),
  });
}

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${m} 分钟前` : `${Math.round(m / 60)} 小时前`;
}

export function InputView({ theme, compact, tab, onTab, onCollapse }: { theme: Theme; compact: boolean; tab: Tab; onTab: (t: Tab) => void; onCollapse: () => void }) {
  const [briefDate, setBriefDate] = useState<string | undefined>(undefined);
  const query = useInputState(briefDate);
  const queryClient = useQueryClient();
  const run = useRpc(inputRunRpc);
  const toast = useToast();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: INPUT_QUERY });
  const start = useMutation({
    mutationFn: run,
    onSuccess(r) {
      toast.show(r.message, { variant: r.ok ? "success" : "error" });
      refresh();
    },
  });
  const state = query.data;
  const tabs: Array<[Tab, string, string]> = [
    ["ai", "AI 热点", "Newspaper"],
    ["ielts", "雅思", "Languages"],
    ["music", "乐理", "Music"],
  ];
  const runTask = tab === "ai" ? "brief" : tab === "ielts" ? "ielts" : "music";
  const runLabel = tab === "ai" ? "拉取并重写今天早报" : tab === "ielts" ? "重新生成今天计划" : "准备当前课";

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {tabs.map(([value, label, icon]) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === value }}
            onPress={() => onTab(value)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: tab === value ? theme.colors.foreground : theme.colors.surface2 }}
          >
            <Icon name={icon} size={15} color={tab === value ? theme.colors.surface0 : theme.colors.foregroundMuted} />
            <Text style={{ color: tab === value ? theme.colors.surface0 : theme.colors.foregroundMuted, fontSize: 13, fontWeight: "600" }}>{label}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pill icon="ChevronUp" label="收起" onPress={onCollapse} color={theme.colors.foreground} bg={theme.colors.surface2} />
        <Pill
          icon="RefreshCw"
          label={state?.running ? `运行中：${state.running}` : start.isPending ? "启动中" : runLabel}
          disabled={Boolean(state?.running) || start.isPending}
          onPress={() => start.mutate({ task: runTask })}
          color={BLOCKS.lemon.ink}
          bg={BLOCKS.lemon.bg}
        />
      </View>

      {query.isLoading ? <Text style={{ color: theme.colors.foregroundMuted }}>读取输入模块…</Text> : null}
      {query.error ? <Text style={{ color: theme.colors.statusDanger }}>{String(query.error)}</Text> : null}

      {state && !state.keyFound ? (
        <Panel theme={theme} style={{ borderColor: theme.colors.statusWarning }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 14 }}>没找到 dsh 的百炼密钥（~/.dsh/.credentials.yaml 里的 DASHSCOPE_API_KEY），自动更新暂停。</Text>
        </Panel>
      ) : null}
      {state?.lastError ? (
        <Text style={{ color: theme.colors.statusWarning, fontSize: 12 }}>最近一次出错：{state.lastError}</Text>
      ) : null}

      {state ? (
        tab === "ai" ? (
          <AiTab state={state} theme={theme} compact={compact} onDate={setBriefDate} onChanged={refresh} />
        ) : tab === "ielts" ? (
          <IeltsTab state={state} theme={theme} compact={compact} onChanged={refresh} />
        ) : (
          <MusicTab state={state} theme={theme} onChanged={refresh} />
        )
      ) : null}

      {state ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
          数据在 {state.folder} · {state.autoUpdate ? "自动更新开" : "自动更新关"}
          {state.log[0] ? ` · 上次运行 ${ago(state.log[0].at)}（${state.log[0].task}${state.log[0].ok ? "" : "，失败"}）` : ""}
        </Text>
      ) : null}
    </View>
  );
}
