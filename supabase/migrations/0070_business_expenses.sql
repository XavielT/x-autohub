-- =============================================================================
-- 0070 · Gastos del negocio (solo admin)
-- =============================================================================
--
-- Hasta aquí X AutoHub sabía cuánto cobra (los abonos de las facturas, 0066) pero no cuánto gasta, así que no había
-- forma de ver la utilidad. Ahora los gastos tienen su propia tabla, que un admin crea, edita y borra desde
-- /admin/finanzas:
--
--   · `business_expenses`: fecha, monto (siempre mayor que cero), categoría, a quién se le pagó, cómo se pagó y una nota
--     (el número de la factura del proveedor, por ejemplo). Solo un admin la lee y escribe; `anon` ni siquiera tiene el
--     permiso de tabla.
--   · La utilidad no se guarda: sale de lo cobrado menos lo gastado en el período (`finance-summary.ts`).
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

create table if not exists public.business_expenses (
  id           uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  amount       numeric(12, 2) not null check (amount > 0),
  category     text not null default 'otros'
               check (category in ('repuestos', 'herramientas', 'alquiler', 'servicios', 'nomina', 'transporte', 'marketing', 'impuestos', 'comisiones', 'otros')),
  vendor       text not null default '',
  method       text not null default 'efectivo'
               check (method in ('efectivo', 'transferencia', 'tarjeta', 'cheque', 'otro')),
  note         text not null default '',
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists business_expenses_date_idx on public.business_expenses (expense_date desc);

comment on table public.business_expenses is
  'Gastos del negocio. Solo admin. La utilidad se calcula (cobrado - gastos), no se guarda.';

-- Marca de tiempo y autor: no se escriben desde el navegador.
create or replace function public.business_expenses_touch()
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
  -- Un BEFORE por fila devuelve `new` en insert y update; esta función no cubre delete.
  return new;
end;
$$;

revoke all on function public.business_expenses_touch() from public;
revoke execute on function public.business_expenses_touch() from anon, authenticated;

drop trigger if exists business_expenses_touch on public.business_expenses;
create trigger business_expenses_touch
  before insert or update on public.business_expenses
  for each row execute function public.business_expenses_touch();

-- Solo admin.
alter table public.business_expenses enable row level security;

revoke all on public.business_expenses from public;
revoke all on public.business_expenses from anon, authenticated;
grant select, insert, update, delete on public.business_expenses to authenticated;

drop policy if exists "solo admin lee los gastos" on public.business_expenses;
create policy "solo admin lee los gastos" on public.business_expenses
  for select to authenticated using (public.is_admin());

drop policy if exists "solo admin crea los gastos" on public.business_expenses;
create policy "solo admin crea los gastos" on public.business_expenses
  for insert to authenticated with check (public.is_admin());

drop policy if exists "solo admin edita los gastos" on public.business_expenses;
create policy "solo admin edita los gastos" on public.business_expenses
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "solo admin borra los gastos" on public.business_expenses;
create policy "solo admin borra los gastos" on public.business_expenses
  for delete to authenticated using (public.is_admin());
