import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { distillActionRpc, kbTreeRpc, type DistillPerson, type Overview } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import { go } from "../nav";
import { Panel, type Theme } from "./ui";

export const AVATAR_COLORS = [BLOCKS.lemon, BLOCKS.lilac, BLOCKS.mint, BLOCKS.tangerine];

export function useDistill() {
  const rpc = useRpc(distillActionRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: rpc,
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "overview"] });
    },
  });
}

export function Field({ theme, value, onChange, placeholder, multiline, onSubmit }: { theme: Theme; value: string; onChange: (v: string) => void; placeholder: string; multiline?: boolean; onSubmit?: () => void }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      multiline={multiline}
      onSubmitEditing={onSubmit}
      style={{
        color: theme.colors.foreground,
        fontSize: 13.5,
        backgroundColor: theme.colors.surface0,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: 12,
        paddingVertical: 9,
        minHeight: multiline ? 72 : undefined,
        textAlignVertical: multiline ? "top" : "center",
      }}
    />
  );
}

export function SmallButton({ label, onPress, disabled, tone = "lemon" }: { label: string; onPress: () => void; disabled?: boolean; tone?: "lemon" | "ink" | "danger" }) {
  const bg = tone === "lemon" ? BLOCKS.lemon.bg : tone === "ink" ? BLOCKS.onyx.bg : "transparent";
  const fg = tone === "lemon" ? BLOCKS.lemon.ink : tone === "ink" ? BLOCKS.onyx.ink : "#C0392B";
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 16, height: 36, justifyContent: "center", opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

/* ---------------- 人 ---------------- */

export function PersonModal({ person, theme, onClose }: { person: DistillPerson; theme: Theme; onClose: () => void }) {
  const act = useDistill();
  const [note, setNote] = useState("");
  const [focus, setFocus] = useState(person.focus);
  const [role, setRole] = useState(person.role);
  const [url, setUrl] = useState(person.url);
  return (
    <Modal title={`蒸馏 · ${person.name}`} open onOpenChange={(v) => !v && onClose()}>
      <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "700" }}>他 / 她是谁</Text>
        <Field theme={theme} value={role} onChange={setRole} placeholder="一句话身份，例如：做 World Model 的研究员" />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "700" }}>学他 / 她什么</Text>
        <Field theme={theme} value={focus} onChange={setFocus} placeholder="写作方式、选题品味、做实验的节奏……" multiline />
        <Field theme={theme} value={url} onChange={setUrl} placeholder="主页 / X / 博客链接（可选）" />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SmallButton label={act.isPending ? "保存中" : "保存"} disabled={act.isPending} onPress={() => act.mutate({ action: "update-person", id: person.id, role, focus, url })} />
          {person.url ? <SmallButton tone="ink" label="打开主页" onPress={() => void openExternalUrl(person.url)} /> : null}
        </View>

        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700", marginTop: 8 }}>蒸馏笔记 {person.notes.length}</Text>
        <Field theme={theme} value={note} onChange={setNote} placeholder="从他 / 她身上学到的一条，回车记下" onSubmit={() => note.trim() && act.mutate({ action: "note", id: person.id, text: note.trim() }, { onSuccess: () => setNote("") })} />
        {person.notes.map((n, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 10, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 10 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, width: 44 }}>{n.date.slice(5)}</Text>
            <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13, lineHeight: 19 }}>{n.text}</Text>
          </View>
        ))}
        <View style={{ alignItems: "flex-start", marginTop: 8 }}>
          <SmallButton tone="danger" label="删掉这个人" onPress={() => act.mutate({ action: "remove", id: person.id }, { onSuccess: onClose })} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

export function useKbTree() {
  const read = useRpc(kbTreeRpc);
  return useQuery({ queryKey: ["haoceanlab", "kb-tree"], queryFn: () => read({}), staleTime: 10 * 60_000 });
}

function EntryCard({
  block,
  icon,
  label,
  onPress,
  children,
  foot,
}: {
  block: (typeof BLOCKS)[keyof typeof BLOCKS];
  icon: string;
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  foot: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`打开${label}`} onPress={onPress} style={{ flex: 1 }}>
      <View style={{ flex: 1, backgroundColor: block.bg, borderRadius: 26, padding: 22, gap: 14, minHeight: 210 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name={icon} size={16} color={block.ink} />
          <Text style={{ flex: 1, color: block.ink, fontSize: 17, fontWeight: "600" }}>{label}</Text>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: block.chip, alignItems: "center", justifyContent: "center" }}>
            <Icon name="ArrowRight" size={15} color={block.ink} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 8 }}>{children}</View>
        <Text style={{ color: block.muted, fontSize: 12 }}>{foot}</Text>
      </View>
    </Pressable>
  );
}

