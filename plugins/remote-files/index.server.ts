import type { PluginServerContext } from "@getpaseo/plugin/server";
import os from "node:os";
import { listDirectory, readPath, readServerId, remoteList, remoteRead } from "./server/files";
import { closeAllSessions, defaultConfigPath, listSshHosts } from "./server/ssh";
import { behaviorSettings, hostInfoRpc, listRpc, readRpc, sshHostsRpc, type BehaviorSettings } from "./shared/contracts";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(behaviorSettings);

  async function values(): Promise<BehaviorSettings> {
    const state = await settings.read();
    return state.status === "ready" ? state.values : behaviorSettings.schema.parse({});
  }

  server.handle(hostInfoRpc, async () => {
    let user = "";
    try {
      user = os.userInfo().username;
    } catch {
      user = process.env.USER ?? process.env.USERNAME ?? "";
    }
    return {
      serverId: await readServerId(),
      hostname: os.hostname(),
      user,
      home: os.homedir(),
      platform: process.platform,
      settings: await values(),
    };
  });

  server.handle(sshHostsRpc, async () => {
    const configFile = (await values()).sshConfig.trim() || defaultConfigPath();
    return { configFile, ...(await listSshHosts(configFile)) };
  });

  server.handle(listRpc, async ({ host, ...input }) =>
    host ? remoteList({ ...input, host, configFile: (await values()).sshConfig }) : listDirectory(input),
  );
  server.handle(readRpc, async ({ host, ...input }) =>
    host ? remoteRead({ ...input, host, configFile: (await values()).sshConfig }) : readPath(input),
  );

  return () => closeAllSessions();
}
