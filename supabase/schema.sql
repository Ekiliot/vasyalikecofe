-- Like+ Supabase Schema
-- Run this entire script in Supabase Dashboard -> SQL Editor

create extension if not exists pgcrypto;

-- 1. Barista accounts (PIN-only login via Next.js server routes)
create table if not exists public.baristas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  pin_hash text not null unique,
  is_active boolean not null default true,
  rate_regular numeric not null default 500,
  rate_senior numeric not null default 700,
  pct numeric not null default 5,
  tax numeric not null default 1600,
  tax_on boolean not null default false,
  last_loc text,
  last_role text check (last_role in ('n', 's')),
  lang text not null default 'ru' check (lang in ('ru', 'ro')),
  favorite_recipes text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 2. Personal barista shifts
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  barista_id uuid not null references public.baristas(id) on delete cascade,
  shift_date date not null,
  location text,
  role_type text not null default 'n' check (role_type in ('n', 's')),
  people_count integer not null default 2 check (people_count between 1 and 10),
  tips numeric not null default 0,
  cash_entries numeric[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (barista_id, shift_date)
);

create index if not exists idx_shifts_date on public.shifts (shift_date);
create index if not exists idx_shifts_loc_date on public.shifts (location, shift_date);

-- 3. Shared daily cash register per location (prevents double-counting when 2+ baristas work same spot)
create table if not exists public.daily_cash (
  id uuid primary key default gen_random_uuid(),
  shift_date date not null,
  location text not null,
  entries numeric[] not null default '{}',
  updated_by uuid references public.baristas(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (location, shift_date)
);

create index if not exists idx_daily_cash_date on public.daily_cash (shift_date);

-- 4. Monthly advances per barista
create table if not exists public.monthly_advances (
  barista_id uuid not null references public.baristas(id) on delete cascade,
  month_key text not null,
  amount numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (barista_id, month_key)
);

-- 5. Halva & syrup write-offs
create table if not exists public.write_offs (
  id uuid primary key default gen_random_uuid(),
  barista_id uuid not null references public.baristas(id) on delete cascade,
  location text,
  shift_date date not null default current_date,
  gross_g numeric not null,
  net_g numeric not null,
  preps numeric not null,
  halva_g numeric not null,
  syrup_g numeric not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_write_offs_date on public.write_offs (shift_date desc, created_at desc);
create index if not exists idx_write_offs_barista on public.write_offs (barista_id, created_at desc);

-- 6. Transfers between spots & Depozit central
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  barista_id uuid not null references public.baristas(id) on delete cascade,
  transfer_date date not null default current_date,
  from_location text not null,
  to_location text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_transfers_date on public.transfers (transfer_date desc, created_at desc);
create index if not exists idx_transfers_barista on public.transfers (barista_id, created_at desc);

-- 7. Manager districts / custom spot presets
create table if not exists public.admin_districts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  locations text[] not null default '{}',
  is_shared boolean not null default false,
  created_at timestamptz not null default now()
);

-- Seed default shared preset: Ботаника (only if not already present)
insert into public.admin_districts (owner_id, name, locations, is_shared)
select
  null,
  'Ботаника',
  array[
    'Tiraspol',
    'Teilor',
    'MREO',
    'Guguta',
    'Arca',
    'Roz',
    'Melestiu',
    'RCB',
    'RCB Caffe',
    'RCB 2',
    'Decebal'
  ],
  true
where not exists (
  select 1 from public.admin_districts where name = 'Ботаника' and is_shared = true
);

-- Enable Row Level Security on all tables
alter table public.baristas enable row level security;
alter table public.shifts enable row level security;
alter table public.daily_cash enable row level security;
alter table public.monthly_advances enable row level security;
alter table public.write_offs enable row level security;
alter table public.transfers enable row level security;
alter table public.admin_districts enable row level security;

-- Authenticated Supabase Auth users are Admins; anon has NO direct access.
-- Baristas authenticate via signed HttpOnly cookies through Next.js API routes using service_role.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'baristas',
    'shifts',
    'daily_cash',
    'monthly_advances',
    'write_offs',
    'transfers',
    'admin_districts'
  ] loop
    execute format('drop policy if exists "admin_full_access" on public.%I', tbl);
    execute format(
      'create policy "admin_full_access" on public.%I for all to authenticated using (true) with check (true)',
      tbl
    );
  end loop;
end $$;
