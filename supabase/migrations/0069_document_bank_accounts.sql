-- =============================================================================
-- 0069 · Qué cuentas bancarias salen en cada factura
-- =============================================================================
--
-- Hasta aquí una factura con saldo imprimía todas las cuentas de `site_settings.bank_accounts`. A veces una factura se cobra
-- en las cuentas de otra persona (el papá de Xaviel, por ejemplo): ahora cada documento puede elegir cuáles salen.
--
--   · `business_documents.bank_numbers` (text[]): los números de cuenta que se imprimen, tal como están en el ajuste.
--     Nulo = todas las cuentas (lo de siempre, así los documentos que ya existen no cambian). Lista vacía = ninguna.
--   · No hay trigger ni restricción: es solo una selección de presentación. Las cuentas siguen viviendo en el ajuste; si una
--     se borra de ahí, deja de salir en el papel sin romper nada.
--
-- ESTA MIGRACIÓN SE PUEDE EJECUTAR DOS VECES.
-- =============================================================================

alter table public.business_documents add column if not exists bank_numbers text[];
