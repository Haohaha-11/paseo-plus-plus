import { NextResponse } from "next/server";
import { readCollection, writeCollection } from "@/lib/store";
import { localYmd } from "@/lib/dates";
import { addTransaction, formatMoney, netWorth, parseQuickEntry } from "@/lib/finance";
import type { FinanceStore, FinanceTransaction } from "@/lib/types";

export const dynamic = "force-dynamic";

// Serialises read-modify-write so two quick entries never overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

/** One-line bookkeeping: { type: "expense" | "income", text: "38 午饭 微信" }. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { type?: string; text?: string };
  const type = body.type === "income" ? "income" : "expense";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 200) : "";
  if (!text) return NextResponse.json({ ok: false, message: "没有内容" }, { status: 400 });

  const run = queue.then(async () => {
    const store = await readCollection<FinanceStore>("finance");
    const entry = parseQuickEntry(store, type, text);
    if (!entry) return { status: 400, body: { ok: false, message: "没找到金额，例：38 午饭 微信" } };
    if (!entry.accountId) return { status: 400, body: { ok: false, message: "还没有账户，先在网页里建一个" } };
    const today = localYmd();
    const tx: FinanceTransaction = {
      id: `tx-${Date.now()}`,
      date: today,
      type,
      category: entry.category,
      amount: entry.amount,
      accountId: entry.accountId,
      note: entry.note,
    };
    const next = addTransaction(store, tx, today);
    await writeCollection("finance", next);
    const account = next.accounts.find((a) => a.id === tx.accountId)?.name ?? "";
    return {
      status: 200,
      body: {
        ok: true,
        message: `已记${type === "expense" ? "支出" : "收入"} ${formatMoney(tx.amount)} · ${tx.category} · ${account}${tx.note ? ` · ${tx.note}` : ""}`,
        netWorth: netWorth(next.accounts),
      },
    };
  });
  queue = run.catch(() => undefined);
  const result = await run;
  return NextResponse.json(result.body, { status: result.status });
}
