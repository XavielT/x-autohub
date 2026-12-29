-- =============================================================================
-- 0074 · Recibir una compra suma al stock de la tienda
-- =============================================================================
--
-- Una línea de compra puede apuntar a un producto de la tienda (`partId`) y, si el producto tiene opciones, a una de
-- ellas (`variantId`). Al **recibir** la compra, esas líneas suman su cantidad al stock, todo o nada y una sola vez:
--
--   · `receive_purchase(p_id)` (solo admin, security definer) bloquea la compra, la pasa a `recibida`, suma el stock de cada
--     línea enlazada y anota `stock_received_at`. Las líneas sin producto (un flete, una pieza que aún no está en el
--     catálogo) no mueven nada.
--   · Con opciones, el stock se suma a la **opción**: `product_variants_sync` deja `hub_parts.stock` como la suma. Un producto
--     con opciones no acepta una línea sin opción (su stock es derivado).
--   · Una compra con productos enlazados no pasa a `recibida` por un update normal: solo por `receive_purchase()`. Si no, se
--     podría marcar recibida sin que el stock subiera, y ya no habría cómo sumarlo.
--   · Una compra recibida con stock ya no cambia de líneas ni de proveedor, no vuelve a `pedida`, no se cancela y no se borra:
--     el stock ya subió. Si se recibió por error, se corrige el stock a mano en el producto.
--   · `stock_received_at` no se escribe desde el navegador (no está en el grant de columnas, y el trigger lo fija).
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

alter table public.purchases
  add column if not exists stock_received_at timestamptz;

comment on column public.purchases.stock_received_at is
  'Cuándo se sumó al stock lo recibido. Solo lo escribe receive_purchase(); null = el stock no se ha tocado.';

-- Valida las líneas (ahora también el enlace al producto), calcula el total y protege lo que ya no puede cambiar.
create or replace function public.purchases_prepare()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  line     jsonb;
  qty      numeric;
  cost     numeric;
  sum_     numeric := 0;
  pid      bigint;
  vid      bigint;
  linked   boolean := false;
  receiving boolean := coalesce(current_setting('xah.receiving', true), '') = '1';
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

    -- El enlace al producto es opcional; si viene, tiene que ser real y coherente.
    pid := null;
    vid := null;
    if line ->> 'partId' is not null then
      begin
        pid := (line ->> 'partId')::bigint;
        vid := (line ->> 'variantId')::bigint;
      exception when others then
        raise exception 'El producto y la opción de una línea tienen que ser números.' using errcode = '22023';
      end;
      if not exists (select 1 from public.hub_parts where id = pid) then
        raise exception 'Una línea apunta a un producto que no existe.' using errcode = '22023';
      end if;
      if qty <> trunc(qty) then
        raise exception 'Una línea con producto lleva una cantidad entera: el stock se cuenta en unidades.' using errcode = '22023';
      end if;
      if vid is not null then
        if not exists (select 1 from public.product_variants where id = vid and product_id = pid) then
          raise exception 'La opción de una línea no es de ese producto.' using errcode = '22023';
        end if;
      elsif exists (select 1 from public.hub_parts where id = pid and has_variants) then
        raise exception 'Ese producto tiene opciones: elige a cuál le suma la línea.' using errcode = '22023';
      end if;
      linked := true;
    elsif line ->> 'variantId' is not null then
      raise exception 'Una opción necesita su producto.' using errcode = '22023';
    end if;
  end loop;

  new.total := round(sum_, 2);

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.expense_id := null;
    new.stock_received_at := null;
    if linked and new.status = 'recibida' then
      raise exception 'Para recibir una compra con productos usa «Recibir»: así suma al stock.' using errcode = '22023';
    end if;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    -- `expense_id` lo escribe solo pay_purchase() (y la base al borrar el gasto): un update normal no lo mueve.
    if coalesce(current_setting('xah.paying', true), '') <> '1'
       and new.expense_id is distinct from old.expense_id
       and not (new.expense_id is null and old.expense_id is not null) then
      new.expense_id := old.expense_id;
    end if;
    -- `stock_received_at` lo escribe solo receive_purchase().
    if not receiving then
      new.stock_received_at := old.stock_received_at;
    end if;
    if old.expense_id is not null and new.expense_id is not null then
      if new.items is distinct from old.items or new.supplier_id <> old.supplier_id then
        raise exception 'Una compra pagada ya no cambia de proveedor ni de líneas: el gasto salió con ese monto.' using errcode = '22023';
      end if;
      if new.status = 'cancelada' then
        raise exception 'Una compra pagada no se puede cancelar: borra primero su gasto en Finanzas.' using errcode = '22023';
      end if;
    end if;
    if old.stock_received_at is not null then
      if new.items is distinct from old.items or new.supplier_id <> old.supplier_id then
        raise exception 'Una compra recibida ya sumó al stock: no cambia de proveedor ni de líneas.' using errcode = '22023';
      end if;
      if new.status <> 'recibida' then
        raise exception 'Una compra recibida ya sumó al stock: no vuelve atrás. Corrige el stock en el producto.' using errcode = '22023';
      end if;
    elsif linked and new.status = 'recibida' and old.status is distinct from 'recibida' and not receiving then
      raise exception 'Para recibir una compra con productos usa «Recibir»: así suma al stock.' using errcode = '22023';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.purchases_prepare() from public;
