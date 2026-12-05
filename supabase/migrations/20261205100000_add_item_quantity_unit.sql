alter table public.items
  add column if not exists quantity_unit text not null default 'kg';

alter table public.items
  drop constraint if exists items_quantity_unit_check;

alter table public.items
  add constraint items_quantity_unit_check
  check (quantity_unit in ('kg', 'pieces'));
