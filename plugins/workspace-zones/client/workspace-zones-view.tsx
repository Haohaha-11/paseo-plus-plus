import type {
  PluginProjectSnapshot,
  PluginTheme,
  PluginWorkspaceSnapshot,
} from "@getpaseo/plugin";
import {
  useHosts,
  usePaseo,
  useProject,
  useProjects,
  useSettings,
  useTranslation,
  useWorkspace,
  useWorkspaces,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import {
  DEFAULT_ZONE_SETTINGS,
  STATUS_ZONE_IDS,
  USER_ZONE_COLORS,
  USER_ZONE_ICONS,
  applyCustomZoneReorder,
  applyZoneOrderMove,
  createUserZoneId,
  formatRelativeTime,
  getProjectBadgeColor,
  getProjectInitial,
  hexToSoftFill,
  isCustomZone,
  isReservedZoneName,
  isStatusZone,
  isUserZoneId,
  resolveCustomZoneOrder,
  resolveWorkspaceZone,
  workspaceActivityMs,
  zoneSettings,
  type BuiltinZoneId,
  type CustomZoneId,
  type StatusZoneId,
  type UserZone,
  type UserZoneId,
  type WorkspaceZonesSettings,
  type ZoneId,
} from "../shared/zones";
import { useFontSizer } from "./font-scale";
import { messages } from "./i18n";
import {
  applyWorkspaceZoneMutation,
  registerCreateZoneOpener,
  setRegisteredUserZones,
} from "./move-workspace";
import {
  attachSidebarDragController,
  makeRowTestId,
  makeZoneHeaderTestId,
  makeZoneTestId,
  type DragDropPayload,
  type DragPreviewState,
  type ZoneDragPreviewState,
  type ZoneDropPayload,
} from "./web";

const SCROLL_ROOT_TEST_ID = "wsz-scroll-root";

interface ZonePresentation {
  icon: string;
  labelKey:
    | "zonePinned"
    | "zoneReviewLater"
    | "zoneKeepGoing"
    | "zoneNeedsInput"
    | "zoneFailed"
    | "zoneAttention"
    | "zoneRunning"
    | "zoneDone";
  alwaysVisible: boolean;
  tint: (theme: PluginTheme) => string;
  softFill: string;
}

const ZONE_META: Record<BuiltinZoneId, ZonePresentation> = {
  pinned: {
    icon: "Pin",
    labelKey: "zonePinned",
    alwaysVisible: true,
    tint: () => "#D97706",
    softFill: "rgba(217, 119, 6, 0.09)",
  },
  review_later: {
    icon: "Bookmark",
    labelKey: "zoneReviewLater",
    alwaysVisible: true,
    tint: () => "#7C3AED",
    softFill: "rgba(124, 58, 237, 0.09)",
  },
  keep_going: {
    icon: "Play",
    labelKey: "zoneKeepGoing",
    alwaysVisible: true,
    tint: () => "#0284C7",
    softFill: "rgba(2, 132, 199, 0.09)",
  },
  needs_input: {
    icon: "CircleAlert",
    labelKey: "zoneNeedsInput",
    alwaysVisible: false,
    tint: (theme) => theme.colors.statusWarning,
    softFill: "rgba(245, 158, 11, 0.09)",
  },
  failed: {
    icon: "CircleX",
    labelKey: "zoneFailed",
    alwaysVisible: false,
    tint: (theme) => theme.colors.statusDanger,
    softFill: "rgba(239, 68, 68, 0.09)",
  },
  attention: {
    icon: "CircleCheck",
    labelKey: "zoneAttention",
    alwaysVisible: true,
    tint: (theme) => theme.colors.statusSuccess,
    softFill: "rgba(16, 185, 129, 0.09)",
  },
  running: {
    icon: "CircleDot",
    labelKey: "zoneRunning",
    alwaysVisible: true,
    tint: (theme) => theme.colors.accent,
    softFill: "rgba(59, 130, 246, 0.09)",
  },
  done: {
    icon: "CircleCheck",
    labelKey: "zoneDone",
    alwaysVisible: true,
    tint: (theme) => theme.colors.foregroundMuted,
    softFill: "rgba(128, 128, 128, 0.09)",
  },
};

function statusDotColor(indicator: StatusZoneId, theme: PluginTheme): string {
  switch (indicator) {
    case "needs_input":
      return theme.colors.statusWarning;
    case "failed":
      return theme.colors.statusDanger;
    case "attention":
      return theme.colors.statusSuccess;
    case "running":
      return theme.colors.accent;
    case "done":
      return theme.colors.foregroundMuted;
  }
}

function statusTagKey(
  indicator: StatusZoneId,
):
  | "statusTagNeedsInput"
  | "statusTagFailed"
  | "statusTagAttention"
  | "statusTagRunning"
  | "statusTagDone" {
  switch (indicator) {
    case "needs_input":
      return "statusTagNeedsInput";
    case "failed":
      return "statusTagFailed";
    case "attention":
      return "statusTagAttention";
    case "running":
      return "statusTagRunning";
    case "done":
      return "statusTagDone";
  }
}

function formatHostChipLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "";
  return trimmed;
}

interface WorkspaceRowItemProps {
  reference: WorkspaceRef;
  zoneId: ZoneId;
  index: number;
  view: PluginSidebarViewProps;
  isZh: boolean;
  hostLabel: string | null;
  showHostLabel: boolean;
  isDraggingThis: boolean;
  isRenaming: boolean;
  renameDraft: string;
  onChangeRenameDraft: (text: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onOpenMenu: (workspace: PluginWorkspaceSnapshot, zoneId: ZoneId) => void;
  registerSnapshot: (key: string, snapshot: PluginWorkspaceSnapshot | null) => void;
  actionsMenuLabel: string;
  getStatusTagLabel: (indicator: StatusZoneId) => string;
}

function WorkspaceRowItem({
  reference,
  zoneId,
  index,
  view,
  isZh,
  hostLabel,
  showHostLabel,
  isDraggingThis,
  isRenaming,
  renameDraft,
  onChangeRenameDraft,
  onCommitRename,
  onCancelRename,
  onOpenMenu,
  registerSnapshot,
  actionsMenuLabel,
  getStatusTagLabel,
}: WorkspaceRowItemProps) {
  const workspace = useWorkspace(reference);
  const fs = useFontSizer();
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    registerSnapshot(reference.key, workspace);
    return () => {
      registerSnapshot(reference.key, null);
    };
  }, [reference.key, workspace, registerSnapshot]);

  const isSelected = view.active.workspace?.key === reference.key;

  const openWorkspace = useCallback(() => {
    if (isRenaming) return;
    view.navigation.openWorkspace(reference);
  }, [isRenaming, view.navigation, reference]);

  const handleLongPress = useCallback(() => {
    if (!workspace) return;
    onOpenMenu(workspace, zoneId);
  }, [workspace, onOpenMenu, zoneId]);

  if (!workspace) return null;

  const title = workspace.title ?? workspace.name;
  const projectName = workspace.projectDisplayName || workspace.name;
  const badgeBg = getProjectBadgeColor(projectName);
  const initial = getProjectInitial(projectName);
  const relTime = formatRelativeTime(
    workspace.lastPromptAt ?? workspace.statusEnteredAt ?? workspace.createdAt,
    isZh,
  );
  const inCustomZone = isCustomZone(zoneId);
  const liveColor = statusDotColor(workspace.indicator, view.theme);
  const showInlineStatusTag =
    inCustomZone && workspace.indicator !== "done";

  const rowBg = isSelected
    ? view.theme.colors.surface2
    : hovered
      ? view.theme.colors.surface1
      : "transparent";

  return (
    <View
      testID={makeRowTestId(zoneId, reference.key, index)}
      style={{
        opacity: isDraggingThis ? 0.35 : 1,
        marginHorizontal: 6,
        marginVertical: 1,
        borderRadius: 8,
        backgroundColor: rowBg,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} (${projectName})`}
        onPress={openWorkspace}
        onLongPress={handleLongPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          paddingHorizontal: 8,
          paddingVertical: view.layout.compact ? 8 : 6,
          gap: 8,
          minHeight: view.layout.compact ? 44 : 40,
        }}
      >
        {/* Left project badge with live status dot */}
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 5,
            backgroundColor: badgeBg,
            alignItems: "center",
            justifyContent: "center",
            marginTop: 2,
            flexShrink: 0,
          }}
        >
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: fs(10.5),
              fontWeight: "700",
              lineHeight: fs(13),
            }}
          >
            {initial}
          </Text>
          {workspace.indicator !== "done" ? (
            <View
              style={{
                position: "absolute",
                right: -2,
                bottom: -2,
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: liveColor,
                borderWidth: 1.5,
                borderColor: isSelected
                  ? view.theme.colors.surface2
                  : view.theme.colors.surface0,
              }}
            />
          ) : null}
        </View>

        {/* Main content: title + metadata line */}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            {isRenaming ? (
              <View
                testID={`wsz-nodrag-rename-${reference.id}`}
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <TextInput
                  autoFocus
                  value={renameDraft}
                  onChangeText={onChangeRenameDraft}
                  onSubmitEditing={onCommitRename}
                  onBlur={onCommitRename}
                  returnKeyType="done"
                  style={{
                    flex: 1,
                    minHeight: 22,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 5,
                    borderWidth: 1,
                    borderColor: view.theme.colors.accent,
                    backgroundColor: view.theme.colors.surface0,
                    color: view.theme.colors.foreground,
                    fontSize: fs(12.5),
                    lineHeight: fs(16),
                  }}
                />
                <Pressable
                  testID={`wsz-nodrag-cancel-rename-${reference.id}`}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel rename"
                  onPress={onCancelRename}
                  style={{ padding: 2 }}
                >
                  <Icon name="X" size={fs(12)} color={view.theme.colors.foregroundMuted} />
                </Pressable>
              </View>
            ) : (
              <>
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    color: view.theme.colors.foreground,
                    fontSize: fs(12.5),
                    fontWeight: isSelected ? "600" : "500",
                    lineHeight: fs(17),
                  }}
                >
                  {title}
                </Text>

                {hovered || view.layout.compact ? (
                  <Pressable
                    testID={`wsz-nodrag-menu-${reference.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={actionsMenuLabel}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    onPress={(event) => {
                      event.stopPropagation();
                      onOpenMenu(workspace, zoneId);
                    }}
                    style={{
                      width: 20,
                      height: 18,
                      borderRadius: 4,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon
                      name="Ellipsis"
                      size={fs(13)}
                      color={view.theme.colors.foregroundMuted}
                    />
                  </Pressable>
                ) : relTime ? (
                  <Text
                    style={{
                      color: view.theme.colors.foregroundMuted,
                      fontSize: fs(11),
                      lineHeight: fs(15),
                      flexShrink: 0,
                    }}
                  >
                    {relTime}
                  </Text>
                ) : null}
              </>
            )}
          </View>

          {/* Meta line: folder + project + host + live status tag when in custom zone */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              flexWrap: "nowrap",
            }}
          >
            <Icon name="Folder" size={fs(10.5)} color={view.theme.colors.foregroundMuted} />
            <Text
              numberOfLines={1}
              style={{
                color: view.theme.colors.foregroundMuted,
                fontSize: fs(11),
                lineHeight: fs(14),
                flexShrink: 1,
              }}
            >
              {projectName}
            </Text>

            {showHostLabel && hostLabel ? (
              <>
                <Text
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(10.5),
                  }}
                >
                  ·
                </Text>
                <Icon name="Monitor" size={fs(10)} color={view.theme.colors.foregroundMuted} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(10.5),
                    lineHeight: fs(14),
                    flexShrink: 1,
                  }}
                >
                  {hostLabel}
                </Text>
              </>
            ) : null}

            {showInlineStatusTag ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 3,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  borderRadius: 4,
                  backgroundColor: view.theme.colors.surface2,
                  flexShrink: 0,
                }}
              >
                <View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: liveColor,
                  }}
                />
                <Text
                  style={{
                    color: liveColor,
                    fontSize: fs(9.5),
                    fontWeight: "600",
                    lineHeight: fs(12),
                  }}
                >
                  {getStatusTagLabel(workspace.indicator)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function InsertionLine({ color }: { color: string }) {
  return (
    <View
      style={{
        height: 2,
        marginHorizontal: 10,
        marginVertical: 1,
        borderRadius: 1,
        backgroundColor: color,
      }}
    />
  );
}

function ZoneInsertionLine({ color }: { color: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        marginHorizontal: 8,
        marginVertical: 2,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
          marginRight: -1,
        }}
      />
      <View
        style={{
          flex: 1,
          height: 2.5,
          borderRadius: 1.5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

function DragGripDots({ color, visible }: { color: string; visible: boolean }) {
  return (
    <View
      style={{
        width: 8,
        height: 12,
        justifyContent: "space-between",
        paddingVertical: 1,
        opacity: visible ? 0.7 : 0.25,
        flexShrink: 0,
      }}
    >
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: color }} />
          <View style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: color }} />
        </View>
      ))}
    </View>
  );
}

