alter table public.employee_payments
  add column if not exists remarks text not null default '';

alter table public.employee_payments
  drop constraint if exists employee_payments_remarks_length_check;

alter table public.employee_payments
  add constraint employee_payments_remarks_length_check
  check (char_length(remarks) <= 500);
