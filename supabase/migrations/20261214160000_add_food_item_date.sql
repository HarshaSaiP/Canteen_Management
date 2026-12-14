alter table public.food_items
  add column date_added date;

update public.food_items
set date_added = created_at::date
where date_added is null;

alter table public.food_items
  alter column date_added set default current_date,
  alter column date_added set not null;

create index if not exists food_items_date_added_idx
  on public.food_items (date_added desc, created_at desc);