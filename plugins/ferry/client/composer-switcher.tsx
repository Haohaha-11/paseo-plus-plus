import { useEffect, useMemo, useState } from "react";
import { useComposer, usePaseo, useRpc, type PluginClientContext } from "@getpaseo/plugin/client";
import { Select } from "@getpaseo/plugin/client/ui";
import { providersRpc, startRpc, waitRpc, type ProviderSummary, type StartOutput } from "../shared/rpc";

const NONCE_KEY = "ferry._switchNonce";

const newRequestId = () => `sw${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function defaultModelLabel(provider: ProviderSummary): string {
  const def = provider.models.find((m) => m.isDefault) ?? provider.models[0];
  return def ? def.label : provider.id;
}

function refusalMessage(code: string): string {
  switch (code) {
    case "errors.noHistory":
      return "当前会话还没有对话记录，无需继承上下文，直接新建目标 Provider 会话即可";
    case "errors.running":
      return "当前会话正在生成中，请等本轮结束或先停止后再切换";
    case "errors.sameProvider":
      return "已经在当前 Provider 上了";
    case "errors.unavailable":
      return "目标 Provider 当前不可用";
    default:
      return `切换失败（${code}）`;
  }
}

export function ComposerProviderSwitch({ client }: { client: PluginClientContext }) {
  const composer = useComposer();
  const paseo = usePaseo();
  const fetchProviders = useRpc(providersRpc);
  const startMove = useRpc(startRpc);
  const waitMove = useRpc(waitRpc);

  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [switching, setSwitching] = useState(false);

  const currentProvider = composer.agent.provider;
  const currentModel = composer.agent.model;

  useEffect(() => {
    if (composer.context !== "agent") return;
    let active = true;
    void fetchProviders({})
      .then((res) => {
        if (active) setProviders(res.providers);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [composer.context, currentProvider, fetchProviders]);

  const options = useMemo(() => {
    if (!currentProvider) return [];
    const list = providers.filter((p) => p.ready || p.id === currentProvider);
    if (!list.some((p) => p.id === currentProvider)) {
      return [
        { value: currentProvider, label: currentProvider, description: currentModel ?? "当前" },
        ...list.map((p) => ({
          value: p.id,
          label: p.label,
          description: defaultModelLabel(p),
        })),
      ];
    }
    return list.map((p) => {
      const isCurrent = p.id === currentProvider;
      const desc = isCurrent ? `当前 · ${currentModel ?? defaultModelLabel(p)}` : defaultModelLabel(p);
      return {
        value: p.id,
        label: p.label,
        description: desc,
      };
    });
  }, [providers, currentProvider, currentModel]);

  if (composer.context !== "agent" || !currentProvider || options.length <= 1) {
    return null;
  }

  const handleChange = async ({ value: targetProviderId }: { value: string }) => {
    if (!targetProviderId || targetProviderId === currentProvider || switching) return;
    setSwitching(true);
    try {
      // Stamp a unique nonce on this exact agent so we resolve its agentId unambiguously.
      const nonce = `ferry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      await composer.setMetadata({ [NONCE_KEY]: nonce });
      let agentId: string | null = null;
      try {
        let cursor: string | undefined;
        for (let page = 0; page < 10 && !agentId; page += 1) {
          const res = await paseo.agents.list(cursor ? { page: { cursor, limit: 100 } } : { page: { limit: 100 } });
          for (const entry of res.entries) {
            const meta = (entry.agent as { metadata?: Record<string, unknown> }).metadata;
            if (meta?.[NONCE_KEY] === nonce) {
              agentId = entry.agent.id;
              break;
            }
          }
          cursor = res.pageInfo?.hasMore ? (res.pageInfo.nextCursor ?? undefined) : undefined;
          if (!cursor) break;
        }
      } finally {
        void composer.setMetadata({ [NONCE_KEY]: null }).catch(() => undefined);
      }

      if (!agentId) {
        throw new Error("未能定位当前会话，请稍后重试");
      }

      const draftText = composer.prompt.trim();
      let output: StartOutput = await startMove({
        requestId: newRequestId(),
        agentId,
        target: targetProviderId,
        ...(draftText ? { message: draftText } : {}),
        stopRunning: false,
      });

      while (output.status === "pending") {
        output = await waitMove({ opId: output.opId });
      }

      if (output.status === "done") {
        if (draftText) {
          composer.setPrompt("");
        }
        const nextAgentId = output.result.agentId;
        // Focus the new agent's composer directly so Paseo switches tabs seamlessly.
        let focused = false;
        for (let attempt = 0; attempt < 25; attempt += 1) {
          const [targetComposer] = client.composers({ agentId: nextAgentId });
          if (targetComposer) {
            await targetComposer.focus().catch(() => undefined);
            focused = true;
            break;
          }
          await sleep(120);
        }
        if (!focused) {
          client.openScreen({ screenId: "ferry", params: { open: nextAgentId } });
        }
        return;
      }

      if (output.status === "running") {
        throw new Error(refusalMessage("errors.running"));
      }
      throw new Error(refusalMessage(output.reason.code));
    } finally {
      setSwitching(false);
    }
  };

  return (
    <Select
      title="切换 Provider"
      icon="ArrowLeftRight"
      value={currentProvider}
      options={options}
      disabled={switching}
      onValueChange={handleChange}
    />
  );
}
