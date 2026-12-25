create table if not exists public.weekly_menu (
  weekday text not null check (weekday in ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
  meal text not null check (meal in ('Tiffin', 'Lunch', 'Dinner')),
  item text not null default '' check (char_length(item) <= 100),
  primary key (weekday, meal)
);

alter table public.weekly_menu enable row level security;

grant usage on schema public to service_role;
grant all on public.weekly_menu to service_role;
