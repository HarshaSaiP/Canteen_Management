alter table public.food_items
  alter column quantity type numeric(12, 0)
    using round(quantity)::numeric(12, 0),
  drop column quantity_unit;
