import { useEffect, useRef } from "react";
import { Platform, Text, View } from "react-native";
import { ensureMarkdownStyles } from "../web";

/** Rendered Markdown. On desktop/web the HTML goes straight into the page; phones get plain text. */
export function HtmlView({ html, fallback }: { html: string; fallback: string }) {
  const ref = useRef<View>(null);
  useEffect(() => {
    ensureMarkdownStyles();
    const node = ref.current as unknown as { innerHTML?: string } | null;
    if (Platform.OS === "web" && node) node.innerHTML = `<div class="hao-md">${html}</div>`;
  }, [html]);
  if (Platform.OS !== "web") return <Text style={{ fontSize: 14, lineHeight: 22 }}>{fallback}</Text>;
  return <View ref={ref} />;
}
