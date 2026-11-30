-- Personal daily budget + expense log (per member, per group)

create table if not exists public.daily_budgets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  updated_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create table if not exists public.daily_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  amount_cents integer not null check (amount_cents > 0),
  date date not null,
  notes text,
  bill_paths text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.daily_expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.daily_expenses (id) on delete cascade,
  name text not null,
  amount_cents integer not null check (amount_cents >= 0),
  sort_order integer not null default 0
);

create index if not exists daily_budgets_group_user_idx
  on public.daily_budgets (group_id, user_id);
create index if not exists daily_expenses_group_user_date_idx
  on public.daily_expenses (group_id, user_id, date desc);
create index if not exists daily_expense_items_expense_idx
  on public.daily_expense_items (expense_id);

alter table public.daily_budgets enable row level security;
alter table public.daily_expenses enable row level security;
alter table public.daily_expense_items enable row level security;

drop policy if exists daily_budgets_select on public.daily_budgets;
drop policy if exists daily_budgets_insert on public.daily_budgets;
drop policy if exists daily_budgets_update on public.daily_budgets;
drop policy if exists daily_budgets_delete on public.daily_budgets;

create policy daily_budgets_select on public.daily_budgets
  for select to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_budgets_insert on public.daily_budgets
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_budgets_update on public.daily_budgets
  for update to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id))
  with check (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_budgets_delete on public.daily_budgets
  for delete to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists daily_expenses_select on public.daily_expenses;
drop policy if exists daily_expenses_insert on public.daily_expenses;
drop policy if exists daily_expenses_update on public.daily_expenses;
drop policy if exists daily_expenses_delete on public.daily_expenses;

create policy daily_expenses_select on public.daily_expenses
  for select to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_expenses_insert on public.daily_expenses
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_expenses_update on public.daily_expenses
  for update to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id))
  with check (user_id = auth.uid() and public.is_group_member(group_id));
create policy daily_expenses_delete on public.daily_expenses
  for delete to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id));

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
        and e.user_id = auth.uid()
        and public.is_group_member(e.group_id)
    )
  );
create policy daily_expense_items_insert on public.daily_expense_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and e.user_id = auth.uid()
        and public.is_group_member(e.group_id)
    )
  );
create policy daily_expense_items_update on public.daily_expense_items
  for update to authenticated
  using (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and e.user_id = auth.uid()
        and public.is_group_member(e.group_id)
    )
  )
  with check (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and e.user_id = auth.uid()
        and public.is_group_member(e.group_id)
    )
  );
create policy daily_expense_items_delete on public.daily_expense_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.daily_expenses e
      where e.id = expense_id
        and e.user_id = auth.uid()
        and public.is_group_member(e.group_id)
    )
  );
