"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  Wallet,
} from "lucide-react";
import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceGoal,
  FinanceStore,
  FinanceSubscription,
  FinanceTransaction,
} from "@/lib/types";
import { useCollection, useToday } from "@/lib/client";
import {
  addAccount,
  addTransaction,
  expenseByCategory,
  formatMoney,
  monthlySubscriptionCost,
  monthlyTotals,
  netWorth,
  parseAmount,
  removeAccount,
  removeTransaction,
  round2,
  setAccountBalance,
  totalAssets,
  totalDebt,
} from "@/lib/finance";
import { useAmountMask } from "@/lib/mask";
import { PageHeader, SectionTitle, StatusBadge } from "./StatusBadge";
import {
  EmptyState,
  SaveIndicator,
  dangerIconButtonClass,
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  useToast,
} from "./WorkbenchUI";
import { CategoryBars, MonthlyBars, NetWorthLine } from "./FinanceCharts";
import { HaoAvatar } from "./HaoAvatar";

const ACCOUNT_TYPES: FinanceAccountType[] = ["现金", "储蓄", "投资", "负债"];

const ACCOUNT_TONE: Record<FinanceAccountType, Parameters<typeof StatusBadge>[0]["tone"]> = {
  现金: "emerald",
  储蓄: "ocean",
  投资: "violet",
  负债: "rose",
};

function daysLeftInMonth(today: string): number {
  if (!today) return 1;
  const [y, m, d] = today.split("-").map(Number);
  return new Date(y, m, 0).getDate() - d + 1;
}

/** Click-to-edit money value. */
function EditableAmount({
  value,
  masked,
  label,
  onSave,
  className,
}: {
  value: number;
  masked: boolean;
  label: string;
  onSave: (next: number) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (editing) {
    const parsed = parseAmount(draft);
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed === null) return;
          onSave(parsed);
          setEditing(false);
        }}
      >
        <input
          autoFocus
          inputMode="decimal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          aria-label={label}
          className={clsx(inputClass, "!w-28 !py-1.5 text-right tabular-nums")}
        />
        <button type="submit" disabled={parsed === null} aria-label="保存" className={iconButtonClass}>
          <Check className="h-3.5 w-3.5" />
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(String(value));
        setEditing(true);
      }}
      title="点击修改"
      aria-label={`${label}，点击修改`}
      className={clsx("group inline-flex items-center gap-1.5 cursor-pointer", className)}
    >
      <span className="tabular-nums">{masked ? "¥ ••••" : formatMoney(value)}</span>
      <Pencil className="h-3 w-3 opacity-0 transition group-hover:opacity-50 group-focus-visible:opacity-50" />
    </button>
  );
}

