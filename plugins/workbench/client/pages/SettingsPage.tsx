import { openExternalUrl, useRpc, useSettings } from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  connectionSettings,
  overviewRpc,
  readWorkbenchSettingsRpc,
  saveWorkbenchSettingsRpc,
  syncDiaryRpc,
  type Overview,
  type WorkbenchSettings,
} from "../../shared/contracts";
import { inputSettings, llmInfoRpc, llmTestRpc } from "../../shared/input";
import { BLOCKS } from "../palette";
import { Panel, type Theme } from "../home/ui";
import { AccountForm, PLATFORM_META } from "../home/Social";
import { PageFrame } from "./Frame";

/* ---------------- a small paper-style form kit ---------------- */

function Card({ theme, icon, title, desc, children }: { theme: Theme; icon: string; title: string; desc?: string; children: ReactNode }) {
  return (
    <Panel theme={theme} style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={16} color={theme.colors.foreground} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>{title}</Text>
          {desc ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, marginTop: 1 }}>{desc}</Text> : null}
        </View>
      </View>
      {children}
    </Panel>
  );
}

function Field({
  theme,
  label,
  hint,
  value,
  onChange,
  placeholder,
  secret,
}: {
  theme: Theme;
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  secret?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border }}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.foregroundMuted}
          secureTextEntry={secret && !shown}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, color: theme.colors.foreground, fontSize: 13.5, paddingHorizontal: 12, paddingVertical: 10 }}
        />
        {secret ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? "隐藏" : "显示"} onPress={() => setShown((v) => !v)} hitSlop={8} style={{ paddingHorizontal: 12 }}>
            <Icon name={shown ? "EyeOff" : "Eye"} size={16} color={theme.colors.foregroundMuted} />
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, lineHeight: 16 }}>{hint}</Text> : null}
    </View>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>{children}</View>;
}

function Half({ children }: { children: ReactNode }) {
  return <View style={{ flexGrow: 1, flexBasis: 240 }}>{children}</View>;
}

