-- Run in the Supabase SQL editor. Signed-in users save workspaces, suites, cases and runs in these tables.
create table if not exists public.promptcheck_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.promptcheck_suites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.promptcheck_workspaces(id) on delete cascade,
  name text not null
);
create table if not exists public.promptcheck_cases (
  id uuid primary key default gen_random_uuid(),
  suite_id uuid not null references public.promptcheck_suites(id) on delete cascade,
  data jsonb not null
);
create table if not exists public.promptcheck_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.promptcheck_workspaces(id) on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null
);
alter table public.promptcheck_workspaces enable row level security;
alter table public.promptcheck_suites enable row level security;
alter table public.promptcheck_cases enable row level security;
alter table public.promptcheck_runs enable row level security;
create policy workspace_owner on public.promptcheck_workspaces for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy suite_owner on public.promptcheck_suites for all to authenticated
  using (exists (select 1 from public.promptcheck_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.promptcheck_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));
create policy case_owner on public.promptcheck_cases for all to authenticated
  using (exists (select 1 from public.promptcheck_suites s join public.promptcheck_workspaces w on w.id = s.workspace_id where s.id = suite_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.promptcheck_suites s join public.promptcheck_workspaces w on w.id = s.workspace_id where s.id = suite_id and w.owner_id = auth.uid()));
create policy run_owner on public.promptcheck_runs for all to authenticated
  using (exists (select 1 from public.promptcheck_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.promptcheck_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));
grant select, insert, update, delete on public.promptcheck_workspaces, public.promptcheck_suites, public.promptcheck_cases, public.promptcheck_runs to authenticated;

create table if not exists public.promptcheck_quota (
  key text not null,
  day date not null,
  count integer not null,
  primary key (key, day)
);
alter table public.promptcheck_quota enable row level security;
revoke all on public.promptcheck_quota from anon, authenticated;
create or replace function public.consume_promptcheck_quota(p_key text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_key !~ '^[a-f0-9]{64}$' or p_limit < 1 or p_limit > 1000 then return false; end if;
  insert into public.promptcheck_quota as q (key, day, count)
    values (p_key, (now() at time zone 'UTC')::date, 1)
    on conflict (key, day) do update set count = q.count + 1
    returning count into n;
  return n <= p_limit;
end;
$$;
revoke all on function public.consume_promptcheck_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_promptcheck_quota(text, integer) to service_role;
