"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/spinner";
import {
  addDailyExpense,
  deleteDailyExpense,
  setDailyBudget,
} from "@/lib/actions";
import { createClient } from "@/lib/supabase/client";
import {
  formatDisplayDate,
  formatMoney,
  isoDate,
  parseMoneyToCents,
} from "@/lib/money";
import { PersonAvatar } from "@/components/person-avatar";
import {
  expenseInMonth,
  formatMonthLabel,
  monthKeyFromIso,
  todayInTz,
} from "@/lib/month";
import type { DailyBudgetState, DailyExpense, Person } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_BILLS = 10;
const MAX_BILL_BYTES = 10 * 1024 * 1024;

type LineItemDraft = { name: string; amount: string };

export function DailyExpensesView({
  groupId,
  currency,
  people,
  currentUserId,
  initial,
}: {
  groupId: string;
  currency: string;
  people: Person[];
  currentUserId: string;
  initial: DailyBudgetState;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayInTz());
  const [error, setError] = useState("");

  const budgetCents = initial.budgetCents;
  const today = todayInTz();
  const selectedMonth = monthKeyFromIso(selectedDate);

  const spentToday = useMemo(
    () =>
      initial.expenses
        .filter((expense) => expense.date === selectedDate)
        .reduce((sum, expense) => sum + expense.amountCents, 0),
    [initial.expenses, selectedDate],
  );

  const spentThisMonth = useMemo(
    () =>
      initial.expenses
        .filter((expense) => expenseInMonth(expense, selectedMonth))
        .reduce((sum, expense) => sum + expense.amountCents, 0),
    [initial.expenses, selectedMonth],
  );

  const remaining = budgetCents == null ? null : budgetCents - spentThisMonth;

  const dayExpenses = useMemo(
    () =>
      initial.expenses
        .filter((expense) => expense.date === selectedDate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [initial.expenses, selectedDate],
  );

  function refresh() {
    startTransition(() => router.refresh());
  }

  async function removeExpense(expense: DailyExpense) {
    setError("");
    const result = await deleteDailyExpense(groupId, expense.id);
    if (result.error) {
      setError(result.error);
      return;
    }
    refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl tracking-tight">
            Daily expenses
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Shared group tracker — monthly budget, daily spend log. Everyone can
            add items and bills; no splits.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setBudgetOpen(true)}>
            {budgetCents == null ? "Set monthly budget" : "Edit budget"}
          </Button>
          <Button
            onClick={() => setAddOpen(true)}
            disabled={budgetCents == null}
          >
            <PlusIcon />
            Add expense
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="text-sm text-muted-foreground">
              {formatMonthLabel(selectedMonth)} budget
            </CardTitle>
            <p className="mt-1 font-heading text-2xl tabular-nums">
              {budgetCents == null
                ? "Not set"
                : formatMoney(budgetCents, currency)}
            </p>
          </div>
          <Input
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
            className="w-auto"
          />
        </CardHeader>
        <CardContent className="space-y-3">
          {budgetCents == null ? (
            <p className="text-sm text-muted-foreground">
              Set a monthly budget first. Daily expenses count against it.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat
                  label="Spent this month"
                  value={formatMoney(spentThisMonth, currency)}
                />
                <Stat
                  label={
                    selectedDate === today ? "Spent today" : "Spent this day"
                  }
                  value={formatMoney(spentToday, currency)}
                />
                <Stat
                  label="Remaining"
                  value={formatMoney(remaining ?? 0, currency)}
                  tone={
                    (remaining ?? 0) < 0
                      ? "danger"
                      : (remaining ?? 0) === 0
                        ? "muted"
                        : "ok"
                  }
                />
                <Stat
                  label="Used"
                  value={`${Math.min(
                    100,
                    Math.round((spentThisMonth / budgetCents) * 100),
                  )}%`}
                />
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    (remaining ?? 0) < 0 ? "bg-destructive" : "bg-primary",
                  )}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((spentThisMonth / budgetCents) * 100),
                    )}%`,
                  }}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {pending ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-3" /> Updating…
        </p>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg">
            {selectedDate === today
              ? "Today's items"
              : formatDisplayDate(selectedDate)}
          </h2>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAddOpen(true)}
            disabled={budgetCents == null}
          >
            <PlusIcon />
            Add item
          </Button>
        </div>

        {budgetCents == null ? (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center space-y-2">
            <p className="font-medium">Set a monthly budget to start</p>
            <p className="text-sm text-muted-foreground">
              Pick a shared monthly budget for the group, then anyone can log
              daily spends and bills against it.
            </p>
            <Button size="sm" onClick={() => setBudgetOpen(true)}>
              Set budget
            </Button>
          </div>
        ) : dayExpenses.length === 0 ? (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center space-y-2">
            <p className="font-medium">No expenses yet</p>
            <p className="text-sm text-muted-foreground">
              Add coffee, groceries, transport — anything that should come out
              of today&apos;s budget.
            </p>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              Add expense
            </Button>
          </div>
        ) : (
          <ul className="grid gap-3">
            {dayExpenses.map((expense) => {
              const loggedBy = people.find((p) => p.id === expense.createdById);
              const byYou = expense.createdById === currentUserId;
              return (
                <li
                  key={expense.id}
                  className="rounded-xl border px-4 py-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2">
                      <PersonAvatar person={loggedBy} size="sm" />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{expense.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Logged by{" "}
                          {byYou ? "you" : (loggedBy?.name ?? "member")}
                        </p>
                        {expense.notes ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {expense.notes}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <p className="font-heading text-base tabular-nums">
                        {formatMoney(expense.amountCents, currency)}
                      </p>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => removeExpense(expense)}
                        aria-label={`Delete ${expense.title}`}
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {expense.items.length > 0 ? (
                    <ul className="rounded-lg bg-muted/60 px-3 py-2 text-xs space-y-1">
                      {expense.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex justify-between gap-2 tabular-nums"
                        >
                          <span className="truncate text-muted-foreground">
                            {item.name}
                          </span>
                          <span>{formatMoney(item.amountCents, currency)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {expense.billUrls.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {expense.billUrls.map((url, index) => (
                        <a
                          key={`${expense.id}-${index}`}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {expense.billUrls.length === 1
                            ? "View bill"
                            : `Bill ${index + 1}`}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <SetBudgetDialog
        open={budgetOpen}
        onOpenChange={setBudgetOpen}
        currency={currency}
        initialCents={budgetCents}
        onSave={async (cents) => {
          const result = await setDailyBudget(groupId, cents);
          if (result.error) return result.error;
          refresh();
          return null;
        }}
      />

      <AddDailyExpenseDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        groupId={groupId}
        currency={currency}
        defaultDate={selectedDate}
        remainingCents={remaining}
        onSaved={() => {
          refresh();
        }}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "ok" | "muted" | "danger";
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-0.5 font-heading text-lg tabular-nums",
          tone === "danger" && "text-destructive",
          tone === "ok" && "text-primary",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function SetBudgetDialog({
  open,
  onOpenChange,
  currency,
  initialCents,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  initialCents: number | null;
  onSave: (cents: number) => Promise<string | null>;
}) {
  const [amount, setAmount] = useState(
    initialCents != null ? String(initialCents / 100) : "",
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAmount(initialCents != null ? String(initialCents / 100) : "");
          setError("");
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Group monthly budget</DialogTitle>
          <DialogDescription>
            Shared allowance for the whole group each month. Daily spends from
            anyone reduce what&apos;s left.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="daily-budget">Amount ({currency})</Label>
          <Input
            id="daily-budget"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="500"
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              const cents = parseMoneyToCents(amount);
              if (!cents) {
                setError("Enter a budget greater than zero.");
                return;
              }
              setSaving(true);
              setError("");
              const err = await onSave(cents);
              setSaving(false);
              if (err) {
                setError(err);
                return;
              }
              onOpenChange(false);
            }}
          >
            {saving ? (
              <>
                <Spinner className="text-primary-foreground" />
                Saving…
              </>
            ) : (
              "Save budget"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddDailyExpenseDialog({
  open,
  onOpenChange,
  groupId,
  currency,
  defaultDate,
  remainingCents,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  currency: string;
  defaultDate: string;
  remainingCents: number | null;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <AddDailyExpenseForm
          groupId={groupId}
          currency={currency}
          defaultDate={defaultDate}
          remainingCents={remainingCents}
          onClose={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

function AddDailyExpenseForm({
  groupId,
  currency,
  defaultDate,
  remainingCents,
  onClose,
  onSaved,
}: {
  groupId: string;
  currency: string;
  defaultDate: string;
  remainingCents: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(defaultDate || isoDate(0));
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<LineItemDraft[]>([]);
  const [billFiles, setBillFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const itemsTotal = useMemo(() => {
    if (items.length === 0) return null;
    return items.reduce((sum, item) => {
      const cents = parseMoneyToCents(item.amount) ?? 0;
      return sum + cents;
    }, 0);
  }, [items]);

  function addBillFiles(files: File[]) {
    const tooBig = files.filter((file) => file.size > MAX_BILL_BYTES);
    const room = MAX_BILLS - billFiles.length;
    const accepted = files
      .filter((file) => file.size <= MAX_BILL_BYTES)
      .slice(0, room);
    if (tooBig.length > 0) {
      setError(
        `${tooBig.map((f) => f.name).join(", ")} ${
          tooBig.length === 1 ? "is" : "are"
        } over 10 MB.`,
      );
    } else if (files.length > room) {
      setError(`You can attach up to ${MAX_BILLS} files.`);
    } else {
      setError("");
    }
    if (accepted.length > 0) {
      setBillFiles((current) => [...current, ...accepted]);
    }
  }

  async function submit() {
    if (saving) return;
    const amountCents =
      items.length > 0 ? itemsTotal : parseMoneyToCents(amount);
    if (!title.trim()) {
      setError("Name this expense (e.g. lunch, groceries).");
      return;
    }
    if (!amountCents || amountCents <= 0) {
      setError(
        items.length > 0
          ? "Add at least one item with an amount."
          : "Enter an amount.",
      );
      return;
    }
    if (items.length > 0) {
      const incomplete = items.some(
        (item) => !item.name.trim() || parseMoneyToCents(item.amount) == null,
      );
      if (incomplete) {
        setError("Fill in every item name and amount.");
        return;
      }
    }

    setSaving(true);
    setError("");

    const billPaths: string[] = [];
    if (billFiles.length > 0) {
      const bucket = createClient().storage.from("bills");
      const results = await Promise.all(
        billFiles.map(async (file) => {
          const ext = file.name.split(".").pop() || "jpg";
          const path = `${groupId}/daily/${crypto.randomUUID()}.${ext}`;
          const { error: uploadError } = await bucket.upload(path, file, {
            cacheControl: "3600",
            upsert: false,
          });
          return { path, error: uploadError };
        }),
      );
      const failed = results.find((result) => result.error);
      if (failed) {
        const uploaded = results
          .filter((result) => !result.error)
          .map((result) => result.path);
        if (uploaded.length > 0) await bucket.remove(uploaded);
        setSaving(false);
        setError(failed.error!.message);
        return;
      }
      billPaths.push(...results.map((result) => result.path));
    }

    const result = await addDailyExpense(groupId, {
      title,
      amountCents,
      date,
      notes,
      billPaths,
      items:
        items.length > 0
          ? items.map((item) => ({
              name: item.name,
              amountCents: parseMoneyToCents(item.amount)!,
            }))
          : undefined,
    });

    setSaving(false);
    if (result.error) {
      if (billPaths.length > 0) {
        await createClient().storage.from("bills").remove(billPaths);
      }
      setError(result.error);
      return;
    }

    onSaved();
    onClose();
  }

  return (
    <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Add daily expense</DialogTitle>
        <DialogDescription>
          Log a day&apos;s spend on the group tracker. Optionally break it into
          items and upload the bill.
          {remainingCents != null ? (
            <>
              {" "}
              Remaining this month:{" "}
              <span className="font-medium text-foreground">
                {formatMoney(remainingCents, currency)}
              </span>
              .
            </>
          ) : null}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="daily-title">What was it?</Label>
          <Input
            id="daily-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Lunch, groceries, auto…"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {items.length === 0 ? (
            <div className="grid gap-1.5">
              <Label htmlFor="daily-amount">Amount</Label>
              <Input
                id="daily-amount"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="120"
              />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label>Total</Label>
              <p className="flex h-9 items-center rounded-md border px-3 text-sm tabular-nums">
                {formatMoney(itemsTotal ?? 0, currency)}
              </p>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="daily-date">Date</Label>
            <Input
              id="daily-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-2 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label>Items</Label>
              <p className="text-xs text-muted-foreground">
                Optional line items from a bill or receipt.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setItems((current) => [...current, { name: "", amount: "" }])
              }
            >
              <PlusIcon />
              Add item
            </Button>
          </div>
          {items.length > 0 ? (
            <ul className="grid gap-2">
              {items.map((item, index) => (
                <li
                  key={index}
                  className="grid grid-cols-[1fr_6.5rem_auto] gap-2"
                >
                  <Input
                    value={item.name}
                    onChange={(event) => {
                      const value = event.target.value;
                      setItems((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, name: value } : row,
                        ),
                      );
                    }}
                    placeholder="Item name"
                  />
                  <Input
                    inputMode="decimal"
                    value={item.amount}
                    onChange={(event) => {
                      const value = event.target.value;
                      setItems((current) =>
                        current.map((row, i) =>
                          i === index ? { ...row, amount: value } : row,
                        ),
                      );
                    }}
                    placeholder="0"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setItems((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                    aria-label="Remove item"
                  >
                    <XIcon className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="daily-bill">Bills / receipts (optional)</Label>
          <Input
            id="daily-bill"
            type="file"
            multiple
            accept="image/*,application/pdf"
            disabled={billFiles.length >= MAX_BILLS}
            onChange={(event) => {
              addBillFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          {billFiles.length > 0 ? (
            <ul className="grid gap-1">
              {billFiles.map((file, index) => (
                <li
                  key={`${file.name}-${file.lastModified}-${index}`}
                  className="flex items-center justify-between gap-2 rounded-md bg-muted/70 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setBillFiles((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                    className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                    aria-label={`Remove ${file.name}`}
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Add up to {MAX_BILLS} photos or PDFs, 10 MB each.
            </p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="daily-notes">Note</Label>
          <Textarea
            id="daily-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Store, tip, payment method…"
          />
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={saving}>
          {saving ? (
            <>
              <Spinner className="text-primary-foreground" />
              Saving…
            </>
          ) : (
            "Add expense"
          )}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