revoke execute on function public.purchases_prepare() from anon, authenticated;

-- Recibir: suma al stock lo enlazado y marca la compra, todo o nada.
create or replace function public.receive_purchase(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  purchase public.purchases%rowtype;
  r        record;
  added    integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede recibir una compra.' using errcode = '42501';
  end if;

  select * into purchase from public.purchases where id = p_id for update;
  if not found then
    raise exception 'No encontramos esa compra.' using errcode = '22023';
  end if;
  if purchase.stock_received_at is not null then
    raise exception 'Esa compra ya se recibió y ya sumó al stock.' using errcode = '22023';
  end if;
  if purchase.status <> 'pedida' then
    raise exception 'Solo una compra pedida se puede recibir.' using errcode = '22023';
  end if;

  -- En orden de producto y opción, como create_order(): dos operaciones a la vez toman los candados en el mismo orden.
  for r in
    select (e ->> 'partId')::bigint as pid,
           (e ->> 'variantId')::bigint as vid,
           sum((e ->> 'quantity')::numeric)::integer as qty
      from jsonb_array_elements(purchase.items) e
     where e ->> 'partId' is not null
     group by 1, 2
     order by 1, 2 nulls first
  loop
    if r.vid is not null then
      update public.product_variants set stock = stock + r.qty where id = r.vid and product_id = r.pid;
    else
      if exists (select 1 from public.hub_parts where id = r.pid and has_variants) then
        raise exception 'Ese producto ahora tiene opciones: edita la compra y elige a cuál le suma.' using errcode = '22023';
      end if;
      update public.hub_parts set stock = stock + r.qty where id = r.pid;
    end if;
    if not found then
      raise exception 'Una línea apunta a un producto u opción que ya no existe.' using errcode = '22023';
    end if;
    added := added + r.qty;
  end loop;

  perform set_config('xah.receiving', '1', true);
  update public.purchases
     set status = 'recibida',
         stock_received_at = case when added > 0 then now() else null end
   where id = purchase.id;
  perform set_config('xah.receiving', '', true);
  return added;
end;
$$;

revoke all on function public.receive_purchase(uuid) from public;
revoke execute on function public.receive_purchase(uuid) from anon;
grant execute on function public.receive_purchase(uuid) to authenticated;

-- Una compra que ya sumó al stock no se borra (igual que la pagada).
drop policy if exists "solo admin borra las compras" on public.purchases;
create policy "solo admin borra las compras" on public.purchases for delete to authenticated
  using (public.is_admin() and expense_id is null and stock_received_at is null);