interface ProjectPickerRowProps {
  reference: ProjectRef;
  selected: boolean;
  hostLabel: string | null;
  showHostLabel: boolean;
  theme: PluginTheme;
  onSelect: (project: PluginProjectSnapshot) => void;
  onAutoSelect?: (project: PluginProjectSnapshot) => void;
}

function ProjectPickerRow({
  reference,
  selected,
  hostLabel,
  showHostLabel,
  theme,
  onSelect,
  onAutoSelect,
}: ProjectPickerRowProps) {
  const project = useProject(reference);
  const fs = useFontSizer();

  useEffect(() => {
    if (project && onAutoSelect) {
      onAutoSelect(project);
    }
  }, [project, onAutoSelect]);

  if (!project) return null;

  const badgeBg = getProjectBadgeColor(project.displayName);
  const initial = getProjectInitial(project.displayName);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={project.displayName}
      onPress={() => onSelect(project)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: selected ? theme.colors.surface2 : theme.colors.surface1,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          backgroundColor: badgeBg,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: fs(10.5),
            fontWeight: "700",
            lineHeight: fs(13),
          }}
        >
          {initial}
        </Text>
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.foreground,
            fontSize: fs(12.5),
            fontWeight: selected ? "600" : "500",
          }}
        >
          {project.displayName}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: fs(10.5),
          }}
        >
          {showHostLabel && hostLabel ? `${hostLabel} · ${project.rootPath}` : project.rootPath}
        </Text>
      </View>

      {selected ? <Icon name="Check" size={fs(14)} color={theme.colors.accent} /> : null}
    </Pressable>
  );
}

interface ExistingWorkspaceOptionRowProps {
  reference: WorkspaceRef;
  sourceZone: ZoneId;
  sourceZoneLabel: string;
  query: string;
  hostLabel: string | null;
  showHostLabel: boolean;
  theme: PluginTheme;
  onAdd: (workspace: PluginWorkspaceSnapshot, sourceZone: ZoneId) => void;
}

function ExistingWorkspaceOptionRow({
  reference,
  sourceZone,
  sourceZoneLabel,
  query,
  hostLabel,
  showHostLabel,
  theme,
  onAdd,
}: ExistingWorkspaceOptionRowProps) {
  const ws = useWorkspace(reference);
  const fs = useFontSizer();
  if (!ws) return null;

  const title = ws.title ?? ws.name;
  const projectName = ws.projectDisplayName || ws.name;
  if (query) {
    const haystack = `${title} ${ws.name} ${projectName} ${hostLabel ?? ""}`.toLowerCase();
    if (!haystack.includes(query)) return null;
  }

  const badgeBg = getProjectBadgeColor(projectName);
  const initial = getProjectInitial(projectName);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => onAdd(ws, sourceZone)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          backgroundColor: badgeBg,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: fs(10.5),
            fontWeight: "700",
            lineHeight: fs(13),
          }}
        >
          {initial}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.foreground,
            fontSize: fs(12.5),
            fontWeight: "500",
          }}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: fs(10.5),
          }}
        >
          {showHostLabel && hostLabel
            ? `${projectName} · ${hostLabel} · ${sourceZoneLabel}`
            : `${projectName} · ${sourceZoneLabel}`}
        </Text>
      </View>
      <Icon name="Plus" size={fs(14)} color={theme.colors.accent} />
    </Pressable>
  );
}

