import { useRpc } from "@getpaseo/plugin/client";
import { useRef, useState, type ReactNode } from "react";
import { Image, View, type ImageStyle, type StyleProp } from "react-native";
import { imageProxyRpc } from "../../shared/input";

/**
 * Loads a web picture directly; if the site refuses the app (aihot.news blocks browser
 * clients), asks the daemon to fetch it instead. Shows `fallback` when both fail.
 */
export function ProxiedImage({ uri, style, label, fallback = null }: { uri: string; style: StyleProp<ImageStyle>; label?: string; fallback?: ReactNode }) {
  const proxy = useRpc(imageProxyRpc);
  const [src, setSrc] = useState(uri);
  const [stage, setStage] = useState<"direct" | "proxy" | "failed">("direct");
  const asked = useRef(false);
  if (!uri || stage === "failed") return <>{fallback}</>;
  // While the daemon fetches it, keep the space without retrying the refused address.
  if (stage === "proxy" && src === uri) return <View style={style} />;
  return (
    <Image
      source={{ uri: src }}
      resizeMode="cover"
      accessibilityLabel={label}
      style={style}
      onError={() => {
        if (src !== uri) return setStage("failed");
        if (asked.current) return;
        asked.current = true;
        setStage("proxy");
        void proxy({ url: uri })
          .then((r) => (r.ok ? setSrc(r.dataUri) : setStage("failed")))
          .catch(() => setStage("failed"));
      }}
    />
  );
}
