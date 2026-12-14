alter table public.food_items
  rename column price to rate;

alter table public.food_items
  add column meal_type text not null default 'Other'
    check (char_length(meal_type) between 1 and 60),
  add column quantity numeric(12, 2) not null default 1
    check (quantity > 0),
  add column quantity_unit text not null default 'pieces'
    check (quantity_unit in ('kg', 'pieces')),
  add column remarks text not null default ''
    check (char_length(remarks) <= 500);
