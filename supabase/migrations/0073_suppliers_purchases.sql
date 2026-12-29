-- =============================================================================
-- 0073 · Proveedores y compras (solo admin)
-- =============================================================================
--
-- A quién se le compra y qué se pidió, para saber qué falta por recibir y por pagar:
--
--   · `suppliers`: el directorio de proveedores (nombre, teléfono, RNC, nota). Uno con compras no se borra (`restrict`): se apaga.
--   · `purchases`: una compra a un proveedor, con sus líneas (`items`: descripción, cantidad, costo unitario). El total lo
--     calcula la base (`purchases_prepare`) y no se manda desde el navegador. Estado: pedida, recibida o cancelada.
--   · Pagar una compra pasa SOLO por `pay_purchase()`: en una sola transacción crea el gasto en `business_expenses` (monto =
--     total, proveedor = su nombre) y lo ata a la compra (`expense_id`). Así Finanzas cuenta el gasto una vez y nunca queda
--     una compra pagada sin su gasto. Si el gasto se borra, la compra vuelve a "por pagar" (`on delete set null`).
--   · Una compra pagada ya no cambia de líneas, de proveedor ni se cancela: el gasto ya salió con ese monto.
--   · No toca el stock de la tienda: eso sigue siendo del inventario.
--
-- Solo un admin lee y escribe; `anon` ni siquiera tiene el permiso de tabla.
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

create table if not exists public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> ''),
  phone      text not null default '',
  rnc        text not null default '',
  note       text not null default '',
  is_active  boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id            uuid primary key default gen_random_uuid(),
  supplier_id   uuid not null references public.suppliers (id) on delete restrict,
  purchase_date date not null default current_date,
  reference     text not null default '',
  items         jsonb not null default '[]'::jsonb,
  total         numeric(12, 2) not null default 0 check (total >= 0),
  status        text not null default 'pedida' check (status in ('pedida', 'recibida', 'cancelada')),
  expense_id    uuid unique references public.business_expenses (id) on delete set null,
  note          text not null default '',
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists purchases_date_idx on public.purchases (purchase_date desc);
create index if not exists purchases_supplier_idx on public.purchases (supplier_id);

comment on table public.suppliers is 'Directorio de proveedores. Solo admin. Con compras no se borra: se apaga.';
comment on table public.purchases is
  'Compras a proveedores. Solo admin. El total lo calcula la base; pagar pasa por pay_purchase() y crea el gasto.';

-- Marca de tiempo y autor de los proveedores.
create or replace function public.suppliers_touch()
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

revoke all on function public.suppliers_touch() from public;
revoke execute on function public.suppliers_touch() from anon, authenticated;

drop trigger if exists suppliers_touch on public.suppliers;
create trigger suppliers_touch
  before insert or update on public.suppliers
  for each row execute function public.suppliers_touch();

-- Valida las líneas, calcula el total y protege lo que una compra pagada ya no puede cambiar.
create or replace function public.purchases_prepare()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  line  jsonb;
  qty   numeric;
  cost  numeric;
  sum_  numeric := 0;
begin
  if jsonb_typeof(new.items) is distinct from 'array' then
    raise exception 'Las líneas de la compra tienen que ser una lista.' using errcode = '22023';
  end if;

  for line in select * from jsonb_array_elements(new.items) loop
    if btrim(coalesce(line ->> 'description', '')) = '' then
      raise exception 'Cada línea de la compra necesita una descripción.' using errcode = '22023';
    end if;
    begin
      qty  := (line ->> 'quantity')::numeric;
      cost := (line ->> 'unitCost')::numeric;
    exception when others then
      raise exception 'La cantidad y el costo de cada línea tienen que ser números.' using errcode = '22023';
    end;
    if qty is null or qty <= 0 or cost is null or cost < 0 then
      raise exception 'La cantidad tiene que ser mayor que cero y el costo no puede ser negativo.' using errcode = '22023';
    end if;
    sum_ := sum_ + round(qty * cost, 2);
  end loop;

  new.total := round(sum_, 2);

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.expense_id := null;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    -- `expense_id` lo escribe solo pay_purchase() (y la base al borrar el gasto): un update normal no lo mueve.
    if coalesce(current_setting('xah.paying', true), '') <> '1'
       and new.expense_id is distinct from old.expense_id
       and not (new.expense_id is null and old.expense_id is not null) then
      new.expense_id := old.expense_id;
    end if;
    if old.expense_id is not null and new.expense_id is not null then
      if new.items is distinct from old.items or new.supplier_id <> old.supplier_id then
        raise exception 'Una compra pagada ya no cambia de proveedor ni de líneas: el gasto salió con ese monto.' using errcode = '22023';
      end if;
      if new.status = 'cancelada' then
        raise exception 'Una compra pagada no se puede cancelar: borra primero su gasto en Finanzas.' using errcode = '22023';
      end if;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.purchases_prepare() from public;
