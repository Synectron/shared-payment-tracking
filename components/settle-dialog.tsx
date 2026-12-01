"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  claimableShares,
  ledgerForMonth,
  ledgerForTab,
  monthBalancesForPerson,
  personById,
  tabBalancesForPerson,
} from "@/lib/ledger";
import { useLedger } from "@/lib/ledger-store";
import { formatMoney } from "@/lib/money";
import { formatMonthLabel } from "@/lib/month";
import { Spinner } from "@/components/spinner";
import { REPAY_LABELS, type RepayMethod } from "@/lib/types";

export type SettleTarget = {
  otherId: string;
  /** When set, only claim unpaid shares for expenses in this YYYY-MM month. */
  monthKey?: string;
  /** Only claim shares on the group's monthly tab (requires monthKey). */
  tabOnly?: boolean;
};

export function SettleDialog({
  target,
  onClose,
}: {
  target: SettleTarget | null;
  onClose: () => void;
}) {
  const { state, settleWith } = useLedger();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [method, setMethod] = useState<RepayMethod>("upi");
  const otherId = target?.otherId ?? null;
  const monthKey = target?.monthKey;
  const other = personById(state.people, otherId ?? "");
  const you = personById(state.people, state.currentUserId);
  const clearingMonth = Boolean(monthKey && target?.tabOnly);
  const balancesFor = clearingMonth
    ? tabBalancesForPerson
    : monthBalancesForPerson;

  const monthNet =
    otherId && monthKey
      ? balancesFor(state, monthKey, state.currentUserId).pairs.find(
          (pair) =>
            (pair.fromId === state.currentUserId && pair.toId === otherId) ||
            (pair.toId === state.currentUserId && pair.fromId === otherId),
        )
      : undefined;

  const claimableCount = useMemo(() => {
    if (!otherId) return 0;
    const scoped = monthKey
      ? clearingMonth
        ? ledgerForTab(state, monthKey)
        : ledgerForMonth(state, monthKey)
      : state;
    let count = 0;
    for (const expense of scoped.expenses) {
      if (expense.paidById !== otherId) continue;
      count += claimableShares(expense).filter(
        (share) => share.personId === state.currentUserId,
      ).length;
    }
    return count;
  }, [state, otherId, monthKey, clearingMonth]);

  const pendingCount = useMemo(() => {
    if (!otherId) return 0;
    const scoped = monthKey
      ? clearingMonth
        ? ledgerForTab(state, monthKey)
        : ledgerForMonth(state, monthKey)
      : state;
    let count = 0;
    for (const expense of scoped.expenses) {
      if (expense.paidById !== otherId) continue;
      count += expense.shares.filter(
        (share) =>
          share.personId === state.currentUserId &&
          share.status === "pending" &&
          share.amountCents > 0,
      ).length;
    }
    return count;
  }, [state, otherId, monthKey, clearingMonth]);

  async function confirm() {
    if (!otherId || pending) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await settleWith(otherId, method, monthKey, clearingMonth);
      if (result.error) {
        setError(result.error);
        return;
      }
      const count = result.count;
      const scope = monthKey ? ` for ${formatMonthLabel(monthKey)}` : "";
      setMessage(
        count > 0
          ? clearingMonth
            ? `Submitted ${count} claim${count === 1 ? "" : "s"} to clear ${formatMonthLabel(monthKey!)} with ${other?.name}. They still need to approve.`
            : `Submitted ${count} payment claim${count === 1 ? "" : "s"}${scope} for ${other?.name} to approve.`
          : pendingCount > 0
            ? `You already have ${pendingCount} claim${pendingCount === 1 ? "" : "s"} waiting for ${other?.name} to approve${scope}. Nothing new to submit.`
            : `No open unpaid shares you owe ${other?.name}${scope}.`,
      );
      if (count > 0) onClose();
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) {
          setMessage("");
          setError("");
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {clearingMonth
              ? `Clear ${formatMonthLabel(monthKey!)} tab`
              : monthKey
                ? `Settle ${formatMonthLabel(monthKey)}`
                : "Settle up"}
          </DialogTitle>
          <DialogDescription>
            {clearingMonth ? (
              <>
                Claim what you ({you?.name}) still owe {other?.name} on this
                month&apos;s tab. They must approve each claim.
                {monthNet && monthNet.fromId === state.currentUserId ? (
                  <>
                    {" "}
                    Net on the tab:{" "}
                    {formatMoney(monthNet.amountCents, state.currency)}.
                  </>
                ) : null}
              </>
            ) : (
              <>
                Claim unpaid shares you owe {other?.name}
                {monthKey ? ` from ${formatMonthLabel(monthKey)}` : ""}. They
                still need to approve each claim.
                {monthNet && monthNet.fromId === state.currentUserId ? (
                  <>
                    {" "}
                    Net this month:{" "}
                    {formatMoney(monthNet.amountCents, state.currency)}.
                  </>
                ) : null}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="settle-method">How did you pay?</Label>
          <Select
            value={method}
            onValueChange={(value) => setMethod(value as RepayMethod)}
          >
            <SelectTrigger id="settle-method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(REPAY_LABELS) as RepayMethod[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {REPAY_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {claimableCount > 0
              ? `${claimableCount} unpaid share${claimableCount === 1 ? "" : "s"} ready to claim.`
              : pendingCount > 0
                ? `${pendingCount} claim${pendingCount === 1 ? "" : "s"} already awaiting approval.`
                : "No unpaid shares ready to claim."}
          </p>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {message ? (
          <p className="text-sm text-muted-foreground">{message}</p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={pending || claimableCount === 0}>
            {pending ? (
              <>
                <Spinner className="text-primary-foreground" />
                {clearingMonth ? "Clearing…" : "Submitting…"}
              </>
            ) : clearingMonth ? (
              "Clear tab"
            ) : (
              "Submit claims"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
