create table if not exists public.food_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  price numeric(12, 2) not null check (price > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  created_at timestamptz not null default now()
);

create index if not exists food_items_created_at_idx
  on public.food_items (created_at desc);

alter table public.food_items enable row level security;
grant all on public.food_items to service_role;