export function FinanceClient({ initialFinance }: { initialFinance: FinanceStore }) {
  const { data: fin, status, update } = useCollection<FinanceStore>("finance", initialFinance);
  const { masked, toggle: toggleMask } = useAmountMask();
  const today = useToday();
  const toast = useToast();
  const money = (n: number, opts?: { sign?: boolean }) => (masked ? "¥ ••••" : formatMoney(n, opts));

  /* ---- derived ---- */
  const month = today.slice(0, 7);
  const months = useMemo(() => (today ? monthlyTotals(fin.transactions, today, 6) : []), [fin.transactions, today]);
  const thisMonth = months.at(-1) ?? { month, income: 0, expense: 0 };
  const categories = useMemo(() => expenseByCategory(fin.transactions, month), [fin.transactions, month]);
  const worth = netWorth(fin.accounts);
  const hasBudget = fin.monthlyBudget > 0;
  const budgetLeft = round2(fin.monthlyBudget - thisMonth.expense);
  const budgetPct = hasBudget ? Math.min(100, Math.round((thisMonth.expense / fin.monthlyBudget) * 100)) : 0;
  const perDay = hasBudget ? round2(Math.max(0, budgetLeft) / daysLeftInMonth(today)) : 0;
  const subMonthly = monthlySubscriptionCost(fin);
  const hasAnyMonthData = months.some((m) => m.income > 0 || m.expense > 0);
  const transactions = useMemo(
    () => [...fin.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    [fin.transactions]
  );

  /* ---- quick add ---- */
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [txAmount, setTxAmount] = useState("");
  const [txCategory, setTxCategory] = useState("");
  const [txAccount, setTxAccount] = useState("");
  const [txDate, setTxDate] = useState("");
  const [txNote, setTxNote] = useState("");
  const txCategories = txType === "expense" ? fin.expenseCategories : fin.incomeCategories;
  const category = txCategories.includes(txCategory) ? txCategory : txCategories[0];
  const accountId = fin.accounts.some((a) => a.id === txAccount) ? txAccount : (fin.accounts[0]?.id ?? "");
  const parsedAmount = parseAmount(txAmount);

  function submitTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedAmount || !today) return;
    const tx: FinanceTransaction = {
      id: `tx-${Date.now()}`,
      date: txDate || today,
      type: txType,
      category,
      amount: parsedAmount,
      accountId,
      note: txNote.trim(),
    };
    void update((prev) => addTransaction(prev, tx, today));
    setTxAmount("");
    setTxNote("");
    toast.show({
      message: `已记一笔${txType === "expense" ? "支出" : "收入"} · ${category} ${formatMoney(parsedAmount)}`,
      tone: "success",
    });
  }

  function deleteTransaction(tx: FinanceTransaction) {
    void update((prev) => removeTransaction(prev, tx.id, today));
    toast.show({
      message: "已删除一笔流水，账户余额已还原",
      tone: "info",
      action: { label: "撤销", onClick: () => void update((prev) => addTransaction(prev, tx, today)) },
    });
  }

  /* ---- accounts ---- */
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<FinanceAccountType>("现金");

  function submitAccount(e: React.FormEvent) {
    e.preventDefault();
    const name = accName.trim();
    if (!name || !today) return;
    const account: FinanceAccount = {
      id: `acc-${Date.now()}`,
      name,
      type: accType,
      balance: 0,
      note: "",
      updatedAt: today,
    };
    void update((prev) => addAccount(prev, account, today));
    setAccName("");
  }

  function deleteAccount(account: FinanceAccount) {
    const used = fin.transactions.some((t) => t.accountId === account.id);
    if (used) {
      toast.show({ message: "这个账户还有流水记录，先删掉相关流水再删账户", tone: "error" });
      return;
    }
    void update((prev) => removeAccount(prev, account.id, today));
    toast.show({
      message: `已删除账户「${account.name}」`,
      tone: "info",
      action: { label: "撤销", onClick: () => void update((prev) => addAccount(prev, account, today)) },
    });
  }

  /* ---- subscriptions ---- */
  const [subName, setSubName] = useState("");
  const [subAmount, setSubAmount] = useState("");
  const [subCycle, setSubCycle] = useState<FinanceSubscription["cycle"]>("月付");
  const [subDate, setSubDate] = useState("");

  function submitSubscription(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseAmount(subAmount);
    const name = subName.trim();
    if (!name || !amount) return;
    const sub: FinanceSubscription = {
      id: `sub-${Date.now()}`,
      name,
      amount,
      cycle: subCycle,
      nextDate: subDate,
      active: true,
    };
    void update((prev) => ({ ...prev, subscriptions: [...prev.subscriptions, sub] }));
    setSubName("");
    setSubAmount("");
    setSubDate("");
  }

  /* ---- goals ---- */
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDeadline, setGoalDeadline] = useState("");

  function submitGoal(e: React.FormEvent) {
    e.preventDefault();
    const target = parseAmount(goalTarget);
    const name = goalName.trim();
    if (!name || !target) return;
    const goal: FinanceGoal = { id: `goal-${Date.now()}`, name, target, saved: 0, deadline: goalDeadline };
    void update((prev) => ({ ...prev, goals: [...prev.goals, goal] }));
    setGoalName("");
    setGoalTarget("");
    setGoalDeadline("");
  }

  const accountName = (id: string) => fin.accounts.find((a) => a.id === id)?.name ?? "已删除账户";

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="08 · Finance"
        title="理财"
        description="净资产、账户、记账、预算、订阅和存钱目标放在一页。数据只存在本机的 data/finance.json，不进 Git。"
        actions={
          <>
            <SaveIndicator status={status} file="finance" />
            <button type="button" onClick={toggleMask} className={secondaryButtonClass} aria-pressed={masked}>
              {masked ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {masked ? "显示金额" : "隐藏金额"}
            </button>
          </>
        }
      />

      {/* Headline tiles */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
        <div className="block-onyx relative overflow-hidden p-6 md:col-span-2 xl:col-span-5 min-h-[230px] flex flex-col">
          <div className="flex items-center gap-2 text-[13px] text-white/60">
            <Wallet className="h-4 w-4" />
            净资产
          </div>
          <div className="mt-3 font-display text-[38px] sm:text-[54px] font-normal leading-none tabular-nums">{money(worth)}</div>
          <div className="mt-auto flex flex-wrap gap-2 pt-5 pr-28">
            <span className="rounded-full bg-white/[0.09] px-3 py-1.5 text-xs text-white/75">
              资产 <span className="ml-1 font-semibold text-white tabular-nums">{money(totalAssets(fin.accounts))}</span>
            </span>
            <span className="rounded-full bg-white/[0.09] px-3 py-1.5 text-xs text-white/75">
              负债 <span className="ml-1 font-semibold text-white tabular-nums">{money(totalDebt(fin.accounts))}</span>
            </span>
          </div>
          <HaoAvatar pose="coin" className="pointer-events-none absolute -bottom-3 right-2 h-[120px] sm:h-[190px] w-auto object-contain" />
        </div>

        <div className="panel p-6 xl:col-span-2 flex flex-col">
          <div className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: "var(--chart-income)" }}>
              <ArrowDownLeft className="h-3.5 w-3.5 text-white" />
            </span>
            本月收入
          </div>
          <div className="mt-auto pt-4 font-display text-[30px] font-normal leading-none text-ink tabular-nums">
            {money(thisMonth.income)}
          </div>
        </div>

        <div className="panel p-6 xl:col-span-2 flex flex-col">
          <div className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: "var(--chart-expense)" }}>
              <ArrowUpRight className="h-3.5 w-3.5 text-white" />
            </span>
            本月支出
          </div>
          <div className="mt-auto pt-4 font-display text-[30px] font-normal leading-none text-ink tabular-nums">
            {money(thisMonth.expense)}
          </div>
          <div className="mt-2 text-xs text-ink-3">
            结余 <span className="tabular-nums">{money(round2(thisMonth.income - thisMonth.expense), { sign: true })}</span>
          </div>
        </div>

        <div className="block-lemon p-6 md:col-span-2 xl:col-span-3 flex flex-col">
          <div className="flex items-center justify-between text-[13px] font-medium">
            <span>{hasBudget ? "本月还能花" : "月预算"}</span>
            <EditableAmount
              value={fin.monthlyBudget}
              masked={false}
              label="月预算"
              onSave={(v) => void update((prev) => ({ ...prev, monthlyBudget: v }))}
              className="rounded-full bg-black/[0.08] px-3 py-1 text-xs"
            />
          </div>
          {hasBudget ? (
            <>
              <div className="mt-auto pt-4 font-display text-[40px] font-normal leading-none tabular-nums">
                {money(budgetLeft)}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/[0.1]">
                <div className="h-full rounded-full bg-lemon-ink" style={{ width: `${budgetPct}%` }} />
              </div>
              <div className="mt-2 text-xs opacity-70 tabular-nums">
                已用 {budgetPct}% · {budgetLeft >= 0 ? `平均每天还能花 ${money(perDay)}` : "已经超支"}
              </div>
            </>
          ) : (
            <p className="mt-auto pt-4 text-[13px] leading-relaxed opacity-75">
              点右上角的金额设一个月预算，这里会算出本月还能花多少、平均每天多少。
            </p>
          )}
        </div>
      </section>

      {/* Quick add + accounts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={submitTransaction} className="panel lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-semibold text-ink">记一笔</h3>
            <div className="inline-flex rounded-full bg-veil/[0.06] p-1">
              {(
                [
                  ["expense", "支出"],
                  ["income", "收入"],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTxType(type)}
                  aria-pressed={txType === type}
                  className={clsx(
                    "rounded-full px-4 py-1.5 text-xs font-medium transition cursor-pointer",
                    txType === type ? "bg-ink text-paper" : "text-ink-3 hover:text-ink"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-baseline gap-2 border-b border-veil/[0.1] pb-2">
            <span className="font-display text-[28px] text-ink-3">¥</span>
            <input
              inputMode="decimal"
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="0.00"
              aria-label="金额"
              className="w-full bg-transparent font-display text-[40px] font-normal leading-none text-ink placeholder:text-ink-4 focus:outline-none tabular-nums"
            />
          </label>

          <div className="flex flex-wrap gap-1.5">
            {txCategories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setTxCategory(c)}
                aria-pressed={category === c}
                className={clsx(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                  category === c ? "bg-lemon text-lemon-ink" : "bg-veil/[0.06] text-ink-2 hover:bg-veil/[0.1]"
                )}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select value={accountId} onChange={(e) => setTxAccount(e.target.value)} aria-label="账户" className={inputClass}>
              {fin.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={txDate || today}
              onChange={(e) => setTxDate(e.target.value)}
              aria-label="日期"
              className={inputClass}
            />
          </div>
          <input
            value={txNote}
            onChange={(e) => setTxNote(e.target.value)}
            placeholder="备注（可选）"
            aria-label="备注"
            className={inputClass}
          />
          <button type="submit" disabled={!parsedAmount || !accountId} className={clsx(primaryButtonClass, "w-full h-11")}>
            <Plus className="h-4 w-4" />
            记下这笔{txType === "expense" ? "支出" : "收入"}
          </button>
          <p className="text-[11.5px] leading-relaxed text-ink-3">记账会同步调整所选账户的余额；删除流水时自动还原。</p>
        </form>

        <div className="panel lg:col-span-7 p-6 flex flex-col">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[17px] font-semibold text-ink">账户</h3>
            <span className="text-xs text-ink-3">点金额可以直接改余额</span>
          </div>
          <ul className="mt-3 divide-y divide-veil/[0.06]">
            {fin.accounts.map((account) => (
              <li key={account.id} className="group flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-well/80 font-display text-base font-medium text-ink shadow-[0_6px_16px_-10px_rgba(0,0,0,0.45)]">
                  {account.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium text-ink">{account.name}</div>
                  <div className="hidden text-[11.5px] text-ink-3 tabular-nums sm:block">更新于 {account.updatedAt}</div>
                </div>
                <StatusBadge tone={ACCOUNT_TONE[account.type]}>{account.type}</StatusBadge>
                <EditableAmount
                  value={account.balance}
                  masked={masked}
                  label={`${account.name} 余额`}
                  onSave={(v) => void update((prev) => setAccountBalance(prev, account.id, v, today))}
                  className="min-w-[96px] justify-end text-[15px] font-semibold text-ink"
                />
                <button
                  type="button"
                  onClick={() => deleteAccount(account)}
                  aria-label={`删除账户 ${account.name}`}
                  className={clsx(dangerIconButtonClass, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={submitAccount} className="mt-auto flex flex-wrap gap-2 border-t border-veil/[0.07] pt-4">
            <input
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="新账户名称，如「招行储蓄卡」"
              aria-label="新账户名称"
              className={clsx(inputClass, "!w-auto flex-1 min-w-[160px]")}
            />
            <select
              value={accType}
              onChange={(e) => setAccType(e.target.value as FinanceAccountType)}
              aria-label="账户类型"
              className={clsx(inputClass, "!w-24")}
            >
              {ACCOUNT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button type="submit" disabled={!accName.trim()} className={secondaryButtonClass}>
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          </form>
        </div>
      </section>

      {/* Charts */}
      <section className="space-y-3">
        <SectionTitle en="Cash flow" zh="收支与走势" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="panel lg:col-span-7 p-6">
            <h3 className="text-[15px] font-semibold text-ink">近 6 个月收入与支出</h3>
            <div className="mt-3">
              {hasAnyMonthData ? (
                <MonthlyBars data={months} mask={masked} />
              ) : (
                <EmptyState>记下第一笔之后，这里会按月对比收入和支出。</EmptyState>
              )}
            </div>
          </div>
          <div className="panel lg:col-span-5 p-6">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[15px] font-semibold text-ink">本月支出去向</h3>
              <span className="text-xs text-ink-3 tabular-nums">{month}</span>
            </div>
            <div className="mt-4">
              {categories.length ? (
                <CategoryBars data={categories} mask={masked} />
              ) : (
                <EmptyState>本月还没有支出记录。</EmptyState>
              )}
            </div>
          </div>
          <div className="panel lg:col-span-7 p-6">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[15px] font-semibold text-ink">净资产走势</h3>
              <span className="text-xs text-ink-3">余额每变动一天记一个点</span>
            </div>
            <div className="mt-3">
              {fin.snapshots.length >= 2 ? (
                <NetWorthLine data={fin.snapshots} mask={masked} />
              ) : (
                <EmptyState>
                  {fin.snapshots.length === 1
                    ? "已经记下第一个点，改天余额再变动时就会连成线。"
                    : "先在上面的账户里填上各自的余额，走势从那一天开始记。"}
                </EmptyState>
              )}
            </div>
          </div>

          {/* Goals */}
          <div className="panel lg:col-span-5 p-6 flex flex-col">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <Target className="h-4 w-4 text-tangerine" />
              存钱目标
            </h3>
            <ul className="mt-3 space-y-4">
              {fin.goals.map((goal) => {
                const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100));
                return (
                  <li key={goal.id} className="group">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-medium text-ink">{goal.name}</span>
                      <span className="flex items-center gap-1">
                        <EditableAmount
                          value={goal.saved}
                          masked={masked}
                          label={`${goal.name} 已存金额`}
                          onSave={(v) =>
                            void update((prev) => ({
                              ...prev,
                              goals: prev.goals.map((g) => (g.id === goal.id ? { ...g, saved: v } : g)),
                            }))
                          }
                          className="text-[13px] font-semibold text-ink"
                        />
                        <span className="text-xs text-ink-3 tabular-nums">/ {money(goal.target)}</span>
                        <button
                          type="button"
                          aria-label={`删除目标 ${goal.name}`}
                          onClick={() =>
                            void update((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== goal.id) }))
                          }
                          className={clsx(dangerIconButtonClass, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-veil/[0.08]">
                      <div className="h-full rounded-full bg-tangerine" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11.5px] text-ink-3 tabular-nums">
                      <span>{pct}%</span>
                      {goal.deadline && <span>目标日期 {goal.deadline}</span>}
                    </div>
                  </li>
                );
              })}
              {fin.goals.length === 0 && (
                <li className="text-[13px] leading-relaxed text-ink-3">
                  还没有目标。比如「应急金」「换电脑」「毕业旅行」。
                </li>
              )}
            </ul>
            <form onSubmit={submitGoal} className="mt-auto flex flex-wrap gap-2 border-t border-veil/[0.07] pt-4">
              <input
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                placeholder="目标名称"
                aria-label="目标名称"
                className={clsx(inputClass, "!w-auto flex-1 min-w-[110px]")}
              />
              <input
                inputMode="decimal"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="目标金额"
                aria-label="目标金额"
                className={clsx(inputClass, "!w-24")}
              />
              <input
                type="date"
                value={goalDeadline}
                onChange={(e) => setGoalDeadline(e.target.value)}
                aria-label="目标日期"
                className={clsx(inputClass, "!w-36")}
              />
              <button type="submit" disabled={!goalName.trim() || !parseAmount(goalTarget)} className={secondaryButtonClass}>
                <Plus className="h-3.5 w-3.5" />
                添加
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Subscriptions + ledger */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="panel lg:col-span-5 p-6 flex flex-col">
          <div className="flex items-baseline justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <CalendarClock className="h-4 w-4 text-accent" />
              订阅与固定支出
            </h3>
            <span className="text-xs text-ink-3 tabular-nums">折合每月 {money(subMonthly)}</span>
          </div>
          <ul className="mt-3 divide-y divide-veil/[0.06]">
            {fin.subscriptions.map((sub) => (
              <li key={sub.id} className="group flex items-center gap-3 py-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={sub.active}
                  aria-label={`${sub.name} ${sub.active ? "生效中" : "已停用"}`}
                  onClick={() =>
                    void update((prev) => ({
                      ...prev,
                      subscriptions: prev.subscriptions.map((s) => (s.id === sub.id ? { ...s, active: !s.active } : s)),
                    }))
                  }
                  className={clsx(
                    "relative h-5 w-9 shrink-0 rounded-full transition cursor-pointer",
                    sub.active ? "bg-ink" : "bg-veil/[0.15]"
                  )}
                >
                  <span
                    className={clsx(
                      "absolute top-0.5 h-4 w-4 rounded-full transition-all",
                      sub.active ? "left-[18px] bg-lemon" : "left-0.5 bg-well"
                    )}
                  />
                </button>
                <div className={clsx("min-w-0 flex-1", !sub.active && "opacity-50")}>
                  <div className="truncate text-[14px] font-medium text-ink">{sub.name}</div>
                  <div className="text-[11.5px] text-ink-3 tabular-nums">
                    {sub.cycle}
                    {sub.nextDate && ` · 下次扣款 ${sub.nextDate}`}
                  </div>
                </div>
                <span className="text-[14px] font-semibold text-ink tabular-nums">{money(sub.amount)}</span>
                <button
                  type="button"
                  aria-label={`删除 ${sub.name}`}
                  onClick={() =>
                    void update((prev) => ({ ...prev, subscriptions: prev.subscriptions.filter((s) => s.id !== sub.id) }))
                  }
                  className={clsx(dangerIconButtonClass, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {fin.subscriptions.length === 0 && (
              <li className="py-2 text-[13px] leading-relaxed text-ink-3">
                把按月、按年扣费的东西记在这里：AI 订阅、云服务、会员、话费。
              </li>
            )}
          </ul>
          <form onSubmit={submitSubscription} className="mt-auto flex flex-wrap gap-2 border-t border-veil/[0.07] pt-4">
            <input
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="名称"
              aria-label="订阅名称"
              className={clsx(inputClass, "!w-auto flex-1 min-w-[100px]")}
            />
            <input
              inputMode="decimal"
              value={subAmount}
              onChange={(e) => setSubAmount(e.target.value)}
              placeholder="金额"
              aria-label="订阅金额"
              className={clsx(inputClass, "!w-20")}
            />
            <select
              value={subCycle}
              onChange={(e) => setSubCycle(e.target.value as FinanceSubscription["cycle"])}
              aria-label="扣款周期"
              className={clsx(inputClass, "!w-20")}
            >
              <option>月付</option>
              <option>年付</option>
            </select>
            <input
              type="date"
              value={subDate}
              onChange={(e) => setSubDate(e.target.value)}
              aria-label="下次扣款日期"
              className={clsx(inputClass, "!w-36")}
            />
            <button type="submit" disabled={!subName.trim() || !parseAmount(subAmount)} className={secondaryButtonClass}>
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          </form>
        </div>

        <div className="panel lg:col-span-7 !p-0 overflow-hidden">
          <div className="flex items-baseline justify-between px-6 pt-6 pb-3">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <PiggyBank className="h-4 w-4 text-ink-3" />
              最近流水
            </h3>
            <span className="text-xs text-ink-3">共 {fin.transactions.length} 笔</span>
          </div>
          {transactions.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState>还没有流水。用左上的「记一笔」开始。</EmptyState>
            </div>
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[480px] text-left">
                <thead className="sticky top-0 bg-surface/90 backdrop-blur text-xs text-ink-3">
                  <tr>
                    <th className="px-6 py-2.5 font-medium">日期</th>
                    <th className="px-3 py-2.5 font-medium">分类</th>
                    <th className="px-3 py-2.5 font-medium">账户</th>
                    <th className="px-3 py-2.5 text-right font-medium">金额</th>
                    <th className="w-12 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 80).map((tx) => (
                    <tr key={tx.id} className="group border-t border-veil/[0.06] hover:bg-veil/[0.025]">
                      <td className="px-6 py-3 text-[13px] text-ink-2 tabular-nums">{tx.date}</td>
                      <td className="px-3 py-3">
                        <div className="text-[13.5px] font-medium text-ink">{tx.category}</div>
                        {tx.note && <div className="max-w-[220px] truncate text-[11.5px] text-ink-3">{tx.note}</div>}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-ink-2">{accountName(tx.accountId)}</td>
                      <td className="px-3 py-3 text-right text-[14px] font-semibold text-ink tabular-nums">
                        {money(tx.type === "expense" ? -tx.amount : tx.amount, { sign: true })}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx)}
                          aria-label="删除这笔流水"
                          className={clsx(dangerIconButtonClass, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {toast.node}
    </div>
  );
}
