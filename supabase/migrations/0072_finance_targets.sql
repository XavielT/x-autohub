-- =============================================================================
-- 0072 · Metas y presupuestos de Finanzas (solo admin)
-- =============================================================================
--
-- Una meta mensual de cobros y un tope de gasto por categoría, para ver en /admin/finanzas cuánto va del mes:
--
--   · `finance_targets (key, amount)`: `key` es `income` (la meta de lo que se quiere cobrar al mes) o una de las categorías
--     de gasto (el presupuesto mensual de esa categoría). Una fila por clave; sin fila = sin meta. El monto es mayor que cero:
--     quitar una meta es borrar su fila.
--   · Solo un admin la lee y escribe; `anon` ni siquiera tiene el permiso de tabla.
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

create table if not exists public.finance_targets (
  key        text primary key
             check (key in ('income', 'repuestos', 'herramientas', 'alquiler', 'servicios', 'nomina', 'transporte', 'marketing', 'impuestos', 'comisiones', 'otros')),
  amount     numeric(12, 2) not null check (amount > 0),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);

comment on table public.finance_targets is
  'Meta mensual de cobros (key = income) y presupuesto mensual por categoría de gasto. Solo admin. Sin fila = sin meta.';

create or replace function public.finance_targets_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.finance_targets_touch() from public;
revoke execute on function public.finance_targets_touch() from anon, authenticated;

drop trigger if exists finance_targets_touch on public.finance_targets;
create trigger finance_targets_touch
  before insert or update on public.finance_targets
  for each row execute function public.finance_targets_touch();

alter table public.finance_targets enable row level security;

revoke all on public.finance_targets from public;
revoke all on public.finance_targets from anon, authenticated;
grant select, insert, update, delete on public.finance_targets to authenticated;

drop policy if exists "solo admin lee las metas" on public.finance_targets;
create policy "solo admin lee las metas" on public.finance_targets
  for select to authenticated using (public.is_admin());

drop policy if exists "solo admin crea las metas" on public.finance_targets;
create policy "solo admin crea las metas" on public.finance_targets
  for insert to authenticated with check (public.is_admin());

drop policy if exists "solo admin edita las metas" on public.finance_targets;
create policy "solo admin edita las metas" on public.finance_targets
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "solo admin borra las metas" on public.finance_targets;
create policy "solo admin borra las metas" on public.finance_targets
  for delete to authenticated using (public.is_admin());