function Button({ label, onPress, disabled, tone = "lemon", icon }: { label: string; onPress: () => void; disabled?: boolean; tone?: "lemon" | "plain"; icon?: string }) {
  const lemon = tone === "lemon";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: lemon ? BLOCKS.lemon.bg : "rgba(0,0,0,0.06)", borderRadius: 999, paddingHorizontal: 16, height: 36, opacity: disabled ? 0.5 : 1 }}
    >
      {icon ? <Icon name={icon} size={14} color={lemon ? BLOCKS.lemon.ink : "#1F1C15"} /> : null}
      <Text style={{ color: lemon ? BLOCKS.lemon.ink : "#1F1C15", fontSize: 12.5, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

function Status({ theme, result }: { theme: Theme; result: { ok: boolean; message: string } | null }) {
  if (!result) return null;
  return <Text style={{ flex: 1, color: result.ok ? theme.colors.statusSuccess : theme.colors.statusDanger, fontSize: 12, alignSelf: "center" }}>{result.message}</Text>;
}

/* ---------------- model & input module (stored in this daemon's plugin settings) ---------------- */

function ModelCards({ theme }: { theme: Theme }) {
  const settings = useSettings(inputSettings);
  const infoRpc = useRpc(llmInfoRpc);
  const testRpc = useRpc(llmTestRpc);
  const info = useQuery({ queryKey: ["haoceanlab", "llm-info"], queryFn: () => infoRpc({}) });
  const [draft, setDraft] = useState<null | {
    apiKey: string;
    apiBaseUrl: string;
    fastModel: string;
    writerModel: string;
    briefTime: string;
    ieltsTime: string;
    folder: string;
    autoUpdate: boolean;
    zhihuRead: string;
    zhihuLater: string;
    wereadSync: boolean;
  }>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [result2, setResult2] = useState<{ ok: boolean; message: string } | null>(null);
  const test = useMutation({ mutationFn: testRpc, onSuccess: setResult });

  // Pre-fill every field with what is actually in use, defaults included.
  useEffect(() => {
    if (draft || settings.status !== "ready" || !info.data) return;
    const v = settings.values;
    setDraft({
      apiKey: v.apiKey || info.data.dshKey,
      apiBaseUrl: v.apiBaseUrl || info.data.defaultBaseUrl,
      fastModel: v.fastModel,
      writerModel: v.writerModel,
      briefTime: v.briefTime,
      ieltsTime: v.ieltsTime,
      folder: v.folder || info.data.folder,
      autoUpdate: v.autoUpdate,
      zhihuRead: v.zhihuCollections.find((c) => c.status === "已读")?.url ?? "",
      zhihuLater: v.zhihuCollections.find((c) => c.status === "待读")?.url ?? "",
      wereadSync: v.wereadSync,
    });
  }, [draft, settings, info.data]);

  if (settings.status === "loading" || info.isLoading) return <Text style={{ color: theme.colors.foregroundMuted }}>读取设置…</Text>;
  if (settings.status === "error" || settings.status === "invalid") return <Text style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>;
  if (!draft || !info.data) return null;

  const set = (k: keyof typeof draft) => (v: string | boolean) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const keySource =
    settings.values.apiKey ? "用的是这里保存的 Key" : info.data.envKey ? "现在用的是环境变量 DASHSCOPE_API_KEY" : info.data.dshKey ? "默认：dsh 的百炼密钥（~/.dsh/.credentials.yaml），改了就以这里为准" : "还没有 Key，填一个阿里云百炼（DashScope）的 Key";

  async function save(which: 1 | 2) {
    if (settings.status !== "ready" || !draft || !info.data) return;
    const ok = await settings.save(
      {
        ...settings.values,
        // Values equal to the defaults are stored empty so they keep following the defaults.
        apiKey: draft.apiKey.trim() === info.data.dshKey ? "" : draft.apiKey.trim(),
        apiBaseUrl: draft.apiBaseUrl.trim().replace(/\/+$/, "") === info.data.defaultBaseUrl ? "" : draft.apiBaseUrl.trim(),
        fastModel: draft.fastModel.trim() || "qwen3.8-flash",
        writerModel: draft.writerModel.trim() || "qwen3.8-max",
        briefTime: draft.briefTime.trim() || "08:00",
        ieltsTime: draft.ieltsTime.trim() || "06:30",
        folder: draft.folder.trim() === info.data.folder ? "" : draft.folder.trim(),
        autoUpdate: draft.autoUpdate,
        zhihuCollections: [
          ...(draft.zhihuRead.trim() ? [{ url: draft.zhihuRead.trim(), status: "已读" as const }] : []),
          ...(draft.zhihuLater.trim() ? [{ url: draft.zhihuLater.trim(), status: "待读" as const }] : []),
        ],
        wereadSync: draft.wereadSync,
      },
      settings.revision
    );
    (which === 1 ? setResult : setResult2)(ok ? { ok: true, message: "已保存，马上生效" } : { ok: false, message: settings.saveError ?? "保存失败" });
  }

  return (
    <>
      <Card theme={theme} icon="KeyRound" title="模型与 API Key" desc="AI 早报、雅思计划、乐理课都用这里的模型；走阿里云百炼的 OpenAI 兼容接口">
        <Field theme={theme} label="API Key" hint={keySource} value={draft.apiKey} onChange={set("apiKey")} placeholder="sk-…" secret />
        <Field theme={theme} label="接口地址" hint="默认是百炼的 OpenAI 兼容地址；换别家兼容接口时改这里" value={draft.apiBaseUrl} onChange={set("apiBaseUrl")} />
        <Row>
          <Half>
            <Field theme={theme} label="打分模型" hint="给每条资讯打分、写摘要，量大，用快的" value={draft.fastModel} onChange={set("fastModel")} />
          </Half>
          <Half>
            <Field theme={theme} label="写作模型" hint="写早报、雅思计划、乐理课" value={draft.writerModel} onChange={set("writerModel")} />
          </Half>
        </Row>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Button label={settings.saving ? "保存中" : "保存"} disabled={settings.saving} onPress={() => void save(1)} />
          <Button tone="plain" icon="Zap" label={test.isPending ? "测试中" : "测试一下"} disabled={test.isPending || !draft.apiKey} onPress={() => test.mutate({ apiKey: draft.apiKey.trim(), baseUrl: draft.apiBaseUrl.trim(), model: draft.fastModel.trim() })} />
          <Status theme={theme} result={result} />
        </View>
      </Card>

      <Card theme={theme} icon="Clock" title="输入模块" desc="按北京时间自动更新；电脑睡着错过的，醒来后补跑">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>自动更新</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>关掉后只在页面里手动点「更新」时运行</Text>
          </View>
          <Switch value={draft.autoUpdate} onValueChange={set("autoUpdate")} trackColor={{ true: "#1F1C15", false: "#D8D0BD" }} thumbColor={BLOCKS.lemon.bg} />
        </View>
        <Row>
          <Half>
            <Field theme={theme} label="早报时间" value={draft.briefTime} onChange={set("briefTime")} placeholder="08:00" />
          </Half>
          <Half>
            <Field theme={theme} label="雅思计划时间" value={draft.ieltsTime} onChange={set("ieltsTime")} placeholder="06:30" />
          </Half>
        </Row>
        <Field theme={theme} label="数据文件夹" hint="早报、单词、课程都存在这里；在这个文件夹开的 Paseo 会话会自动带上 hao_input 工具" value={draft.folder} onChange={set("folder")} />
        <Row>
          <Half>
            <Field theme={theme} label="知乎「读过」收藏夹" hint="公开收藏夹的链接；收藏进去的记为已读，每 3 小时同步" value={draft.zhihuRead} onChange={set("zhihuRead")} placeholder="https://www.zhihu.com/collection/…" />
          </Half>
          <Half>
            <Field theme={theme} label="知乎「稍后读」收藏夹" hint="可选；收藏进去的记为待读" value={draft.zhihuLater} onChange={set("zhihuLater")} placeholder="https://www.zhihu.com/collection/…" />
          </Half>
        </Row>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>公众号订阅（微信读书）</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>每天 07:30、12:30、20:30 拉微信读书书架上公众号的新文章，进「每日输入」记为待读</Text>
          </View>
          <Switch value={draft.wereadSync} onValueChange={set("wereadSync")} trackColor={{ true: "#1F1C15", false: "#D8D0BD" }} thumbColor={BLOCKS.lemon.bg} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label={settings.saving ? "保存中" : "保存"} disabled={settings.saving} onPress={() => void save(2)} />
          <Status theme={theme} result={result2} />
        </View>
      </Card>
    </>
  );
}

/* ---------------- connection to the Mac (plugin settings) ---------------- */

function ConnectionCard({ theme }: { theme: Theme }) {
  const settings = useSettings(connectionSettings);
  const overview = useRpc(overviewRpc);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<{ baseUrl: string; passcode: string } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  useEffect(() => {
    if (!draft && settings.status === "ready") setDraft({ baseUrl: settings.values.baseUrl, passcode: settings.values.passcode });
  }, [draft, settings]);
  if (settings.status !== "ready" || !draft) return null;
  async function save() {
    if (settings.status !== "ready" || !draft) return;
    await settings.save({ baseUrl: draft.baseUrl.trim(), passcode: draft.passcode }, settings.revision);
    const res = await overview({});
    setResult(res.ok ? { ok: true, message: `连上了：${res.data.owner.name}，飞书日记 ${res.data.diary.days} 天` } : { ok: false, message: res.message });
    void queryClient.invalidateQueries({ queryKey: ["haoceanlab"] });
  }
  return (
    <Card theme={theme} icon="Link2" title="工作台连接" desc="Mac 上的 Haoceanlab，走 Tailscale；口令只存在这台电脑的 Paseo 里">
      <Row>
        <Half>
          <Field theme={theme} label="地址" value={draft.baseUrl} onChange={(v) => setDraft({ ...draft, baseUrl: v })} placeholder="http://127.0.0.1:3080" />
        </Half>
        <Half>
          <Field theme={theme} label="口令" value={draft.passcode} onChange={(v) => setDraft({ ...draft, passcode: v })} secret />
        </Half>
      </Row>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label={settings.saving ? "测试中" : "保存并测试"} disabled={settings.saving} onPress={() => void save()} />
        <Status theme={theme} result={result} />
      </View>
    </Card>
  );
}

/* ---------------- fields stored on the workbench itself ---------------- */

function WorkbenchCards({ theme }: { theme: Theme }) {
  const read = useRpc(readWorkbenchSettingsRpc);
  const saveRpc = useRpc(saveWorkbenchSettingsRpc);
  const syncRpc = useRpc(syncDiaryRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ["haoceanlab", "settings"], queryFn: () => read({}) });
  const [draft, setDraft] = useState<WorkbenchSettings | null>(null);
  const [budget, setBudget] = useState("");
  useEffect(() => {
    if (query.data?.ok && !draft) {
      setDraft(query.data.settings);
      setBudget(String(query.data.settings.monthlyBudget));
    }
  }, [query.data, draft]);
  const save = useMutation({
    mutationFn: (values: Partial<WorkbenchSettings>) => saveRpc(values),
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "overview"] });
    },
  });
  const sync = useMutation({ mutationFn: () => syncRpc({}), onSuccess: (r) => toast.show(r.message, { variant: r.ok ? "success" : "error" }) });

  if (query.isLoading) return <Text style={{ color: theme.colors.foregroundMuted }}>读取工作台设置…</Text>;
  if (query.data && !query.data.ok) return <Text style={{ color: theme.colors.statusDanger }}>{query.data.message}</Text>;
  if (!draft) return null;
  const set = <K extends keyof WorkbenchSettings>(k: K) => (v: WorkbenchSettings[K]) => setDraft({ ...draft, [k]: v });
  const n = Number(budget.replace(/[,，\s¥]/g, ""));
  const budgetOk = !budget || (Number.isFinite(n) && n >= 0);

  return (
    <>
      <Card theme={theme} icon="Image" title="首页" desc="横幅上的歌词、问候语下面那行，和名片里的个人主页">
        <Field theme={theme} label="横幅手写歌词" hint="中文逗号处自动换行" value={draft.heroLyric} onChange={set("heroLyric")} />
        <Field theme={theme} label="一句话介绍" value={draft.tagline} onChange={set("tagline")} />
        <Row>
          <Half>
            <Field theme={theme} label="个人主页" value={draft.homepageUrl} onChange={set("homepageUrl")} />
          </Half>
          <Half>
            <Field theme={theme} label="主页源码仓库" value={draft.homepageRepoUrl} onChange={set("homepageRepoUrl")} />
          </Half>
        </Row>
        <View style={{ flexDirection: "row" }}>
          <Button label={save.isPending ? "保存中" : "保存"} disabled={save.isPending} onPress={() => save.mutate({ heroLyric: draft.heroLyric, tagline: draft.tagline, homepageUrl: draft.homepageUrl, homepageRepoUrl: draft.homepageRepoUrl })} />
        </View>
      </Card>

      <Card theme={theme} icon="BookOpen" title="飞书" desc="日记只读同步（lark-cli，在 Mac 上跑）；日程直接读飞书日历">
        <Field theme={theme} label="《我的日记》" value={draft.diaryUrl} onChange={set("diaryUrl")} placeholder="https://xxx.feishu.cn/wiki/…" />
        <Field theme={theme} label="《我的知识库》" value={draft.wikiUrl} onChange={set("wikiUrl")} placeholder="https://xxx.feishu.cn/wiki/…" />
        <Field theme={theme} label="《我的Projects》" hint="首页 Projects 区同步这篇文档" value={draft.projectsUrl} onChange={set("projectsUrl")} placeholder="https://xxx.feishu.cn/wiki/…" />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label={save.isPending ? "保存中" : "保存"} disabled={save.isPending} onPress={() => save.mutate({ diaryUrl: draft.diaryUrl, wikiUrl: draft.wikiUrl, projectsUrl: draft.projectsUrl })} />
          <Button tone="plain" icon="RefreshCw" label={sync.isPending ? "同步中" : "现在同步日记"} disabled={sync.isPending} onPress={() => sync.mutate()} />
        </View>
      </Card>

      <Card theme={theme} icon="Wallet" title="理财">
        <Field theme={theme} label="每月预算（元）" hint={budgetOk ? "0 表示不设预算" : "要填一个不小于 0 的数字"} value={budget} onChange={setBudget} />
        <View style={{ flexDirection: "row" }}>
          <Button label={save.isPending ? "保存中" : "保存"} disabled={save.isPending || !budgetOk} onPress={() => save.mutate({ monthlyBudget: budget ? n : 0 })} />
        </View>
      </Card>
    </>
  );
}

