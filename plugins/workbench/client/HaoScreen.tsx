import { useRpc, useSettings, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { Text } from "react-native";
import { connectionSettings, overlayQuietRpc, overviewRpc, syncDiaryRpc } from "../shared/contracts";
import { useFlash } from "./flash";
import { viewOf } from "./nav";
import { BLOCKS, paperTheme } from "./palette";
import { loadWorkbenchFonts, openWebPath } from "./web";
import { DistillSection, PeoplePage } from "./home/Distill";
import { KnowledgePage } from "./pages/KnowledgePage";
import { PageFrame } from "./pages/Frame";
import { SelfSection } from "./home/Signals";
import { SocialSection } from "./home/Social";
import { ProjectsSection, ProjectsTitleRight } from "./home/Projects";
import { WorksPage, WorksSummary } from "./home/Works";
import { TodaySection } from "./home/Today";
import { Hero, TopBar, useClock } from "./home/Top";
import { Panel, SectionTitle } from "./home/ui";
import { TodayInputStrip } from "./input/TodayStrip";
import { ReadingCards, ReadingPage } from "./input/Reading";
import { BriefPage } from "./pages/BriefPage";
import { SettingsPage } from "./pages/SettingsPage";
import { IeltsPage, MusicPage } from "./pages/StudyPages";
import { BlogEditor } from "./pages/BlogEditor";
import { BlogPage } from "./pages/BlogPage";
import { BlogSection } from "./home/Blog";
import { View } from "react-native";

/** Keeps the Paseo boot-animation overlay faded out while the workbench is on screen. */
function useQuietOverlay() {
  const quiet = useRpc(overlayQuietRpc);
  const quietRef = useRef(quiet);
  quietRef.current = quiet;
  useEffect(() => {
    const ping = () => void quietRef.current({}).catch(() => undefined);
    ping();
    const timer = setInterval(ping, 2000);
    return () => clearInterval(timer);
  }, []);
}

/** The workbench: the home page and its in-app pages (brief, IELTS, music, settings), chosen by the `view` param. */
export function HaoScreen({ theme: hostTheme, layout, params }: PluginScreenProps) {
  // Always opaque off-white, whatever the Paseo theme does with translucency.
  const theme = useMemo(() => paperTheme(hostTheme), [hostTheme]);
  const view = viewOf(params);
  const overview = useRpc(overviewRpc);
  const syncDiary = useRpc(syncDiaryRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const flash = useFlash();
  const settings = useSettings(connectionSettings);
  const now = useClock();
  const query = useQuery({ queryKey: ["haoceanlab", "overview"], queryFn: () => overview({}), refetchInterval: 5 * 60_000 });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "overview"] });
  const sync = useMutation({
    mutationFn: () => syncDiary({}),
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "calendar"] });
    },
  });

  const result = query.data;
  const baseUrl = (result?.baseUrl || (settings.status === "ready" ? settings.values.baseUrl : "")).replace(/\/+$/, "");
  const data = result?.ok ? result.data : null;
  const compact = layout.compact;
  const open = (path: string) => openWebPath(baseUrl, path);

  useEffect(() => loadWorkbenchFonts(baseUrl), [baseUrl]);
  useQuietOverlay();

  const pad = { padding: compact ? 14 : 28, gap: 26, maxWidth: 1424, width: "100%" as const, alignSelf: "center" as const, paddingBottom: 48 };

  let body: React.ReactNode;
  if (view === "brief") body = <BriefPage theme={theme} compact={compact} />;
  else if (view === "ielts") body = <IeltsPage theme={theme} compact={compact} />;
  else if (view === "music") body = <MusicPage theme={theme} />;
  else if (view === "settings") body = <SettingsPage theme={theme} data={data} baseUrl={baseUrl} />;
  else if (view === "people")
    body = (
      <PageFrame theme={theme} en="People" quote="三人行，必有我师焉" marker={BLOCKS.lilac.bg}>
        <PeoplePage data={data} theme={theme} compact={compact} />
      </PageFrame>
    );
  else if (view === "reading")
    body = (
      <PageFrame theme={theme} en="Reading" quote="学而不思则罔，思而不学则殆" marker={BLOCKS.lemon.bg}>
        <ReadingPage key={params?.platform ?? "all"} theme={theme} compact={compact} initial={params?.platform ?? "all"} />
      </PageFrame>
    );
  else if (view === "works")
    body = (
      <PageFrame theme={theme} en="Works" quote="文章合为时而著，歌诗合为事而作" marker={BLOCKS.mint.bg}>
        <WorksPage data={data} theme={theme} compact={compact} />
      </PageFrame>
    );
  else if (view === "knowledge") body = <KnowledgePage theme={theme} compact={compact} />;
  else if (view === "blog") body = <BlogPage theme={theme} compact={compact} />;
  else if (view === "blog-edit") body = <BlogEditor key={params?.id ?? "new"} theme={theme} compact={compact} initialId={params?.id ?? ""} />;
  else
    body = (
      <>
        <TopBar theme={theme} compact={compact} now={now} flash={flash} />

        {query.isLoading ? <Text style={{ color: theme.colors.foregroundMuted }}>正在连接工作台…</Text> : null}
        {result && !result.ok ? (
          <Panel theme={theme} style={{ borderColor: theme.colors.statusWarning, gap: 8 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>连不上 Haoceanlab</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 19 }}>{result.message}</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>点右上角齿轮检查地址和口令。</Text>
          </Panel>
        ) : null}

        {data ? (
          <>
            <Hero data={data} baseUrl={baseUrl} compact={compact} now={now} theme={theme} />

            <View style={{ gap: 14 }}>
              <SectionTitle en="Today" quote="日日是好日" theme={theme} marker={BLOCKS.tangerine.bg} />
              <TodaySection data={data} theme={theme} now={now} compact={compact} onSync={() => sync.mutate()} syncing={sync.isPending} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Input" quote="吾生也有涯，而知也无涯" theme={theme} marker={BLOCKS.lemon.bg} />
              <TodayInputStrip theme={theme} compact={compact} />
              <ReadingCards compact={compact} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Distill" quote="三人行，必有我师焉" theme={theme} marker={BLOCKS.lilac.bg} />
              <DistillSection data={data} theme={theme} compact={compact} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Blog" quote="文章千古事，得失寸心知" theme={theme} marker={BLOCKS.lemon.bg} />
              <BlogSection theme={theme} compact={compact} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Output" quote="言之无文，行而不远" theme={theme} marker={BLOCKS.mint.bg} />
              <SocialSection data={data} theme={theme} compact={compact} />
              <WorksSummary data={data} theme={theme} compact={compact} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Self" quote="知人者智，自知者明" theme={theme} marker={BLOCKS.lilac.bg} />
              <SelfSection data={data} baseUrl={baseUrl} open={open} compact={compact} />
            </View>

            <View style={{ gap: 14 }}>
              <SectionTitle en="Projects" quote="千里之行，始于足下" theme={theme} marker={BLOCKS.tangerine.bg} right={<ProjectsTitleRight theme={theme} />} />
              <ProjectsSection theme={theme} />
            </View>
          </>
        ) : null}
      </>
    );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.surface0 }} contentContainerStyle={pad}>
      {body}
    </ScrollView>
  );
}
