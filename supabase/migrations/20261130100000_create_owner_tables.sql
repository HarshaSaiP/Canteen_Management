create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  weight_kg numeric(12, 2) not null check (weight_kg > 0),
  total_rate numeric(12, 2) not null check (total_rate > 0),
  date_added date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  role text not null check (char_length(role) between 1 and 60),
  monthly_salary numeric(12, 2) not null check (monthly_salary > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  created_at timestamptz not null default now()
);

create table if not exists public.employee_payments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  paid_on date not null,
  created_at timestamptz not null default now()
);

create index if not exists items_date_added_idx
  on public.items (date_added desc, created_at desc);
create index if not exists employee_payments_employee_date_idx
  on public.employee_payments (employee_id, paid_on desc);

alter table public.items enable row level security;
alter table public.employees enable row level security;
alter table public.employee_payments enable row level security;

grant usage on schema public to service_role;
grant all on public.items, public.employees, public.employee_payments to service_role;