function SocialCard({ theme, data }: { theme: Theme; data: Overview | null }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;
  return (
    <Card theme={theme} icon="AtSign" title="社媒账号" desc="填了账号和主页，首页的 Output 区就会显示；能自动同步的会自动拉粉丝数">
      {data.home.social.platforms.map((p) => {
        const m = PLATFORM_META[p.id];
        const isOpen = open === p.id;
        return (
          <View key={p.id} style={{ borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 10, gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen(isOpen ? null : p.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: m?.bg ?? "#6B6553", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{m?.badge ?? p.name.slice(0, 1)}</Text>
              </View>
              <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13.5, fontWeight: "600" }}>
                {p.name}
                <Text style={{ color: theme.colors.foregroundMuted, fontWeight: "400" }}>{`  ${p.connected ? p.handle : "待接入"}`}</Text>
              </Text>
              <Icon name={isOpen ? "ChevronUp" : "ChevronDown"} size={15} color={theme.colors.foregroundMuted} />
            </Pressable>
            {isOpen ? <AccountForm platform={p} theme={theme} onSaved={() => setOpen(null)} /> : null}
          </View>
        );
      })}
    </Card>
  );
}

export function SettingsPage({ theme, data, baseUrl }: { theme: Theme; data: Overview | null; baseUrl: string }) {
  const queryClient = useQueryClient();
  return (
    <PageFrame theme={theme} en="Settings" quote="工欲善其事，必先利其器" marker={BLOCKS.mint.bg}>
      <View style={{ gap: 16 }}>
        <ModelCards theme={theme} />
        <ConnectionCard theme={theme} />
        <WorkbenchCards theme={theme} />
        <SocialCard theme={theme} data={data} />
        <Card theme={theme} icon="Database" title="数据">
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Button icon="RefreshCw" label="刷新全部数据" onPress={() => void queryClient.invalidateQueries({ queryKey: ["haoceanlab"] })} />
            {baseUrl ? <Button tone="plain" icon="Globe" label="打开网页版" onPress={() => void openExternalUrl(baseUrl)} /> : null}
          </View>
        </Card>
      </View>
    </PageFrame>
  );
}
