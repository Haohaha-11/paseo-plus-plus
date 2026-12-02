import { BLOCKS } from "../palette";
import type { Theme } from "../home/ui";
import { IeltsTab } from "../input/IeltsTab";
import { MusicTab } from "../input/MusicTab";
import { InputPage } from "./Frame";

export function IeltsPage({ theme, compact }: { theme: Theme; compact: boolean }) {
  return (
    <InputPage theme={theme} en="IELTS" quote="不积跬步，无以至千里" marker={BLOCKS.lilac.bg} task="ielts" runLabel="重新生成今天计划">
      {(state, refresh) => <IeltsTab state={state} theme={theme} compact={compact} onChanged={refresh} />}
    </InputPage>
  );
}

export function MusicPage({ theme }: { theme: Theme }) {
  return (
    <InputPage theme={theme} en="Beats" quote="乐者，天地之和也" marker={BLOCKS.tangerine.bg} task="music" runLabel="准备当前课">
      {(state, refresh) => <MusicTab state={state} theme={theme} onChanged={refresh} />}
    </InputPage>
  );
}
