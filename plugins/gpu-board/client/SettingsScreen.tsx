import { useRpc, useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSwitch,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { gpuSettings, snapshotRpc, type GpuSettings } from "../shared/contracts";

export function SettingsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(gpuSettings);
  const runSnapshot = useRpc(snapshotRpc);
  const queryClient = useQueryClient();
  const toast = useToast();

  const [draft, setDraft] = useState<GpuSettings | null>(null);
  const [intervalText, setIntervalText] = useState("");
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings.status === "ready" && !draft) {
      setDraft(settings.values);
      setIntervalText(String(settings.values.refreshIntervalSec));
    }
  }, [settings, draft]);

  if (settings.status === "loading") {
    return <Text style={{ color: theme.colors.foregroundMuted }}>读取设置…</Text>;
  }
  if (settings.status === "error") {
    return <Text style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>;
  }

  const values = draft ?? (settings.status === "ready" ? settings.values : gpuSettings.schema.parse({}));
  const parsedInterval = Number.parseInt(intervalText.trim(), 10);
  const intervalError =
    intervalText.trim() && (!Number.isFinite(parsedInterval) || parsedInterval < 60 || parsedInterval > 3600)
      ? "请填写 60–3600 之间的秒数（避免过于频繁请求 Slurm）"
      : null;

  async function save(next: GpuSettings, triggerRefresh = false) {
    if (settings.status !== "ready" && settings.status !== "invalid") return;
    const ok = await settings.save(next, settings.revision);
    if (!ok) {
      toast.error("保存失败，请重试");
      return;
    }
    setDraft(next);
    toast.show("设置已保存", { variant: "success" });
    if (triggerRefresh) {
      setTesting(true);
      try {
        const res = await runSnapshot({ refresh: true, scope: "all" });
        queryClient.setQueryData(["gpu-board", "snapshot"], res);
        void queryClient.invalidateQueries({ queryKey: ["gpu-board", "sidebar-summary"] });
        toast.show(res.message || "已完成一次实时采集", { variant: "success" });
      } catch (err) {
        toast.error(`采集失败：${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setTesting(false);
      }
    }
  }

  return (
    <View style={{ gap: 18 }}>
      <SettingsSection title="后台自动拉取">
        <SettingsCard>
          <SettingsInput
            label="后台自动拉取间隔（秒）"
            hint="Paseo 后台常驻定时采集并写盘，打开页面直接秒开缓存。默认 180 秒（3 分钟），建议 ≥ 120 秒以保护 NYU Torch 登录节点。"
            initialValue={intervalText || String(values.refreshIntervalSec)}
            onChangeText={setIntervalText}
            error={intervalError}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="集群 1 · OneThing 4090 (Engine 组 3×8)">
        <SettingsCard>
          <SettingsSwitch
            label="启用 SSH 网关机器采集（OneThing）"
            value={values.onethingEnabled}
            onValueChange={(onethingEnabled) => void save({ ...values, onethingEnabled })}
          />
          <SettingsInput
            label="公网入口 IP"
            initialValue={values.onethingHost}
            onChangeText={(onethingHost) => setDraft({ ...values, onethingHost })}
            placeholder="gpu-gateway.example.com"
          />
          <SettingsInput
            label="known_hosts 路径"
            hint="记录了各节点端口的主机密钥"
            initialValue={values.onethingKnownHosts}
            onChangeText={(onethingKnownHosts) => setDraft({ ...values, onethingKnownHosts })}
            placeholder="~/.ssh/known_hosts"
          />
          <SettingsInput
            label="本机 SSH 私钥路径（可选）"
            hint="留空默认使用 ~/.ssh/id_ed25519"
            initialValue={values.onethingIdentityFile}
            onChangeText={(onethingIdentityFile) => setDraft({ ...values, onethingIdentityFile })}
            placeholder="~/.ssh/id_ed25519"
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="集群 2 · EBCloud 华北 1 (2×8 A800)">
        <SettingsCard>
          <SettingsSwitch
            label="启用 EBCloud 采集"
            value={values.ebcloudEnabled}
            onValueChange={(ebcloudEnabled) => void save({ ...values, ebcloudEnabled })}
          />
          <SettingsInput
            label="主机地址"
            initialValue={values.ebcloudHost}
            onChangeText={(ebcloudHost) => setDraft({ ...values, ebcloudHost })}
            placeholder="ssh.cloud.example.com"
          />
          <SettingsInput
            label="known_hosts 路径"
            hint="用于严格主机密钥校验（留空则 accept-new）"
            initialValue={values.ebcloudKnownHosts}
            onChangeText={(ebcloudKnownHosts) => setDraft({ ...values, ebcloudKnownHosts })}
            placeholder="~/.ssh/known_hosts"
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="集群 3 · NYU (Torch HPC + Poly Maxwell)">
        <SettingsCard>
          <SettingsSwitch
            label="启用 NYU 采集"
            value={values.nyuEnabled}
            onValueChange={(nyuEnabled) => void save({ ...values, nyuEnabled })}
          />
          <SettingsInput
            label="跳板机 SSH 目标"
            hint="经本机 SSH 公钥免密连接到跳板机，再复用它的 ~/.ssh/cm-torch 只读查询"
            initialValue={values.nyuMiniTarget}
            onChangeText={(nyuMiniTarget) => setDraft({ ...values, nyuMiniTarget })}
            placeholder="user@jump-host"
          />
          <SettingsInput
            label="本机 SSH 私钥路径（可选）"
            hint="留空默认使用 ~/.ssh/id_ed25519"
            initialValue={values.nyuMiniIdentityFile}
            onChangeText={(nyuMiniIdentityFile) => setDraft({ ...values, nyuMiniIdentityFile })}
            placeholder="~/.ssh/id_ed25519"
          />
          <SettingsInput
            label="Slurm 用户名"
            initialValue={values.nyuTorchUser}
            onChangeText={(nyuTorchUser) => setDraft({ ...values, nyuTorchUser })}
            placeholder="netid"
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="应用设置">
        <SettingsCard>
          <SettingsAction
            label="保存并立即刷新"
            actionLabel={testing || settings.saving ? "处理中…" : "保存并刷新"}
            disabled={testing || settings.saving || Boolean(intervalError)}
            error={settings.saveError}
            onPress={() => {
              const next: GpuSettings = {
                ...values,
                refreshIntervalSec: Number.isFinite(parsedInterval)
                  ? Math.max(60, Math.min(3600, parsedInterval))
                  : values.refreshIntervalSec,
                onethingHost: values.onethingHost.trim(),
                onethingKnownHosts: values.onethingKnownHosts.trim(),
                onethingIdentityFile: values.onethingIdentityFile.trim(),
                ebcloudHost: values.ebcloudHost.trim(),
                ebcloudKnownHosts: values.ebcloudKnownHosts.trim(),
                nyuMiniTarget: values.nyuMiniTarget.trim(),
                nyuMiniIdentityFile: values.nyuMiniIdentityFile.trim(),
                nyuTorchUser: values.nyuTorchUser.trim(),
              };
              void save(next, true);
            }}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
