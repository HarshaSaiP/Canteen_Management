alter table public.items
  add column if not exists remarks text not null default '';

alter table public.items
  drop constraint if exists items_remarks_length_check;

alter table public.items
  add constraint items_remarks_length_check
  check (char_length(remarks) <= 500);
