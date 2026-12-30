/**
 * Tipos de la base de datos, espejo de supabase/migrations/0001_schema.sql.
 *
 * Están escritos a mano en vez de generados para no depender del CLI de
 * Supabase. Si cambias el esquema, actualiza este archivo en el mismo commit —
 * es lo único que evita que un `select` con una columna mal escrita llegue a
 * producción.
 *
 * Para regenerarlos automáticamente (opcional, requiere el CLI):
 *   npx supabase gen types typescript --project-id <ref> > src/core/supabase/database.types.ts
 */

export type ChasisType = 'sedan' | 'suv' | 'hatchback' | 'pickup';
export type TractionType = 'fwd' | 'rwd' | 'awd' | '4x4';
export type FuelType = 'gasoline' | 'diesel' | 'glp' | 'electric';
export type HubMarketCategoryDb = 'vehiculos' | 'piezas' | 'accesorios';
export type ItemCondition = 'new' | 'used';
export type NewsScope = 'internacional' | 'local';
/**
 * El ciclo de un pedido (migración 0018):
 * `awaiting_payment → paid → preparing → shipped | ready_for_pickup → delivered`,
 * y `cancelled` hasta que sale de la tienda. `pending` es el estado técnico de los
 * pedidos anteriores a 0018.
 */
export type OrderStatus =
  | 'pending'
  | 'awaiting_payment'
  | 'paid'
  | 'preparing'
  | 'shipped'
  | 'ready_for_pickup'
  | 'delivered'
  | 'cancelled';

/** Cómo recibe el cliente el pedido. Migración 0018. */
export type OrderFulfillmentDb = 'shipping' | 'pickup';

/** El tipo de un cupón de descuento. Migración 0022. */
export type CouponTypeDb = 'percent' | 'fixed' | 'free_shipping';

/**
 * Un cupón (migración 0022). **La tabla no se puede leer con la clave anon**: solo la lee
 * y la escribe un admin; el público los prueba con `validate_coupon()`.
 */
export type CouponRow = {
  id: number;
  /** Mayúsculas, de 4 a 32 caracteres: `[A-Z0-9_-]`. Único. */
  code: string;
  description: string;
  discount_type: CouponTypeDb;
  /** Porcentaje (1 a 100) o monto en RD$. Nulo en `free_shipping`. */
  discount_value: number | null;
  min_subtotal: number;
  max_discount: number | null;
  starts_at: string | null;
  ends_at: string | null;
  max_uses: number | null;
  max_uses_per_customer: number | null;
  is_active: boolean;
  created_at: string;
}

/**
 * Cotización o factura de X AutoHub (migración 0063). Solo un admin lee y escribe. Los totales
 * (`subtotal`, `itbis`, `total`) y `number` los pone un trigger: no se mandan.
 */
