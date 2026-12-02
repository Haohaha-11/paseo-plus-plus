import { useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { sshHostsRpc, type SshHostInfo } from "../shared/contracts";
import { useHostInfo, useRecentHosts } from "./runtime";
import { MONO, withAlpha } from "./ui-bits";

/** The SSH hosts in the Paseo host's ssh_config, for the tree and the viewer. */
export function useSshHosts() {
  const hosts = useRpc(sshHostsRpc);
  return useQuery({ queryKey: ["remote-files", "sshhosts"], queryFn: () => hosts({}), staleTime: 60_000 });
}

/** "本机" (the Paseo host) plus every SSH alias, recent ones first, with a filter box. */
export function HostPicker(props: {
  theme: PluginTheme;
  current: string;
  title?: string;
  onSelect(alias: string): void;
  maxHeight?: number;
}) {
  const { theme, current, onSelect } = props;
  const c = theme.colors;
  const query = useSshHosts();
  const recent = useRecentHosts();
  const info = useHostInfo();
  const [filter, setFilter] = useState("");

  const rows = useMemo(() => {
    const all = query.data?.hosts ?? [];
    const byAlias = new Map(all.map((h) => [h.alias, h]));
    const ordered: SshHostInfo[] = [
      ...recent.filter((a) => byAlias.has(a)).map((a) => byAlias.get(a)!),
      ...all.filter((h) => !recent.includes(h.alias)),
    ];
    const f = filter.trim().toLowerCase();
    const local: SshHostInfo = { alias: "", detail: info ? `${info.user}@${info.hostname}` : "Paseo 所在的这台主机" };
    const list = [local, ...ordered];
    return f ? list.filter((h) => `${h.alias || "本机"} ${h.detail}`.toLowerCase().includes(f)) : list;
  }, [query.data, recent, filter, info]);

  return (
    <View style={{ gap: 6 }}>
      {props.title ? <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{props.title}</Text> : null}
      <TextInput
        value={filter}
        onChangeText={setFilter}
        placeholder="筛选主机…"
        placeholderTextColor={c.foregroundMuted}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          color: c.foreground,
          fontSize: 12,
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 6,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface1,
        }}
      />
      {query.data?.error ? <Text style={{ color: c.statusDanger, fontSize: 11 }}>{query.data.error}</Text> : null}
      <ScrollView style={{ maxHeight: props.maxHeight ?? 260 }}>
        {rows.map((h) => {
          const selected = h.alias === current;
          return (
            <Pressable
              key={h.alias || "(local)"}
              accessibilityRole="button"
              accessibilityLabel={h.alias ? `主机 ${h.alias}` : "主机 本机"}
              onPress={() => onSelect(h.alias)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 6,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: selected ? withAlpha(c.accent, 0.16) : pressed ? c.surface2 : undefined,
              })}
            >
              <Icon name={h.alias ? "Server" : "Monitor"} size={13} color={h.alias ? c.accent : c.foregroundMuted} />
              <Text numberOfLines={1} style={{ color: c.foreground, fontSize: 12, fontWeight: selected ? "600" : "400" }}>
                {h.alias || "本机"}
              </Text>
              <Text numberOfLines={1} style={{ flex: 1, color: c.foregroundMuted, fontSize: 11, fontFamily: MONO }}>
                {h.detail}
              </Text>
              {recent.includes(h.alias) ? <Text style={{ color: c.foregroundMuted, fontSize: 10 }}>最近</Text> : null}
            </Pressable>
          );
        })}
        {query.isLoading ? <Text style={{ color: c.foregroundMuted, fontSize: 11, padding: 6 }}>读取 SSH 配置…</Text> : null}
      </ScrollView>
    </View>
  );
}
