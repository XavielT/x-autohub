-- =============================================================================
-- 0071 · Gastos fijos recurrentes (solo admin)
-- =============================================================================
--
-- El alquiler, el internet o la nómina se repiten cada mes. En vez de anotarlos a mano cada vez, se define una plantilla:
--
--   · `recurring_expenses`: nombre, monto, categoría, método, a quién se paga, el día del mes en que se paga (1 a 28, para que
--     exista en todos los meses) y si está activa. Solo un admin la lee y escribe.
--   · `business_expenses.recurring_id`: de qué plantilla salió el gasto (nulo para uno anotado a mano). Si la plantilla se
--     borra, los gastos que ya salieron se quedan y el vínculo pasa a nulo.
--   · Un índice único `(recurring_id, año y mes)`: una plantilla genera **un** gasto por mes, aunque dos pestañas pulsen
--     "Generar" a la vez. No hay cron: el panel los genera cuando alguien lo pide, y a nadie le aparece un gasto que no vio.
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

create table if not exists public.recurring_expenses (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) > 0),
  amount       numeric(12, 2) not null check (amount > 0),
  category     text not null default 'otros'
               check (category in ('repuestos', 'herramientas', 'alquiler', 'servicios', 'nomina', 'transporte', 'marketing', 'impuestos', 'comisiones', 'otros')),
  vendor       text not null default '',
  method       text not null default 'transferencia'
               check (method in ('efectivo', 'transferencia', 'tarjeta', 'cheque', 'otro')),
  day_of_month integer not null default 1 check (day_of_month between 1 and 28),
  is_active    boolean not null default true,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.recurring_expenses is
  'Plantillas de gastos fijos mensuales. Solo admin. El gasto de cada mes lo genera el panel (business_expenses.recurring_id).';

create or replace function public.recurring_expenses_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.recurring_expenses_touch() from public;
revoke execute on function public.recurring_expenses_touch() from anon, authenticated;

drop trigger if exists recurring_expenses_touch on public.recurring_expenses;
create trigger recurring_expenses_touch
  before insert or update on public.recurring_expenses
  for each row execute function public.recurring_expenses_touch();

alter table public.recurring_expenses enable row level security;

revoke all on public.recurring_expenses from public;
revoke all on public.recurring_expenses from anon, authenticated;
grant select, insert, update, delete on public.recurring_expenses to authenticated;

drop policy if exists "solo admin lee los gastos fijos" on public.recurring_expenses;
create policy "solo admin lee los gastos fijos" on public.recurring_expenses
  for select to authenticated using (public.is_admin());

drop policy if exists "solo admin crea los gastos fijos" on public.recurring_expenses;
create policy "solo admin crea los gastos fijos" on public.recurring_expenses
  for insert to authenticated with check (public.is_admin());

drop policy if exists "solo admin edita los gastos fijos" on public.recurring_expenses;
create policy "solo admin edita los gastos fijos" on public.recurring_expenses
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "solo admin borra los gastos fijos" on public.recurring_expenses;
create policy "solo admin borra los gastos fijos" on public.recurring_expenses
  for delete to authenticated using (public.is_admin());

-- El vínculo de cada gasto con su plantilla, y una sola vez por mes.
alter table public.business_expenses
  add column if not exists recurring_id uuid references public.recurring_expenses (id) on delete set null;

create unique index if not exists business_expenses_recurring_month_idx
  on public.business_expenses (recurring_id, ((extract(year from expense_date)::int * 100) + extract(month from expense_date)::int))
  where recurring_id is not null;
