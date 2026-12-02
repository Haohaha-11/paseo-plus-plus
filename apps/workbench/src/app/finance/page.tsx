import { readCollection } from "@/lib/store";
import type { FinanceStore } from "@/lib/types";
import { FinanceClient } from "@/components/FinanceClient";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const finance = await readCollection<FinanceStore>("finance");
  return <FinanceClient initialFinance={finance} />;
}
