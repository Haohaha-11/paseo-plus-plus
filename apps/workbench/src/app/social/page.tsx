import { readCollection } from "@/lib/store";
import type { SocialStore } from "@/lib/types";
import { SocialClient } from "@/components/SocialClient";

export const dynamic = "force-dynamic";

export default async function SocialPage() {
  const social = await readCollection<SocialStore>("social");
  return <SocialClient initialSocial={social} />;
}
