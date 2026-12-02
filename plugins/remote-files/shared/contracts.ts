import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * How chat path links behave, and the optional "open in VS Code / Cursor over Remote-SSH" button.
 * Stored on the daemon, so every client of this host shares it.
 */
export const behaviorSettings = defineSettings({
  id: "behavior",
  scope: "host",
  version: 1,
  schema: z.object({
    /** auto: take over chat path links only when this client is on another computer than the host. */
    linkMode: z.enum(["auto", "always", "off"]).default("auto"),
    /** SSH alias of this host as seen from the client computer, e.g. "my-mac". */
    sshAlias: z.string().default(""),
    editor: z.enum(["vscode", "cursor"]).default("vscode"),
    showHidden: z.boolean().default(false),
    /** ssh_config used to list and reach SSH hosts; empty means ~/.ssh/config. */
    sshConfig: z.string().default(""),
  }),
});
export type BehaviorSettings = z.output<typeof behaviorSettings.schema>;

const settingsValues = z.object({
  linkMode: z.enum(["auto", "always", "off"]),
  sshAlias: z.string(),
  editor: z.enum(["vscode", "cursor"]),
  showHidden: z.boolean(),
  sshConfig: z.string(),
});

export const hostInfoRpc = defineRpc({
  name: "remotefiles.info",
  input: z.object({}),
  output: z.object({
    serverId: z.string(),
    hostname: z.string(),
    user: z.string(),
    home: z.string(),
    platform: z.string(),
    settings: settingsValues,
  }),
});

export const entrySchema = z.object({
  name: z.string(),
  path: z.string(),
  kind: z.enum(["dir", "file", "other"]),
  link: z.boolean(),
  size: z.number(),
  mtimeMs: z.number(),
});
export type Entry = z.output<typeof entrySchema>;

export const listRpc = defineRpc({
  name: "remotefiles.list",
  input: z.object({
    /** An SSH alias from the host's ssh_config; empty or missing reads the host itself. */
    host: z.string().optional(),
    path: z.string(),
    cwd: z.string().optional(),
    hidden: z.boolean().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
    path: z.string(),
    parent: z.string().nullable(),
    entries: z.array(entrySchema),
    total: z.number(),
    truncated: z.boolean(),
    message: z.string(),
  }),
});

export const readRpc = defineRpc({
  name: "remotefiles.read",
  input: z.object({
    host: z.string().optional(),
    path: z.string(),
    cwd: z.string().optional(),
    full: z.boolean().optional(),
  }),
  output: z.object({
    path: z.string(),
    parent: z.string().nullable(),
    kind: z.enum(["text", "image", "binary", "dir", "missing", "error"]),
    size: z.number(),
    mtimeMs: z.number(),
    text: z.string(),
    dataUri: z.string(),
    truncated: z.boolean(),
    message: z.string(),
    preview: z.boolean().optional(),
    previewSize: z.number().optional(),
  }),
});
export type ReadResult = z.output<typeof readRpc.output>;

export const sshHostsRpc = defineRpc({
  name: "remotefiles.sshhosts",
  input: z.object({}),
  output: z.object({
    configFile: z.string(),
    hosts: z.array(z.object({ alias: z.string(), detail: z.string() })),
    error: z.string(),
  }),
});
export type SshHostInfo = z.output<typeof sshHostsRpc.output>["hosts"][number];
