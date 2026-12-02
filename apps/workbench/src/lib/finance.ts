import type { FinanceAccount, FinanceStore, FinanceTransaction } from "./types";

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatMoney(n: number, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return `${sign}¥${abs}`;
}

/** Compact axis label: 0 / 500 / 1,000 / 1.2万. */
export function formatAxis(n: number): string {
  if (n >= 10_000) return `${round2(n / 10_000)}万`;
  return n.toLocaleString("zh-CN");
}

export function netWorth(accounts: FinanceAccount[]): number {
  return round2(
    accounts.reduce((sum, a) => sum + (a.type === "负债" ? -a.balance : a.balance), 0)
  );
}

export function totalAssets(accounts: FinanceAccount[]): number {
  return round2(accounts.filter((a) => a.type !== "负债").reduce((s, a) => s + a.balance, 0));
}

export function totalDebt(accounts: FinanceAccount[]): number {
  return round2(accounts.filter((a) => a.type === "负债").reduce((s, a) => s + a.balance, 0));
}

/** Replaces today's net-worth point (or adds one); sorted by date. */
function withSnapshot(store: FinanceStore, date: string): FinanceStore {
  const point = { date, netWorth: netWorth(store.accounts) };
  return {
    ...store,
    snapshots: [...store.snapshots.filter((s) => s.date !== date), point].sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
  };
}

/**
 * How a transaction moves its account's stored balance. Spending from a debt
 * account (花呗 / 信用卡) raises what is owed; income to it pays it down.
 */
function balanceDelta(account: FinanceAccount, tx: FinanceTransaction): number {
  const outflow = tx.type === "expense" ? tx.amount : -tx.amount;
  return account.type === "负债" ? outflow : -outflow;
}

function applyToAccount(
  accounts: FinanceAccount[],
  tx: FinanceTransaction,
  direction: 1 | -1,
  today: string
): FinanceAccount[] {
  return accounts.map((a) =>
    a.id === tx.accountId
      ? { ...a, balance: round2(a.balance + direction * balanceDelta(a, tx)), updatedAt: today }
      : a
  );
}

export function addTransaction(
  store: FinanceStore,
  tx: FinanceTransaction,
  today: string
): FinanceStore {
  return withSnapshot(
    {
      ...store,
      transactions: [tx, ...store.transactions],
      accounts: applyToAccount(store.accounts, tx, 1, today),
    },
    today
  );
}

export function removeTransaction(store: FinanceStore, id: string, today: string): FinanceStore {
  const tx = store.transactions.find((t) => t.id === id);
  if (!tx) return store;
  return withSnapshot(
    {
      ...store,
      transactions: store.transactions.filter((t) => t.id !== id),
      accounts: applyToAccount(store.accounts, tx, -1, today),
    },
    today
  );
}

export function setAccountBalance(
  store: FinanceStore,
  id: string,
  balance: number,
  today: string
): FinanceStore {
  return withSnapshot(
    {
      ...store,
      accounts: store.accounts.map((a) =>
        a.id === id ? { ...a, balance: round2(balance), updatedAt: today } : a
      ),
    },
    today
  );
}

export function addAccount(store: FinanceStore, account: FinanceAccount, today: string): FinanceStore {
  return withSnapshot({ ...store, accounts: [...store.accounts, account] }, today);
}

export function removeAccount(store: FinanceStore, id: string, today: string): FinanceStore {
  return withSnapshot({ ...store, accounts: store.accounts.filter((a) => a.id !== id) }, today);
}

export interface MonthTotals {
  month: string; // YYYY-MM
  income: number;
  expense: number;
}

/** The `count` calendar months ending at `today`'s month, oldest first. */
export function recentMonths(today: string, count: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export function monthlyTotals(
  transactions: FinanceTransaction[],
  today: string,
  count = 6
): MonthTotals[] {
  return recentMonths(today, count).map((month) => {
    const inMonth = transactions.filter((t) => t.date.startsWith(month));
    return {
      month,
      income: round2(inMonth.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0)),
      expense: round2(inMonth.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0)),
    };
  });
}

export function expenseByCategory(
  transactions: FinanceTransaction[],
  month: string
): Array<{ category: string; amount: number }> {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense" || !t.date.startsWith(month)) continue;
    totals.set(t.category, round2((totals.get(t.category) ?? 0) + t.amount));
  }
  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** Subscriptions normalised to a per-month cost. */
export function monthlySubscriptionCost(store: FinanceStore): number {
  return round2(
    store.subscriptions
      .filter((s) => s.active)
      .reduce((sum, s) => sum + (s.cycle === "年付" ? s.amount / 12 : s.amount), 0)
  );
}

/** Parses user input like "38", "38.5", "1,200"; null when not a non-negative number. */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[,，\s¥]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return round2(Number(cleaned));
}

