import { notFound } from "next/navigation";
import { DailyExpensesView } from "@/components/daily-expenses-view";
import { loadDailyBudgetState, loadGroupLedger } from "@/lib/data";

export default async function DailyExpensesPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const [ledger, daily] = await Promise.all([
    loadGroupLedger(groupId),
    loadDailyBudgetState(groupId),
  ]);

  if (!ledger || !daily) notFound();

  return (
    <DailyExpensesView
      groupId={groupId}
      currency={ledger.currency}
      people={ledger.people}
      currentUserId={ledger.currentUserId}
      initial={daily}
    />
  );
}
