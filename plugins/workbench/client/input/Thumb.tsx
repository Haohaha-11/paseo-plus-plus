import { createElement, useState } from "react";
import { Platform, Text, View } from "react-native";
import { ProxiedImage } from "./ProxiedImage";

/**
 * 小红书 covers come as time-stamped webpic links; the same picture is served without expiry by
 * ci.xiaohongshu.com, which can also shrink it. Everything else is used as is (https only).
 */
export function thumbUrl(url: string, width = 240): string {
  if (!url) return "";
  const xhs = url.match(/^https?:\/\/sns-webpic[^/]*\.xhscdn\.com\/\d+\/[0-9a-f]+\/(.+?)(?:!.*)?$/);
  if (xhs) return `https://ci.xiaohongshu.com/${xhs[1]}?imageView2/2/w/${width}/format/jpg`;
  return url.replace(/^http:\/\//, "https://");
}

/**
 * A square picture for a list row. 小红书 and 公众号 refuse pictures requested with another site as
 * Referer, so on the desktop client the <img> is sent without one; if it still fails the plugin
 * backend fetches it (ProxiedImage). Rows without a picture get a tinted tile with the badge.
 */
export function Thumb({ uri, size, badge, brand, tint }: { uri: string; size: number; badge: string; brand: string; tint: string }) {
  const [failed, setFailed] = useState(false);
  const src = thumbUrl(uri);
  const tile = (
    <View style={{ width: size, height: size, borderRadius: 10, backgroundColor: tint, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: brand, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{badge}</Text>
      </View>
    </View>
  );
  if (!src) return tile;
  const corner = (
    <View style={{ position: "absolute", left: 4, bottom: 4, width: 16, height: 16, borderRadius: 5, backgroundColor: brand, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: 9, fontWeight: "800" }}>{badge}</Text>
    </View>
  );
  const box = { width: size, height: size, borderRadius: 10, overflow: "hidden" as const, backgroundColor: tint };
  if (Platform.OS === "web" && !failed) {
    return (
      <View style={box}>
        {createElement("img", {
          src,
          referrerPolicy: "no-referrer",
          loading: "lazy",
          decoding: "async",
          alt: "",
          onError: () => setFailed(true),
          style: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
        })}
        {corner}
      </View>
    );
  }
  return (
    <View style={box}>
      <ProxiedImage uri={src} style={{ width: size, height: size }} fallback={tile} />
      {corner}
    </View>
  );
}
