/**
 * Settora settlement ledger — proprietary calculation engine.
 * Copyright (c) OpusKiln / Shubham Mishra. All rights reserved.
 * Do not copy, redistribute, or reuse outside OpusKiln products without permission.
 */
import { expenseInMonth, todayInTz, type MonthKey } from "./month";
import { daysBetween, formatMoney } from "./money";
import type {
  Expense,
  LedgerState,
  PaymentSource,
  Person,
  Share,
} from "./types";

export type PairBalance = {
  fromId: string;
  toId: string;
  amountCents: number;
};

export type Reminder = {
  expense: Expense;
  share: Share;
  daysOverdue: number;
};

export function personById(people: Person[], id: string): Person | undefined {
  return people.find((person) => person.id === id);
}

export function sourceById(
  sources: PaymentSource[],
  id: string | undefined
): PaymentSource | undefined {
  if (!id) return undefined;
  return sources.find((source) => source.id === id);
}

export function unpaidShares(expense: Expense): Share[] {
  return expense.shares.filter(
    (share) =>
      // Only final unpaid / payment-pending amounts count toward settlement.
      // open + amount_pending are pre-approval and excluded.
      (share.status === "unpaid" || share.status === "pending") &&
      share.personId !== expense.paidById &&
      share.amountCents > 0
  );
}

/** Shares you can still submit a payment claim for (not awaiting approval). */
export function claimableShares(expense: Expense): Share[] {
  return expense.shares.filter(
    (share) =>
      share.status === "unpaid" &&
      share.personId !== expense.paidById &&
      share.amountCents > 0
  );
}

export function pendingClaimShares(expense: Expense): Share[] {
  return expense.shares.filter(
    (share) =>
      share.status === "pending" &&
      share.personId !== expense.paidById &&
      share.amountCents > 0
  );
}

export function expenseStatusLabel(expense: Expense): string {
  const shares = expense.shares.filter(
    (share) => share.personId !== expense.paidById
  );
  if (shares.length === 0) return "Settled";
  if (shares.every((share) => share.status === "paid")) return "Settled";
  if (shares.some((share) => share.status === "open")) return "Awaiting shares";
  if (shares.some((share) => share.status === "amount_pending")) {
    return "Shares to approve";
  }
  if (shares.some((share) => share.status === "pending")) {
    return "Claims pending";
  }
  if (shares.some((share) => share.status === "unpaid")) return "Open";
  return "Open";
}

export function isShareFinalForSettlement(share: Share): boolean {
  return (
    share.status === "unpaid" ||
    share.status === "pending" ||
    share.status === "paid"
  );
}

export function isExpenseSettled(expense: Expense): boolean {
  return unpaidShares(expense).length === 0;
}

export function outstandingCents(expense: Expense): number {
  return unpaidShares(expense).reduce((sum, share) => sum + share.amountCents, 0);
}

export function isOverdue(expense: Expense, today = todayInTz()): boolean {
  return !isExpenseSettled(expense) && expense.dueDate < today;
}

export function isDueSoon(expense: Expense, today = todayInTz()): boolean {
  if (isExpenseSettled(expense) || isOverdue(expense, today)) return false;
  const days = daysBetween(today, expense.dueDate);
  return days >= 0 && days <= 2;
}

export function getReminders(
  state: LedgerState,
  today = todayInTz()
): Reminder[] {
  const reminders: Reminder[] = [];
  for (const expense of state.expenses) {
    if (!isOverdue(expense, today)) continue;
    for (const share of unpaidShares(expense)) {
      reminders.push({
        expense,
        share,
        daysOverdue: daysBetween(expense.dueDate, today),
      });
    }
  }
  return reminders.sort((a, b) => b.daysOverdue - a.daysOverdue);
}

