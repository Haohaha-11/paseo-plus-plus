import type { PluginServerContext } from "@getpaseo/plugin/server";
import { gpuSettings, sidebarSummaryRpc, snapshotRpc, type GpuSettings } from "./shared/contracts";
import { GpuMonitorService } from "./server/service";

export default function contribute(server: PluginServerContext) {
  const settingsStore = server.registerSettings(gpuSettings);
  const service = new GpuMonitorService();

  async function readSettings(): Promise<GpuSettings> {
    const state = await settingsStore.read();
    return state.status === "ready" ? state.values : gpuSettings.schema.parse({});
  }

  server.handle(snapshotRpc, async (input) => {
    const cfg = await readSettings();
    return service.getSnapshot(cfg, { refresh: input.refresh, scope: input.scope });
  });

  server.handle(sidebarSummaryRpc, async () => service.getSidebarSummary());

  // Start periodic background polling on the daemon so opening the screen never waits.
  void readSettings().then((cfg) => {
    service.startBackgroundPolling(readSettings, cfg.refreshIntervalSec);
  });

  const unsubscribe = settingsStore.subscribe((state) => {
    if (state.status === "ready") {
      service.updatePollingInterval(state.values.refreshIntervalSec);
    }
  });

  return () => {
    unsubscribe();
    service.stop();
  };
}
