-- Run this script in the Supabase SQL Editor for your project.
-- Row Level Security ensures authenticated users can only access their own rows.

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null check (category in ('Food', 'Rent', 'Transport', 'Utilities', 'Entertainment', 'Salary', 'Shopping', 'Health', 'Other')),
  date date not null,
  description text not null default '' check (char_length(description) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc, created_at desc);

alter table public.transactions enable row level security;

drop policy if exists "Users can read their own transactions" on public.transactions;
create policy "Users can read their own transactions"
  on public.transactions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own transactions" on public.transactions;
create policy "Users can create their own transactions"
  on public.transactions for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own transactions" on public.transactions;
create policy "Users can update their own transactions"
  on public.transactions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own transactions" on public.transactions;
create policy "Users can delete their own transactions"
  on public.transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.transactions to authenticated;

create table if not exists public.budgets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  monthly_limit numeric(12, 2) not null check (monthly_limit > 0),
  updated_at timestamptz not null default now()
);

alter table public.budgets enable row level security;

drop policy if exists "Users can read their own budget" on public.budgets;
create policy "Users can read their own budget"
  on public.budgets for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own budget" on public.budgets;
create policy "Users can create their own budget"
  on public.budgets for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own budget" on public.budgets;
create policy "Users can update their own budget"
  on public.budgets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.budgets to authenticated;
