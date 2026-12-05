import type { PluginClientContext } from "@getpaseo/plugin/client";

export default function contribute(client: PluginClientContext) {
  client.addTheme({
    id: "dark",
    name: "Liang · DSH",
    appearance: "dark",
    colors: {
      background: "#111111",
      foreground: "#ece9e5",
      raised: "#211c19",
      control: "#242124",
      border: "#3d3531",
      accent: "#c19a49",
      mutedForeground: "#b4aca3",
      ring: "#c19a49",
      sidebar: "#191716",
      sidebarHover: "#222126",
      sidebarSelected: "#251f1f"
    }
  });
}
