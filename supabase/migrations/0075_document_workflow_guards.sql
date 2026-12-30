-- =============================================================================
-- 0075 · El flujo cotización → factura → cobro, con sus reglas en la base
-- =============================================================================
--
-- Hasta aquí las reglas del flujo vivían solo en el navegador, y una pestaña vieja, dos pestañas a la vez o un update directo
-- podían dejar documentos incoherentes: una factura "Pagada" sin cobros, una "Emitida" ya saldada (que no sale ni en Por cobrar
-- ni en Pagadas), un borrador con abonos, o dos facturas vivas de la misma cotización.
--
--   · Una cotización tiene a lo sumo UNA factura que no esté anulada (índice único parcial sobre `source_id`). Si la factura se
--     anula, la cotización puede volver a facturarse.
--   · `business_documents_status_guard()` (después de `business_documents_prepare`, que ya calculó `paid`):
--       - una factura en borrador no tiene abonos (un borrador no se cobra);
--       - una factura "Pagada" tiene que estar cobrada por completo (el estado sale del saldo, no se escribe a mano);
--       - una factura "Emitida" cuyo saldo ya es cero pasa sola a "Pagada".
--     Las cotizaciones no se tocan: su estado no depende de ningún saldo.
--
-- Lo que ya existe no se reescribe: los triggers solo actúan al escribir. ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

create unique index if not exists business_documents_one_live_invoice_per_quote
  on public.business_documents (source_id)
  where kind = 'factura' and status <> 'anulada' and source_id is not null;

create or replace function public.business_documents_status_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.kind <> 'factura' then
    return new;
  end if;

  if new.status = 'borrador' and jsonb_array_length(new.payments) > 0 then
    raise exception 'Una factura con cobros no puede volver a borrador: quita primero los abonos.' using errcode = '22023';
  end if;

  if new.status = 'pagada' and new.total > 0 and new.paid < new.total then
    raise exception 'Una factura pasa a Pagada cuando está cobrada por completo: registra el abono.' using errcode = '22023';
  end if;

  if new.status = 'emitida' and new.total > 0 and new.paid >= new.total then
    new.status := 'pagada';
  end if;

  return new;
end;
$$;

-- El nombre va después de `business_documents_prepare` (los triggers del mismo momento corren por orden alfabético).
drop trigger if exists business_documents_status_guard on public.business_documents;
create trigger business_documents_status_guard
  before insert or update on public.business_documents
  for each row execute function public.business_documents_status_guard();