export function netBalances(state: LedgerState): PairBalance[] {
  const totals = new Map<string, number>();

  for (const expense of state.expenses) {
    for (const share of unpaidShares(expense)) {
      const key = pairKey(share.personId, expense.paidById);
      totals.set(key, (totals.get(key) ?? 0) + share.amountCents);
    }
  }

  const nets: PairBalance[] = [];
  const seen = new Set<string>();

  for (const [key, amount] of totals) {
    const [fromId, toId] = key.split(">");
    const reverseKey = pairKey(toId, fromId);
    if (seen.has(key) || seen.has(reverseKey)) continue;
    seen.add(key);
    seen.add(reverseKey);

    const reverse = totals.get(reverseKey) ?? 0;
    const net = amount - reverse;
    if (net > 0) nets.push({ fromId, toId, amountCents: net });
    else if (net < 0) nets.push({ fromId: toId, toId: fromId, amountCents: -net });
  }

  return nets.sort((a, b) => b.amountCents - a.amountCents);
}

export function balancesForPerson(state: LedgerState, personId: string) {
  const pairs = netBalances(state);
  const owedToYou = pairs
    .filter((pair) => pair.toId === personId)
    .reduce((sum, pair) => sum + pair.amountCents, 0);
  const youOwe = pairs
    .filter((pair) => pair.fromId === personId)
    .reduce((sum, pair) => sum + pair.amountCents, 0);
  return { owedToYou, youOwe, net: owedToYou - youOwe, pairs };
}

/** Ledger view limited to spends whose expense date falls in the month. */
export function ledgerForMonth(
  state: LedgerState,
  monthKey: MonthKey
): LedgerState {
  return {
    ...state,
    expenses: state.expenses.filter((expense) =>
      expenseInMonth(expense, monthKey)
    ),
  };
}

export function monthSpendTotal(
  state: LedgerState,
  monthKey: MonthKey
): number {
  return state.expenses
    .filter((expense) => expenseInMonth(expense, monthKey))
    .reduce((sum, expense) => sum + expense.amountCents, 0);
}

export function monthBalancesForPerson(
  state: LedgerState,
  monthKey: MonthKey,
  personId: string
) {
  return balancesForPerson(ledgerForMonth(state, monthKey), personId);
}

/** The group's monthly tab for one month: on-tab spends dated in that month. */
export function ledgerForTab(
  state: LedgerState,
  monthKey: MonthKey
): LedgerState {
  return {
    ...state,
    expenses: state.expenses.filter(
      (expense) => expense.onTab && expenseInMonth(expense, monthKey)
    ),
  };
}

export function tabBalancesForPerson(
  state: LedgerState,
  monthKey: MonthKey,
  personId: string
) {
  return balancesForPerson(ledgerForTab(state, monthKey), personId);
}

export function sourceSpend(state: LedgerState, sourceId: string): number {
  return state.expenses
    .filter(
      (expense) =>
        expense.sourceId === sourceId || expense.chargedToSourceId === sourceId
    )
    .reduce((sum, expense) => sum + expense.amountCents, 0);
}

export function sourceUnpaid(state: LedgerState, sourceId: string): number {
  return state.expenses
    .filter(
      (expense) =>
        expense.sourceId === sourceId || expense.chargedToSourceId === sourceId
    )
    .reduce((sum, expense) => sum + outstandingCents(expense), 0);
}

export function nudgeText(
  expense: Expense,
  share: Share,
  people: Person[],
  sources: PaymentSource[],
  currency = "INR"
): string {
  const debtor = personById(people, share.personId)?.name ?? "Friend";
  const creditor = personById(people, expense.paidById)?.name ?? "them";
  const source = sourceById(sources, expense.sourceId)?.name;
  const amount = formatMoney(share.amountCents, currency);
  const wentOn = source ? ` It went on ${source}.` : "";
  return `Hey ${debtor}: ${amount} for ${expense.title} is still unpaid.${wentOn} It's owed to ${creditor}. Due ${expense.dueDate}.`;
}

function pairKey(fromId: string, toId: string): string {
  return `${fromId}>${toId}`;
}