/** Starting point for a machine that has no data/finance.json yet (the file is git-ignored). */
export function defaultFinanceStore(): FinanceStore {
  const today = new Date().toISOString().slice(0, 10);
  const account = (id: string, name: string, type: FinanceAccount["type"], note = "待填写"): FinanceAccount => ({
    id,
    name,
    type,
    balance: 0,
    note,
    updatedAt: today,
  });
  return {
    currency: "CNY",
    monthlyBudget: 0,
    expenseCategories: ["餐饮", "交通", "购物", "学习", "AI 订阅", "娱乐", "住宿", "医疗", "其他"],
    incomeCategories: ["生活费", "奖学金", "实习劳务", "理财收益", "其他"],
    accounts: [
      account("acc-wechat", "微信零钱", "现金"),
      account("acc-alipay", "支付宝", "现金"),
      account("acc-bank", "银行卡", "储蓄"),
      account("acc-fund", "基金 / 理财", "投资"),
      account("acc-credit", "花呗 / 信用卡", "负债", "待填写欠款"),
    ],
    transactions: [],
    subscriptions: [],
    goals: [],
    snapshots: [],
  };
}

/** Everyday words that imply a spending category, checked when no category name is typed. */
const CATEGORY_HINTS: Array<[RegExp, string]> = [
  [/早饭|早餐|午饭|午餐|晚饭|晚餐|夜宵|外卖|咖啡|奶茶|饮料|水果|零食|吃|饭|餐/, "餐饮"],
  [/打车|滴滴|地铁|公交|高铁|火车|机票|飞机|加油|停车|单车|车费/, "交通"],
  [/淘宝|京东|拼多多|买|衣服|鞋|日用|超市/, "购物"],
  [/课|书|学费|教材|打印|论文|会议注册/, "学习"],
  [/ChatGPT|Claude|GPT|Cursor|Codex|API|token|订阅|会员|云服务|服务器|GPU/i, "AI 订阅"],
  [/电影|游戏|KTV|演出|livehouse|旅游|门票/i, "娱乐"],
  [/房租|住宿|酒店|水电|宿舍/, "住宿"],
  [/医院|药|看病|体检/, "医疗"],
];

const ACCOUNT_HINTS: Array<[RegExp, RegExp]> = [
  [/微信/, /微信/],
  [/支付宝|余额宝/, /支付宝|余额宝/],
  [/花呗|信用卡/, /花呗|信用卡/],
  [/银行卡|储蓄卡|招行|工行|建行|农行|中行|银行/, /银行|储蓄|招行|工行|建行|农行|中行/],
];

export interface QuickEntry {
  amount: number;
  category: string;
  accountId: string;
  note: string;
}

/**
 * Reads a one-line entry such as "38 午饭 微信" or "支付宝 打车 23.5": the first number is the
 * amount, a category or account is recognised by name or by everyday words, the rest is the note.
 * Returns null when there is no amount.
 */
export function parseQuickEntry(
  store: FinanceStore,
  type: "income" | "expense",
  text: string
): QuickEntry | null {
  const amountMatch = text.match(/(\d+(?:[.,]\d{1,2})?)/);
  if (!amountMatch) return null;
  const amount = parseAmount(amountMatch[1].replace(",", "."));
  if (!amount) return null;
  let rest = text.replace(amountMatch[0], " ").replace(/[¥元块]/g, " ");

  const categories = type === "expense" ? store.expenseCategories : store.incomeCategories;
  let category = categories.find((c) => rest.includes(c)) ?? "";
  if (category) {
    rest = rest.replace(category, " ");
  } else if (type === "expense") {
    category = CATEGORY_HINTS.find(([re]) => re.test(rest))?.[1] ?? "";
  }
  if (!categories.includes(category)) category = categories.includes("其他") ? "其他" : categories[0];

  let accountId = "";
  const byName = store.accounts.find((a) => rest.includes(a.name));
  if (byName) {
    accountId = byName.id;
    rest = rest.replace(byName.name, " ");
  } else {
    for (const [typed, named] of ACCOUNT_HINTS) {
      const hit = rest.match(typed);
      const account = hit && store.accounts.find((a) => named.test(a.name));
      if (hit && account) {
        accountId = account.id;
        rest = rest.replace(hit[0], " ");
        break;
      }
    }
  }
  if (!accountId) {
    const fallback =
      type === "income"
        ? store.accounts.find((a) => a.type === "储蓄") ?? store.accounts.find((a) => a.type !== "负债")
        : store.accounts.find((a) => a.type === "现金") ?? store.accounts[0];
    accountId = fallback?.id ?? "";
  }

  return { amount, category, accountId, note: rest.replace(/\s+/g, " ").trim() };
}
