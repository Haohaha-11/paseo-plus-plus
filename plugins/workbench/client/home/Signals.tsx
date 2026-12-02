import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { Overview } from "../../shared/contracts";
import { BLOCKS, money } from "../palette";
import { Block, CornerButton, Display } from "./ui";

function MeBlock({ data, baseUrl, open }: { data: Overview; baseUrl: string; open: (p: string) => void }) {
  const c = BLOCKS.lilac;
  const [failed, setFailed] = useState(false);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="打开数字我" onPress={() => open("/me")} style={{ flex: 1 }}>
      <Block
        name="lilac"
        title="数字我"
        subtitle="Digital Me"
        right={<CornerButton icon="ArrowUpRight" label="打开数字我" onPress={() => open("/me")} color={c.ink} bg={c.chip} />}
        style={{ minHeight: 270, flex: 1 }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end" }}>
          <View style={{ flex: 1, gap: 4, paddingBottom: 4 }}>
            <Display size={34} color={c.ink}>
              {data.me.nameZh}
            </Display>
            <Text style={{ color: c.muted, fontSize: 12 }}>{data.me.nameEn}</Text>
            <Text style={{ color: c.ink, fontSize: 12.5, fontWeight: "600", marginTop: 6 }}>{data.me.thesis.split(" — ")[0]}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              <Text style={{ color: c.ink, fontSize: 11, fontWeight: "600", backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                {data.me.memories} 条记忆
              </Text>
              {data.me.facts.slice(0, 2).map((f) => (
                <Text key={f.label} style={{ color: c.ink, fontSize: 11, fontWeight: "600", backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  {f.label} {f.value}
                </Text>
              ))}
            </View>
          </View>
          {baseUrl && !failed ? (
            <Image
              source={{ uri: `${baseUrl}/me/hao-wave.png` }}
              onError={() => setFailed(true)}
              accessibilityLabel="卡通 Hao"
              resizeMode="contain"
              style={{ width: 128, height: 200, marginBottom: -26, marginRight: -8 }}
            />
          ) : null}
        </View>
      </Block>
    </Pressable>
  );
}

function FinanceBlock({ data, baseUrl, open }: { data: Overview; baseUrl: string; open: (p: string) => void }) {
  const c = BLOCKS.mint;
  const f = data.finance;
  const [hidden, setHidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const untouched = f.recent.length === 0 && f.accounts.every((a) => a.balance === 0);
  const pct = f.budget > 0 ? Math.min(100, Math.round((f.monthExpense / f.budget) * 100)) : 0;
  return (
    <Block
      name="mint"
      title="理财"
      subtitle="净资产 · 本月收支 · 预算"
      right={
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CornerButton icon={hidden ? "EyeOff" : "Eye"} label={hidden ? "显示金额" : "隐藏金额"} onPress={() => setHidden((v) => !v)} color={c.ink} bg={c.chip} />
          <CornerButton icon="ArrowUpRight" label="打开理财" onPress={() => open("/finance")} color={c.ink} bg={c.chip} />
        </View>
      }
      style={{ minHeight: 270, flex: 1 }}
    >
      <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end" }}>
        <View style={{ flex: 1, gap: 4, paddingBottom: 4 }}>
          <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: "500" }}>净资产</Text>
          <Display size={40} color={c.ink} weight="400">
            {money(f.netWorth, hidden)}
          </Display>
          {untouched ? (
            <Text style={{ color: c.muted, fontSize: 12.5, marginTop: 6 }}>还没填余额。用 /spend、/income 斜杠命令或网页版开始。</Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              <Text style={{ color: c.ink, fontSize: 11, fontWeight: "600", backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                本月收入 {money(f.monthIncome, hidden)}
              </Text>
              <Text style={{ color: c.ink, fontSize: 11, fontWeight: "600", backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                支出 {money(f.monthExpense, hidden)}
              </Text>
            </View>
          )}
          {f.budget > 0 ? (
            <View style={{ marginTop: 8, gap: 4 }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.1)", overflow: "hidden" }}>
                <View style={{ height: 6, width: `${pct}%`, backgroundColor: c.ink }} />
              </View>
              <Text style={{ color: c.muted, fontSize: 11 }}>预算已用 {pct}%</Text>
            </View>
          ) : null}
        </View>
        {baseUrl && !failed ? (
          <Image
            source={{ uri: `${baseUrl}/me/hao-coin.png` }}
            onError={() => setFailed(true)}
            accessibilityLabel="抱着存钱罐的卡通 Hao"
            resizeMode="contain"
            style={{ width: 118, height: 184, marginBottom: -26, marginRight: -8 }}
          />
        ) : null}
      </View>
    </Block>
  );
}

/** 数字我 and 理财 side by side. */
export function SelfSection({ data, baseUrl, open, compact }: { data: Overview; baseUrl: string; open: (path: string) => void; compact: boolean }) {
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 16 }}>
      <MeBlock data={data} baseUrl={baseUrl} open={open} />
      <FinanceBlock data={data} baseUrl={baseUrl} open={open} />
    </View>
  );
}
