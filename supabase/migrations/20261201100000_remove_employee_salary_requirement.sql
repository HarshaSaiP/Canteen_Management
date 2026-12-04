alter table public.employees
  alter column monthly_salary drop not null;

alter table public.employees
  drop constraint if exists employees_monthly_salary_check;
