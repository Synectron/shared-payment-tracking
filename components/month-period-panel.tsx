"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useDialogs } from "@/components/dialogs-provider";
import { useMonthScope } from "@/components/month-scope";
import {
  monthBalancesForPerson,
  monthSpendTotal,
  personById,
} from "@/lib/ledger";
import { useLedger } from "@/lib/ledger-store";
import { formatMoney } from "@/lib/money";
import { formatMonthLabel, settleCountdownLabel } from "@/lib/month";

export function MonthPeriodPanel() {
  const { state } = useLedger();
  const { requestSettle } = useDialogs();
  const { monthKey, viewingCurrent, goPrev, goNext, activeMonth } =
    useMonthScope();

  const totalSpent = monthSpendTotal(state, monthKey);
  const balances = monthBalancesForPerson(state, monthKey, state.currentUserId);
  const yourPairs = balances.pairs.filter(
    (pair) =>
      pair.fromId === state.currentUserId || pair.toId === state.currentUserId,
  );
  const youOwePairs = yourPairs.filter(
    (pair) => pair.fromId === state.currentUserId,
  );
  const topCreditor =
    youOwePairs.length > 0
      ? [...youOwePairs].sort((a, b) => b.amountCents - a.amountCents)[0]
      : null;
  const topCreditorName = topCreditor
    ? personById(state.people, topCreditor.toId)?.name
    : null;

  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="font-heading text-xl tracking-tight">
              {formatMonthLabel(monthKey)} · all spends
            </CardTitle>
            <CardDescription className="mt-1">
              {viewingCurrent
                ? "Everything logged this month, tab included. Settle before the month ends."
                : "Past month summary. You can still settle leftover open shares."}
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={goPrev}
              aria-label="Previous month"
            >
              ←
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={goNext}
              disabled={monthKey >= activeMonth}
              aria-label="Next month"
            >
              →
            </Button>
          </div>
        </div>
        {viewingCurrent ? (
          <p className="text-xs text-muted-foreground">
            {settleCountdownLabel(monthKey)}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Total spent</p>
            <p className="font-heading text-lg tabular-nums">
              {formatMoney(totalSpent, state.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">You still owe</p>
            <p className="font-heading text-lg tabular-nums">
              {formatMoney(balances.youOwe, state.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Owed to you</p>
            <p className="font-heading text-lg tabular-nums">
              {formatMoney(balances.owedToYou, state.currency)}
            </p>
          </div>
        </div>

        {yourPairs.length > 0 ? (
          <ul className="space-y-1.5 text-sm">
            {yourPairs.map((pair) => {
              const from = personById(state.people, pair.fromId);
              const to = personById(state.people, pair.toId);
              return (
                <li
                  key={`${monthKey}-${pair.fromId}-${pair.toId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
                >
                  <span>
                    <span className="font-medium">{from?.name}</span> owes{" "}
                    <span className="font-medium">{to?.name}</span>{" "}
                    <span className="tabular-nums font-semibold">
                      {formatMoney(pair.amountCents, state.currency)}
                    </span>
                  </span>
                  {pair.fromId === state.currentUserId ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => requestSettle(pair.toId, monthKey)}
                    >
                      Settle with {to?.name}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {totalSpent === 0
              ? viewingCurrent
                ? "No spends this month yet. Invite a friend on People, log what you pay, and settle before month end."
                : "No spends logged this month."
              : "You’re even for this month. Others may still owe each other."}
          </p>
        )}

        {topCreditor ? (
          <Button
            onClick={() => requestSettle(topCreditor.toId, monthKey)}
            className="w-full sm:w-auto"
          >
            {youOwePairs.length > 1
              ? `Settle with ${topCreditorName}`
              : `Settle ${formatMonthLabel(monthKey)} with ${topCreditorName}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
