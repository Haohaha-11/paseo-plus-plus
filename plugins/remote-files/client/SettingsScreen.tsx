import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { behaviorSettings, type BehaviorSettings } from "../shared/contracts";
import { useSshHosts } from "./HostPicker";
import { refreshHostInfo, useHostInfo } from "./runtime";
import { clientPlatform } from "./web";

const LINK_MODES = [
  { value: "auto", label: "自动：客户端和这台主机不是同一台电脑时接管" },
  { value: "always", label: "总是接管" },
  { value: "off", label: "不接管（Alt+点击 仍可用）" },
] as const;

const EDITORS = [
  { value: "vscode", label: "VS Code（Remote-SSH）" },
  { value: "cursor", label: "Cursor（Remote-SSH）" },
] as const;

export function SettingsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(behaviorSettings);
  const host = useHostInfo();
  const toast = useToast();
  const c = theme.colors;
  const [alias, setAlias] = useState<string | null>(null);
  const [sshConfig, setSshConfig] = useState<string | null>(null);
  const hosts = useSshHosts();
  useEffect(() => {
    if (settings.status === "ready" && alias === null) setAlias(settings.values.sshAlias);
    if (settings.status === "ready" && sshConfig === null) setSshConfig(settings.values.sshConfig);
  }, [settings, alias, sshConfig]);

  if (settings.status === "loading") return <Text style={{ color: c.foregroundMuted }}>读取设置…</Text>;
  if (settings.status === "error") return <Text style={{ color: c.statusDanger }}>{settings.error}</Text>;
  const values: BehaviorSettings =
    settings.status === "ready" ? settings.values : behaviorSettings.schema.parse({});
  const revision = settings.revision;

  async function save(patch: Partial<BehaviorSettings>) {
    const ok = await settings.save({ ...values, ...patch }, revision);
    if (!ok) toast.error("保存失败，请重试");
    else toast.show("已保存");
    await refreshHostInfo();
    void hosts.refetch();
  }

  const here = clientPlatform();
  const remote = host && here ? host.platform !== here : null;

  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title="聊天里的路径">
        <SettingsCard>
          <SettingsSelect
            label="点击路径时"
            hint="接管后，路径在「远程文件」查看器里打开，读的是这台主机上的文件。任何模式下 Alt+点击 都会用查看器打开。"
            value={values.linkMode}
            options={LINK_MODES}
            onValueChange={(linkMode) => void save({ linkMode })}
          />
        </SettingsCard>
        {host ? (
          <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>
            这台主机：{host.user}@{host.hostname}（{host.platform}）。当前客户端：{here ?? "未知"}
            {remote === null ? "" : remote ? "，判定为远程，自动模式会接管聊天里的路径。" : "，判定为同一台电脑，自动模式只接管 Paseo 自己打不开的路径（工作区外的、Windows 绝对路径）。"}
          </Text>
        ) : null}
      </SettingsSection>
      <SettingsSection title="在编辑器中打开">
        <SettingsCard>
          <SettingsSelect
            label="编辑器"
            value={values.editor}
            options={EDITORS}
            onValueChange={(editor) => void save({ editor })}
          />
          <SettingsInput
            label="这台主机的 SSH 别名"
            hint="客户端电脑 ~/.ssh/config 里指向这台主机的 Host 名，例如 my-mac。留空则不显示该按钮的功能。"
            initialValue={values.sshAlias}
            placeholder="my-mac"
            onChangeText={setAlias}
          />
          <SettingsAction
            label="保存别名"
            actionLabel="保存"
            disabled={alias === null || alias.trim() === values.sshAlias}
            onPress={() => void save({ sshAlias: (alias ?? "").trim() })}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="SSH 主机">
        <SettingsCard>
          <SettingsInput
            label="SSH 配置文件"
            hint="在这台主机上用来列出和连接 SSH 主机的 ssh_config（会跟随 Include）。留空用 ~/.ssh/config。连接用免密登录；需要密码的主机先在终端里登录并保持主连接。"
            initialValue={values.sshConfig}
            placeholder="~/.ssh/config"
            onChangeText={setSshConfig}
          />
          <SettingsAction
            label="保存配置文件路径"
            actionLabel="保存"
            disabled={sshConfig === null || sshConfig.trim() === values.sshConfig}
            onPress={() => void save({ sshConfig: (sshConfig ?? "").trim() })}
          />
        </SettingsCard>
        <Text style={{ color: hosts.data?.error ? c.statusDanger : c.foregroundMuted, fontSize: 12 }}>
          {hosts.isLoading
            ? "读取中…"
            : hosts.data
              ? hosts.data.error || `${hosts.data.configFile}：${hosts.data.hosts.length} 台主机`
              : ""}
        </Text>
      </SettingsSection>
      <SettingsSection title="显示">
        <SettingsCard>
          <SettingsSwitch
            label="目录视图默认显示点文件"
            value={values.showHidden}
            onValueChange={(showHidden) => void save({ showHidden })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
