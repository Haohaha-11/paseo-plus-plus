import { useRpc, type PluginClientContext, type PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { GpuScreen } from "./client/GpuScreen";
import { SettingsScreen } from "./client/SettingsScreen";
import { sidebarSummaryRpc } from "./shared/contracts";

const TITLE = "能用的卡";

function GpuSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  const fetchSummary = useRpc(sidebarSummaryRpc);
  const summary = useQuery({
    queryKey: ["gpu-board", "sidebar-summary"],
    queryFn: () => fetchSummary({}),
    refetchInterval: 30_000,
  });

  const data = summary.data;
  const label = data?.hasData
    ? `${TITLE} · ${data.immediateFree}+${data.torchFree}空`
    : TITLE;

  return (
    <SidebarRow
      icon="Cpu"
      label={label}
      active={currentScreen?.screenId === "home"}
      onPress={() => openScreen({ screenId: "home" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    client.addScreen({ id: "home", title: TITLE, Component: GpuScreen }),
    client.addSidebarHeaderItem({ id: "home", title: TITLE, Component: GpuSidebarItem }),
    client.addSettingsScreen({ id: "config", title: TITLE, icon: "Cpu", Component: SettingsScreen }),
    client.addCommandCenterItem({
      id: "open",
      title: `打开 ${TITLE}`,
      icon: "Cpu",
      keywords: ["gpu", "card", "卡", "显卡", "算力", "onething", "4090", "ebcloud", "a800", "nyu", "torch", "maxwell"],
      context: "global",
      onSelect({ openScreen }) {
        openScreen({ screenId: "home" });
      },
    }),
  ];

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