export function WorkspaceZonesSidebar(view: PluginSidebarViewProps) {
  const paseo = usePaseo();
  const fs = useFontSizer();
  const hosts = useHosts();
  const toast = useToast();
  const { t, locale } = useTranslation(messages);
  const isZh = locale.toLowerCase().startsWith("zh");

  const settingsState = useSettings(zoneSettings);
  const [localSettings, setLocalSettings] = useState<WorkspaceZonesSettings | null>(null);
  const effectiveSettings =
    localSettings ??
    (settingsState.status === "ready" ? settingsState.values : DEFAULT_ZONE_SETTINGS);

  // Sync local mirror whenever persisted settings update from disk/other tabs.
  useEffect(() => {
    if (settingsState.status === "ready") {
      setLocalSettings(settingsState.values);
    }
  }, [settingsState]);

  const settingsRef = useRef(settingsState);
  settingsRef.current = settingsState;
  const effectiveSettingsRef = useRef(effectiveSettings);
  effectiveSettingsRef.current = effectiveSettings;

  // Serialize settings writes to prevent revision conflicts during rapid interactions.
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const persistSettings = useCallback(
    (updater: (current: WorkspaceZonesSettings) => WorkspaceZonesSettings) => {
      const next = updater(effectiveSettingsRef.current);
      effectiveSettingsRef.current = next;
      setLocalSettings(next);

      saveChainRef.current = saveChainRef.current
        .then(async () => {
          const latest = settingsRef.current;
          if (latest.status !== "ready") return;
          const ok = await latest.save(next, latest.revision);
          if (!ok) {
            await latest.reload();
            const refreshed = settingsRef.current;
            if (refreshed.status === "ready") {
              await refreshed.save(effectiveSettingsRef.current, refreshed.revision);
            }
          }
        })
        .catch(() => {});
    },
    [],
  );

  // Optimistic zone overrides while setPinned/setLabel RPCs are in flight.
  const [pendingMoves, setPendingMoves] = useState<Record<string, ZoneId>>({});
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [zoneDragPreview, setZoneDragPreview] = useState<ZoneDragPreviewState | null>(null);

  // Search & filter state.
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const normalizedQuery = searchText.trim().toLowerCase();

  // Inline rename state.
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Action modal state (opened via right-click, `···`, or mobile long-press).
  const [menuTarget, setMenuTarget] = useState<{
    workspace: PluginWorkspaceSnapshot;
    zoneId: ZoneId;
  } | null>(null);

  // Hover state for user-zone headers (reveals the edit button on desktop).
  const [hoveredZoneHeader, setHoveredZoneHeader] = useState<ZoneId | null>(null);

  // Add-workspace-to-zone modal state (triggered by `+` on any custom zone header).
  const [addWsTarget, setAddWsTarget] = useState<ZoneId | null>(null);
  const [addWsTab, setAddWsTab] = useState<"new" | "existing">("new");
  const [selectedProject, setSelectedProject] = useState<PluginProjectSnapshot | null>(null);
  const [newWsTitle, setNewWsTitle] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);
  const [existingFilter, setExistingFilter] = useState("");
  const [hoveredAddBtnZone, setHoveredAddBtnZone] = useState<ZoneId | null>(null);

  // Create / edit custom named zone modal state.
  const [zoneEditor, setZoneEditor] = useState<
    | {
        mode: "create";
        name: string;
        icon: string;
        color: string;
        error: string | null;
        pendingWorkspace?: { workspace: PluginWorkspaceSnapshot; sourceZone: ZoneId } | null;
      }
    | {
        mode: "edit";
        zoneId: UserZoneId;
        originalName: string;
        name: string;
        icon: string;
        color: string;
        error: string | null;
      }
    | null
  >(null);

  const userZones = effectiveSettings.userZones;
  const userZonesRef = useRef<readonly UserZone[]>(userZones);
  userZonesRef.current = userZones;

  useEffect(() => {
    setRegisteredUserZones(userZones);
  }, [userZones]);

  const userZoneMap = useMemo(() => {
    const map = new Map<UserZoneId, UserZone>();
    for (let i = 0; i < userZones.length; i += 1) {
      const uz = userZones[i];
      map.set(uz.id as UserZoneId, uz);
    }
    return map;
  }, [userZones]);

  const allCustomZoneIds = useMemo<readonly CustomZoneId[]>(
    () => resolveCustomZoneOrder(effectiveSettings.customZoneOrder, userZones),
    [effectiveSettings.customZoneOrder, userZones],
  );

  const allZoneIds = useMemo<readonly ZoneId[]>(
    () => [...allCustomZoneIds, ...STATUS_ZONE_IDS],
    [allCustomZoneIds],
  );

  // Live map of rendered workspace snapshots keyed by WorkspaceRef.key.
  const snapshotMapRef = useRef<Map<string, PluginWorkspaceSnapshot>>(new Map());
  const registerSnapshot = useCallback(
    (key: string, snapshot: PluginWorkspaceSnapshot | null) => {
      if (snapshot) {
        snapshotMapRef.current.set(key, snapshot);
      } else {
        snapshotMapRef.current.delete(key);
      }
    },
    [],
  );

  // Host metadata lookup.
  const hostMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hosts) {
      map.set(h.serverId, formatHostChipLabel(h.label));
    }
    return map;
  }, [hosts]);

  const activeHostFilter = useMemo(() => {
    if (!effectiveSettings.hostFilter) return null;
    return hosts.some((h) => h.serverId === effectiveSettings.hostFilter)
      ? effectiveSettings.hostFilter
      : null;
  }, [effectiveSettings.hostFilter, hosts]);

  const showHostBadges = hosts.length > 1 && !activeHostFilter;

  const projectRefs = useProjects({
    hosts: activeHostFilter ? [activeHostFilter] : undefined,
  });

  // Build quick lookup maps for intra-zone manual order.
  const zoneOrderMaps = useMemo(() => {
    const maps = new Map<ZoneId, Map<string, number>>();
    for (const zoneId of allZoneIds) {
      const list = effectiveSettings.zoneOrder[zoneId];
      if (!list || list.length === 0) continue;
      const orderMap = new Map<string, number>();
      for (let i = 0; i < list.length; i += 1) {
        orderMap.set(list[i], i);
      }
      maps.set(zoneId, orderMap);
    }
    return maps;
  }, [allZoneIds, effectiveSettings.zoneOrder]);

  const groups = useWorkspaces({
    hosts: activeHostFilter ? [activeHostFilter] : undefined,
    where: (ws) => {
      if (ws.background || ws.archivingAt) return false;
      if (normalizedQuery) {
        const hostName = hostMap.get(ws.hostId) ?? "";
        const haystack =
          `${ws.title ?? ""} ${ws.name} ${ws.projectDisplayName} ${ws.branch ?? ""} ${hostName}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    },
    orderBy: (a, b) => {
      const zoneA = resolveWorkspaceZone(
        a,
        effectiveSettings.statusOverrides,
        pendingMoves,
        userZones,
      );
      const zoneB = resolveWorkspaceZone(
        b,
        effectiveSettings.statusOverrides,
        pendingMoves,
        userZones,
      );
      if (zoneA === zoneB) {
        const orderMap = zoneOrderMaps.get(zoneA);
        if (orderMap) {
          const ai = orderMap.get(a.ref.key);
          const bi = orderMap.get(b.ref.key);
          if (ai !== undefined && bi !== undefined) return ai - bi;
          if (ai !== undefined) return -1;
          if (bi !== undefined) return 1;
        }
      }
      return workspaceActivityMs(b) - workspaceActivityMs(a);
    },
    groupBy: (ws) =>
      resolveWorkspaceZone(ws, effectiveSettings.statusOverrides, pendingMoves, userZones),
  });

  const itemsByZone = useMemo(() => {
    const map = new Map<ZoneId, readonly WorkspaceRef[]>();
    for (const zoneId of allZoneIds) {
      map.set(zoneId, []);
    }
    for (const group of groups) {
      map.set(group.key as ZoneId, group.items);
    }
    return map;
  }, [allZoneIds, groups]);

  const itemsByZoneRef = useRef(itemsByZone);
  itemsByZoneRef.current = itemsByZone;

  const totalCount = useMemo(() => {
    let sum = 0;
    for (const list of itemsByZone.values()) sum += list.length;
    return sum;
  }, [itemsByZone]);

  const getZoneLabel = useCallback(
    (zoneId: ZoneId) => {
      if (isUserZoneId(zoneId)) {
        return userZoneMap.get(zoneId)?.name ?? zoneId;
      }
      return t(ZONE_META[zoneId].labelKey);
    },
    [t, userZoneMap],
  );

  const getZoneStyleMeta = useCallback(
    (zoneId: ZoneId): { icon: string; tint: string; softFill: string } => {
      if (isUserZoneId(zoneId)) {
        const uz = userZoneMap.get(zoneId);
        const color = uz?.color || USER_ZONE_COLORS[0];
        return {
          icon: uz?.icon || "Folder",
          tint: color,
          softFill: hexToSoftFill(color),
        };
      }
      const meta = ZONE_META[zoneId];
      return {
        icon: meta.icon,
        tint: meta.tint(view.theme),
        softFill: meta.softFill,
      };
    },
    [userZoneMap, view.theme],
  );

  const moveWorkspace = useCallback(
    async (
      workspace: PluginWorkspaceSnapshot,
      sourceZone: ZoneId,
      targetZone: ZoneId | "auto",
      insertIndex?: number,
      zonesOverride?: readonly UserZone[],
    ) => {
      const wsKey = workspace.ref.key;
      const resolvedTarget: ZoneId =
        targetZone === "auto" ? workspace.indicator : targetZone;
      const activeUserZones = zonesOverride ?? userZonesRef.current;

      // Update collapsed (auto-expand target zone when dropping into a collapsed zone).
      // Update manual ordering & statusOverrides in device settings.
      const currentTargetKeys = (itemsByZoneRef.current.get(resolvedTarget) ?? []).map(
        (ref) => ref.key,
      );

      persistSettings((prev) => {
        const nextCollapsed = prev.collapsed.filter((z) => z !== resolvedTarget);
        const nextStatusOverrides = { ...prev.statusOverrides };

        if (targetZone === "auto" || isCustomZone(resolvedTarget)) {
          delete nextStatusOverrides[wsKey];
        } else if (isStatusZone(resolvedTarget)) {
          if (resolvedTarget === workspace.indicator) {
            delete nextStatusOverrides[wsKey];
          } else {
            nextStatusOverrides[wsKey] = {
              zone: resolvedTarget,
              baseIndicator: workspace.indicator,
              baseStatusEnteredAt: workspace.statusEnteredAt ?? null,
            };
          }
        }

        const nextOrder =
          insertIndex !== undefined
            ? applyZoneOrderMove(
                prev.zoneOrder,
                wsKey,
                sourceZone,
                resolvedTarget,
                insertIndex,
                currentTargetKeys,
              )
            : sourceZone !== resolvedTarget
              ? applyZoneOrderMove(
                  prev.zoneOrder,
                  wsKey,
                  sourceZone,
                  resolvedTarget,
                  0,
                  currentTargetKeys,
                )
              : prev.zoneOrder;

        return {
          ...prev,
          collapsed: nextCollapsed,
          zoneOrder: nextOrder,
          statusOverrides: nextStatusOverrides,
        };
      });

      const needsNativeMutation =
        isCustomZone(resolvedTarget) ||
        isCustomZone(sourceZone) ||
        targetZone === "auto" ||
        Boolean(workspace.pinnedAt) ||
        workspace.labels.length > 0;

      const resolvedLabel = isUserZoneId(resolvedTarget)
        ? (activeUserZones.find((z) => z.id === resolvedTarget)?.name ?? getZoneLabel(resolvedTarget))
        : getZoneLabel(resolvedTarget);

      if (!needsNativeMutation) {
        if (sourceZone !== resolvedTarget) {
          toast.show(t("movedToast", { zone: resolvedLabel }));
        }
        return;
      }

      setPendingMoves((prev) => ({ ...prev, [wsKey]: resolvedTarget }));
      try {
        await applyWorkspaceZoneMutation({
          paseo,
          workspaceRef: workspace.ref,
          currentPinned: Boolean(workspace.pinnedAt),
          currentLabels: workspace.labels,
          targetZone,
          userZones: activeUserZones,
        });
        if (targetZone === "auto") {
          toast.show(t("restoredToast"));
        } else if (sourceZone !== resolvedTarget) {
          toast.show(t("movedToast", { zone: resolvedLabel }));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(t("moveFailedToast", { error: msg }));
      } finally {
        setPendingMoves((prev) => {
          const next = { ...prev };
          delete next[wsKey];
          return next;
        });
      }
    },
    [paseo, persistSettings, toast, t, getZoneLabel],
  );

  const handleDrop = useCallback(
    (payload: DragDropPayload) => {
      const workspace = snapshotMapRef.current.get(payload.workspaceKey);
      if (!workspace) return;

      // Dropping right back into the same position is a no-op.
      if (
        payload.sourceZone === payload.targetZone &&
        (payload.targetIndex === payload.sourceIndex ||
          payload.targetIndex === payload.sourceIndex + 1)
      ) {
        return;
      }

      const adjustedIndex =
        payload.sourceZone === payload.targetZone &&
        payload.targetIndex > payload.sourceIndex
          ? payload.targetIndex - 1
          : payload.targetIndex;

      void moveWorkspace(
        workspace,
        payload.sourceZone,
        payload.targetZone,
        adjustedIndex,
      );
    },
    [moveWorkspace],
  );

  const startRename = useCallback((workspaceKey: string) => {
    const ws = snapshotMapRef.current.get(workspaceKey);
    if (!ws) return;
    setRenamingKey(workspaceKey);
    setRenameDraft(ws.title ?? ws.name);
  }, []);

  const commitRename = useCallback(async () => {
    if (!renamingKey) return;
    const key = renamingKey;
    const nextTitle = renameDraft.trim();
    setRenamingKey(null);

    const ws = snapshotMapRef.current.get(key);
    if (!ws) return;
    const prevTitle = (ws.title ?? ws.name).trim();
    if (!nextTitle || nextTitle === prevTitle) return;

    try {
      await paseo.workspaces.ref(ws.ref).setTitle(nextTitle);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("renameFailedToast", { error: msg }));
    }
  }, [renamingKey, renameDraft, paseo, toast, t]);

  const cancelRename = useCallback(() => {
    setRenamingKey(null);
  }, []);

  const handleCopyWorkspaceId = useCallback(
    async (workspaceId: string) => {
      try {
        await copyText(workspaceId);
        toast.show(t("copiedWorkspaceId", { id: workspaceId }));
      } catch {
        toast.error(t("copyFailed"));
      }
    },
    [toast, t],
  );

  const handleArchive = useCallback(
    async (workspace: PluginWorkspaceSnapshot) => {
      try {
        await paseo.workspaces.ref(workspace.ref).archive();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(t("archiveFailedToast", { error: msg }));
      }
    },
    [paseo, toast, t],
  );

  const toggleZoneCollapsed = useCallback(
    (zoneId: ZoneId) => {
      persistSettings((prev) => ({
        ...prev,
        collapsed: prev.collapsed.includes(zoneId)
          ? prev.collapsed.filter((item) => item !== zoneId)
          : [...prev.collapsed, zoneId],
      }));
    },
    [persistSettings],
  );

  const cycleHostFilter = useCallback(() => {
    if (hosts.length <= 1) return;
    const ids: Array<string | null> = [null, ...hosts.map((h) => h.serverId)];
    const idx = ids.indexOf(activeHostFilter);
    const nextHost = ids[(idx + 1) % ids.length];
    persistSettings((prev) => ({ ...prev, hostFilter: nextHost }));
  }, [hosts, activeHostFilter, persistSettings]);

  const openCreateZone = useCallback(
    (pendingWorkspace?: { workspace: PluginWorkspaceSnapshot; sourceZone: ZoneId } | null) => {
      const nextColor =
        USER_ZONE_COLORS[userZonesRef.current.length % USER_ZONE_COLORS.length];
      setZoneEditor({
        mode: "create",
        name: "",
        icon: USER_ZONE_ICONS[0],
        color: nextColor,
        error: null,
        pendingWorkspace: pendingWorkspace ?? null,
      });
    },
    [],
  );

  const openAddWorkspaceToZone = useCallback(
    (zoneId: ZoneId) => {
      setAddWsTarget(zoneId);
      setAddWsTab(projectRefs.length > 0 ? "new" : "existing");
      setNewWsTitle("");
      setExistingFilter("");
      setCreatingWs(false);
      // Reset selectedProject so ProjectPickerRow auto-selects the active workspace's project or first project.
      setSelectedProject(null);
    },
    [projectRefs.length],
  );

  const activeWorkspaceProjectKey = useMemo(() => {
    const activeKey = view.active.workspace?.key;
    if (!activeKey) return null;
    return snapshotMapRef.current.get(activeKey)?.project.key ?? null;
  }, [view.active.workspace?.key]);

  const handleAutoSelectProject = useCallback(
    (project: PluginProjectSnapshot) => {
      setSelectedProject((prev) => {
        if (!prev) return project;
        if (activeWorkspaceProjectKey && project.ref.key === activeWorkspaceProjectKey) {
          return project;
        }
        return prev;
      });
    },
    [activeWorkspaceProjectKey],
  );

  const handleCreateWorkspaceInZone = useCallback(async () => {
    if (!addWsTarget || !selectedProject || creatingWs) return;
    const targetZone = addWsTarget;
    const project = selectedProject;
    const trimmedTitle = newWsTitle.trim();
    const targetLabel = getZoneLabel(targetZone);

    setCreatingWs(true);
    try {
      const created = await paseo.projects
        .ref(project.ref)
        .createWorkspace(trimmedTitle ? { title: trimmedTitle } : {});

      const newRef: WorkspaceRef = {
        kind: "workspace",
        hostId: project.hostId,
        id: created.id,
        key: `${project.hostId}:${created.id}`,
      };

      const currentTargetKeys = (itemsByZoneRef.current.get(targetZone) ?? []).map(
        (ref) => ref.key,
      );
      persistSettings((prev) => ({
        ...prev,
        collapsed: prev.collapsed.filter((z) => z !== targetZone),
        zoneOrder: applyZoneOrderMove(
          prev.zoneOrder,
          newRef.key,
          "done",
          targetZone,
          0,
          currentTargetKeys,
        ),
      }));

      await applyWorkspaceZoneMutation({
        paseo,
        workspaceRef: newRef,
        currentPinned: false,
        currentLabels: [],
        targetZone,
        userZones: userZonesRef.current,
      });

      setAddWsTarget(null);
      setNewWsTitle("");
      view.navigation.openWorkspace(newRef);
      toast.show(t("createdInZoneToast", { zone: targetLabel }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("createWorkspaceFailedToast", { error: msg }));
    } finally {
      setCreatingWs(false);
    }
  }, [
    addWsTarget,
    selectedProject,
    creatingWs,
    newWsTitle,
    getZoneLabel,
    paseo,
    persistSettings,
    view.navigation,
    toast,
    t,
  ]);

  const availableExistingRefs = useMemo(() => {
    if (!addWsTarget) return [];
    const list: Array<{ ref: WorkspaceRef; sourceZone: ZoneId }> = [];
    for (const [zoneId, refs] of itemsByZone.entries()) {
      if (zoneId === addWsTarget) continue;
      for (const ref of refs) {
        list.push({ ref, sourceZone: zoneId });
      }
    }
    return list;
  }, [addWsTarget, itemsByZone]);

  const openEditZone = useCallback((zoneId: UserZoneId) => {
    const found = userZonesRef.current.find((z) => z.id === zoneId);
    if (!found) return;
    setZoneEditor({
      mode: "edit",
      zoneId,
      originalName: found.name,
      name: found.name,
      icon: found.icon,
      color: found.color,
      error: null,
    });
  }, []);

  useEffect(() => {
    registerCreateZoneOpener(() => openCreateZone(null));
    return () => {
      registerCreateZoneOpener(null);
    };
  }, [openCreateZone]);

  const submitZoneEditor = useCallback(async () => {
    if (!zoneEditor) return;
    const trimmed = zoneEditor.name.trim();
    if (!trimmed) {
      setZoneEditor((prev) => (prev ? { ...prev, error: t("zoneNameRequired") } : null));
      return;
    }
    if (isReservedZoneName(trimmed)) {
      setZoneEditor((prev) => (prev ? { ...prev, error: t("zoneNameReserved") } : null));
      return;
    }
    const lower = trimmed.toLowerCase();
    const duplicate = userZonesRef.current.some(
      (z) =>
        z.name.trim().toLowerCase() === lower &&
        (zoneEditor.mode === "create" || z.id !== zoneEditor.zoneId),
    );
    if (duplicate) {
      setZoneEditor((prev) => (prev ? { ...prev, error: t("zoneNameDuplicate") } : null));
      return;
    }

    if (zoneEditor.mode === "create") {
      const newZone: UserZone = {
        id: createUserZoneId(),
        name: trimmed,
        icon: zoneEditor.icon,
        color: zoneEditor.color,
      };
      const nextZones = [...userZonesRef.current, newZone];
      const pending = zoneEditor.pendingWorkspace;
      setZoneEditor(null);

      persistSettings((prev) => {
        const nextUserZones = [...prev.userZones, newZone];
        const nextCustomOrder =
          prev.customZoneOrder.length > 0
            ? [...resolveCustomZoneOrder(prev.customZoneOrder, prev.userZones), newZone.id]
            : prev.customZoneOrder;
        return {
          ...prev,
          userZones: nextUserZones,
          customZoneOrder: nextCustomOrder,
        };
      });

      if (pending) {
        await moveWorkspace(
          pending.workspace,
          pending.sourceZone,
          newZone.id as UserZoneId,
          0,
          nextZones,
        );
      } else {
        toast.show(t("zoneCreatedToast", { zone: trimmed }));
      }
      return;
    }

    // Edit existing custom zone.
    const { zoneId, originalName, icon, color } = zoneEditor;
    setZoneEditor(null);

    persistSettings((prev) => ({
      ...prev,
      userZones: prev.userZones.map((z) =>
        z.id === zoneId ? { ...z, name: trimmed, icon, color } : z,
      ),
    }));

    // If renamed, migrate native Paseo label on workspaces currently in this zone.
    if (originalName !== trimmed) {
      const affected: PluginWorkspaceSnapshot[] = [];
      for (const ws of snapshotMapRef.current.values()) {
        if (ws.labels.includes(originalName)) {
          affected.push(ws);
        }
      }
      await Promise.all(
        affected.map(async (ws) => {
          try {
            const handle = paseo.workspaces.ref(ws.ref);
            await handle.setLabel(trimmed, { assigned: true });
            await handle.setLabel(originalName, { assigned: false });
          } catch {
            // Best-effort migration per workspace.
          }
        }),
      );
    }

    toast.show(t("zoneUpdatedToast", { zone: trimmed }));
  }, [zoneEditor, persistSettings, moveWorkspace, paseo, toast, t]);

  const handleZoneDrop = useCallback(
    (payload: ZoneDropPayload) => {
      persistSettings((prev) => {
        const current = resolveCustomZoneOrder(prev.customZoneOrder, prev.userZones);
        const nextOrder = applyCustomZoneReorder(current, payload.zoneId, payload.targetIndex);
        const unchanged =
          nextOrder.length === current.length &&
          nextOrder.every((id, idx) => id === current[idx]);
        if (unchanged) return prev;
        return {
          ...prev,
          customZoneOrder: nextOrder,
        };
      });
    },
    [persistSettings],
  );

  const moveUserZoneOrder = useCallback(
    (zoneId: UserZoneId, delta: -1 | 1) => {
      persistSettings((prev) => {
        const current = resolveCustomZoneOrder(prev.customZoneOrder, prev.userZones);
        const idx = current.indexOf(zoneId);
        if (idx < 0) return prev;
        const targetIdx = idx + delta;
        if (targetIdx < 0 || targetIdx >= current.length) return prev;
        const nextOrder = [...current];
        const [item] = nextOrder.splice(idx, 1);
        nextOrder.splice(targetIdx, 0, item);
        return { ...prev, customZoneOrder: nextOrder };
      });
    },
    [persistSettings],
  );

  const deleteEditingZone = useCallback(async () => {
    if (!zoneEditor || zoneEditor.mode !== "edit") return;
    const { zoneId, originalName } = zoneEditor;
    setZoneEditor(null);

    persistSettings((prev) => {
      const nextOrder = { ...prev.zoneOrder };
      delete nextOrder[zoneId];
      return {
        ...prev,
        userZones: prev.userZones.filter((z) => z.id !== zoneId),
        customZoneOrder: prev.customZoneOrder.filter((id) => id !== zoneId),
        collapsed: prev.collapsed.filter((z) => z !== zoneId),
        zoneOrder: nextOrder,
      };
    });

    // Clear the deleted zone's label so workspaces inside return cleanly to live status zones.
    const affected: PluginWorkspaceSnapshot[] = [];
    for (const ws of snapshotMapRef.current.values()) {
      if (ws.labels.includes(originalName)) {
        affected.push(ws);
      }
    }
    await Promise.all(
      affected.map(async (ws) => {
        try {
          await paseo.workspaces.ref(ws.ref).setLabel(originalName, { assigned: false });
        } catch {
          // Best-effort cleanup per workspace.
        }
      }),
    );

    toast.show(t("zoneDeletedToast", { zone: originalName }));
  }, [zoneEditor, persistSettings, paseo, toast, t]);

  // Keep latest callbacks/theme in refs so the web drag controller attaches once cleanly.
  const themeRef = useRef(view.theme);
  themeRef.current = view.theme;
  const handleDropRef = useRef(handleDrop);
  handleDropRef.current = handleDrop;
  const handleZoneDropRef = useRef(handleZoneDrop);
  handleZoneDropRef.current = handleZoneDrop;
  const getZoneLabelRef = useRef(getZoneLabel);
  getZoneLabelRef.current = getZoneLabel;
  const startRenameRef = useRef(startRename);
  startRenameRef.current = startRename;
  const openEditZoneRef = useRef(openEditZone);
  openEditZoneRef.current = openEditZone;
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (Platform.OS !== "web") return;
    return attachSidebarDragController({
      rootTestId: SCROLL_ROOT_TEST_ID,
      getRowTitle: (key) => {
        const ws = snapshotMapRef.current.get(key);
        return ws ? (ws.title ?? ws.name) : key;
      },
      getZoneLabel: (zoneId) => getZoneLabelRef.current(zoneId),
      getReleaseLabel: (zoneId) =>
        tRef.current("releaseToDrop", {
          zone: getZoneLabelRef.current(zoneId),
        }),
      getZoneReorderBadgeLabel: () => tRef.current("reorderZoneBadge"),
      getThemeColors: () => ({
        surface1: themeRef.current.colors.surface1,
        surface2: themeRef.current.colors.surface2,
        border: themeRef.current.colors.border,
        foreground: themeRef.current.colors.foreground,
        foregroundMuted: themeRef.current.colors.foregroundMuted,
        accent: themeRef.current.colors.accent,
        accentForeground: themeRef.current.colors.accentForeground,
      }),
      onDragStateChange: setDragPreview,
      onDrop: (payload) => handleDropRef.current(payload),
      onZoneDragStateChange: setZoneDragPreview,
      onZoneDrop: (payload) => handleZoneDropRef.current(payload),
      onRowContextMenu: (workspaceKey, sourceZone) => {
        const ws = snapshotMapRef.current.get(workspaceKey);
        if (ws) {
          setMenuTarget({ workspace: ws, zoneId: sourceZone });
        }
      },
      onRowDoubleClick: (workspaceKey) => {
        startRenameRef.current(workspaceKey);
      },
      onZoneHeaderContextMenu: (zoneId) => {
        openEditZoneRef.current(zoneId);
      },
    });
  }, []);

  const visibleStatusZones = useMemo(() => {
    return STATUS_ZONE_IDS.filter((zoneId) => {
      if (ZONE_META[zoneId].alwaysVisible) return true;
      const items = itemsByZone.get(zoneId) ?? [];
      return items.length > 0 || dragPreview !== null;
    });
  }, [itemsByZone, dragPreview]);

  const renderZoneSection = (zoneId: ZoneId) => {
    const styleMeta = getZoneStyleMeta(zoneId);
    const items = itemsByZone.get(zoneId) ?? [];
    const collapsed = effectiveSettings.collapsed.includes(zoneId);
    const isDropTarget = dragPreview?.targetZone === zoneId;
    const isDraggingAny = dragPreview !== null;
    const isDraggingThisZone = zoneDragPreview?.draggingZone === zoneId;
    const tint = styleMeta.tint;
    const zoneTitle = getZoneLabel(zoneId);
    const custom = isCustomZone(zoneId);
    const userCreated = isUserZoneId(zoneId);
    const headerHovered = hoveredZoneHeader === zoneId;

    return (
      <View
        key={zoneId}
        testID={makeZoneTestId(zoneId)}
        style={{
          opacity: isDraggingThisZone ? 0.38 : 1,
          marginHorizontal: 4,
          marginBottom: 4,
          paddingVertical: 2,
          borderRadius: 9,
          borderWidth: 1,
          borderStyle: isDraggingThisZone ? "dashed" : "solid",
          borderColor: isDraggingThisZone
            ? view.theme.colors.accent
            : isDropTarget
              ? view.theme.colors.accent
              : custom && isDraggingAny
                ? view.theme.colors.border
                : "transparent",
          backgroundColor: isDropTarget ? styleMeta.softFill : "transparent",
        }}
      >
        {/* Zone heading */}
        <Pressable
          testID={makeZoneHeaderTestId(zoneId)}
          accessibilityRole="button"
          accessibilityLabel={`${zoneTitle} (${items.length})`}
          onPress={() => toggleZoneCollapsed(zoneId)}
          onLongPress={userCreated ? () => openEditZone(zoneId) : undefined}
          onHoverIn={() => setHoveredZoneHeader(zoneId)}
          onHoverOut={() => setHoveredZoneHeader((prev) => (prev === zoneId ? null : prev))}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 8,
            paddingVertical: 5,
            gap: 6,
            ...(Platform.OS === "web" && custom
              ? ({ cursor: isDraggingThisZone ? "grabbing" : "grab" } as object)
              : {}),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
            {custom && Platform.OS === "web" ? (
              <DragGripDots
                color={view.theme.colors.foregroundMuted}
                visible={headerHovered || isDraggingThisZone}
              />
            ) : null}
            <Icon name={styleMeta.icon} size={fs(13)} color={tint} />
            <Text
              numberOfLines={1}
              style={{
                color: custom ? view.theme.colors.foreground : view.theme.colors.foregroundMuted,
                fontSize: fs(12),
                fontWeight: custom ? "600" : "500",
                lineHeight: fs(16),
              }}
            >
              {zoneTitle}
            </Text>
            {items.length > 0 ? (
              <Text
                style={{
                  color: view.theme.colors.foregroundMuted,
                  fontSize: fs(10.5),
                  fontWeight: "500",
                }}
              >
                {items.length}
              </Text>
            ) : null}
          </View>

          {isDropTarget ? (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1.5,
                borderRadius: 5,
                backgroundColor: view.theme.colors.accent,
              }}
            >
              <Text
                style={{
                  color: view.theme.colors.accentForeground,
                  fontSize: fs(10),
                  fontWeight: "600",
                }}
              >
                {t("releaseToDrop", { zone: zoneTitle })}
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              {userCreated && (headerHovered || view.layout.compact) ? (
                <Pressable
                  testID={`wsz-nodrag-edit-zone-${zoneId}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("manageZoneLabel", { zone: zoneTitle })}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  onPress={(event) => {
                    event.stopPropagation();
                    openEditZone(zoneId);
                  }}
                  style={{
                    width: 20,
                    height: 18,
                    borderRadius: 4,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="Pencil" size={fs(11)} color={view.theme.colors.foregroundMuted} />
                </Pressable>
              ) : null}
              {custom ? (
                <Pressable
                  testID={`wsz-nodrag-add-ws-${zoneId}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("addWorkspaceBtnLabel", { zone: zoneTitle })}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  onHoverIn={() => setHoveredAddBtnZone(zoneId)}
                  onHoverOut={() =>
                    setHoveredAddBtnZone((prev) => (prev === zoneId ? null : prev))
                  }
                  onPress={(event) => {
                    event.stopPropagation();
                    openAddWorkspaceToZone(zoneId);
                  }}
                  style={{
                    width: 20,
                    height: 18,
                    borderRadius: 4,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor:
                      hoveredAddBtnZone === zoneId ? view.theme.colors.surface2 : "transparent",
                  }}
                >
                  <Icon
                    name="Plus"
                    size={fs(12.5)}
                    color={
                      hoveredAddBtnZone === zoneId
                        ? view.theme.colors.foreground
                        : view.theme.colors.foregroundMuted
                    }
                  />
                </Pressable>
              ) : null}
              <Icon
                name={collapsed ? "ChevronRight" : "ChevronDown"}
                size={fs(12)}
                color={view.theme.colors.foregroundMuted}
              />
            </View>
          )}
        </Pressable>

        {/* Zone body */}
        {!collapsed ? (
          items.length === 0 ? (
            custom || isDraggingAny ? (
              <View
                style={{
                  marginHorizontal: 8,
                  marginTop: 1,
                  marginBottom: 4,
                  paddingHorizontal: 10,
                  paddingVertical: isDraggingAny ? 8 : 5,
                  borderRadius: 7,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: isDropTarget
                    ? view.theme.colors.accent
                    : view.theme.colors.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: isDropTarget
                      ? view.theme.colors.accent
                      : view.theme.colors.foregroundMuted,
                    fontSize: fs(11),
                    lineHeight: fs(14),
                  }}
                >
                  {isDropTarget
                    ? t("releaseToDrop", { zone: zoneTitle })
                    : t("dropHere")}
                </Text>
              </View>
            ) : null
          ) : (
            <View style={{ paddingBottom: 2 }}>
              {items.map((ref, idx) => (
                <View key={ref.key}>
                  {isDropTarget && dragPreview?.targetIndex === idx ? (
                    <InsertionLine color={view.theme.colors.accent} />
                  ) : null}
                  <WorkspaceRowItem
                    reference={ref}
                    zoneId={zoneId}
                    index={idx}
                    view={view}
                    isZh={isZh}
                    hostLabel={hostMap.get(ref.hostId) ?? null}
                    showHostLabel={showHostBadges}
                    isDraggingThis={dragPreview?.draggingKey === ref.key}
                    isRenaming={renamingKey === ref.key}
                    renameDraft={renameDraft}
                    onChangeRenameDraft={setRenameDraft}
                    onCommitRename={() => {
                      void commitRename();
                    }}
                    onCancelRename={cancelRename}
                    onOpenMenu={(ws, z) => setMenuTarget({ workspace: ws, zoneId: z })}
                    registerSnapshot={registerSnapshot}
                    actionsMenuLabel={t("actionsMenuTitle")}
                    getStatusTagLabel={(ind) => t(statusTagKey(ind))}
                  />
                </View>
              ))}
              {isDropTarget && dragPreview?.targetIndex === items.length ? (
                <InsertionLine color={view.theme.colors.accent} />
              ) : null}
            </View>
          )
        ) : null}
      </View>
    );
  };

  const activeHostName = activeHostFilter
    ? (hostMap.get(activeHostFilter) ?? activeHostFilter)
    : t("allHosts");

  return (
    <View style={{ flex: 1 }}>
      {/* Compact Workspaces toolbar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 12,
          paddingTop: 6,
          paddingBottom: 4,
          gap: 6,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text
            style={{
              color: view.theme.colors.foregroundMuted,
              fontSize: fs(12),
              fontWeight: "600",
            }}
          >
            {t("headerTitle")}
          </Text>
          <Text
            style={{
              color: view.theme.colors.foregroundMuted,
              fontSize: fs(11),
            }}
          >
            {totalCount}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable
            testID="wsz-add-zone-button"
            accessibilityRole="button"
            accessibilityLabel={t("addZone")}
            onPress={() => openCreateZone(null)}
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon
              name="FolderPlus"
              size={fs(13)}
              color={view.theme.colors.foregroundMuted}
            />
          </Pressable>

          {hosts.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={activeHostName}
              onPress={cycleHostFilter}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 6,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: activeHostFilter
                  ? view.theme.colors.surface2
                  : "transparent",
                borderWidth: 1,
                borderColor: activeHostFilter
                  ? view.theme.colors.border
                  : "transparent",
              }}
            >
              <Icon
                name="ListFilter"
                size={fs(12)}
                color={
                  activeHostFilter
                    ? view.theme.colors.foreground
                    : view.theme.colors.foregroundMuted
                }
              />
              {activeHostFilter ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: view.theme.colors.foreground,
                    fontSize: fs(10.5),
                    maxWidth: 72,
                  }}
                >
                  {activeHostName}
                </Text>
              ) : null}
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("searchPlaceholder")}
            onPress={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchText("");
                return !prev;
              });
            }}
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: searchOpen ? view.theme.colors.surface2 : "transparent",
            }}
          >
            <Icon
              name={searchOpen ? "X" : "Search"}
              size={fs(13)}
              color={
                searchOpen
                  ? view.theme.colors.foreground
                  : view.theme.colors.foregroundMuted
              }
            />
          </Pressable>
        </View>
      </View>

      {/* Inline filter box */}
      {searchOpen ? (
        <View
          style={{
            paddingHorizontal: 10,
            paddingBottom: 6,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: view.theme.colors.border,
              backgroundColor: view.theme.colors.surface1,
            }}
          >
            <Icon name="Search" size={fs(12)} color={view.theme.colors.foregroundMuted} />
            <TextInput
              autoFocus
              value={searchText}
              onChangeText={setSearchText}
              placeholder={t("searchPlaceholder")}
              placeholderTextColor={view.theme.colors.foregroundMuted}
              style={{
                flex: 1,
                fontSize: fs(12),
                lineHeight: fs(16),
                color: view.theme.colors.foreground,
                paddingVertical: 1,
              }}
            />
            {searchText.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearchText("")}
              >
                <Icon name="X" size={fs(12)} color={view.theme.colors.foregroundMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Scrollable Zones List */}
      <ScrollView
        testID={SCROLL_ROOT_TEST_ID}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 2, paddingBottom: 16 }}
      >
        {/* Built-in + User-Created Custom Zones */}
        {allCustomZoneIds.map((zoneId, idx) => {
          const showBefore =
            zoneDragPreview !== null &&
            zoneDragPreview.targetIndex === idx &&
            idx !== zoneDragPreview.sourceIndex &&
            idx !== zoneDragPreview.sourceIndex + 1;
          return (
            <View key={zoneId}>
              {showBefore ? <ZoneInsertionLine color={view.theme.colors.accent} /> : null}
              {renderZoneSection(zoneId)}
            </View>
          );
        })}
        {zoneDragPreview !== null &&
        zoneDragPreview.targetIndex === allCustomZoneIds.length &&
        allCustomZoneIds.length !== zoneDragPreview.sourceIndex + 1 ? (
          <ZoneInsertionLine color={view.theme.colors.accent} />
        ) : null}

        {/* Divider between custom zones and native status zones */}
        <View
          style={{
            height: 1,
            marginHorizontal: 12,
            marginVertical: 6,
            backgroundColor: view.theme.colors.border,
          }}
        />

        {/* Native Status Zones */}
        {visibleStatusZones.map((zoneId) => renderZoneSection(zoneId))}

        {normalizedQuery && totalCount === 0 ? (
          <View style={{ paddingHorizontal: 14, paddingVertical: 16, alignItems: "center" }}>
            <Text style={{ color: view.theme.colors.foregroundMuted, fontSize: fs(12) }}>
              {t("noMatches")}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Workspace Quick Zone-Move & Actions Modal */}
      <Modal
        open={menuTarget !== null}
        onOpenChange={(open) => {
          if (!open) setMenuTarget(null);
        }}
        title={
          menuTarget
            ? (menuTarget.workspace.title ?? menuTarget.workspace.name)
            : t("actionsMenuTitle")
        }
      >
        {menuTarget ? (
          <Modal.Content>
            <View style={{ gap: 14 }}>
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(12),
                    fontWeight: "600",
                  }}
                >
                  {t("moveToZone")}
                </Text>

                {/* Built-in + User-created custom zones */}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {allCustomZoneIds.map((z) => {
                    const active = menuTarget.zoneId === z;
                    const styleMeta = getZoneStyleMeta(z);
                    return (
                      <Pressable
                        key={z}
                        accessibilityRole="button"
                        accessibilityLabel={getZoneLabel(z)}
                        onPress={() => {
                          const target = menuTarget;
                          setMenuTarget(null);
                          void moveWorkspace(target.workspace, target.zoneId, z);
                        }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: active ? styleMeta.tint : view.theme.colors.border,
                          backgroundColor: active
                            ? styleMeta.softFill
                            : view.theme.colors.surface1,
                        }}
                      >
                        <Icon name={styleMeta.icon} size={fs(14)} color={styleMeta.tint} />
                        <Text
                          style={{
                            color: view.theme.colors.foreground,
                            fontSize: fs(12.5),
                            fontWeight: active ? "600" : "500",
                          }}
                        >
                          {getZoneLabel(z)}
                        </Text>
                        {active ? (
                          <Icon name="Check" size={fs(13)} color={styleMeta.tint} />
                        ) : null}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("addZone")}
                    onPress={() => {
                      const target = menuTarget;
                      setMenuTarget(null);
                      openCreateZone({
                        workspace: target.workspace,
                        sourceZone: target.zoneId,
                      });
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: view.theme.colors.border,
                      backgroundColor: "transparent",
                    }}
                  >
                    <Icon name="Plus" size={fs(13)} color={view.theme.colors.foregroundMuted} />
                    <Text
                      style={{
                        color: view.theme.colors.foregroundMuted,
                        fontSize: fs(12.5),
                        fontWeight: "500",
                      }}
                    >
                      {t("newZoneChip")}
                    </Text>
                  </Pressable>
                </View>

                {/* Status zones */}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {(["attention", "running", "done"] as const).map((z) => {
                    const active = menuTarget.zoneId === z;
                    const tint = ZONE_META[z].tint(view.theme);
                    return (
                      <Pressable
                        key={z}
                        accessibilityRole="button"
                        accessibilityLabel={getZoneLabel(z)}
                        onPress={() => {
                          const target = menuTarget;
                          setMenuTarget(null);
                          void moveWorkspace(target.workspace, target.zoneId, z);
                        }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: active
                            ? view.theme.colors.accent
                            : view.theme.colors.border,
                          backgroundColor: active
                            ? view.theme.colors.surface2
                            : view.theme.colors.surface1,
                        }}
                      >
                        <Icon name={ZONE_META[z].icon} size={fs(14)} color={tint} />
                        <Text
                          style={{
                            color: view.theme.colors.foreground,
                            fontSize: fs(12.5),
                            fontWeight: active ? "600" : "500",
                          }}
                        >
                          {getZoneLabel(z)}
                        </Text>
                        {active ? (
                          <Icon name="Check" size={fs(13)} color={view.theme.colors.accent} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>

                {isCustomZone(menuTarget.zoneId) ||
                Boolean(effectiveSettings.statusOverrides[menuTarget.workspace.ref.key]) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("restoreAutoStatus")}
                    onPress={() => {
                      const target = menuTarget;
                      setMenuTarget(null);
                      void moveWorkspace(target.workspace, target.zoneId, "auto");
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: view.theme.colors.border,
                      backgroundColor: view.theme.colors.surface1,
                    }}
                  >
                    <Icon name="Undo2" size={fs(14)} color={view.theme.colors.foregroundMuted} />
                    <Text style={{ color: view.theme.colors.foreground, fontSize: fs(12.5) }}>
                      {t("restoreAutoStatus")}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View
                style={{
                  height: 1,
                  backgroundColor: view.theme.colors.border,
                }}
              />

              {/* Workspace utility actions */}
              <View style={{ gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("rename")}
                  onPress={() => {
                    const key = menuTarget.workspace.ref.key;
                    setMenuTarget(null);
                    startRename(key);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 8,
                    backgroundColor: view.theme.colors.surface1,
                  }}
                >
                  <Icon name="Pencil" size={fs(14)} color={view.theme.colors.foregroundMuted} />
                  <Text style={{ color: view.theme.colors.foreground, fontSize: fs(13) }}>
                    {t("rename")}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("copyWorkspaceId")}
                  onPress={() => {
                    const id = menuTarget.workspace.id;
                    setMenuTarget(null);
                    void handleCopyWorkspaceId(id);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 8,
                    backgroundColor: view.theme.colors.surface1,
                  }}
                >
                  <Icon name="Copy" size={fs(14)} color={view.theme.colors.foregroundMuted} />
                  <Text style={{ color: view.theme.colors.foreground, fontSize: fs(13) }}>
                    {t("copyWorkspaceId")}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("archive")}
                  onPress={() => {
                    const ws = menuTarget.workspace;
                    setMenuTarget(null);
                    void handleArchive(ws);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 8,
                    backgroundColor: view.theme.colors.surface1,
                  }}
                >
                  <Icon name="Archive" size={fs(14)} color={view.theme.colors.statusDanger} />
                  <Text style={{ color: view.theme.colors.statusDanger, fontSize: fs(13) }}>
                    {t("archive")}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Modal.Content>
        ) : null}
      </Modal>

      {/* Create / Edit Custom Named Zone Modal */}
      <Modal
        open={zoneEditor !== null}
        onOpenChange={(open) => {
          if (!open) setZoneEditor(null);
        }}
        title={zoneEditor?.mode === "edit" ? t("editZone") : t("addZone")}
      >
        {zoneEditor ? (
          <Modal.Content>
            <View style={{ gap: 14 }}>
              {/* Zone Name */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(12),
                    fontWeight: "600",
                  }}
                >
                  {t("zoneNameLabel")}
                </Text>
                <TextInput
                  autoFocus
                  value={zoneEditor.name}
                  onChangeText={(text) =>
                    setZoneEditor((prev) => (prev ? { ...prev, name: text, error: null } : null))
                  }
                  onSubmitEditing={() => {
                    void submitZoneEditor();
                  }}
                  placeholder={t("zoneNamePlaceholder")}
                  placeholderTextColor={view.theme.colors.foregroundMuted}
                  returnKeyType="done"
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: zoneEditor.error
                      ? view.theme.colors.statusDanger
                      : view.theme.colors.border,
                    backgroundColor: view.theme.colors.surface1,
                    color: view.theme.colors.foreground,
                    fontSize: fs(13),
                    lineHeight: fs(18),
                  }}
                />
                {zoneEditor.error ? (
                  <Text
                    style={{
                      color: view.theme.colors.statusDanger,
                      fontSize: fs(11.5),
                    }}
                  >
                    {zoneEditor.error}
                  </Text>
                ) : null}
              </View>

              {/* Color Swatches */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(12),
                    fontWeight: "600",
                  }}
                >
                  {t("zoneColorLabel")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {USER_ZONE_COLORS.map((hex) => {
                    const selected = zoneEditor.color === hex;
                    return (
                      <Pressable
                        key={hex}
                        accessibilityRole="button"
                        accessibilityLabel={hex}
                        onPress={() =>
                          setZoneEditor((prev) => (prev ? { ...prev, color: hex } : null))
                        }
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          backgroundColor: hex,
                          alignItems: "center",
                          justifyContent: "center",
                          borderWidth: selected ? 2 : 0,
                          borderColor: view.theme.colors.foreground,
                        }}
                      >
                        {selected ? <Icon name="Check" size={fs(13)} color="#FFFFFF" /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Icon Picker */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    color: view.theme.colors.foregroundMuted,
                    fontSize: fs(12),
                    fontWeight: "600",
                  }}
                >
                  {t("zoneIconLabel")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {USER_ZONE_ICONS.map((iconName) => {
                    const selected = zoneEditor.icon === iconName;
                    return (
                      <Pressable
                        key={iconName}
                        accessibilityRole="button"
                        accessibilityLabel={iconName}
                        onPress={() =>
                          setZoneEditor((prev) => (prev ? { ...prev, icon: iconName } : null))
                        }
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 8,
                          alignItems: "center",
                          justifyContent: "center",
                          borderWidth: 1,
                          borderColor: selected ? zoneEditor.color : view.theme.colors.border,
                          backgroundColor: selected
                            ? hexToSoftFill(zoneEditor.color, 0.14)
                            : view.theme.colors.surface1,
                        }}
                      >
                        <Icon
                          name={iconName}
                          size={fs(15)}
                          color={selected ? zoneEditor.color : view.theme.colors.foregroundMuted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Reorder & Delete controls in edit mode */}
              {zoneEditor.mode === "edit" ? (
                <View style={{ gap: 8 }}>
                  <View
                    style={{
                      height: 1,
                      backgroundColor: view.theme.colors.border,
                    }}
                  />
                  {allCustomZoneIds.length > 1 ? (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {(() => {
                        const idx = allCustomZoneIds.indexOf(zoneEditor.zoneId);
                        const canUp = idx > 0;
                        const canDown = idx >= 0 && idx < allCustomZoneIds.length - 1;
                        return (
                          <>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t("moveZoneUp")}
                              disabled={!canUp}
                              onPress={() => moveUserZoneOrder(zoneEditor.zoneId, -1)}
                              style={{
                                flex: 1,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                                paddingVertical: 7,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: view.theme.colors.border,
                                backgroundColor: view.theme.colors.surface1,
                                opacity: canUp ? 1 : 0.45,
                              }}
                            >
                              <Icon
                                name="ArrowUp"
                                size={fs(13)}
                                color={view.theme.colors.foreground}
                              />
                              <Text
                                style={{
                                  color: view.theme.colors.foreground,
                                  fontSize: fs(12.5),
                                }}
                              >
                                {t("moveZoneUp")}
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t("moveZoneDown")}
                              disabled={!canDown}
                              onPress={() => moveUserZoneOrder(zoneEditor.zoneId, 1)}
                              style={{
                                flex: 1,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                                paddingVertical: 7,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: view.theme.colors.border,
                                backgroundColor: view.theme.colors.surface1,
                                opacity: canDown ? 1 : 0.45,
                              }}
                            >
                              <Icon
                                name="ArrowDown"
                                size={fs(13)}
                                color={view.theme.colors.foreground}
                              />
                              <Text
                                style={{
                                  color: view.theme.colors.foreground,
                                  fontSize: fs(12.5),
                                }}
                              >
                                {t("moveZoneDown")}
                              </Text>
                            </Pressable>
                          </>
                        );
                      })()}
                    </View>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("deleteZoneBtn")}
                    onPress={() => {
                      void deleteEditingZone();
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      paddingVertical: 8,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: view.theme.colors.border,
                      backgroundColor: view.theme.colors.surface1,
                    }}
                  >
                    <Icon name="Trash2" size={fs(13)} color={view.theme.colors.statusDanger} />
                    <Text
                      style={{
                        color: view.theme.colors.statusDanger,
                        fontSize: fs(12.5),
                        fontWeight: "500",
                      }}
                    >
                      {t("deleteZoneBtn")}
                    </Text>
                  </Pressable>
                  <Text
                    style={{
                      color: view.theme.colors.foregroundMuted,
                      fontSize: fs(11),
                      lineHeight: fs(15),
                    }}
                  >
                    {t("zoneDeleteHint")}
                  </Text>
                </View>
              ) : null}

              {/* Footer buttons */}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("cancelBtn")}
                  onPress={() => setZoneEditor(null)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: view.theme.colors.border,
                    backgroundColor: view.theme.colors.surface1,
                  }}
                >
                  <Text style={{ color: view.theme.colors.foreground, fontSize: fs(12.5) }}>
                    {t("cancelBtn")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    zoneEditor.mode === "edit" ? t("saveZoneBtn") : t("createZoneBtn")
                  }
                  onPress={() => {
                    void submitZoneEditor();
                  }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 8,
                    backgroundColor: view.theme.colors.accent,
                  }}
                >
                  <Text
                    style={{
                      color: view.theme.colors.accentForeground,
                      fontSize: fs(12.5),
                      fontWeight: "600",
                    }}
                  >
                    {zoneEditor.mode === "edit" ? t("saveZoneBtn") : t("createZoneBtn")}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Modal.Content>
        ) : null}
      </Modal>

      {/* Add Workspace to Zone Modal (create new or add existing) */}
      <Modal
        open={addWsTarget !== null}
        onOpenChange={(open) => {
          if (!open && !creatingWs) setAddWsTarget(null);
        }}
        title={
          addWsTarget
            ? t("addWorkspaceToZone", { zone: getZoneLabel(addWsTarget) })
            : t("headerTitle")
        }
      >
        {addWsTarget ? (
          <Modal.Content>
            <View style={{ gap: 12 }}>
              {/* Mode switcher tabs */}
              <View
                style={{
                  flexDirection: "row",
                  padding: 3,
                  borderRadius: 9,
                  backgroundColor: view.theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: view.theme.colors.border,
                  gap: 4,
                }}
              >
                {(
                  [
                    { key: "new", label: t("tabCreateWorkspace"), icon: "Plus" },
                    { key: "existing", label: t("tabAddExisting"), icon: "Layers" },
                  ] as const
                ).map((tab) => {
                  const active = addWsTab === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="button"
                      accessibilityLabel={tab.label}
                      onPress={() => setAddWsTab(tab.key)}
                      style={{
                        flex: 1,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        paddingVertical: 6,
                        borderRadius: 7,
                        backgroundColor: active ? view.theme.colors.surface0 : "transparent",
                      }}
                    >
                      <Icon
                        name={tab.icon}
                        size={fs(13)}
                        color={
                          active
                            ? view.theme.colors.foreground
                            : view.theme.colors.foregroundMuted
                        }
                      />
                      <Text
                        style={{
                          color: active
                            ? view.theme.colors.foreground
                            : view.theme.colors.foregroundMuted,
                          fontSize: fs(12.5),
                          fontWeight: active ? "600" : "500",
                        }}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {addWsTab === "new" ? (
                <View style={{ gap: 12 }}>
                  {/* Project selector */}
                  <View style={{ gap: 6 }}>
                    <Text
                      style={{
                        color: view.theme.colors.foregroundMuted,
                        fontSize: fs(12),
                        fontWeight: "600",
                      }}
                    >
                      {t("selectProjectLabel")}
                    </Text>

                    {projectRefs.length === 0 ? (
                      <Text
                        style={{
                          color: view.theme.colors.foregroundMuted,
                          fontSize: fs(12),
                          paddingVertical: 8,
                        }}
                      >
                        {t("noProjectsHint")}
                      </Text>
                    ) : (
                      <ScrollView style={{ maxHeight: 200 }}>
                        <View style={{ gap: 6 }}>
                          {projectRefs.map((ref) => (
                            <ProjectPickerRow
                              key={ref.key}
                              reference={ref}
                              selected={selectedProject?.ref.key === ref.key}
                              hostLabel={hostMap.get(ref.hostId) ?? null}
                              showHostLabel={showHostBadges}
                              theme={view.theme}
                              onSelect={setSelectedProject}
                              onAutoSelect={handleAutoSelectProject}
                            />
                          ))}
                        </View>
                      </ScrollView>
                    )}
                  </View>

                  {/* Optional title */}
                  <View style={{ gap: 6 }}>
                    <Text
                      style={{
                        color: view.theme.colors.foregroundMuted,
                        fontSize: fs(12),
                        fontWeight: "600",
                      }}
                    >
                      {t("workspaceTitleLabel")}
                    </Text>
                    <TextInput
                      autoFocus
                      value={newWsTitle}
                      onChangeText={setNewWsTitle}
                      onSubmitEditing={() => {
                        void handleCreateWorkspaceInZone();
                      }}
                      placeholder={t("workspaceTitlePlaceholder")}
                      placeholderTextColor={view.theme.colors.foregroundMuted}
                      returnKeyType="done"
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: view.theme.colors.border,
                        backgroundColor: view.theme.colors.surface1,
                        color: view.theme.colors.foreground,
                        fontSize: fs(13),
                        lineHeight: fs(18),
                      }}
                    />
                  </View>

                  {/* Footer buttons */}
                  <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("cancelBtn")}
                      disabled={creatingWs}
                      onPress={() => setAddWsTarget(null)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: view.theme.colors.border,
                        backgroundColor: view.theme.colors.surface1,
                        opacity: creatingWs ? 0.5 : 1,
                      }}
                    >
                      <Text style={{ color: view.theme.colors.foreground, fontSize: fs(12.5) }}>
                        {t("cancelBtn")}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("createAndAddBtn", {
                        zone: getZoneLabel(addWsTarget),
                      })}
                      disabled={!selectedProject || creatingWs}
                      onPress={() => {
                        void handleCreateWorkspaceInZone();
                      }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 8,
                        backgroundColor: view.theme.colors.accent,
                        opacity: !selectedProject || creatingWs ? 0.5 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: view.theme.colors.accentForeground,
                          fontSize: fs(12.5),
                          fontWeight: "600",
                        }}
                      >
                        {creatingWs
                          ? t("creatingWorkspaceBtn")
                          : t("createAndAddBtn", { zone: getZoneLabel(addWsTarget) })}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {/* Filter existing workspaces */}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 9,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: view.theme.colors.border,
                      backgroundColor: view.theme.colors.surface1,
                    }}
                  >
                    <Icon name="Search" size={fs(13)} color={view.theme.colors.foregroundMuted} />
                    <TextInput
                      autoFocus
                      value={existingFilter}
                      onChangeText={setExistingFilter}
                      placeholder={t("filterExistingPlaceholder")}
                      placeholderTextColor={view.theme.colors.foregroundMuted}
                      style={{
                        flex: 1,
                        color: view.theme.colors.foreground,
                        fontSize: fs(12.5),
                        lineHeight: fs(17),
                      }}
                    />
                    {existingFilter.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear filter"
                        onPress={() => setExistingFilter("")}
                      >
                        <Icon name="X" size={fs(12)} color={view.theme.colors.foregroundMuted} />
                      </Pressable>
                    ) : null}
                  </View>

                  {/* Available existing workspaces list */}
                  {availableExistingRefs.length === 0 ? (
                    <View style={{ paddingVertical: 16, alignItems: "center" }}>
                      <Text
                        style={{
                          color: view.theme.colors.foregroundMuted,
                          fontSize: fs(12),
                        }}
                      >
                        {t("noAvailableWorkspaces")}
                      </Text>
                    </View>
                  ) : (
                    <ScrollView style={{ maxHeight: 300 }}>
                      <View style={{ gap: 6 }}>
                        {availableExistingRefs.map(({ ref, sourceZone }) => (
                          <ExistingWorkspaceOptionRow
                            key={ref.key}
                            reference={ref}
                            sourceZone={sourceZone}
                            sourceZoneLabel={getZoneLabel(sourceZone)}
                            query={existingFilter.trim().toLowerCase()}
                            hostLabel={hostMap.get(ref.hostId) ?? null}
                            showHostLabel={showHostBadges}
                            theme={view.theme}
                            onAdd={(ws, fromZone) => {
                              void moveWorkspace(ws, fromZone, addWsTarget, 0);
                            }}
                          />
                        ))}
                      </View>
                    </ScrollView>
                  )}

                  <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("doneBtn")}
                      onPress={() => setAddWsTarget(null)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: view.theme.colors.border,
                        backgroundColor: view.theme.colors.surface1,
                      }}
                    >
                      <Text style={{ color: view.theme.colors.foreground, fontSize: fs(12.5) }}>
                        {t("doneBtn")}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          </Modal.Content>
        ) : null}
      </Modal>
    </View>
  );
}