revoke execute on function public.purchases_prepare() from anon, authenticated;

drop trigger if exists purchases_prepare on public.purchases;
create trigger purchases_prepare
  before insert or update on public.purchases
  for each row execute function public.purchases_prepare();

-- Pagar: crea el gasto y lo ata a la compra, todo o nada.
create or replace function public.pay_purchase(p_id uuid, p_method text, p_date date default current_date, p_category text default 'repuestos')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  purchase  public.purchases%rowtype;
  supplier  text;
  expense   uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede pagar una compra.' using errcode = '42501';
  end if;

  select * into purchase from public.purchases where id = p_id for update;
  if not found then
    raise exception 'No encontramos esa compra.' using errcode = '22023';
  end if;
  if purchase.expense_id is not null then
    raise exception 'Esa compra ya está pagada.' using errcode = '22023';
  end if;
  if purchase.status = 'cancelada' then
    raise exception 'Una compra cancelada no se paga.' using errcode = '22023';
  end if;
  if purchase.total <= 0 then
    raise exception 'La compra no tiene monto que pagar.' using errcode = '22023';
  end if;

  select name into supplier from public.suppliers where id = purchase.supplier_id;

  insert into public.business_expenses (expense_date, amount, category, vendor, method, note)
  values (
    coalesce(p_date, current_date),
    purchase.total,
    p_category,
    coalesce(supplier, ''),
    p_method,
    case when btrim(purchase.reference) <> '' then 'Compra ' || btrim(purchase.reference) else 'Compra a proveedor' end
  )
  returning id into expense;

  -- Solo esta transacción levanta el indicador que deja a `purchases_prepare()` aceptar el cambio de `expense_id`.
  perform set_config('xah.paying', '1', true);
  update public.purchases set expense_id = expense where id = purchase.id;
  perform set_config('xah.paying', '', true);
  return expense;
end;
$$;

revoke all on function public.pay_purchase(uuid, text, date, text) from public;
revoke execute on function public.pay_purchase(uuid, text, date, text) from anon;
grant execute on function public.pay_purchase(uuid, text, date, text) to authenticated;

-- Solo admin.
alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;

revoke all on public.suppliers from public;
revoke all on public.suppliers from anon, authenticated;
grant select, insert, update, delete on public.suppliers to authenticated;

revoke all on public.purchases from public;
revoke all on public.purchases from anon, authenticated;
grant select, delete on public.purchases to authenticated;
-- `total` y `expense_id` no se escriben desde el navegador: el primero lo calcula el trigger, el segundo pay_purchase().
grant insert (supplier_id, purchase_date, reference, items, status, note) on public.purchases to authenticated;
grant update (supplier_id, purchase_date, reference, items, status, note) on public.purchases to authenticated;

drop policy if exists "solo admin lee los proveedores" on public.suppliers;
create policy "solo admin lee los proveedores" on public.suppliers for select to authenticated using (public.is_admin());
drop policy if exists "solo admin crea los proveedores" on public.suppliers;
create policy "solo admin crea los proveedores" on public.suppliers for insert to authenticated with check (public.is_admin());
drop policy if exists "solo admin edita los proveedores" on public.suppliers;
create policy "solo admin edita los proveedores" on public.suppliers for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "solo admin borra los proveedores" on public.suppliers;
create policy "solo admin borra los proveedores" on public.suppliers for delete to authenticated using (public.is_admin());

drop policy if exists "solo admin lee las compras" on public.purchases;
create policy "solo admin lee las compras" on public.purchases for select to authenticated using (public.is_admin());
drop policy if exists "solo admin crea las compras" on public.purchases;
create policy "solo admin crea las compras" on public.purchases for insert to authenticated with check (public.is_admin());
drop policy if exists "solo admin edita las compras" on public.purchases;
create policy "solo admin edita las compras" on public.purchases for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- Una compra pagada no se borra: su gasto quedaría sin origen. Se borra el gasto y la compra vuelve a "por pagar".
drop policy if exists "solo admin borra las compras" on public.purchases;
create policy "solo admin borra las compras" on public.purchases for delete to authenticated using (public.is_admin() and expense_id is null);