export type BusinessDocumentRow = {
  id: string;
  kind: 'cotizacion' | 'factura';
  number: number;
  /** Nombre de la plantilla usada (la lista vive en `document-templates.ts`). */
  template: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_rnc: string;
  /** El cliente de `business_customers` (0065). */
  customer_id: string | null;
  vehicle: { text?: string; plate?: string; mileage?: string; vin?: string; verdict?: string; makeId?: number | null; modelId?: number | null; modelText?: string; year?: number | null };
  issue_date: string;
  valid_until: string | null;
  /** Líneas: `{ kind, description, quantity, unitPrice }`. */
  items: { kind: string; description: string; quantity: number; unitPrice: number; section?: string; tbd?: boolean; vehicle?: number }[];
  discount_type: 'amount' | 'percent';
  discount_value: number;
  apply_itbis: boolean;
  itbis_rate: number;
  /** La suma de `payments`, calculada por la base (0066). */
  paid: number;
  /** Los abonos: `{ id, date, amount, method, note }`. Solo las facturas los tienen. */
  payments: { id?: string; date?: string; amount: number; method?: string; note?: string }[];
  notes: string;
  terms: string;
  source_id: string | null;
  /** Números de las cuentas que se imprimen (0069). Nulo = todas. */
  bank_numbers: string[] | null;
  subtotal: number;
  itbis: number;
  total: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Cliente de cotizaciones y facturas (migración 0065). Solo un admin lee y escribe. `name_key` lo calcula la base. */
export type BusinessCustomerRow = {
  id: string;
  name: string;
  name_key: string;
  phone: string;
  email: string;
  rnc: string;
  address: string;
  notes: string;
  /** `{ text, plate, mileage, vin }` por vehículo. */
  vehicles: { text?: string; plate?: string; mileage?: string; vin?: string; makeId?: number | null; modelId?: number | null; modelText?: string; year?: number | null }[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Gasto del negocio (migración 0070). Solo un admin lee y escribe. */
export type BusinessExpenseRow = {
  id: string;
  /** `YYYY-MM-DD`. */
  expense_date: string;
  amount: number;
  category: 'repuestos' | 'herramientas' | 'alquiler' | 'servicios' | 'nomina' | 'transporte' | 'marketing' | 'impuestos' | 'comisiones' | 'otros';
  vendor: string;
  method: 'efectivo' | 'transferencia' | 'tarjeta' | 'cheque' | 'otro';
  note: string;
  /** La plantilla de gasto fijo de la que salió (0071); nulo si se anotó a mano. */
  recurring_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Plantilla de gasto fijo mensual (migración 0071). Solo un admin lee y escribe. */
export type RecurringExpenseRow = {
  id: string;
  name: string;
  amount: number;
  category: BusinessExpenseRow['category'];
  vendor: string;
  method: BusinessExpenseRow['method'];
  /** 1 a 28. */
  day_of_month: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Un proveedor (migración 0073). Solo un admin lo lee y escribe. */
export type SupplierRow = {
  id: string;
  name: string;
  phone: string;
  rnc: string;
  note: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Una compra a un proveedor (migración 0073). `total` lo calcula la base y `expense_id` solo lo escribe `pay_purchase()`. */
export type PurchaseRow = {
  id: string;
  supplier_id: string;
  /** `YYYY-MM-DD`. */
  purchase_date: string;
  reference: string;
  items: { description: string; quantity: number; unitCost: number; partId?: number | null; variantId?: number | null }[];
  total: number;
  status: 'pedida' | 'recibida' | 'cancelada';
  /** El gasto en que quedó pagada; nulo si falta por pagar. */
  expense_id: string | null;
  /** Cuándo sumó al stock (0074). Solo lo escribe `receive_purchase()`. */
  stock_received_at: string | null;
  note: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Registro de cambios en cotizaciones, facturas y gastos (migración 0077). Solo un admin lee; solo los triggers escriben. */
export type FinanceAuditRow = {
  id: number;
  at: string;
  actor: string | null;
  actor_name: string;
  entity: 'documento' | 'gasto';
  entity_id: string;
  code: string;
  action: 'creado' | 'estado' | 'total' | 'abono_registrado' | 'abono_quitado' | 'borrado' | 'gasto_creado' | 'gasto_cambiado' | 'gasto_borrado';
  summary: string;
}

/** Mínimo de stock propio de una pieza o de una opción (migración 0076). Solo un admin lee y escribe. */
export type StockMinimumRow = {
  id: number;
  part_id: number;
  variant_id: number | null;
  minimum: number;
  updated_by: string | null;
  updated_at: string;
}

/** Meta mensual de cobros (`income`) o presupuesto de una categoría de gasto (migración 0072). Solo un admin lee y escribe. */
export type FinanceTargetRow = {
  key: 'income' | BusinessExpenseRow['category'];
  amount: number;
  updated_by: string | null;
  updated_at: string;
}

/** A qué se refiere una reseña. Migración 0020. */
export type ReviewTargetDb = 'product' | 'service';

/**
 * Una reseña de un producto o de un servicio (migración 0020).
 *
 * `is_verified_purchase` **la calcula Postgres** al insertar (pedido `delivered` con
 * ese producto, o cita `done` con ese servicio): lo que mande el navegador se pisa.
 * No hay UPDATE.
 */
export type ReviewRow = {
  id: number;
  target_type: ReviewTargetDb;
  target_id: number;
  user_id: string;
  rating: number;
  comment: string;
  is_verified_purchase: boolean;
  created_at: string;
  /** La IA lo ocultó por riesgo alto (migración 0053): solo su autor y los moderadores lo reciben; se muestra como "en revisión". */
  hidden_by_ai?: boolean;
  /** Presente solo cuando el select incluye `profiles(display_name)`. */
  profiles?: { display_name: string } | null;
}

/** La categoría de un servicio del taller. Migración 0019. */
export type ServiceCategoryDb =
  | 'instalacion'
  | 'mantenimiento'
  | 'mecanica'
  | 'electrico'
  | 'aire_acondicionado'
  | 'diagnostico';

/**
 * El ciclo de una cita (migración 0019):
 * `requested → confirmed → in_progress → done`, y `cancelled` / `no_show`.
 */
export type AppointmentStatusDb =
  | 'requested'
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'cancelled'
  | 'no_show';

/** Cómo se cumple un producto: de inventario propio o bajo pedido. Migración 0017. */
export type ProductFulfillmentDb = 'stock' | 'on_order';

/** Si un producto sirve para cualquier vehículo o solo para los declarados. Migración 0017. */
export type ProductFitmentTypeDb = 'universal' | 'specific';

/** admin > moderador > user. Migración 0011. */
export type UserRoleDb = 'admin' | 'moderador' | 'user';

/** pendiente | aprobado | rechazado. Migración 0012. */
export type PublicationStatusDb = 'pendiente' | 'aprobado' | 'rechazado';

/**
 * El valor de una fila de `site_settings` (migración 0014).
 *
 * La columna es `jsonb`, así que puede ser cualquier cosa que quepa en JSON. Se
 * declara como unión y no como `unknown` para que el `select` de un ajuste no
 * obligue a un `as` en cada uso; quien lo lea sigue teniendo que estrechar el
 * tipo, que es correcto: Postgres no comprueba la forma del valor (lo hace un
 * `check` por clave).
 */
export type AiUsageRow = {
  id: number;
  feature: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  images: number;
  cost_usd: number;
  ok: boolean;
  error_code: string | null;
  user_id: string | null;
  ip_hash: string | null;
  created_at: string;
};

export type VehicleMaintenanceItemRow = {
  id: number;
  profile_vehicle_id: number;
  template_key: string | null;
  label: string;
  every_km: number | null;
  every_months: number | null;
  last_done_on: string | null;
  last_done_km: number | null;
  due_on: string | null;
  due_km: number | null;
  status: 'ok' | 'pronto' | 'vencido';
  source: 'ia' | 'usuario' | 'taller';
  category_slug: string | null;
  service_slug: string | null;
  created_at: string;
  updated_at: string;
};

export type VehicleMaintenanceTemplateRow = {
  id: number;
  make_id: number;
  model_id: number;
  year_from: number;
  year_to: number;
  engine_note: string | null;
  items: { key: string; label: string; every_km: number | null; every_months: number | null; severity: 'normal' | 'severo'; category_slug: string | null; service_slug: string | null }[];
  source: 'ia' | 'admin';
  reviewed: boolean;
  model: string | null;
  created_at: string;
};

export type AiReviewSummaryRow = {
  id: number;
  target_type: 'product' | 'service';
  target_id: number;
  summary: string;
  pros: string[];
  cons: string[];
  review_count_at: number;
  generated_at: string;
};

export type AiDigestRow = {
  id: number;
  digest_date: string;
  kind: 'diario' | 'lunes';
  body_md: string;
  metrics: Record<string, SettingValue>;
  ai_generated: boolean;
  created_at: string;
};

export type ServiceQuoteRequestRow = {
  id: string;
  request_number: number;
  /** `XAH-C-0001`, generado por la base. */
  code: string;
  user_id: string | null;
  contact_name: string;
  /** Diez dígitos, sin código de país. */
  contact_phone: string;
  profile_vehicle_id: number | null;
  vehicle_text: string | null;
  service_id: number | null;
  description: string;
  photos: string[];
  status: 'nueva' | 'vista' | 'respondida' | 'agendada' | 'cerrada' | 'spam';
  ai_triage: {
    services: { slug: string; title: string; price_from: number | null }[];
    summary: string;
    missing_info: string[];
    checklist: string[];
    checklist_note: string;
    can_quote_without_inspection: boolean;
  } | null;
  urgency: 'normal' | 'pronto' | 'seguridad' | null;
  handled_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiModerationRow = {
  id: number;
  target_type: 'hub_market_item' | 'social_post' | 'social_comment' | 'review';
  target_id: number;
  risk: 'bajo' | 'medio' | 'alto';
  categories: string[];
  reasons: string;
  suggested: 'aprobar' | 'revisar' | 'rechazar';
  confidence: number;
  auto_action: 'ninguna' | 'oculto';
  price_context: { median?: number; outlier?: boolean; direction?: 'muy_bajo' | 'muy_alto' | null } | null;
  model: string | null;
  cost_usd: number;
  restored_by: string | null;
  restored_at: string | null;
  created_at: string;
};

export type OrderProofCheckRow = {
  id: number;
  order_id: string;
  proof_path: string;
  extracted: {
    amount?: number | null;
    currency?: string | null;
    origin_bank?: string | null;
    dest_bank?: string | null;
    dest_account_last4?: string | null;
    date?: string | null;
    time?: string | null;
  };
  verdict: 'coincide' | 'revisar' | 'ilegible' | 'no_es_comprobante';
  flags: string[];
  reason: string | null;
  reference_hash: string | null;
  reference_last4: string | null;
  model: string | null;
  cost_usd: number;
  created_at: string;
};

export type AiProductDraftRow = {
  id: string;
  created_by: string | null;
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'approved' | 'rejected';
  source_kind: 'article' | 'list';
  source_paths: string[];
  batch_id: string | null;
  hint: string | null;
  fields: Record<string, { value: SettingValue; confidence: 'alta' | 'media' | 'baja'; source: string }>;
  unmatched: { text: string; printed: boolean }[];
  duplicate_of: number | null;
  duplicate_confirmed: boolean;
  final_fields: Record<string, SettingValue> | null;
  edited_fields: string[];
  product_id: number | null;
  model: string | null;
  cost_usd: number;
  error: string | null;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
};

/** Lo que devuelve `ai_admin_overview()` (jsonb, en snake_case). */
export type AiOverviewPayload = {
  budget: { spent_usd: number; cap_usd: number; pct: number; tier: string; public_spent_usd: number; public_ok: boolean };
  maps: { spent_usd: number; cap_usd: number; pct: number; tier: string };
  by_feature: { feature: string; calls: number; errors: number; cost_usd: number }[];
  by_day: { day: string; calls: number; cost_usd: number }[];
  errors: { feature: string; error_code: string | null; created_at: string }[];
};

export type SettingValue = string | number | boolean | null | SettingValue[] | { [key: string]: SettingValue };

export type ProfileRow = {
  id: string;
  display_name: string;
  email: string;
  phone: string | null;
  location: string | null;
  avatar_url: string | null;
  /** La última versión del sitio cuyas novedades vio esta persona (0044). Nula = ninguna. */
  last_seen_version: string | null;
  is_verified: boolean;
  role: UserRoleDb;
  /**
   * Espejo de `role = 'admin'`, mantenido por trigger (migración 0011).
   *
   * Se conserva porque de él dependen el grant de columna de 0006 y los clientes
   * ya desplegados. **No se escribe**: la fuente de verdad es `role`, y quien lo
   * cambia es `set_user_role()`.
   */
  is_admin: boolean;
  /**
   * Puede ver las filas `is_test`. Migración 0013.
   *
   * **No es un rol**: un usuario de prueba sigue siendo `user`. Solo lo cambia
   * `set_user_test()`, y el trigger de 0005 —extendido en 0013— congela la
   * columna para cualquier sesión del navegador.
   */
  is_test_user: boolean;
  created_at: string;
}

export type AutoHubVehicleRow = {
  id: number;
  brand: string;
  model: string;
  year: number;
  price: number;
  color: string;
  mileage: number;
  chasis_type: ChasisType;
  doors: number;
  traction: TractionType;
  fuel: FuelType;
  cylinders: number;
  images: string[];
  description: string;
  location: string;
  contact: string;
  is_available: boolean;
  /** Contenido de prueba: solo lo ven admin, moderador y usuarios de prueba. Migración 0013. */
  is_test: boolean;
  created_at: string;
}

export type HubPartRow = {
  id: number;
  // (La columna `category` de texto, anterior al pivote, se borró en la migración 0021:
  // la clasificación es `category_id`.)
  name: string;
  brand: string;
  img_url: string;
  images: string[];
  stars_rating: number;
  price: number;
  description: string;
  stock: number;
  is_active: boolean;
  /** Contenido de prueba: solo lo ven admin, moderador y usuarios de prueba. Migración 0013. */
  is_test: boolean;
  created_at: string;
  // --- Migración 0017 (tienda) ---
  category_id: number | null;
  /** Único. Lo rellena un trigger si viene vacío: `nombre-<id>`. */
  slug: string;
  /** Único. Lo rellena un trigger si viene vacío: `XAH-000123`. */
  sku: string;
  short_description: string;
  /** Precio anterior. Nulo = sin oferta; si existe, es mayor que `price`. */
  compare_at_price: number | null;
  is_featured: boolean;
  fulfillment: ProductFulfillmentDb;
  /** Obligatorio cuando `fulfillment = 'on_order'`. */
  lead_time_days: number | null;
  fitment_type: ProductFitmentTypeDb;
  installable: boolean;
  installation_service_id: number | null;
  specs: Record<string, SettingValue>;
  sold_count: number;
  updated_at: string;
  // --- Migración 0020 (reseñas) ---
  /**
   * Las estrellas de antes de las reseñas (dato sembrado). `stars_rating` vuelve a
   * este valor si el producto se queda sin reseñas.
   */
  stars_seed: number;
  /**
   * Cuántas reseñas reales tiene; lo mantiene un trigger. Mayor que 0 = `stars_rating`
   * es un promedio real y no el sembrado.
   */
  review_count: number;
  // --- Migración 0023 (variantes) ---
  /** Cómo se llama la opción ("Color", "Talla"). Solo texto para la ficha. */
  variant_label: string;
  /**
   * Tiene opciones activas; lo mantiene un trigger. Si es true, `stock` es la suma del
   * stock de las opciones y al comprar hay que elegir una.
   */
  has_variants: boolean;
  // --- Migración 0051 (número de parte) ---
  // Opcionales a propósito: `search_products()` devuelve columnas explícitas y no las trae (ver CLAUDE.md), así que solo
  // existen en los `select` que las piden (la ficha y el formulario del panel).
  /** Número de parte del fabricante, como está impreso. */
  part_number?: string | null;
  // --- Migración 0057 (SEO) --- Opcionales por lo mismo: `search_products()` no los trae.
  seo_title?: string | null;
  seo_description?: string | null;
  /** Quién escribió el SEO: 'ia' (solo campos vacíos) o 'humano'. */
  seo_source?: 'ia' | 'humano' | null;
  /** Texto alterno por foto, paralelo a `images`. */
  image_alts?: string[];
  seo_faq?: { q: string; a: string }[];
  /** Equivalencias impresas en la pieza o la caja, como se escribieron. */
  cross_refs?: string[];
  /**
   * Columna generada para la búsqueda de texto. Solo la lee la base: no viene
   * en los `select` que piden columnas y no se escribe nunca.
   */
  search_vector?: string;
}

/**
 * Una opción de un producto (color, talla…) con su propio stock. Comparte el precio del
 * producto. Migración 0023.
 */
/** Otro nombre con el que se busca un producto (migración 0042). */
export type ProductAliasRow = {
  id: number;
  product_id: number;
  alias: string;
  created_at: string;
}

/** Un grupo de términos intercambiables en la búsqueda (migración 0067). */
export type SearchSynonymGroupRow = {
  id: number;
  terms: string[];
  created_at: string;
}

/** Fila de `suggest_products()` (0042): lo mínimo que pinta una sugerencia. */
export type SuggestProductRow = {
  id: number;
  slug: string;
  name: string;
  brand: string;
  img_url: string;
  price: number;
  stock: number;
  fulfillment: 'stock' | 'on_order';
  /** El alias que coincidió, solo cuando el nombre no. */
  matched_alias: string | null;
  score: number;
}

export type ProductVariantRow = {
  id: number;
  product_id: number;
  name: string;
  sku: string | null;
  stock: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  /** Espejo de la primera de `image_urls`. Migración 0025; lo mantiene un trigger desde la 0033. */
  image_url: string | null;
  /** Las fotos de la opción, de las del producto; la primera es la portada. Migración 0033. */
  image_urls: string[];
}

/**
 * Un dispositivo donde un usuario quiere recibir avisos (migración 0024). Cada quien ve y
 * borra solo los suyos; se guarda con `register_push_subscription()`.
 */
export type PushSubscriptionRow = {
  id: number;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  created_at: string;
}

/** Fila que devuelve `site_rebuild_status()` (migración 0027), no un select: la tabla no se lee desde el navegador. */
export type SiteRebuildStatusRow = {
  dirty_since: string | null;
  last_change_at: string | null;
  last_fired_at: string | null;
  fired_count: number;
  hook_configured: boolean;
}

/** Dos niveles como máximo: `parent_id` nulo es primer nivel. Migración 0017. */
export type ProductCategoryRow = {
  id: number;
  parent_id: number | null;
  slug: string;
  name: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export type VehicleMakeRow = {
  id: number;
  name: string;
  slug: string;
}

export type VehicleModelRow = {
  id: number;
  make_id: number;
  name: string;
  slug: string;
}

/**
 * Un producto `specific` sirve para esta marca [y modelo] [entre estos años].
 * `model_id` nulo = toda la marca; los años nulos = sin límite.
 */
export type ProductFitmentRow = {
  id: number;
  product_id: number;
  make_id: number;
  model_id: number | null;
  year_from: number | null;
  year_to: number | null;
}

/** El garaje de un usuario. Cada quien ve solo el suyo. Migración 0017. */
export type ProfileVehicleRow = {
  id: number;
  user_id: string;
  make_id: number;
  /** Nulo cuando la marca no tiene modelos cargados y se escribió a mano (0040). */
  model_id: number | null;
  model_text: string | null;
  year: number;
  nickname: string | null;
  is_default: boolean;
  created_at: string;
  /** Migración 0058. Solo vienen si el select los pide (el garaje sí). */
  odometer_km?: number | null;
  odometer_updated_at?: string | null;
  maintenance_reminders?: boolean;
}

/** Un producto guardado por una persona con cuenta (0038). */
export type FavoriteRow = {
  user_id: string;
  part_id: number;
  created_at: string;
}

/**
 * Fila de `search_products()`: un producto más el total de la consulta. Es la
 * misma forma que `HubPartRow`, sin `search_vector`, y con `total_count` (el
 * número de coincidencias antes de paginar, igual en todas las filas).
 */
export type SearchProductRow = Omit<HubPartRow, 'search_vector'> & {
  total_count: number;
}

export type HubMarketItemRow = {
  id: number;
  seller_id: string | null;
  seller_name: string;
  title: string;
  description: string;
  images: string[];
  price: number;
  location: string;
  /** Solo dígitos, sin código de país. Migración 0010. */
  contact_phone: string | null;
  category: HubMarketCategoryDb;
  condition: ItemCondition | null;
  /**
   * Moderación (migración 0012). Un trigger lo fuerza a 'pendiente' al insertar
   * —salvo que quien publique modere— y lo congela en los updates normales: solo
   * `moderate_publication()` lo mueve.
   */
  status: PublicationStatusDb;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_featured: boolean;
  is_active: boolean;
  /**
   * Contenido de prueba (migración 0013). Lo escribe moderador o admin con un
   * update normal; para el dueño de la publicación el trigger lo congela.
   */
  is_test: boolean;
  spec_year: number | null;
  spec_mileage: number | null;
  spec_hp: number | null;
  spec_zero_to_100: number | null;
  spec_top_speed: number | null;
  spec_brand: string | null;
  spec_model: string | null;
  created_at: string;
  /**
   * Ciclo de vida (migración 0030). Las pone la base: un trigger las congela en los updates normales y
   * solo `mark_publication_sold()` y `renew_publication()` las mueven.
   */
  sold_at: string | null;
  expires_at: string;
  /**
   * Presente solo cuando el select pide el perfil del vendedor.
   *
   * El embed **tiene** que nombrar la clave foránea
   * (`profiles!hub_market_items_seller_id_fkey(display_name)`): desde 0012 hay dos
   * caminos a `profiles` y PostgREST rechaza el ambiguo con `PGRST201`.
   */
  profiles?: { display_name: string } | null;
}

export type ServiceRow = {
  id: number;
  icon: string;
  title: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  /** Migración 0019. */
  slug: string;
  category: ServiceCategoryDb;
  /** Nulo = a cotizar. */
  price_from: number | null;
  duration_minutes: number;
  is_bookable: boolean;
  images: string[];
  long_description: string;
  /** Migración 0057. */
  seo_title?: string | null;
  seo_description?: string | null;
  seo_source?: 'ia' | 'humano' | null;
}

/** Cuándo abre el taller. `weekday` 0 = domingo … 6 = sábado. Migración 0019. */
export type ServiceAvailabilityRow = {
  id: number;
  weekday: number;
  /** `HH:MM:SS`, hora de Santo Domingo. */
  opens_at: string;
  closes_at: string;
  slot_minutes: number;
  capacity: number;
  is_example: boolean;
}

export type ServiceBlackoutRow = {
  id: number;
  starts_at: string;
  ends_at: string;
  reason: string;
}

/** Una cita. Solo se lee: entra por `book_appointment()`. Migración 0019. */
export type ServiceAppointmentRow = {
  id: string;
  appointment_number: number;
  user_id: string | null;
  service_id: number;
  order_id: string | null;
  profile_vehicle_id: number | null;
  vehicle_text: string | null;
  contact_name: string;
  contact_phone: string;
  scheduled_at: string;
  status: AppointmentStatusDb;
  notes: string | null;
  status_note: string | null;
  created_at: string;
  updated_at: string;
  /** Presente solo cuando el select incluye `services(...)`. */
  services?: { title: string; slug: string } | null;
}

export type ServiceWorkRow = {
  id: number;
  service_id: number | null;
  title: string;
  description: string;
  before_image: string | null;
  after_image: string | null;
  vehicle_text: string | null;
  done_at: string;
  is_published: boolean;
  created_at: string;
}

/** Una fila de `my_appointments()` (migración 0019). */
export type MyAppointmentRow = {
  id: string;
  appointment_number: number;
  service_id: number;
  service_title: string;
  service_slug: string;
  scheduled_at: string;
  status: AppointmentStatusDb;
  vehicle_text: string | null;
  status_note: string | null;
  order_id: string | null;
}

export type NewsRow = {
  id: number;
  title: string;
  text: string;
  text_large: string;
  image_url: string;
  images: string[];
  scope: NewsScope;
  author: string | null;
  published_at: string;
  is_published: boolean;
  /** Contenido de prueba: solo lo ven admin, moderador y usuarios de prueba. Migración 0013. */
  is_test: boolean;
}

export type SocialClubRow = {
  id: number;
  name: string;
  location: string;
  focus: string;
  description: string;
  image_url: string | null;
  members: number;
  is_official: boolean;
  created_at: string;
}

export type SocialPostRow = {
  id: number;
  author_id: string | null;
  author_name: string;
  author_club: string | null;
  text: string;
  image_url: string | null;
  /** Hasta 4 archivos (0045). */
  media: { type: 'image' | 'video'; url: string }[];
  tags: string[];
  likes: number;
  comments: number;
  created_at: string;
  /** La IA lo ocultó por riesgo alto (migración 0053): solo su autor y los moderadores lo reciben; se muestra como "en revisión". */
  hidden_by_ai?: boolean;
  /** Presente solo cuando el select incluye `profiles(display_name, is_verified)`. */
  profiles?: { display_name: string; is_verified: boolean } | null;
}

/** Un comentario del feed (0045). `profiles` viene cuando el select lo embebe. */
export type SocialCommentRow = {
  id: number;
  post_id: number;
  author_id: string;
  text: string;
  created_at: string;
  /** La IA lo ocultó por riesgo alto (migración 0053): solo su autor y los moderadores lo reciben; se muestra como "en revisión". */
  hidden_by_ai?: boolean;
  profiles?: { display_name: string; avatar_url: string | null } | null;
}

export type SocialPostLikeRow = {
  post_id: number;
  user_id: string;
  created_at: string;
}

export type SocialEventRow = {
  id: number;
  title: string;
  event_date: string;
  location: string;
  organizer: string;
  description: string;
  image_url: string | null;
  attendees: number;
  price: number;
  created_at: string;
}

export type ShippingOptionRow = {
  id: string;
  label: string;
  description: string;
  price: number;
  eta_label: string;
  sort_order: number;
  is_active: boolean;
}

export type PaymentMethodRow = {
  id: string;
  label: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

/** `orders.shipping_geo` (migración 0059). Solo lo que el check de la tabla acepta. */
export type OrderGeo = {
  lat: number;
  lng: number;
  place_id?: string | null;
  formatted?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  geo_confidence?: 'alta' | 'media' | 'baja';
};

export type OrderRow = {
  id: string;
  user_id: string | null;
  contact_email: string;
  contact_phone: string | null;
  full_name: string;
  address_line1: string;
  city: string | null;
  postal_code: string | null;
  shipping_option_id: string;
  payment_method_id: string;
  order_notes: string | null;
  subtotal: number;
  shipping_price: number;
  total: number;
  status: OrderStatus;
  created_at: string;
  // --- Migración 0022 (cupones) ---
  /** RD$. `total = subtotal + shipping_price - discount`. */
  discount: number;
  coupon_id: number | null;
  /** Copia del código: sigue ahí aunque se borre o se edite el cupón. */
  coupon_code: string | null;
  /** El número que se le dice al cliente (#1042). Migración 0018. */
  order_number: number;
  fulfillment_type: OrderFulfillmentDb;
  /** Nulo en un retiro en el taller. */
  province: string | null;
  /**
   * RUTA del comprobante en el bucket privado `payment-proofs`, no una URL: el
   * bucket es privado, así que para verlo hace falta una URL firmada.
   */
  payment_proof_url: string | null;
  payment_confirmed_at: string | null;
  whatsapp_opened_at: string | null;
  wants_installation: boolean;
  updated_at: string;
  /** Dónde se entrega, si la persona eligió una sugerencia de Google o la IA la ubicó (migración 0059). Lo escribe `set_order_geo()`, no el navegador directo. */
  shipping_geo?: OrderGeo | null;
  /** Presente solo cuando el select incluye `order_items(...)`. */
  order_items?: OrderItemRow[] | null;
  /** Presente solo cuando el select incluye `order_status_history(...)`. */
  order_status_history?: OrderStatusHistoryRow[] | null;
}

/** Un cambio de estado de un pedido. La llena un trigger; el navegador solo la lee. */
export type OrderStatusHistoryRow = {
  id: number;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

/**
 * Lo que devuelve `get_order()` (migración 0018): el pedido para /pedido/:id, sin
 * nada personal (ni correo, ni teléfono, ni dirección). Es JSON, no una fila.
 */
export type OrderViewJson = {
  id: string;
  order_number: number;
  status: OrderStatus;
  fulfillment_type: OrderFulfillmentDb;
  payment_method_id: string;
  wants_installation: boolean;
  subtotal: number;
  shipping_price: number;
  discount: number;
  coupon_code: string | null;
  total: number;
  created_at: string;
  has_proof: boolean;
  whatsapp_opened_at: string | null;
  payment_confirmed_at: string | null;
  installation_service_id: number | null;
  items: { name: string; unit_price: number; quantity: number }[];
  history: {
    from_status: OrderStatus | null;
    to_status: OrderStatus;
    note: string | null;
    created_at: string;
  }[];
}

/** Una fila de `my_orders()` (migración 0018). */
export type MyOrderRow = {
  id: string;
  order_number: number;
  status: OrderStatus;
  fulfillment_type: OrderFulfillmentDb;
  payment_method_id: string;
  total: number;
  created_at: string;
  item_count: number;
  has_proof: boolean;
  wants_installation: boolean;
}

export type ReleaseRow = {
  id: number;
  version: string;
  released_at: string;
  title: string;
  summary: string;
  /** El resumen para el usuario final (0044). Nulo = la modal usa `summary`. */
  user_summary: string | null;
  changes: string[];
  is_published: boolean;
  created_at: string;
}

/** Lo que el público lee de `releases` por la vista `releases_public` (0062): sin el changelog técnico. */
export type ReleasePublicRow = Pick<ReleaseRow, 'id' | 'version' | 'released_at' | 'title'> & {
  user_summary: string;
}

/**
 * Fila que devuelve `get_my_profile()`, no un select sobre `profiles`.
 *
 * Es la única forma de que un usuario lea su propio `phone`: la migración 0006
 * quitó esa columna a las claves anon y authenticated, y los permisos de columna
 * son por rol y no por fila. Ver la migración 0009.
 */
export type MyProfileRow = {
  id: string;
  display_name: string;
  email: string;
  phone: string | null;
  location: string | null;
  avatar_url: string | null;
  role: UserRoleDb;
  is_verified: boolean;
  is_admin: boolean;
  is_test_user: boolean;
  created_at: string;
}

/** Fila que devuelve `admin_list_users()`, no un select sobre `profiles`. */
export type AdminUserRow = {
  id: string;
  display_name: string;
  email: string;
  phone: string | null;
  location: string | null;
  role: UserRoleDb;
  is_admin: boolean;
  is_verified: boolean;
  is_test_user: boolean;
  created_at: string;
}

export type OrderItemRow = {
  id: number;
  order_id: string;
  part_id: number | null;
  name: string;
  unit_price: number;
  quantity: number;
  /** Cuánto stock descontó esta línea (0 si era bajo pedido). Migración 0018. */
  stock_deducted: number;
  /** La opción comprada, si el producto las tiene. Migración 0023. */
  variant_id: number | null;
}

/**
 * Lo que el cliente puede insertar: las columnas con default en la base quedan
 * opcionales, y `profiles` (que solo aparece en los joins) se excluye siempre.
 */
export type Insert<T, Required extends keyof T> = Pick<T, Required> &
  Partial<Omit<T, Required | 'profiles' | 'order_items' | 'order_status_history'>>;

/**
 * Claves foráneas. supabase-js las usa para validar los joins embebidos
 * (`select('*, profiles!hub_market_items_seller_id_fkey(display_name)')`); sin
 * ellas el tipo del select no resuelve.
 */
type HubMarketRelationships = [
  {
    foreignKeyName: 'hub_market_items_seller_id_fkey';
    columns: ['seller_id'];
    isOneToOne: false;
    referencedRelation: 'profiles';
    referencedColumns: ['id'];
  },
  // El segundo camino a `profiles`, de la migración 0012. Se declara aunque nadie
  // lo consulte: es lo que hace ambiguo el embed `profiles(...)`, y tenerlo aquí
  // es lo que permite que el tipado exija nombrar la clave.
  {
    foreignKeyName: 'hub_market_items_reviewed_by_fkey';
    columns: ['reviewed_by'];
    isOneToOne: false;
    referencedRelation: 'profiles';
    referencedColumns: ['id'];
  },
];
type OrderItemRelationships = [
  {
    foreignKeyName: 'order_items_order_id_fkey';
    columns: ['order_id'];
    isOneToOne: false;
    referencedRelation: 'orders';
    referencedColumns: ['id'];
  },
];
type ProductAliasRelationships = [
  {
    foreignKeyName: 'product_aliases_product_id_fkey';
    columns: ['product_id'];
    isOneToOne: false;
    referencedRelation: 'hub_parts';
    referencedColumns: ['id'];
  },
];
type ProductVariantRelationships = [
  {
    foreignKeyName: 'product_variants_product_id_fkey';
    columns: ['product_id'];
    isOneToOne: false;
    referencedRelation: 'hub_parts';
    referencedColumns: ['id'];
  },
];
type ServiceAppointmentRelationships = [
  {
    foreignKeyName: 'service_appointments_service_id_fkey';
    columns: ['service_id'];
    isOneToOne: false;
    referencedRelation: 'services';
    referencedColumns: ['id'];
  },
];
type OrderStatusHistoryRelationships = [
  {
    foreignKeyName: 'order_status_history_order_id_fkey';
    columns: ['order_id'];
    isOneToOne: false;
    referencedRelation: 'orders';
    referencedColumns: ['id'];
  },
];
type ReviewRelationships = [
  {
    foreignKeyName: 'reviews_user_id_fkey';
    columns: ['user_id'];
    isOneToOne: false;
    referencedRelation: 'profiles';
    referencedColumns: ['id'];
  },
];

type SocialCommentRelationships = [
  {
    foreignKeyName: 'social_post_comments_post_id_fkey';
    columns: ['post_id'];
    isOneToOne: false;
    referencedRelation: 'social_posts';
    referencedColumns: ['id'];
  },
  {
    foreignKeyName: 'social_post_comments_author_id_fkey';
    columns: ['author_id'];
    isOneToOne: false;
    referencedRelation: 'profiles';
    referencedColumns: ['id'];
  },
];
type SocialLikeRelationships = [
  {
    foreignKeyName: 'social_post_likes_post_id_fkey';
    columns: ['post_id'];
    isOneToOne: false;
    referencedRelation: 'social_posts';
    referencedColumns: ['id'];
  },
];
type SocialPostRelationships = [
  {
    foreignKeyName: 'social_posts_author_id_fkey';
    columns: ['author_id'];
    isOneToOne: false;
    referencedRelation: 'profiles';
    referencedColumns: ['id'];
  },
];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Insert<ProfileRow, 'id' | 'display_name' | 'email'>;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      auto_hub_vehicles: {
        Row: AutoHubVehicleRow;
        Insert: Insert<
          AutoHubVehicleRow,
          | 'brand' | 'model' | 'year' | 'price' | 'color' | 'mileage'
          | 'chasis_type' | 'doors' | 'traction' | 'fuel' | 'cylinders' | 'location' | 'contact'
        >;
        Update: Partial<AutoHubVehicleRow>;
        Relationships: [];
      };
      hub_parts: {
        Row: HubPartRow;
        Insert: Insert<HubPartRow, 'name' | 'brand' | 'img_url' | 'price'>;
        Update: Partial<HubPartRow>;
        Relationships: [];
      };
      /**
       * Opciones de un producto (migración 0023). Las ve quien ve el producto; solo un admin
       * escribe. El stock del producto es la suma de las activas (lo mantiene un trigger).
       */
      /** Alias de búsqueda de un producto (0042). Los lee quien ve el producto; los escribe un admin. */
      product_aliases: {
        Row: ProductAliasRow;
        Insert: Insert<ProductAliasRow, 'product_id' | 'alias'>;
        Update: Partial<ProductAliasRow>;
        Relationships: ProductAliasRelationships;
      };
      /** Sinónimos de la búsqueda (0067). Los lee cualquiera; los escribe un admin. */
      search_synonym_groups: {
        Row: SearchSynonymGroupRow;
        Insert: Insert<SearchSynonymGroupRow, 'terms'>;
        Update: Partial<SearchSynonymGroupRow>;
        Relationships: [];
      };
      product_variants: {
        Row: ProductVariantRow;
        Insert: Insert<ProductVariantRow, 'product_id' | 'name'>;
        Update: Partial<ProductVariantRow>;
        Relationships: ProductVariantRelationships;
      };
      /**
       * Dispositivos con avisos activados (migración 0024). Sin política de insert ni de
       * update: se escribe solo por `register_push_subscription()`. Desactivar es borrar.
       */
      push_subscriptions: {
        Row: PushSubscriptionRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      product_categories: {
        Row: ProductCategoryRow;
        Insert: Insert<ProductCategoryRow, 'slug' | 'name'>;
        Update: Partial<ProductCategoryRow>;
        Relationships: [];
      };
      vehicle_makes: {
        Row: VehicleMakeRow;
        Insert: Insert<VehicleMakeRow, 'name' | 'slug'>;
        Update: Partial<VehicleMakeRow>;
        Relationships: [];
      };
      vehicle_models: {
        Row: VehicleModelRow;
        Insert: Insert<VehicleModelRow, 'make_id' | 'name' | 'slug'>;
        Update: Partial<VehicleModelRow>;
        Relationships: [];
      };
      product_fitments: {
        Row: ProductFitmentRow;
        Insert: Insert<ProductFitmentRow, 'product_id' | 'make_id'>;
        Update: Partial<ProductFitmentRow>;
        Relationships: [];
      };
      profile_vehicles: {
        Row: ProfileVehicleRow;
        Insert: Insert<ProfileVehicleRow, 'user_id' | 'make_id' | 'year'>;
        Update: Partial<ProfileVehicleRow>;
        Relationships: [];
      };
      favorites: {
        Row: FavoriteRow;
        Insert: Insert<FavoriteRow, 'user_id' | 'part_id'>;
        Update: Partial<FavoriteRow>;
        Relationships: [];
      };
      hub_market_items: {
        Row: HubMarketItemRow;
        Insert: Insert<
          HubMarketItemRow,
          'seller_name' | 'title' | 'price' | 'location' | 'category'
        >;
        Update: Partial<Omit<HubMarketItemRow, 'profiles'>>;
        Relationships: HubMarketRelationships;
      };
      services: {
        Row: ServiceRow;
        Insert: Insert<ServiceRow, 'icon' | 'title' | 'description'>;
        Update: Partial<ServiceRow>;
        Relationships: [];
      };
      service_availability: {
        Row: ServiceAvailabilityRow;
        Insert: Insert<ServiceAvailabilityRow, 'weekday' | 'opens_at' | 'closes_at'>;
        Update: Partial<ServiceAvailabilityRow>;
        Relationships: [];
      };
      service_blackouts: {
        Row: ServiceBlackoutRow;
        Insert: Insert<ServiceBlackoutRow, 'starts_at' | 'ends_at'>;
        Update: Partial<ServiceBlackoutRow>;
        Relationships: [];
      };
      /**
       * Citas (migración 0019). **Sin Insert ni Update desde el navegador**: no
       * tienen política de escritura; entran por `book_appointment()` y cambian
       * por `set_appointment_status()` y `cancel_appointment()`.
       */
      service_appointments: {
        Row: ServiceAppointmentRow;
        Insert: never;
        Update: never;
        Relationships: ServiceAppointmentRelationships;
      };
      /**
       * Reseñas (migración 0020). Lee cualquiera; escribe el autor (con la
       * compra verificada calculada por un trigger); borran el autor o el admin.
       * **Sin Update**: ni política ni permiso.
       */
      reviews: {
        Row: ReviewRow;
        Insert: Insert<ReviewRow, 'target_type' | 'target_id' | 'user_id' | 'rating'>;
        Update: never;
        Relationships: ReviewRelationships;
      };
      /**
       * Cupones (migración 0022). Solo un admin lee y escribe; `anon` ni siquiera tiene el
       * permiso de tabla.
       */
      coupons: {
        Row: CouponRow;
        Insert: Insert<CouponRow, 'code' | 'discount_type'>;
        Update: Partial<CouponRow>;
        Relationships: [];
      };
      /** Clientes de cotizaciones y facturas (0065). Solo admin. */
      business_customers: {
        Row: BusinessCustomerRow;
        Insert: Insert<BusinessCustomerRow, 'name'>;
        Update: Partial<Omit<BusinessCustomerRow, 'name_key'>>;
        Relationships: [];
      };
      /** Proveedores (0073). Solo admin. */
      suppliers: {
        Row: SupplierRow;
        Insert: Insert<SupplierRow, 'name'>;
        Update: Partial<SupplierRow>;
        Relationships: [];
      };
      /** Compras a proveedores (0073). Solo admin; el total y `expense_id` no se mandan desde el navegador. */
      purchases: {
        Row: PurchaseRow;
        Insert: Insert<PurchaseRow, 'supplier_id' | 'items'>;
        Update: Partial<PurchaseRow>;
        Relationships: [];
      };
      /** Registro de cambios en el dinero (0077). Solo admin lee; solo los triggers escriben. */
      finance_audit: {
        Row: FinanceAuditRow;
        Insert: Insert<FinanceAuditRow, 'entity' | 'entity_id' | 'action' | 'summary'>;
        Update: Partial<FinanceAuditRow>;
        Relationships: [];
      };
      /** Mínimo de stock por pieza u opción (0076). Solo admin. */
      stock_minimums: {
        Row: StockMinimumRow;
        Insert: Insert<StockMinimumRow, 'part_id' | 'minimum'>;
        Update: Partial<StockMinimumRow>;
        Relationships: [];
      };
      /** Metas y presupuestos de Finanzas (0072). Solo admin. */
      finance_targets: {
        Row: FinanceTargetRow;
        Insert: Insert<FinanceTargetRow, 'key' | 'amount'>;
        Update: Partial<FinanceTargetRow>;
        Relationships: [];
      };
      /** Plantillas de gastos fijos (0071). Solo admin. */
      recurring_expenses: {
        Row: RecurringExpenseRow;
        Insert: Insert<RecurringExpenseRow, 'name' | 'amount'>;
        Update: Partial<RecurringExpenseRow>;
        Relationships: [];
      };
      /** Gastos del negocio (0070). Solo admin. */
      business_expenses: {
        Row: BusinessExpenseRow;
        Insert: Insert<BusinessExpenseRow, 'amount'>;
        Update: Partial<BusinessExpenseRow>;
        Relationships: [];
      };
      /** Cotizaciones y facturas (0063). Solo admin. */
      business_documents: {
        Row: BusinessDocumentRow;
        Insert: Insert<BusinessDocumentRow, 'kind' | 'template' | 'customer_name'>;
        Update: Partial<BusinessDocumentRow>;
        Relationships: [];
      };
      service_works: {
        Row: ServiceWorkRow;
        Insert: Insert<ServiceWorkRow, 'title'>;
        Update: Partial<ServiceWorkRow>;
        Relationships: [];
      };
      news: {
        Row: NewsRow;
        Insert: Insert<NewsRow, 'title' | 'text' | 'image_url' | 'scope'>;
        Update: Partial<NewsRow>;
        Relationships: [];
      };
      social_clubs: {
        Row: SocialClubRow;
        Insert: Insert<SocialClubRow, 'name' | 'location' | 'focus'>;
        Update: Partial<SocialClubRow>;
        Relationships: [];
      };
      social_posts: {
        Row: SocialPostRow;
        Insert: Insert<SocialPostRow, 'author_name' | 'text'>;
        Update: Partial<Omit<SocialPostRow, 'profiles'>>;
        Relationships: SocialPostRelationships;
      };
      /** Comentarios del feed (0045): públicos de lectura, escribe quien tiene sesión. */
      social_post_comments: {
        Row: SocialCommentRow;
        Insert: Insert<SocialCommentRow, 'post_id' | 'author_id' | 'text'>;
        Update: Partial<Omit<SocialCommentRow, 'profiles'>>;
        Relationships: SocialCommentRelationships;
      };
      /** Me gusta (0045): cada quien ve y toca solo los suyos. */
      social_post_likes: {
        Row: SocialPostLikeRow;
        Insert: Insert<SocialPostLikeRow, 'post_id' | 'user_id'>;
        Update: Partial<SocialPostLikeRow>;
        Relationships: SocialLikeRelationships;
      };
      social_events: {
        Row: SocialEventRow;
        Insert: Insert<SocialEventRow, 'title' | 'event_date' | 'location' | 'organizer'>;
        Update: Partial<SocialEventRow>;
        Relationships: [];
      };
      club_subscriptions: {
        /**
         * `unsubscribe_token` (migración 0016) va en el enlace de baja del
         * correo. Está en el tipo porque la Edge Function lo lee con la clave
         * `service_role`; **desde el navegador no se puede leer** — la tabla no
         * tiene política de select para `anon`.
         */
        Row: { id: number; email: string; created_at: string; unsubscribe_token: string };
        Insert: { email: string };
        Update: Partial<{ email: string }>;
        Relationships: [];
      };
      /**
       * Ajustes del sitio, clave/valor (migración 0014).
       *
       * Se lee en público (`anon` incluido: el home los necesita sin sesión) y
       * **no se escribe por aquí**: la tabla no tiene política de escritura, así
       * que `Insert` y `Update` no existen desde el navegador. El único camino
       * es la función `set_site_setting()`.
       */
      site_settings: {
        Row: { key: string; value: SettingValue; updated_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /**
       * Una fila por llamada a Anthropic o Google (migración 0050). La escribe solo la Edge Function (service_role);
       * un admin la lee. Desde el navegador no hay insert ni update.
       */
      /** Lectura de un comprobante por IA (migración 0052). La escribe la edge; un admin la lee. Solo anota. */
      order_proof_checks: {
        Row: OrderProofCheckRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** Sugerencias de moderación de la IA (migración 0053). Las escribe la edge; moderadores y admins las leen. */
      ai_moderation: {
        Row: AiModerationRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /**
       * Solicitudes de cotización del taller (migración 0055). No hay insert directo: se crean con `create_quote_request()`. El dueño ve las suyas y un
       * admin todas; un admin solo cambia `status` y `handled_by`.
       */
      service_quote_requests: {
        Row: ServiceQuoteRequestRow;
        Insert: never;
        Update: Partial<Pick<ServiceQuoteRequestRow, 'status' | 'handled_by'>>;
        Relationships: [];
      };
      /** El resumen diario "Hoy en el negocio" (migración 0056). Lo escribe la edge; un admin lo lee. */
      ai_digests: {
        Row: AiDigestRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** Resumen de las reseñas verificadas de un producto o servicio (migración 0057). Lectura pública; lo escribe la edge. */
      ai_review_summaries: {
        Row: AiReviewSummaryRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** Lo que hay que hacerle a un vehículo del garaje y cuándo toca (migración 0058). Cada quien ve lo suyo. Las fechas y el estado los mueve la base. */
      vehicle_maintenance_items: {
        Row: VehicleMaintenanceItemRow;
        Insert: Pick<VehicleMaintenanceItemRow, 'profile_vehicle_id' | 'label'> & Partial<Pick<VehicleMaintenanceItemRow, 'every_km' | 'every_months' | 'source'>>;
        Update: Partial<Pick<VehicleMaintenanceItemRow, 'label' | 'every_km' | 'every_months'>>;
        Relationships: [];
      };
      /** La guía general por marca, modelo y rango de años (migración 0058). Un admin la revisa. */
      vehicle_maintenance_templates: {
        Row: VehicleMaintenanceTemplateRow;
        Insert: never;
        Update: Partial<Pick<VehicleMaintenanceTemplateRow, 'reviewed' | 'items' | 'engine_note'>>;
        Relationships: [];
      };
      ai_usage: {
        Row: AiUsageRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /**
       * Borradores de producto leídos por IA (migración 0051). Un admin los crea en cola, la edge los llena y un admin
       * los aprueba (la base exige que un posible duplicado se confirme antes de aprobar).
       */
      ai_product_drafts: {
        Row: AiProductDraftRow;
        Insert: Pick<AiProductDraftRow, 'created_by' | 'source_paths'> &
          Partial<Pick<AiProductDraftRow, 'source_kind' | 'batch_id' | 'hint'>>;
        Update: Partial<
          Pick<
            AiProductDraftRow,
            'status' | 'hint' | 'duplicate_confirmed' | 'final_fields' | 'edited_fields' | 'product_id'
          >
        >;
        Relationships: [];
      };
      shipping_options: {
        Row: ShippingOptionRow;
        Insert: ShippingOptionRow;
        Update: Partial<ShippingOptionRow>;
        Relationships: [];
      };
      payment_methods: {
        Row: PaymentMethodRow;
        Insert: PaymentMethodRow;
        Update: Partial<PaymentMethodRow>;
        Relationships: [];
      };
      releases: {
        Row: ReleaseRow;
        Insert: Insert<ReleaseRow, 'version' | 'title'>;
        Update: Partial<ReleaseRow>;
        Relationships: [];
      };
      orders: {
        Row: OrderRow;
        Insert: Insert<
          OrderRow,
          | 'contact_email' | 'full_name' | 'address_line1'
          | 'shipping_option_id' | 'payment_method_id' | 'subtotal' | 'total'
        >;
        Update: Partial<OrderRow>;
        Relationships: [];
      };
      /**
       * Historial de estados de cada pedido (migración 0018). Solo lectura: sin
       * política de escritura, lo llena un trigger.
       */
      order_status_history: {
        Row: OrderStatusHistoryRow;
        Insert: never;
        Update: never;
        Relationships: OrderStatusHistoryRelationships;
      };
      order_items: {
        Row: OrderItemRow;
        Insert: Insert<OrderItemRow, 'order_id' | 'name' | 'unit_price' | 'quantity'>;
        Update: Partial<OrderItemRow>;
        Relationships: OrderItemRelationships;
      };
    };
    Views: {
      releases_public: { Row: ReleasePublicRow; Relationships: [] };
    };
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      /** Cuenta una página vista, sin cookies ni IP (migración 0078). La llama cualquier visitante. */
      track_page_view: { Args: { p_path: string; p_referrer: string; p_visitor: string; p_device: string }; Returns: undefined };
      /** Las visitas de un rango de días, ya sumadas. Solo admin (0078). */
      content_views: { Args: { p_prefixes: string[]; p_limit?: number }; Returns: unknown };
      site_stats: { Args: { p_from: string; p_to: string }; Returns: unknown };
      /** Paga una compra: crea su gasto y los ata, todo o nada. Devuelve el id del gasto (migración 0073). */
      pay_purchase: { Args: { p_id: string; p_method: string; p_date?: string; p_category?: string }; Returns: string };
      receive_purchase: { Args: { p_id: string }; Returns: number };
      /** true para moderador y para admin (migración 0011). */
      is_moderator_or_admin: { Args: Record<string, never>; Returns: boolean };
      /**
       * true para admin, moderador y usuarios de prueba (migración 0013).
       *
       * El cliente no la llama: existe para las políticas de select y para
       * `create_order()`. Se declara para que el tipo del esquema no mienta.
       */
      can_see_test_items: { Args: Record<string, never>; Returns: boolean };
      /**
       * Crea un pedido con sus líneas en una sola transacción (migración 0005).
       *
       * El cliente solo dice qué pieza y cuántas: el precio, el subtotal y el
       * envío los calcula Postgres contra el catálogo. Es también el único
       * camino por el que el navegador puede crear un pedido.
       */
      /** Usuarios con su correo. Solo responde a un admin. Ver migración 0007. */
      /**
       * El perfil de quien llama, con su `email` y su `phone`. No recibe ningún
       * id: usa `auth.uid()`, así que no puede devolver el de otra persona.
       */
      get_my_profile: {
        Args: Record<string, never>;
        Returns: MyProfileRow[];
      };
      admin_list_users: {
        Args: Record<string, never>;
        Returns: AdminUserRow[];
      };
      /** Solo admin: si hay cambios sin publicar y si el enlace del hook está cargado (migración 0027). */
      site_rebuild_status: {
        Args: Record<string, never>;
        Returns: SiteRebuildStatusRow[];
      };
      /** Solo admin: "Publicar ahora". Devuelve `requested`, `too_soon` o `no_hook` (migración 0027). */
      request_site_rebuild: {
        Args: Record<string, never>;
        Returns: string;
      };
      /**
       * Da o quita admin y verificado a otro usuario.
       *
       * Hace falta una función porque la política de `profiles` solo deja editar
       * tu propia fila y el trigger de 0005 congela esas dos columnas. Comprueba
       * que quien llama ya sea admin.
       */
      set_user_admin: {
        Args: { p_user_id: string; p_is_admin: boolean; p_is_verified?: boolean | null };
        Returns: { id: string; display_name: string; is_admin: boolean; is_verified: boolean }[];
      };
      /**
       * Reparte roles. **Solo un admin**: un moderador no nombra a nadie, ni
       * siquiera otro moderador. Ver migración 0011.
       */
      set_user_role: {
        Args: { p_user_id: string; p_role: UserRoleDb; p_is_verified?: boolean | null };
        Returns: {
          id: string;
          display_name: string;
          role: UserRoleDb;
          is_admin: boolean;
          is_verified: boolean;
        }[];
      };
      /**
       * Marca (o desmarca) una cuenta como usuario de prueba. **Solo un admin**:
       * dar acceso al contenido oculto es repartir acceso. Ver migración 0013.
       *
       * Es una función aparte y no un parámetro de `set_user_role()` porque ser
       * usuario de prueba no es un rol: quien lo tiene sigue siendo `user`.
       */
      set_user_test: {
        Args: { p_user_id: string; p_is_test: boolean };
        Returns: { id: string; display_name: string; is_test_user: boolean }[];
      };
      /**
       * Aprueba o rechaza una publicación en una sola transacción (estado,
       * motivo, quién revisó y cuándo). Es el único camino sancionado: el
       * trigger de 0012 congela esas columnas en cualquier otro update.
       */
      /** Sugerencias del buscador: prefijo, trigramas y alias (0042). */
      suggest_products: {
        Args: { p_query: string; p_limit?: number };
        Returns: SuggestProductRow[];
      };
      /** Modelos escritos por usuarios, agrupados por marca y texto (0040). Solo admin. */
      admin_unmatched_vehicle_models: {
        Args: Record<string, never>;
        Returns: { make_id: number; make_name: string; model_text: string; vehicles: number }[];
      };
      /** Crea el modelo y pasa a él los garajes que lo escribieron (0040). Solo admin. */
      admin_create_vehicle_model: {
        Args: { p_make_id: number; p_name: string };
        Returns: { model_id: number; migrated: number }[];
      };
      moderate_publication: {
        Args: { p_id: number; p_decision: 'aprobado' | 'rechazado'; p_reason?: string | null };
        Returns: {
          id: number;
          status: PublicationStatusDb;
          rejection_reason: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
        }[];
      };
      /**
       * Ciclo de vida de una publicación (migración 0030). Las dos las usa su dueño (o quien modera) y
       * escriben `sold_at` / `expires_at` con el reloj de la base.
       */
      /**
       * Avisos de un pedido de invitado (migración 0034). El uuid del pedido es la llave, como en `get_order()`.
       */
      register_order_push: {
        Args: { p_order_id: string; p_endpoint: string; p_p256dh: string; p_auth: string; p_user_agent?: string };
        Returns: undefined;
      };
      unregister_order_push: {
        Args: { p_order_id: string; p_endpoint: string };
        Returns: undefined;
      };
      /** Lo mismo para una cita de invitado (migración 0035). */
      register_appointment_push: {
        Args: { p_appointment_id: string; p_endpoint: string; p_p256dh: string; p_auth: string; p_user_agent?: string };
        Returns: undefined;
      };
      unregister_appointment_push: {
        Args: { p_appointment_id: string; p_endpoint: string };
        Returns: undefined;
      };
      mark_publication_sold: {
        Args: { p_id: number };
        Returns: { sold_at: string | null; expires_at: string }[];
      };
      renew_publication: {
        Args: { p_id: number };
        Returns: { sold_at: string | null; expires_at: string }[];
      };
      /**
       * Los tres contadores del home en una sola llamada (migración 0014).
       *
       * `security definer` por **miembros**: contar `profiles` con la clave anon
       * es imposible a propósito. Devuelve solo números, nunca filas, y aplica
       * la visibilidad de un visitante anónimo sea quien sea el que llame — así
       * un admin no ve en el home unos números que nadie más ve.
       */
      /**
       * Saca de la lista del club a quien tenga ese token (migración 0016).
       *
       * Se le da a `anon` a propósito, al contrario de las funciones de admin:
       * el enlace se abre desde el correo, casi siempre sin sesión. Devuelve
       * `false` —y no lanza— cuando el token no existe, que es lo que pasa al
       * abrir dos veces el mismo enlace.
       */
      unsubscribe_from_club: {
        Args: { p_token: string };
        Returns: boolean;
      };
      /**
       * Búsqueda de la tienda (migración 0017): texto, categoría, vehículo,
       * precio y stock en una sola consulta, ya ordenada y paginada.
       *
       * `security invoker`: RLS decide qué productos ve quien llama, así que
       * `anon` la puede invocar. Los parámetros llevan prefijo `p_`.
       *
       * Con vehículo devuelve los `universal` y los `specific` con un fitment
       * que lo cubra; un `specific` sin fitments no aparece.
       */
      search_products: {
        Args: {
          p_query?: string | null;
          p_category_slug?: string | null;
          p_make_id?: number | null;
          p_model_id?: number | null;
          p_year?: number | null;
          p_min_price?: number | null;
          p_max_price?: number | null;
          p_in_stock_only?: boolean;
          p_sort?: 'relevance' | 'price_asc' | 'price_desc' | 'best_sellers' | 'newest';
          p_limit?: number;
          p_offset?: number;
        };
        Returns: SearchProductRow[];
      };
      /**
       * Presupuesto de IA, gasto del mes por función y por día, y últimos errores (migración 0050). Solo admin, comprobado
       * dentro de Postgres.
       */
      /** Lo que se esperaba de un pedido: total y cuentas de X AutoHub con 4 dígitos (migración 0052). Solo admin. */
      admin_order_expected: {
        Args: { p_order_id: string };
        Returns: { total: number; accounts: { bank: string; last4: string }[] };
      };
      /** Las métricas del negocio de hoy: pedidos, ventas, stock, citas, solicitudes, moderación… (migración 0056). Solo admin. */
      business_daily_metrics: {
        Args: Record<string, never>;
        Returns: Record<string, SettingValue>;
      };
      /** Crea una solicitud de cotización del taller (migración 0055). Abierta a visitantes; valida teléfono, honeypot, topes y fotos. */
      create_quote_request: {
        Args: {
          p_name: string;
          p_phone: string;
          p_description: string;
          p_vehicle_text?: string;
          p_profile_vehicle_id?: number;
          p_service_id?: number;
          p_token?: string;
          p_photos?: string[];
          p_website?: string;
        };
        Returns: { id: string; code: string }[];
      };
      /** El dueño copia la guía general a su vehículo (migración 0058). Devuelve cuántos renglones copió. */
      adopt_maintenance_template: { Args: { p_profile_vehicle_id: number }; Returns: number };
      /** Actualiza el kilometraje y recalcula los estados (migración 0058). */
      set_vehicle_odometer: { Args: { p_profile_vehicle_id: number; p_km: number }; Returns: undefined };
      /** Anota las coordenadas de un pedido recién creado, sin dueño o con él (migración 0059). Devuelve false si no aplica; nunca lanza. */
      set_order_geo: { Args: { p_order_id: string; p_geo: OrderGeo }; Returns: boolean };
      /** "Registrar servicio hecho" (migración 0058). */
      log_maintenance_done: { Args: { p_item_id: number; p_date?: string; p_km?: number }; Returns: undefined };
      /** Prende o apaga los recordatorios de un vehículo (migración 0058). */
      set_vehicle_reminders: { Args: { p_profile_vehicle_id: number; p_on: boolean }; Returns: undefined };
      /** Anota una búsqueda, saneada en la base y sin quién la hizo (migración 0054). Abierta a visitantes. */
      log_search: {
        Args: { p_query: string; p_result_count: number; p_had_vehicle?: boolean };
        Returns: undefined;
      };
      /** Las búsquedas sin resultado más repetidas (migración 0054). Solo admin. */
      admin_search_gaps: {
        Args: { p_days?: number; p_limit?: number };
        Returns: { query_norm: string; searches: number; last_seen: string }[];
      };
      /** Pasa los garajes que escribieron un modelo a mano a un modelo que ya existe (migración 0054). Solo admin. */
      admin_assign_vehicle_model: {
        Args: { p_make_id: number; p_model_text: string; p_model_id: number };
        Returns: number;
      };
      /** Restaura contenido que la IA ocultó (migración 0053). Moderador o admin. */
      restore_hidden_content: {
        Args: { p_target_type: string; p_target_id: number };
        Returns: undefined;
      };
      /** Lo que la IA ocultó, con su motivo (migración 0053). Moderador o admin. */
      ai_hidden_content: {
        Args: Record<string, never>;
        Returns: {
          target_type: string;
          target_id: number;
          preview: string;
          categories: string[];
          reasons: string;
          confidence: number | null;
          hidden_at: string | null;
        }[];
      };
      ai_admin_overview: {
        Args: Record<string, never>;
        Returns: AiOverviewPayload;
      };
      /** De los borradores aprobados: por campo, cuántas veces el humano lo dejó como lo propuso la IA (migración 0051). */
      ai_catalog_accuracy: {
        Args: Record<string, never>;
        Returns: { field: string; total: number; unchanged: number; pct: number }[];
      };
      /**
       * Cambia un ajuste **existente**. Solo un admin, comprobado dentro de
       * Postgres. No crea claves nuevas: un ajuste nace en una migración.
       */
      set_site_setting: {
        Args: { p_key: string; p_value: SettingValue };
        Returns: { key: string; value: SettingValue; updated_at: string }[];
      };
      /**
       * Crea un pedido (migración 0018): precios y envío de la base, stock
       * validado y descontado si es de inventario propio, estado
       * `awaiting_payment`. Con un cupón (migración 0022) lo revalida dentro de la
       * transacción. Devuelve los totales **que calculó Postgres**: es lo que el
       * cliente muestra.
       */
      create_order: {
        Args: {
          p_contact_email: string;
          p_full_name: string;
          p_address_line1: string;
          p_shipping_option_id: string;
          p_payment_method_id: string;
          p_items: { part_id: number; quantity: number; variant_id?: number | null }[];
          p_contact_phone?: string | null;
          p_city?: string | null;
          p_postal_code?: string | null;
          p_order_notes?: string | null;
          p_fulfillment_type?: OrderFulfillmentDb;
          p_province?: string | null;
          p_wants_installation?: boolean;
          p_coupon_code?: string | null;
        };
        Returns: {
          id: string;
          order_number: number;
          subtotal: number;
          shipping_price: number;
          discount: number;
          coupon_code: string | null;
          total: number;
        }[];
      };
      /**
       * Guarda el dispositivo actual para recibir avisos (migración 0024). Si estaba a nombre
       * de otra cuenta, cambia de dueño. Pide sesión.
       */
      register_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_user_agent?: string };
        Returns: undefined;
      };
      /**
       * Cuánto descontaría un cupón con ese subtotal y envío. Solo calcula; la puede
       * llamar un invitado y `create_order()` lo vuelve a validar (migración 0022).
       */
      validate_coupon: {
        Args: { p_code: string; p_subtotal: number; p_shipping_price?: number; p_contact_email?: string | null };
        Returns: { code: string; discount_type: CouponTypeDb; discount_amount: number; description: string }[];
      };
      /** Cuántas veces se usó cada cupón (sin contar los cancelados). `security invoker`. */
      admin_coupon_usage: {
        Args: Record<string, never>;
        Returns: { coupon_id: number; uses: number }[];
      };
      /**
       * Promedio (1 decimal) y cuántas reseñas hay de cada estrella (`c1`…`c5`) de un
       * producto o un servicio. La puede llamar un invitado (migración 0020).
       */
      review_stats: {
        Args: { p_target_type: ReviewTargetDb; p_target_id: number };
        Returns: { total: number; average: number; c1: number; c2: number; c3: number; c4: number; c5: number }[];
      };
      /**
       * Las horas libres de un día, en hora de Santo Domingo, con los cupos que
       * quedan. Nunca devuelve horas pasadas. `anon` la invoca (migración 0019).
       */
      available_slots: {
        Args: { p_service_id: number; p_date: string };
        Returns: { slot_at: string; remaining: number }[];
      };
      /**
       * Agenda una cita (nace `requested`). Revalida el slot y el tope de 3 citas
       * abiertas por teléfono dentro de Postgres. `anon` la invoca.
       */
      book_appointment: {
        Args: {
          p_service_id: number;
          p_scheduled_at: string;
          p_contact_name: string;
          p_contact_phone: string;
          p_vehicle_text?: string | null;
          p_profile_vehicle_id?: number | null;
          p_order_id?: string | null;
          p_notes?: string | null;
        };
        Returns: {
          id: string;
          appointment_number: number;
          service_id: number;
          scheduled_at: string;
          status: AppointmentStatusDb;
        }[];
      };
      /** Solo admin, en orden (migración 0019). */
      set_appointment_status: {
        Args: { p_id: string; p_to: AppointmentStatusDb; p_note?: string | null };
        Returns: { id: string; appointment_number: number; status: AppointmentStatusDb }[];
      };
      /** El dueño cancela la suya, con más de 24 horas de anticipación. */
      cancel_appointment: {
        Args: { p_id: string };
        Returns: undefined;
      };
      my_appointments: {
        Args: Record<string, never>;
        Returns: MyAppointmentRow[];
      };
      /**
       * Mueve un pedido al siguiente estado válido. Solo admin; el orden lógico
       * se comprueba dentro de Postgres (migración 0018).
       */
      set_order_status: {
        Args: { p_order_id: string; p_to: OrderStatus; p_note?: string | null };
        Returns: {
          id: string;
          order_number: number;
          status: OrderStatus;
          payment_confirmed_at: string | null;
        }[];
      };
      /** Apunta el pedido a un comprobante ya subido a su carpeta (migración 0018). */
      attach_payment_proof: {
        Args: { p_order_id: string; p_path: string };
        Returns: undefined;
      };
      /** Anota que el cliente abrió WhatsApp. Idempotente (migración 0018). */
      mark_whatsapp_opened: {
        Args: { p_order_id: string };
        Returns: undefined;
      };
      /**
       * El pedido para /pedido/:id, por id. `null` si no existe. Sin datos
       * personales (migración 0018).
       */
      get_order: {
        Args: { p_order_id: string };
        Returns: OrderViewJson | null;
      };
      /** Los pedidos de quien llama, del más nuevo al más viejo (migración 0018). */
      my_orders: {
        Args: Record<string, never>;
        Returns: MyOrderRow[];
      };
    };
    Enums: {
      chasis_type: ChasisType;
      traction_type: TractionType;
      fuel_type: FuelType;
      hub_market_category: HubMarketCategoryDb;
      item_condition: ItemCondition;
      news_scope: NewsScope;
      order_status: OrderStatus;
      order_fulfillment: OrderFulfillmentDb;
      service_category: ServiceCategoryDb;
      appointment_status: AppointmentStatusDb;
      product_fulfillment: ProductFulfillmentDb;
      product_fitment_type: ProductFitmentTypeDb;
      review_target: ReviewTargetDb;
      coupon_type: CouponTypeDb;
    };
    CompositeTypes: Record<string, never>;
  };
}