/** Home page: two doors, no forms. People to learn from, and the Feishu knowledge base. */
export function DistillSection({ data, compact }: { data: Overview; theme: Theme; compact: boolean }) {
  const people = data.home.distillTracks.people;
  const kb = useKbTree();
  const tree = kb.data?.ok ? kb.data : null;
  const pages = tree?.nodes.filter((n) => n.depth > 0) ?? [];
  const lilac = BLOCKS.lilac;
  const mint = BLOCKS.mint;
  const latest = people.flatMap((p) => p.notes.map((n) => ({ ...n, who: p.name }))).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 16 }}>
      <EntryCard block={lilac} icon="Users" label="蒸馏 · 人" onPress={() => go("people")} foot={people.length ? "点进去看笔记、加人" : "点进去加第一个想学的人"}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Text style={{ color: lilac.ink, fontSize: 44, fontWeight: "300" }}>{people.length}</Text>
          <Text style={{ color: lilac.muted, fontSize: 13 }}>个值得学的人 · {people.reduce((n, p) => n + p.notes.length, 0)} 条笔记</Text>
        </View>
        {people.length ? (
          <View style={{ flexDirection: "row" }}>
            {people.slice(0, 8).map((p, i) => {
              const c = AVATAR_COLORS[i % AVATAR_COLORS.length];
              return (
                <View key={p.id} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.bg, borderWidth: 2, borderColor: lilac.bg, marginLeft: i ? -8 : 0, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: c.ink, fontSize: 14, fontWeight: "700" }}>{p.name.slice(0, 1)}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        {latest ? (
          <Text numberOfLines={2} style={{ color: lilac.ink, fontSize: 13, lineHeight: 19 }}>
            「{latest.text}」<Text style={{ color: lilac.muted }}>— 从 {latest.who} 身上</Text>
          </Text>
        ) : null}
      </EntryCard>

      <EntryCard block={mint} icon="Library" label="知识库" onPress={() => go("knowledge")} foot={tree ? `${tree.title} · 飞书同步，只读` : "飞书《我的知识库》"}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Text style={{ color: mint.ink, fontSize: 44, fontWeight: "300" }}>{tree ? pages.length : "–"}</Text>
          <Text style={{ color: mint.muted, fontSize: 13 }}>篇笔记</Text>
        </View>
        {kb.isLoading ? <Text style={{ color: mint.muted, fontSize: 13 }}>读取飞书知识库…</Text> : null}
        {kb.data && !kb.data.ok ? <Text style={{ color: mint.ink, fontSize: 12.5 }}>{kb.data.message}</Text> : null}
        {pages.slice(0, 3).map((n) => (
          <View key={n.token} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <Icon name="FileText" size={14} color={mint.ink} />
            <Text numberOfLines={1} style={{ flex: 1, color: mint.ink, fontSize: 13.5, fontWeight: "500" }}>
              {n.title}
            </Text>
          </View>
        ))}
      </EntryCard>
    </View>
  );
}

/** In-app page for the people track: add someone, see everyone, open a person for notes. */
export function PeoplePage({ data, theme, compact }: { data: Overview | null; theme: Theme; compact: boolean }) {
  const act = useDistill();
  const [name, setName] = useState("");
  const [focus, setFocus] = useState("");
  const [role, setRole] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const people = data?.home.distillTracks.people ?? [];
  const add = () =>
    name.trim() &&
    act.mutate({ action: "add-person", name: name.trim(), focus: focus.trim(), role: role.trim() }, { onSuccess: (r) => r.ok && (setName(""), setFocus(""), setRole("")) });
  const current = people.find((p) => p.id === open);
  return (
    <View style={{ gap: 18 }}>
      <Panel theme={theme} style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700" }}>加一个想学的人</Text>
        <View style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field theme={theme} value={name} onChange={setName} placeholder="名字" onSubmit={add} />
          </View>
          <View style={{ flex: 1.2 }}>
            <Field theme={theme} value={role} onChange={setRole} placeholder="他 / 她是谁（可选）" onSubmit={add} />
          </View>
          <View style={{ flex: 2 }}>
            <Field theme={theme} value={focus} onChange={setFocus} placeholder="学他 / 她什么（可以以后再填）" onSubmit={add} />
          </View>
          <SmallButton label={act.isPending ? "添加中" : "＋ 加人"} disabled={!name.trim() || act.isPending} onPress={add} />
        </View>
      </Panel>

      {!data ? <Text style={{ color: theme.colors.foregroundMuted }}>读取中…</Text> : null}
      {data && people.length === 0 ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13.5, lineHeight: 21, paddingHorizontal: 4 }}>
          还没有人。导师、同行、论文作者、做 beat 的制作人都行；加进来以后，点他 / 她的卡片记下学到的东西。
        </Text>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {people.map((p, i) => {
          const c = AVATAR_COLORS[i % AVATAR_COLORS.length];
          return (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`打开 ${p.name}`} onPress={() => setOpen(p.id)} style={{ flexGrow: 1, flexBasis: compact ? "100%" : "31%", minWidth: 240 }}>
              <Panel theme={theme} style={{ gap: 10, minHeight: 170 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: c.ink, fontSize: 18, fontWeight: "700" }}>{p.name.slice(0, 1)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>{p.name}</Text>
                    {p.role ? <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{p.role}</Text> : null}
                  </View>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{p.notes.length} 条</Text>
                </View>
                {p.focus ? <Text style={{ color: theme.colors.foreground, fontSize: 13, lineHeight: 19 }}>学：{p.focus}</Text> : null}
                {p.notes[0] ? (
                  <Text numberOfLines={3} style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 18 }}>
                    「{p.notes[0].text}」
                  </Text>
                ) : (
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5 }}>还没有笔记，点开记第一条。</Text>
                )}
              </Panel>
            </Pressable>
          );
        })}
      </View>
      {current ? <PersonModal person={current} theme={theme} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}
