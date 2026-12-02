import { useRpc, useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import {
  connectionSettings,
  overviewRpc,
  readWorkbenchSettingsRpc,
  saveWorkbenchSettingsRpc,
  type WorkbenchSettings,
} from "../shared/contracts";

function ConnectionSection({ theme }: PluginSurfaceProps) {
  const settings = useSettings(connectionSettings);
  const overview = useRpc(overviewRpc);
  const queryClient = useQueryClient();
  const [baseUrl, setBaseUrl] = useState("");
  const [passcode, setPasscode] = useState("");
  const [loaded, setLoaded] = useState(false);
  const test = useMutation({ mutationFn: () => overview({}) });

  useEffect(() => {
    if (settings.status === "ready" && !loaded) {
      setBaseUrl(settings.values.baseUrl);
      setPasscode(settings.values.passcode);
      setLoaded(true);
    }
  }, [settings, loaded]);

  if (settings.status === "loading") return <Text style={{ color: theme.colors.foregroundMuted }}>读取设置…</Text>;
  if (settings.status === "error") return <Text style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>;

  async function save() {
    if (settings.status !== "ready" && settings.status !== "invalid") return;
    await settings.save({ baseUrl: baseUrl.trim(), passcode }, settings.revision);
    test.mutate();
    void queryClient.invalidateQueries({ queryKey: ["haoceanlab"] });
  }

  const status = test.data
    ? test.data.ok
      ? `连上了：${test.data.data.owner.name}，飞书日记 ${test.data.data.diary.days} 天`
      : test.data.message
    : null;

  return (
    <SettingsSection title="连接">
      <SettingsCard>
        <SettingsInput
          label="工作台地址"
          hint="Mac 上 Haoceanlab 的地址，走 Tailscale"
          initialValue={settings.status === "ready" ? settings.values.baseUrl : ""}
          onChangeText={setBaseUrl}
          placeholder="http://127.0.0.1:3080"
        />
        <SettingsInput
          label="访问口令"
          hint="和网页登录页的口令相同；只保存在这台电脑的 Paseo 里"
          initialValue={settings.status === "ready" ? settings.values.passcode : ""}
          onChangeText={setPasscode}
          secureTextEntry
          placeholder="hao-…"
        />
        <SettingsAction
          label="保存并测试连接"
          actionLabel={settings.saving || test.isPending ? "测试中…" : "保存"}
          onPress={() => void save()}
          disabled={settings.saving || test.isPending}
          error={settings.saveError}
        />
        {status ? (
          <SettingsRow label="结果">
            <Text style={{ color: test.data?.ok ? theme.colors.statusSuccess : theme.colors.statusDanger, fontSize: 13 }}>{status}</Text>
          </SettingsRow>
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}

const SYNC_MODES: Array<{ label: string; value: WorkbenchSettings["syncMode"] }> = [
  { label: "只放链接", value: "manual-link" },
  { label: "lark-cli 只读同步（当前）", value: "lark-cli" },
  { label: "飞书 OpenAPI（预留）", value: "openapi" },
];

/** The same fields as the web app's settings page, saved to the workbench itself. */
function WorkbenchSection({ theme }: PluginSurfaceProps) {
  const read = useRpc(readWorkbenchSettingsRpc);
  const saveRpc = useRpc(saveWorkbenchSettingsRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ["haoceanlab", "settings"], queryFn: () => read({}) });
  const [draft, setDraft] = useState<WorkbenchSettings | null>(null);
  const [budgetText, setBudgetText] = useState("");

  useEffect(() => {
    if (query.data?.ok && !draft) {
      setDraft(query.data.settings);
      setBudgetText(String(query.data.settings.monthlyBudget));
    }
  }, [query.data, draft]);

  const save = useMutation({
    mutationFn: (values: Partial<WorkbenchSettings>) => saveRpc(values),
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) void queryClient.invalidateQueries({ queryKey: ["haoceanlab"] });
    },
  });

  if (query.isLoading) return <Text style={{ color: theme.colors.foregroundMuted }}>读取工作台设置…</Text>;
  if (query.data && !query.data.ok) {
    return (
      <SettingsSection title="工作台">
        <SettingsCard>
          <SettingsRow label="暂时读不到" hint={query.data.message} />
        </SettingsCard>
      </SettingsSection>
    );
  }
  if (!draft) return null;

  const set = <K extends keyof WorkbenchSettings>(key: K) => (value: WorkbenchSettings[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  const budget = Number(budgetText.replace(/[,，\s¥]/g, ""));
  const budgetError = budgetText && (!Number.isFinite(budget) || budget < 0) ? "要填一个不小于 0 的数字" : null;

  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title="首页">
        <SettingsCard>
          <SettingsInput label="横幅手写歌词" hint="中文逗号处自动换行" initialValue={draft.heroLyric} onChangeText={set("heroLyric")} />
          <SettingsInput label="一句话介绍" hint="横幅问候语下面那行" initialValue={draft.tagline} onChangeText={set("tagline")} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="飞书">
        <SettingsCard>
          <SettingsInput label="《我的日记》链接" initialValue={draft.diaryUrl} onChangeText={set("diaryUrl")} placeholder="https://xxx.feishu.cn/wiki/…" />
          <SettingsInput label="《我的知识库》链接" initialValue={draft.wikiUrl} onChangeText={set("wikiUrl")} placeholder="https://xxx.feishu.cn/wiki/…" />
          <SettingsSelect label="同步方式" value={draft.syncMode} options={SYNC_MODES} onValueChange={set("syncMode")} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="个人主页与理财">
        <SettingsCard>
          <SettingsInput label="个人主页 Live URL" initialValue={draft.homepageUrl} onChangeText={set("homepageUrl")} />
          <SettingsInput label="个人主页 Repo URL" initialValue={draft.homepageRepoUrl} onChangeText={set("homepageRepoUrl")} />
          <SettingsInput label="每月预算（元）" hint="0 表示不设预算" initialValue={budgetText} onChangeText={setBudgetText} error={budgetError} />
          <SettingsAction
            label="保存到工作台"
            hint="网页版和插件读的是同一份"
            actionLabel={save.isPending ? "保存中…" : "保存"}
            disabled={save.isPending || Boolean(budgetError)}
            onPress={() => save.mutate({ ...draft, monthlyBudget: budgetText ? budget : 0 })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}

export function SettingsScreen(props: PluginSurfaceProps) {
  return (
    <View style={{ gap: 20 }}>
      <ConnectionSection {...props} />
      <WorkbenchSection {...props} />
    </View>
  );
}
