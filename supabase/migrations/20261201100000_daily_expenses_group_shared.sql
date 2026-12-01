-- Daily expenses are a shared group tracker (not personal Splitwise shares)

-- One budget per group
alter table public.daily_budgets
  drop constraint if exists daily_budgets_group_id_user_id_key;

delete from public.daily_budgets a
using public.daily_budgets b
where a.group_id = b.group_id
  and a.ctid < b.ctid;

alter table public.daily_budgets
  add constraint daily_budgets_group_id_key unique (group_id);

drop index if exists daily_budgets_group_user_idx;
create index if not exists daily_budgets_group_id_idx
  on public.daily_budgets (group_id);

-- Shared visibility: any group member can read/write the group tracker
drop policy if exists daily_budgets_select on public.daily_budgets;
drop policy if exists daily_budgets_insert on public.daily_budgets;
drop policy if exists daily_budgets_update on public.daily_budgets;
drop policy if exists daily_budgets_delete on public.daily_budgets;

create policy daily_budgets_select on public.daily_budgets
  for select to authenticated
  using (public.is_group_member(group_id));
create policy daily_budgets_insert on public.daily_budgets
  for insert to authenticated
  with check (public.is_group_member(group_id) and user_id = auth.uid());
create policy daily_budgets_update on public.daily_budgets
  for update to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id) and user_id = auth.uid());
create policy daily_budgets_delete on public.daily_budgets
  for delete to authenticated
  using (public.is_group_member(group_id));

drop policy if exists daily_expenses_select on public.daily_expenses;
drop policy if exists daily_expenses_insert on public.daily_expenses;
drop policy if exists daily_expenses_update on public.daily_expenses;
drop policy if exists daily_expenses_delete on public.daily_expenses;

create policy daily_expenses_select on public.daily_expenses
  for select to authenticated
  using (public.is_group_member(group_id));
create policy daily_expenses_insert on public.daily_expenses
  for insert to authenticated
  with check (public.is_group_member(group_id) and user_id = auth.uid());
create policy daily_expenses_update on public.daily_expenses
  for update to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));
create policy daily_expenses_delete on public.daily_expenses
  for delete to authenticated
  using (public.is_group_member(group_id));

drop policy if exists daily_expense_items_select on public.daily_expense_items;
drop policy if exists daily_expense_items_insert on public.daily_expense_items;
drop policy if exists daily_expense_items_update on public.daily_expense_items;
drop policy if exists daily_expense_items_delete on public.daily_expense_items;

create policy daily_expense_items_select on public.daily_expense_items
  for select to authenticated
  using (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and public.is_group_member(e.group_id)
    )
  );
create policy daily_expense_items_insert on public.daily_expense_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and public.is_group_member(e.group_id)
        and e.user_id = auth.uid()
    )
  );
create policy daily_expense_items_update on public.daily_expense_items
  for update to authenticated
  using (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and public.is_group_member(e.group_id)
    )
  )
  with check (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and public.is_group_member(e.group_id)
    )
  );
create policy daily_expense_items_delete on public.daily_expense_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and public.is_group_member(e.group_id)
    )
  );
