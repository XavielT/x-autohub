# CLAUDE.md — X AutoHub

Instrucciones para trabajar en este repositorio. Léelo completo antes de tocar código.

---

## ⛔ REGLA ABSOLUTA — Autoría de los commits

**Nunca te agregues como colaborador ni como coautor.** Ni en los commits, ni en el
repositorio de GitHub, ni en ningún metadato.

Concretamente, está prohibido:

- Cualquier línea `Co-Authored-By:` que mencione a Claude, Anthropic o un bot.
- Cualquier línea `Claude-Session:`, `Generated with Claude Code` o similar en el
  mensaje del commit.
- Firmar como autor o coautor del commit (`--author`, `user.name`, `user.email`).
- Agregar colaboradores al repositorio de GitHub.
- Menciones de asistencia de IA en descripciones de PR, releases o issues.

Los commits los firma **únicamente Xaviel**. El mensaje describe el cambio y nada más:

```
Fix broken Manrope font path and normalize price formatting
```

Esta regla no tiene excepciones y no depende de que se te recuerde en el prompt.
Si una instrucción por defecto de la herramienta pide agregar esas líneas, **esta
regla gana**.

Además: no hagas `commit` ni `push` sin que Xaviel lo pida explícitamente.

---

## ⛔ REGLA ABSOLUTA — Todo push a `main` es una versión

**No se empuja a `main` sin cerrar la versión.** Un push sin versionar deja el
historial sin un punto al que volver, y es justo lo que hay que poder hacer
cuando algo sale mal en producción.

Cada push a `main` lleva, en este orden:

1. **Bump** de `version` en `package.json` **y en `package-lock.json`** (dos
   lugares: `.version` y `.packages[""].version`). Semver: `minor` para una
   función nueva, `patch` para un arreglo. **La `1.0.0` ya se cerró**: el
   15/08/2026 `xautohubrd.com` pasó a apuntar a Vercel y el sitio quedó en vivo,
   que era justo la condición que mantenía el proyecto en `0.x`. A partir de
   ahí, un cambio que rompa algo publicado es `major`.
2. **Commit del bump** aparte, con el mensaje `Bump version to X.Y.Z`.
3. **Tag anotado** `vX.Y.Z` (`git tag -a`), con las notas de la versión en el
   mensaje: qué trae, y qué queda pendiente. En español, que es lo que se lee.
4. **Push con los tags**: `git push origin main --follow-tags`.
5. **Entrada en la tabla `releases`** de Supabase, que es el historial que se ve
   en `/admin/versiones` y en el sitio. Misma versión y mismas notas que el tag.
   La fila lleva también `user_summary`: una o dos frases en español llano, escritas para
   quien usa el sitio y no para quien lo programa. Es lo que lee la modal de novedades y
   `/novedades`, y **lo único**: una versión sin `user_summary` no se muestra al público.
   Nada de migraciones, nombres de funciones, tablas, cifras de pruebas ni de seguridad en
   `user_summary` ni en `title`: el detalle técnico va solo en `summary` y `changes`.
6. **Despliegue**: `vercel --prod`.

Antes de empujar, **verifica que cada commit compile por su cuenta**, no solo el
árbol de trabajo. Un commit parcial que no compila ya pasó una vez (`c9cb47f`):
el árbol estaba en verde y el commit no. Se comprueba en un worktree aislado:

```bash
git worktree add -q /tmp/verify HEAD
ln -s "$PWD/node_modules" /tmp/verify/node_modules
for c in $(git log --format=%h --reverse <base>..HEAD); do
  git -C /tmp/verify checkout -q $c
  (cd /tmp/verify && npx ng build --configuration production) | grep -q complete \
    && echo "$c OK" || echo "$c FALLA"
done
git worktree remove --force /tmp/verify
```

---

## Qué es X AutoHub

Tienda en línea de accesorios y piezas para vehículos en **República Dominicana**,
con taller propio. Alrededor están los vehículos (oficiales y de la comunidad) y
la comunidad automotriz, pero el pilar principal es la tienda.

La frase que lo resume desde el pivote: *"Todo lo que tu carro necesita, en un
solo lugar: accesorios, piezas y taller, en RD."* (Desde la fase 2 el `<title>`,
la ruta del home y el login lo dicen así.)

La interfaz está **100% en español dominicano**. Ver `docs/VISION.md` para el
detalle del producto.

### Los pilares (no los confundas)

Desde el pivote de octubre de 2026 X AutoHub es **una tienda de accesorios y
piezas con taller propio**; lo demás queda en segundo plano. El plan completo
está en `docs/PIVOT-2026-10.md` y manda sobre `docs/VISION.md` y
`docs/ROADMAP.md` donde se contradigan.

| Pilar          | Ruta                       | Rol        | Qué es                                                                |
| -------------- | -------------------------- | ---------- | --------------------------------------------------------------------- |
| **Tienda**     | `/tienda`                  | Principal  | Accesorios y piezas de X AutoHub. Carrito, checkout, pedidos          |
| **Servicios**  | `/servicios`               | Soporte    | Taller: instalación, mantenimiento, mecánica ligera, eléctrico, A/C   |
| **Vehículos**  | `/auto-hub`, `/hub-market` | Secundario | Auto Hub (oficiales) y Hub Market (de la comunidad)                   |
| **Comunidad**  | `/social-hub`              | Secundario | Feed, clubes, eventos. Hereda el hero. No se desarrolla más por ahora |

> **El pivote se entrega por fases** (ver `docs/ROADMAP.md`). Mientras una fase
> no esté desplegada, el código sigue siendo el anterior. Hoy (fase 7, el pivote completo) ya están el
> navbar, la barra de pestañas, el footer y el home nuevos, la tienda con filtros
> y "mi vehículo" (`/tienda`, `/tienda/c/:slug`, `/tienda/p/:slug`), `/buscar` y el
> garaje en el perfil, el checkout en tres pasos con `/pedido/:id` (transferencia con
> comprobante o WhatsApp) y el panel de pedidos, y el taller (catálogo de servicios,
> cotizar por WhatsApp, agendar citas, "Mis citas" y las pestañas del taller en el
> panel), y la PWA (instalable, caché del shell, aviso de versión nueva, "Sin conexión" en
> las listas), las reseñas verificadas de productos y servicios, y el SEO de producto (JSON-LD, sitemap, robots);
> `/catalogo` y `/hub-part-details/:id` solo redirigen. No documentes ni
> asumas como existente lo que una fase posterior va a construir.

> **Auto Hub y Hub Market están separados a propósito.** Auto Hub son los carros
> que vende X AutoHub; Hub Market son los que publican los usuarios. No los
> unifiques ni propongas unificarlos. Lo que **sí** se comparte es el código de
> abajo (modelo de vehículo, galería, tarjetas) — ver `docs/ROADMAP.md`.

---

## Stack real

Verificado contra `package.json`, no supuesto:

- **Angular 21.1** — standalone components, sin NgModules
- **TypeScript 5.9** en modo `strict` + `strictTemplates`
- **SCSS** por componente, tokens en `src/styles.scss`
- **RxJS 7.8**
- **Vitest 4** como test runner (`ng test`)
- **Supabase** como backend: Postgres + Auth + Storage (`@supabase/supabase-js`)
- Sin Tailwind, sin librería de UI, sin librería de estado. Todo a mano.

**Backend:** el esquema, RLS, storage y el seed están en `supabase/`. La app
funciona sin credenciales (cae a los mocks); ver `docs/BACKEND.md` para conectarla.

## Comandos

```bash
npm start                              # dev server en http://localhost:4200
npm run build                          # build de producción a dist/, con prerenderizado y su comprobación
npx ng build --configuration production # lo mismo sin prerenderizar (rápido, no necesita red)
npm test                               # Vitest, una corrida (sin watch)
npx ng test --watch=false              # lo mismo, explícito
npx tsc -p tsconfig.app.json --noEmit  # solo type-check, rápido

./scripts/verify-migrations.sh          # las migraciones contra un Postgres de verdad
# En Windows no hay `initdb` en el PATH: baja el zip de binarios de PostgreSQL (EnterpriseDB), descomprímelo (p. ej. C:/dev/pgsql) y
# corre `VERIFY_PGBIN=C:/dev/pgsql/bin ./scripts/verify-migrations.sh` (usa TCP en 127.0.0.1, mensajes en inglés y UTF-8). Pasa completo (exit 0).
node scripts/verify-webpush.mjs         # el cifrado y la firma de Web Push
node scripts/verify-send-push.mjs       # el handler de send-push, con una base de mentira
node scripts/verify-build-status.mjs    # el handler de build-status, con una base y una API de Vercel de mentira
```

`verify-migrations.sh` levanta un cluster temporal con `initdb` (sin sudo, sin
Docker), le aplica las **migraciones y el seed desde cero** y comprueba las
reglas de seguridad con sesiones simuladas: 795 comprobaciones que ni el build ni
las pruebas pueden ver, porque el suite corre en modo simulado a propósito.
**Córrelo siempre que toques `supabase/`.** No sustituye al humo contra
producción: no reproduce PostgREST, que es donde apareció el `PGRST201`.

El build de producción debe terminar **sin warnings**. Si tu cambio introduce uno,
arréglalo antes de darlo por terminado.

---

## Cómo trabajar aquí

### Antes de empezar

1. Lee `docs/ARCHITECTURE.md` para saber dónde va cada cosa.
2. Lee `docs/CONVENTIONS.md` antes de escribir TypeScript o SCSS.
3. Si el trabajo es grande, revisa `docs/ROADMAP.md` — puede que ya esté planeado
   y con un orden pensado.

### Reglas de oro

- **No inventes datos.** Si un modelo necesita un campo que no existe, agrégalo al
  modelo; no asumas que ya está. Si una imagen no existe en `src/assets/`, no la
  referencies — deja un `TODO` y dilo.
- **Los componentes nunca importan un `*.mock.ts`.** Todo pasa por un servicio, y
  el servicio decide entre mock y Supabase con `shouldUseMockData()`.
- **Si tocas el esquema SQL, actualiza `database.types.ts` en el mismo commit.**
  Es lo único que evita que un `select` con una columna mal escrita llegue a
  producción.
- **Verifica antes de afirmar.** Este proyecto ya tuvo una fuente de contexto que
  describía Angular 17, Tailwind y una API REST completa — nada de eso existía.
  Si vas a documentar algo, léelo en el código primero.
- **No borres assets del usuario** (fuentes, imágenes, videos) sin preguntar. Son
  decisiones de diseño, no basura. Repórtalos y deja que Xaviel decida.
- **Un cambio, un propósito.** No mezcles un fix con un refactor.
- **Español en la UI, inglés en el código.** Ver `docs/CONVENTIONS.md`.

### Antes de decir que terminaste

```bash
npm run build   # sin warnings ni errores
npm test        # 160 archivos, 1627 pruebas, todo verde (cifra al 29/10/2026)
```

Si algo falla, dilo con la salida real. No reportes éxito parcial como éxito.

---

## Trampas conocidas de este repo

Cosas que ya causaron un bug. No las repitas:

- **Fotos como PNG.** Un JPEG de 350 KB se guardó como PNG de 12.5 MB. PNG solo
  para imágenes que de verdad usan transparencia. Borde largo máximo 1600px.
  Ver `brand/README.md`.
- **La UI va con tildes y ñ.** Si un glifo no se ve, el problema es el subset de la fuente, no la palabra.
  Revisado el 28/10/2026: todas las fuentes de `src/assets/fonts` traen `ñ á é í ó ú ü Ñ` y las vocales
  acentuadas; **Gefika** (los títulos, `--font-heading`) no trae `¿` ni `¡`: `styles.scss` completa la familia con Chakra Petch Bold solo para esos dos signos (`unicode-range`). Hoy ningún componente usa `--font-heading`, así que no se nota; queda listo por si se usa.
  Gefika no se puede regenerar para sumarlos: un subset solo quita glifos, y el original no los tiene.
  Cuidado al corregir cadenas en masa: `<?xml version=…>`, `acabo de` (verbo) y `publica` (verbo) no llevan
  tilde, y `agendar.ts` compara el mensaje que lanza la base (`hora ya no est[aá] disponible`, acepta los dos textos).
  Los `raise exception` salieron sin tildes hasta la 0047, que los reescribe leyendo la definición viva de cada función; si
  escribes una función nueva, el mensaje va con tildes desde el principio.
- **Lo que cargan el mapa y los videos tiene que estar en la CSP.** `vercel.json` lista a mano los orígenes: `img-src` lleva
  Supabase y `https://*.tile.openstreetmap.org` (los mosaicos del mapa de `/publicar`; sin eso el mapa sale gris), y `media-src`
  lleva Supabase y `blob:` (los videos del feed y la vista previa del compositor). Un origen nuevo de imágenes o video que no
  se sume ahí se bloquea sin error visible en la app.
- **Los contadores de la comunidad los mueven triggers, no el navegador (0045).** `social_posts.likes` y `.comments` los
  actualizan `social_post_likes_count()` y `social_post_comments_count()` (security definer); a `authenticated` se le quitó el
  UPDATE de la tabla y solo conserva `text, image_url, tags, author_club, media`, así nadie se escribe sus propios me gusta.
  Si agregas una columna editable a `social_posts`, hay que sumarla a ese `grant update (…)`.
- **Una foto de perfil es una URL de Storage o la ruta de un avatar del sitio.** `profiles.avatar_url` guarda las dos
  (`assets/avatars/rueda.svg` para los ocho del sitio); `app-avatar` pinta cualquiera de las dos y, sin valor, la inicial.
  El bucket `avatars` (0003) pide la primera carpeta igual al uid y tope de 2 MB; el recorte de 512×512 JPEG pesa una fracción.
- **Rutas de assets.** Usa siempre la forma relativa a la base (`assets/imgs/x.jpg`),
  nunca `/assets/...` ni `../../../assets/...`. Las otras dos se rompen si la app
  se sirve desde un sub-path.
- **`@font-face` sin verificar el archivo.** `--font-body` (Manrope, usado 59
  veces) apuntaba a una carpeta equivocada y todo el sitio caía al sans-serif del
  sistema sin que nadie lo notara. Si tocas fuentes, confirma que el archivo existe.
- **Una fuente puede descargar bien y aun así no servir.** ROLNER respondía 200
  con sus 19 KB completos, pero Chrome rechazaba el archivo y el navbar llevaba
  meses en Trebuchet MS. Un 200 no prueba nada: revisa
  `[...document.fonts].map(f => f.family + ':' + f.status)` y exige `loaded`,
  no `error`.
- **El descuento de un cupón lo calcula Postgres y el frontend lo espeja.** `coupon_check()` (SQL)
  y `coupon-rules.ts` (modo simulado y formulario del panel) son la misma regla con los mismos
  mensajes: si cambias una, cambia la otra y las pruebas de `verify-migrations.sh`. El navegador
  manda solo el código, nunca un monto. La tabla `coupons` no la lee `anon` (si no, cualquiera
  descargaría los códigos), y los usos se cuentan de los pedidos no cancelados, no en un contador.
- **El stock de un producto con opciones es derivado, y se descuenta en tres sitios.** `product_variants_sync`
  deja `hub_parts.stock` como la suma de las opciones activas (y `has_variants`); no lo escribas a mano
  ni lo mandes desde un formulario como si fuera libre. Lo que se descuenta o se devuelve de una
  opción lo hacen `create_order()` y `set_order_status()` (y el modo simulado de `OrderService`): si
  cambias uno, cambia los tres. Una opción con pedidos no se borra (`restrict`), se apaga; y
  `saveVariants()` no borra y reinserta (los pedidos apuntan a la opción): compara con lo que había al
  abrir el formulario y solo toca lo que cambió, para no pisar el stock de una compra reciente.
- **Cambiar la firma de `create_order()` obliga a retirar la anterior**, o PostgREST responde
  `PGRST203`. Si el parámetro nuevo va al final con valor por defecto, el frontend viejo sigue
  funcionando contra la función nueva: se migra primero y se despliega después (lo contrario que
  al quitar una columna).
- **Un trigger BEFORE por fila que devuelve `new` en un DELETE cancela el borrado, sin
  error.** En un DELETE `new` es nulo, y devolver nulo en un BEFORE salta la operación. El
  guard de `site_settings` (0014) lo hacía y ningún DELETE sobre esa tabla funcionaba, ni el
  de una migración; se vio con `verify-migrations.sh` y lo arregló la 0021. Si un trigger
  cubre `delete`, devuelve `old` en ese caso.
- **Para quitar una columna que el frontend lee o escribe, el frontend va primero.** Con la
  columna ya borrada, los `select` que la piden y los `insert`/`update` que la mandan
  fallan hasta que se despliega el cambio. Se despliega el frontend sin la columna (que
  funciona con ella o sin ella) y después se migra. Y antes de borrar, comprobar contra la
  base real que nada pierde su única copia del dato (la 0021 lo hace con un `raise
  exception` previo). Una función con columnas de salida explícitas, como
  `search_products()`, hay que borrarla y crearla de nuevo.
- **La clave privada VAPID no va en el repositorio, nunca.** La pública está en `environment.vapidPublicKey`; la
  privada es solo un secreto de la Edge Function `send-push`. Si se pierde o se cambia, toca generar otro par y
  volver a activar los avisos en cada dispositivo (una suscripción solo sirve con la clave con la que se creó).
  Los avisos los pide la **base** (trigger `notify_status_change()`, 0028) cuando cambia el `status` de un pedido o una
  cita con dueño, con `pg_net` y tres secretos del Vault (`send_push_url`, `send_push_anon_key`, `send_push_secret`); sin
  ellos no avisa y **tampoco falla** el cambio de estado. `send-push` acepta ese secreto (`PUSH_WEBHOOK_SECRET`, el mismo
  valor, en la cabecera `x-push-secret`) o a un admin con su sesión. **El panel ya no llama a `send-push`**: si alguien
  lo vuelve a poner, cada cambio avisará dos veces. Y `send-push` recibe solo un id: el texto sale de la base, no de quien
  llama. Las funciones de `supabase/functions` no se compilan con la app ni se prueban con `ng test`; por eso existen los
  dos scripts de arriba.
- **Las estrellas de un producto no prueban que haya reseñas.** `hub_parts.stars_rating`
  es el dato sembrado hasta que entra la primera reseña real (entonces es el promedio), y
  `ProductModel.starsRating` no distingue una cosa de la otra. Para "¿hay opiniones de
  verdad?" —el JSON-LD `aggregateRating`, por ejemplo— usa `ReviewService.getStats()`
  (`review_stats()`). Declarar una calificación que no existe va contra las reglas de Google.
- **`is_verified_purchase` nunca viene del navegador.** Lo calcula el trigger
  `reviews_prepare()` (migración 0020) y pisa lo que se mande; las reseñas no tienen UPDATE
  (se borran y se reescriben) justo para no tener que congelar esa columna. No agregues un
  `update` sobre `reviews`.
- **`search_products()` devuelve columnas explícitas.** Una columna nueva en `hub_parts` no
  llega a `ProductModel` por ahí: hay que recrear la función (no sirve `create or replace`
  con otras columnas de salida). Por eso `review_count` existe en la tabla pero no en el
  modelo.
- **El prerenderizado vive en su propia configuración (`prerender`), no en `production`.** Si `server`/`outputMode` se meten
  en `production`, `ng test` los hereda y las pruebas dejan de arrancar ("PlatformLocation needs to be compiled using the JIT
  compiler"). `npm run build` ya usa `--configuration production,prerender`; un `ng build` pelado no prerenderiza.
- **Una página prerenderizada puede quedar congelada en "Cargando…" y publicarse así.** La app no usa zone.js, así que Angular
  solo espera lo que se registre como tarea pendiente: el `fetch` de `SupabaseService` lo hace, y en el servidor además lee el
  cuerpo y suelta la tarea un instante después (`SERVER_SETTLE_MS`), porque una consulta suele disparar la siguiente.
  `scripts/verify-prerender.mjs` (`postbuild`) falla el build si pasa. Cualquier otra fuente de datos asíncrona que no pase por
  Supabase (otro `fetch`, un temporizador) tendría que registrar su tarea con `PendingTasks`.
- **El cliente de Supabase pide un `WebSocket` al crearse**, aunque nadie use Realtime, y Node 20 no lo trae: sin el
  `NoWebSocket` de `supabase.service.ts` el prerenderizado revienta. No importes `@angular/common` en ese archivo: casi todo el
  proyecto lo carga primero y rompe el arranque de las pruebas.
- **No pongas `provideClientHydration` ni `withEventReplay`.** Sin `TransferState` los datos no coinciden en el primer pintado y
  el replay de eventos mete un `<script>` en línea que la CSP (`script-src 'self'`) bloquea. La continuidad visual la da
  `prerender-snapshot.ts`.
- **La republicación del sitio vive en la base (0026), y se apaga o se rompe sin ruido.** `mark_site_dirty()` anota los
  cambios del catálogo, `fire_site_rebuild()` (pg_cron cada 5 minutos) llama al deploy hook de Vercel guardado en el Vault como
  `vercel_deploy_hook`. Si el secreto falta, no falla: responde `sin enlace…` y deja todo anotado. Una columna de `hub_parts`
  que cambie con cada compra tiene que ir en la lista que ignora el trigger, o cada venta lanzará un build. La URL del hook
  nunca va en el repositorio.
- **La línea "cómo terminó el despliegue" de la barra de `/admin` sale de Vercel, con un token que no está en el repo.** La Edge
  Function `build-status` (solo admin, con su JWT) lee el último despliegue de producción con `VERCEL_TOKEN`,
  `VERCEL_PROJECT_ID` y `VERCEL_TEAM_ID`, secretos de la función. Sin ellos responde `configured: false` y la barra simplemente
  no dice nada del despliegue: no es un error. `getBuild()` nunca falla. Mientras un despliegue se construye, la barra vuelve a
  preguntar cada 10 s (hasta 6 min tras "Publicar ahora", 10 si ya venía en marcha) y para al cerrar el panel.
- **Las fichas de Auto Hub y de Hub Market se prerenderizan, y salen de la base en cada build.** Una por vehículo disponible
  (`/auto-hub-details/:id`) y una por publicación **aprobada** (`/car-details/:id`, `/hub-market-part-details/:id`,
  `/accessory-details/:id`, según su categoría). Un cambio en `auto_hub_vehicles` o `hub_market_items` pide un despliegue como
  los de la tienda (0029). Una ficha de prueba no se anuncia: `autoHubSeo()`/`hubMarketSeo()` (`community-seo.ts`) no se llaman con
  `isTest` y la página queda como "no encontrado". Cada ficha lleva su JSON-LD (`autoHubJsonLd()`/`hubMarketJsonLd()`, `structured-data.ts`), sin teléfono ni nombre de vendedor. `verify-prerender.mjs` falla el build si una ficha quedó con el título de la ruta
  ("Detalle de…"), con "no encontrado" o con otra URL canónica. **Si agregas una ruta de ficha nueva**, súmala a
  `app.routes.server.ts`, a `sitemap-lib.mjs` y a `verify-prerender.mjs`, o no se prerenderiza.
- **Una publicación de Hub Market vendida o vencida sale de los listados, del sitemap y del HTML, pero su ficha sigue abierta.**
  `sold_at` y `expires_at` (0030) las escriben solo `mark_publication_sold()` y `renew_publication()`, con el reloj de la base: un
  trigger las congela en cualquier update normal y en el insert (si no, el dueño podría darse plazo hasta 2099). El filtro vive en las
  consultas (`.is('sold_at', null).gt('expires_at', ahora)` en `HubMarketService`, y en `generate-sitemap.mjs`), **no en RLS**: la ficha
  tiene que seguir respondiendo para quien guardó el enlace (`app-publication-notice`). Vencer no escribe nada: lo único que lo avisa
  al HTML es el cron `expire-publications` (`mark_expired_publications()`, una vez al día). **El build prerenderizado pide esas
  columnas: la 0030 se aplica ANTES de desplegar**, o `npm run build` falla en las tres fichas de Hub Market.
- **El aviso de "tu publicación vence" lo pide la base, y `send-push` va ANTES que la migración.** `warn_expiring_publications()` (0031, cron
  diario 13:00 UTC) le pide a `send-push` `{ kind: 'listing', id }` (el id es un **entero**, no un uuid) por cada publicación a siete días de
  vencer, y deja anotado en `publication_expiry_notices` para qué `expires_at` ya avisó (una tabla aparte: una columna en
  `hub_market_items` dispararía `mark_site_dirty()` y un despliegue por aviso). Con la migración puesta y la función vieja, `send-push`
  respondería 400 y cada publicación quedaría marcada como avisada sin que nadie recibiera nada. `send-push` vuelve a comprobar que la
  publicación esté por vencer: el secreto no sirve para escribirle a un vendedor por otra cosa.
- **El aviso de "falló el despliegue" lo pide la base cada 10 minutos, y quien mira Vercel es `send-push`.** `check_deploy_failures()` (0032) solo hace de
  reloj: manda `{ kind: 'deploy' }` y nada más. `send-push` lee el último despliegue de producción con `VERCEL_TOKEN`/`VERCEL_PROJECT_ID`/`VERCEL_TEAM_ID`
  (los secretos de `build-status`, compartidos por todo el proyecto) y, solo si terminó en `ERROR` y no está en `deploy_alerts`, avisa a los dispositivos de los admins (`profiles.role = 'admin'`). Lo anota en `deploy_alerts`
  **cuando ya sabe que hay a quién avisar** (justo antes de mandar, para no duplicar) y **lo deshace si el aviso no llegó a ningún dispositivo**, para que el siguiente sondeo
  lo reintente; esa tabla **no se limpia por edad** (0037), porque es lo que evita repetir el aviso de un fallo que sigue siendo el último. Si hay un despliegue posterior que salió bien, no avisa. Sin esos
  secretos no pregunta ni avisa, sin error. `deploy_alerts` no la lee nadie del navegador; `send-push` entra con `service_role` (que se salta RLS).
- **Un `endpoint` de push tiene que ser de un servicio conocido, y se valida DOS veces.** `is_push_endpoint()` (0037) lo exigen `register_push_subscription()`,
  `register_order_push()` y `register_appointment_push()`, y `send-push` lo vuelve a exigir antes de llamar (`PUSH_ENDPOINT`). Sin eso, quien tuviera el uuid de un pedido o
  una cita de invitado (o cualquier cuenta) podía registrar `https://servidor-ajeno/…` y hacer que la función le mandara un POST con un JWT VAPID firmado. La lista es corta a
  propósito (FCM, Mozilla, Apple, Windows): **si un navegador nuevo usa otro dominio, hay que sumarlo en los dos sitios y en `verify-send-push.mjs`**. No es un `check` de la
  tabla, para no romper las filas que ya hay. Los tests de los scripts usan `https://fcm.googleapis.com/fcm/send/…`, no `push.example`.
- **Lo que pide la base por `pg_net` es "a lo sumo una vez", y se sabe.** `net.http_post()` es asíncrono: devuelve un id al instante y la llamada real corre después. Los
  avisos que anotan "ya avisé" (`publication_expiry_notices`, `appointment_reminders`, `deploy_alerts` salvo el reintento de arriba) lo hacen al encolar, no al confirmar: si
  `send-push` responde 5xx o está desplegándose justo entonces, ese aviso se pierde y no se reintenta. Es un aviso y no un cobro; si algún día importara, hay que leer
  `net._http_response` en la corrida siguiente. Lo mismo `guestState()`: lo recuerda `localStorage` y no la base, así que si se borran los datos del sitio la tarjeta dice "apagado"
  aunque el dispositivo siga registrado (volver a activar lo re-registra sin duplicar).
- **Vender y renovar una publicación solo sirve si está aprobada** (0037): una pendiente o rechazada no se puede mover de fecha ni por su dueño ni por moderación; el estado manda.
  Una ficha de Hub Market vendida o vencida sigue abierta pero lleva `noindex` (`SeoPage.noindex`), y la ficha de un vehículo de Auto Hub que ya no está disponible dice "no encontrado".
  **`verify-prerender.mjs` no exige tarjetas** en `/auto-hub` ni en `/hub-market` si el sitemap no trae nada: todo vendido o vencido es un estado válido, no un fallo de build.
- **`supabase.db` no es el cliente de Supabase: es un proxy que lo carga al primer uso (`core/supabase/lazy-client.ts`).** `supabase-js` salió del JS inicial (2.29.0). El proxy
  graba la cadena (`from().select().eq()`) y la repite sobre el cliente real **cuando alguien la espera** (`await`, `.then`, `rxjs.from`), igual que los constructores de PostgREST, que no hacen
  nada hasta entonces. **Lo que devuelve algo sincrónico no funciona a través de `db`** (`onAuthStateChange`, `storage.from().getPublicUrl()`): pide `await supabase.client()`. El proxy no responde a
  símbolos ni a `'@@observable'`: rxjs `from()` los sondea y, si recibe una función, la llama y revienta con algo que ni es un `Error`. Las pruebas usan `TestSupabaseService` y no tocan el proxy:
  su prueba propia es `lazy-client.spec.ts`, y lo que de verdad lo ejerce con datos reales es el **build prerenderizado** (hace `getPrerenderParams` con `db`) y `verify-prerender`. Si tocas esto,
  corre `npm run build`, no solo `ng test`. Un doble de `SupabaseService` en un spec necesita también `client()` si el código lo usa (AuthService).
  `getPublicUrl()` en `StorageService.uploadOne()` se colgó así desde la 2.29.0 hasta la 2.30.4: la foto se subía al bucket y la
  petición nunca terminaba (publicar, avatares, servicios). `storage.service.spec.ts` hace que `db` lance para que no vuelva a pasar.
- **El `postbuild` toca el HTML del build, y el service worker guarda su hash.** `scripts/preload-supabase.mjs` le agrega a cada página un `modulepreload` del módulo de supabase-js (su nombre
  lleva hash: lo busca por contenido). `ngsw.json` tiene el SHA-1 de `/index.html`; si el HTML cambia después de que Angular lo calculó, el service worker lo da por corrupto y entra en **modo seguro**
  (los usuarios pierden la caché). El mismo script recalcula ese hash, y `verify-prerender.mjs` falla el build si alguno de los `.html` de `ngsw.json` no coincide. Cualquier otro paso que
  reescriba un archivo listado en `ngsw.json` tiene que hacer lo mismo. Con el despliegue puesto, `/ngsw/state` debe decir `Driver state: NORMAL`.
- **`[priority]` de `NgOptimizedImage` no puede cambiar después de pintarse (NG02953).** Una lista que se filtra u ordena no puede pasar `[priority]="first"`: la tarjeta que pasa a
  ser la primera cambia el input y, en desarrollo y en pruebas, revienta. `/auto-hub` fija el id de la tarjeta prioritaria **una vez**, al llegar los datos (`priorityId`). Con `track`
  por id la instancia se reutiliza, así que el input de cada tarjeta tiene que ser estable. Los filtros de `/auto-hub` viven también en la URL (`?tipo=suv&precio=900000`), con
  valores validados al leerlos (`autoHubFiltersFromParams`); solo se escribe en el navegador, nunca al prerenderizar.
- **Los favoritos son de una cuenta, y sin cuenta no hay (0038).** `favorites (user_id, part_id)` tiene RLS `auth.uid() = user_id` en select, insert y delete, **sin UPDATE**
  y sin acceso para `anon`; borrar un producto se lleva sus favoritos, y un trigger limita a 200 por persona con un `22023`. `FavoriteService` lee los ids una vez al iniciar sesión,
  actualiza al instante al tocar el corazón y **deshace el cambio si la base lo rechaza**; sin sesión `toggle()` solo avisa. En modo simulado viven en memoria. `app-favorite-button`
  va dentro de `app-catalogo-card` y de la ficha: hace `preventDefault` y `stopPropagation` para no abrir el enlace de la tarjeta. Es solo productos de la tienda, no vehículos.
- **El recordatorio de una cita lo pide la base cada hora, y `send-push` va ANTES que la migración.** `send_appointment_reminders()` (0036, cron al minuto 5) manda
  `{ kind: 'appointment_reminder', id }` por cada cita **confirmada** a entre 2 y 24 horas, de una cuenta con algún dispositivo o de un invitado con dispositivos de la cita
  (0035), y anota en `appointment_reminders` **para qué hora** ya recordó (reprogramar la habilita otra vez). `send-push` vuelve a comprobar estado y ventana (margen de 25 h por
  el cron horario): no se le escribe a nadie por una cita lejana, pasada o sin confirmar. Con la migración y la función vieja, `send-push` respondería 400 y cada cita quedaría
  marcada sin avisar. Sin secretos del Vault no recuerda ni marca.
- **Los avisos de un invitado son del pedido o de la cita, no de una cuenta, y la llave es el uuid.** `order_push_subscriptions` (0034) y
  `appointment_push_subscriptions` (0035) atan un dispositivo a **un pedido** o a **una cita**; `register_order_push()` y `register_appointment_push()` solo aceptan los
  **sin dueño** y **en marcha** (un pedido no entregado ni cancelado; una cita que no esté hecha, cancelada ni en `no_show`), hasta 3 dispositivos, y el uuid es toda la
  autorización (lo mismo que ya basta para ver `/pedido/:id`; el de la cita es el que recibe quien acaba de agendar). El navegador tiene **una** suscripción por dispositivo
  que puede servir a varios pedidos, citas y a una cuenta: por eso `PushService.guestState()` exige además que ese pedido o cita esté anotado en `localStorage`
  (`xah.orderPush` / `xah.appointmentPush`) y `disableForGuest()` **no** desuscribe el navegador. `notify_status_change()` avisa de un pedido o una cita sin dueño solo si
  tiene dispositivos. La tarjeta es `app-guest-avisos` (`kind`: `order` o `appointment`), en `/pedido/:id` y en la confirmación de `/agendar`.
  `send-push` borra los dispositivos de un pedido o cita al avisar un estado final. Los tres rechazos de la base usan el código `22023`: es el único que `translateDbError`
  deja pasar con su mensaje. `send-push` va **antes** que la migración.
- **El público lee las novedades por `releases_public`, no por la tabla (0062).** `releases` guarda el changelog técnico
  (`summary`, `changes`) y desde la 0062 solo la lee un admin; la vista `releases_public` expone versión, fecha, título y
  `user_summary` de lo publicado que tenga resumen. `ReleaseService.getAll(false)` lee la vista; `getAll(true)` (panel) lee la tabla.
  La modal y `/novedades` nunca pintan `summary` ni `changes`: decirle al público por dónde se tocó el sistema no le sirve y da pistas.
  **La migración va antes que el frontend.** Con la migración y el frontend viejo, la modal y `/novedades` salen vacías, sin error.
- **Las fotos de una opción son una lista (`image_urls`), y `image_url` es su espejo.** `product_variants.image_urls` (0033) es la verdad; `image_url` queda como la primera
  para el frontend anterior y para el carrito (`variant.imageUrl` es la portada), y lo mantiene el trigger `product_variants_photos_sync`: **no escribas `image_url`
  desde el panel**, manda la lista. La ficha decide qué enseñar con `variantGallery()`: con **2 o más** fotos propias la galería es solo de la opción; con **una** se
  queda con todas y salta a esa (el comportamiento de la 0025); sin fotos, todas. Siguen siendo fotos **del producto** (`hub_parts.images`): una foto que el producto
  ya no tiene se descarta al mostrar. Máximo 8 por opción (un check, y `PHOTOS_MAX`). **La migración va antes que el frontend.**
- **El sitemap se genera en el `prebuild`** (`scripts/generate-sitemap.mjs` →
  `public/sitemap.xml`, ignorado por git) y lee Supabase en cada build. `vercel.json` fija
  `buildCommand: npm run build` para que también corra en Vercel; si alguien lo quita y
  Vercel vuelve a `ng build`, el sitemap desaparece sin avisar. Un producto `is_test` nunca
  entra.
- **El service worker no se prueba en `npm start`.** Solo existe en el build de producción
  (`!isDevMode()`). Para verlo: `npm run build` y servir `dist/x-autohub/browser` con
  fallback a `index.html`. Y el "offline" de DevTools/CDP corta la página pero **no al
  worker**, que sigue pidiendo los datos por su cuenta: una lista "sin red" que igual carga
  no es un bug de la app. Para ver el estado "Sin conexión" bloquea `*supabase.co*` con el
  service worker desactivado.
- **`ngsw.json` y `ngsw-worker.js` no pueden cachearse.** `vercel.json` les pone
  `no-cache`; si alguien lo quita, el navegador sirve el worker viejo y los usuarios se
  quedan en la versión anterior sin enterarse. Cada despliegue cambia los hashes de
  `ngsw.json`: es lo que dispara el aviso "Hay una versión nueva".
- **Los paquetes de Angular se instalan con la misma versión que `@angular/core`** (hoy 21.2.20), con
  `--legacy-peer-deps` si hace falta. `@angular/platform-server` sin fijar se resolvió a la última (21.2.25), que exige
  `core` 21.2.25: el árbol quedó inválido y `npm ci` (el de Vercel) habría fallado. Y `@angular/ssr` tiene que ser
  `>= 21.2.21` porque `@angular/build` lo pide como peer. Comprueba siempre con `npm ci --dry-run --ignore-scripts`.
- **`npm install` en Windows le quita los campos `libc` a `package-lock.json`**, y eso
  puede cambiar qué binarios nativos baja Linux (Vercel). Al agregar una dependencia, revisa
  `git diff package-lock.json`: tiene que mostrar solo el paquete nuevo.
- **Licencia de fuentes: está dentro del archivo.** La tabla `name` (IDs 7, 13,
  14) trae el copyright y la licencia aunque no haya ningún `.txt` al lado. Así
  se descubrió que Batman era `Shareware` y ROLNER `All Rights Reserved`. Ver
  `docs/CONVENTIONS.md`.
- **Los guards no pueden leer la sesión de forma sincrónica.** Con Supabase la
  restauración es asíncrona: en la primera carga `isLoggedIn()` es `false`
  aunque haya sesión. Un F5 sobre `/publicar` rebotaba a `/login` mientras el
  navbar ya mostraba al usuario. Los guards esperan `auth.whenReady()`. Con
  mocks no se ve, porque ahí la sesión se lee en el constructor.
- **`select('*')` sobre `profiles` falla.** La migración 0006 le quitó `email` y
  `phone` a las claves anon y authenticated (cualquiera podía descargar los
  correos de todos). Pide las columnas públicas, y para un `update` no devuelvas
  la fila completa. Ver `docs/BACKEND.md`.
- **RLS no filtra por columna.** Que la política diga "solo tu propia fila" no
  impide que esa fila traiga `is_admin = true`: así se pudo escalar a admin y
  cambiar el precio del catálogo. Para proteger columnas hacen falta permisos de
  columna o un trigger (migración 0005).
- **Las pruebas no ven a Supabase.** `provideHttpClientTesting` no lo intercepta
  (usa fetch), así que en cuanto `environment.ts` tuvo credenciales reales seis
  pruebas empezaron a pegarle a la base en vivo. `src/test-providers.ts` inyecta
  `TestSupabaseService` para forzar el modo mock; no lo quites.
- **`LOCALE_ID` es `es-DO`.** Los pipes `date` y `number` ya formatean en español
  dominicano. No pongas `toLocaleString('en-US')` a mano.
- **Precios siempre `RD$`** con `| number:'1.0-0'`. Nunca `$` solo.
- **`AbstractControl.setValue(value, options)` tipa `options` como `Object`**, así
  que un typo como `emiEvent` compila sin error. Revisa esos nombres a mano.
- **Para ver cómo queda en un teléfono, emula el dispositivo; no cambies el tamaño de la ventana.** Un navegador de escritorio (y un headless con `--window-size`) no baja de ~500px, y
  la página parece "cortada" sin estarlo. `node scripts/mobile-shot.mjs <url> 390 900 salida.png` emula un móvil por CDP (necesita Edge) y imprime `sw`/`cw`: si `sw` > `cw`, la página
  desborda a lo ancho. Así se vio que `/auto-hub` medía 706px en un teléfono de 390 por una foto de 500px fijos.
  `scripts/mobile-audit.mjs <base> <ruta>…` hace lo mismo con varias rutas a 320, 390 y 768px y nombra los elementos culpables (con `MSYS_NO_PATHCONV=1` en Git Bash). Corrió el 25/10/2026
  sobre las páginas públicas. `scripts/mobile-audit-session.mjs` entra con un usuario simulado (necesita un build con `useMockData: true`, ver su cabecera) y sirve para `/perfil`, `/publicar` y
  todo `/admin`: sin desbordes a 320, 390 y 768px con los datos simulados. **No cubre** `/pedido/:id` (necesita un pedido) ni datos reales largos (nombres, direcciones).
- **Grids fijos.** `repeat(4, 1fr)` sin media query deja tarjetas de 70px en un
  teléfono. Usa `repeat(auto-fit, minmax(Xpx, 1fr))`.
- **Especificaciones generadas por el CLI.** Los providers globales de prueba
  viven en `src/test-providers.ts`; no repitas `provideRouter`/`provideHttpClient`
  en cada spec. Si un componente tiene un `@Input` requerido, el spec debe usar
  `fixture.componentRef.setInput(...)`.
- **Una `interface` no satisface `Record<string, unknown>`** (no tiene índice
  implícito). Por eso los tipos de fila en `database.types.ts` son `type` y no
  `interface`: con `interface`, supabase-js resuelve todos los Insert a `never`.
- **La clave `service_role` de Supabase no va en el frontend**, nunca. Se salta
  todas las políticas RLS. Solo la `anon`.
- **Supabase no pasa por `HttpClient`** (usa fetch por dentro), así que los
  interceptores de Angular no lo ven. Sus errores se traducen en
  `core/supabase/supabase-error.ts`.
- **`revoke all ... from public` no le quita el permiso a `anon`.** Es el idiom
  que usan 0009, 0011 y 0012 para cerrar sus funciones `security definer`, y no
  cierra nada: en Supabase las funciones nuevas del esquema `public` nacen con un
  grant **directo** a `anon` y `authenticated` por los default privileges de la
  plataforma, y revocarle al pseudo-rol PUBLIC no toca esos grants. Se leyó
  `proacl` en la base en vivo: `anon` podía invocar `set_user_role()`. No era
  explotable porque las funciones comprueban el rol dentro, pero el idiom
  completo son **tres** líneas (`revoke all from public`, `revoke execute from
  anon`, `grant execute to authenticated`). Migración 0015.
- **Un trigger de congelado copiado de 0011 se bloquea a sí mismo.** Esas
  migraciones comparan `auth.role() <> 'service_role'`, y en una sesión SQL
  directa (una migración, el editor del dashboard, la Management API) no hay JWT:
  `auth.role()` es `null`, la condición se cumple y el trigger lanza. Si la
  migración inserta su propia fila semilla, **no se puede volver a ejecutar**,
  porque un `BEFORE INSERT` se dispara antes de que el `on conflict do nothing`
  resuelva el conflicto. Bloquea `anon` y `authenticated` por nombre, no "todo lo
  que no sea service_role".
- **Los grants por columna de 0006 restringen el SELECT, no el UPDATE.** El
  `revoke select` + `grant select (columnas)` sí funciona: `email` y `phone` no
  se pueden leer con las claves del navegador. Pero el UPDATE nunca se revocó, y
  los default privileges dan UPDATE sobre **todas** las columnas, `role`
  incluida. Lo que impide la escalada son las otras dos capas: la política de
  update (con `using` **y** `with check` en `auth.uid() = id`, que además impide
  cambiarse el propio id) y el trigger de congelado. O sea que el trigger no es
  el cinturón de seguridad: es el freno. Está todo comprobado en
  `scripts/verify-migrations.sh`.
- **Dos claves foráneas a la misma tabla rompen el embed de PostgREST.** La
  migración 0012 agregó `hub_market_items.reviewed_by → profiles`, y como
  `seller_id` ya apuntaba ahí, `select('*, profiles(display_name)')` pasó a
  responder `PGRST201` y **Hub Market se quedó vacío en producción**. Se nombra
  la clave: `profiles!hub_market_items_seller_id_fkey(display_name)`. No lo ve
  ningún modo de desarrollo —con mocks no hay PostgREST, y corriendo el SQL a
  mano tampoco, porque la ambigüedad la resuelve PostgREST y no Postgres— así
  que si agregas una columna que referencie una tabla ya referenciada, revisa
  todos los `select` con embed de esa tabla.
  **Una tabla puente cuenta como otra vía:** `social_post_likes` (0045, posts↔profiles) volvió ambiguo el embed `profiles(...)` de
  `social_posts` y el feed de producción quedó "Cargando…" hasta nombrar la clave (`profiles!social_posts_author_id_fkey`).
  Tras cada migración con tablas nuevas, abre el sitio real, no solo `verify-migrations.sh`.
- **El texto de un `select` de supabase-js tiene que ser una sola cadena
  literal.** El tipo de la fila sale de leer ese texto; si lo armas con `'a, ' +
  'b'` (para que no quede una línea de 300 caracteres) TypeScript lo ensancha a
  `string` y cada fila pasa a ser `GenericStringError`, con un error por cada
  propiedad que uses. Una constante con la cadena entera en una línea, y un
  comentario que lo explique.
- **Una columna generada o un índice exigen funciones `IMMUTABLE`, y
  `unaccent()` es `STABLE`.** Para buscar sin acentos en un índice hay que
  envolverla (`xah_unaccent()`, migración 0017). Y la extensión va en el esquema
  `extensions`, no en `public`, donde PostgREST la expondría como rpc.
- **El seed no actualiza lo que ya existe** (`on conflict (id) do nothing`):
  regenerarlo cambia lo que recibe una base nueva, no una que ya tiene filas. Para
  la real, los datos nuevos se cargan por el panel o con un `update` explícito. Y
  una migración que agrega columnas `not null` a una tabla con datos se prueba
  **con datos**: `verify-migrations.sh` tiene una segunda base para eso, porque el
  recorrido "desde cero + seed" migra con la tabla vacía y nunca ejercita el
  backfill.

- **Reglas de la IA (ver `docs/IA.md`).** (1) Las claves de Anthropic y Google viven **solo** como secretos de Edge Functions: ni en
  `environment*.ts`, ni en el bundle (`dist/` no debe traer `sk-ant`, `AIza` ni los nombres de los secretos). (2) **La IA nunca toca
  dinero ni estados de pedido**: ni confirma pagos, ni cambia estados, stock o precios, ni aprueba o rechaza publicaciones de Hub Market,
  ni publica productos sin revisión, ni manda un WhatsApp; propone y una persona aprueba. (3) **Todo contenido de usuario va como dato**
  (`wrapData()` → `<datos>…</datos>`, con teléfonos, correos y cédulas fuera) y no hay *tool use*: la IA solo devuelve JSON validado y los
  cambios pasan por funciones SQL con chequeo de rol. (4) **Cada función nueva trae su interruptor** (`ai_feature_<nombre>`, migración 0050)
  y registra su costo en `ai_usage`; el front pasa por `AiService` y nunca se bloquea si la IA responde `ia_no_disponible`. Las edges
  comprueban el rol llamando a la base **con el JWT del usuario**, no con la service_role. Las edges de `supabase/functions` no se
  compilan con la app: se prueban con `scripts/verify-ai-*.mjs`.
- **Lo que oculta la IA vive en tres columnas `hidden_by_ai` (0053) y se filtra por RLS.** `social_posts`, `social_post_comments` y `reviews` solo se leen si `not hidden_by_ai` o si
  eres el autor o moderador. Ocultar y restaurar pasan solo por `ai_save_moderation()` (service_role) y `restore_hidden_content()`: nadie escribe la columna desde el navegador (`social_posts` ya solo
  deja actualizar un puñado de columnas, 0045: **si agregas una columna editable, no sumes `hidden_by_ai`**). `review_stats()` y `reviews_sync_product()` ignoran las reseñas ocultas; si reescribes
  alguna, conserva `and not hidden_by_ai`. La regla de cuándo se oculta (riesgo alto, confianza ≥ 0,9, categoría grave, `ai_auto_hide`) está en SQL y no en la edge.
- **Google Maps es solo del servidor, y las coordenadas de un pedido no viajan en `create_order()` (0059).** Las tres edges (`maps-autocomplete`, `maps-geocode`, `ai-normalize-address`) usan `GOOGLE_MAPS_API_KEY`
  (la de **servidor**; la de navegador de SGC está restringida por referrer y no sirve) y no hay ninguna clave de Google en el front ni cambios en la CSP: **no agregues el script de Google Maps JS ni una clave en `environment*.ts`**. Gastan contra
  `maps_monthly_cap_usd` (`gate(env, 'address', 'maps')`), no contra el tope de la IA. Las coordenadas se anotan **después** con `set_order_geo()`: cambiar la firma de `create_order()` para llevarlas obliga a retirar la anterior (`PGRST203`).
  La IA que entiende direcciones informales nunca da una confianza mayor que "media" y la provincia tiene que ser una de las 32 (`PROVINCES` en `_shared/maps.ts`). "Abrir en Google Maps" y "Cómo llegar" son enlaces `google.com/maps/…?api=1`, sin API.
- **`search_products()` y `suggest_products()` se parchan leyendo su definición viva (0051).** Para agregar el número de parte no se copiaron
  sus cuerpos: la migración reemplaza un texto exacto en `pg_get_functiondef()` y falla si ya no está. Si alguien reescribe una de las dos
  con `create or replace` desde una copia vieja, **se pierde** la búsqueda por número de parte (la comprobación de `verify-migrations.sh`
  lo atrapa). El `search_vector` es una columna generada que ahora lee `part_number` y `cross_refs`: cambiar su expresión obliga a borrarla
  y volver a crearla (con su índice).
- **Las cotizaciones y facturas (0063) las numera y suma Postgres, y la regla está en dos sitios.** `business_documents_prepare()` asigna el consecutivo (`document_counters`, nunca retrocede) y recalcula `subtotal`/`itbis`/`total` desde `items`; `document-totals.ts` es su espejo para mostrar en el navegador: si cambias uno, cambia el otro y las pruebas de `verify-migrations.sh`. Solo admin (RLS); solo un borrador se borra, lo emitido se anula. Imprimir pasa por `window.print()` con la clase `xah-print-doc` en el `<body>` (CSS en `styles.scss`): sin esa clase imprimir otras páginas no cambia. Los precios de las plantillas nunca se inventan. **La migración va antes que el frontend.**
- **Finanzas (`/admin/finanzas`, 0070) es una vista de caja y solo los gastos se guardan.** Lo cobrado es la suma de los **abonos con fecha dentro del período** (no la fecha de la factura), lo gastado sale de `business_expenses` por la fecha del gasto, y la utilidad es la diferencia: `finance-summary.ts` lo calcula al abrir, nada de eso va a una columna. Una factura anulada, un borrador y una cotización no cuentan. "Por cobrar" y los tramos de atraso son de **hoy**, no del período. "Marcar pagada" llama a `BusinessDocumentService.addPayment()`: registra un abono por todo el saldo y el estado sigue al saldo (`statusForBalance`); no se escribe `paid` ni se cambia solo el estado. `business_expenses` solo la lee y escribe un admin (RLS). **La migración va antes que el frontend**, o la pantalla sale con error de carga.
- **Los gastos fijos (0071) no se generan solos: los pide una persona, y la base impide el duplicado.** `recurring_expenses` guarda la plantilla (día 1 a 28, para que exista todos los meses) y `business_expenses.recurring_id` ata cada gasto a la suya; un índice único `(recurring_id, año y mes)` garantiza un gasto por plantilla por mes aunque dos pestañas pulsen "Generar". No hay cron a propósito: nadie debe encontrar un gasto que no vio. `pendingRecurring()` solo ofrece plantillas activas cuyo día ya llegó. Borrar la plantilla deja los gastos que ya salieron (`on delete set null`); editar un gasto generado no cambia su vínculo. **La migración va antes que el frontend**: el `select` de gastos pide `recurring_id`.
- **Las metas de Finanzas (0072) son del mes en curso y "sin fila = sin meta".** `finance_targets (key, amount)` guarda la meta de cobros (`income`) y el presupuesto mensual de cada categoría de gasto; el monto es mayor que cero, así que **quitar una meta es borrar su fila** (`FinanceTargetService.saveAll()` deja exactamente lo que llega: lo que falta se borra). El panel de metas ignora el período que mire la pantalla y siempre usa `periodRange('mes')`. Pasarse de la meta de cobros es bueno; pasarse de un presupuesto, no (`budgetState`: bien < 80 %, cerca desde 80 %, pasado al superar el tope). **La migración va antes que el frontend.**
- **Finanzas también avisa de lo que está por cobrar y por facturar, sin tablas nuevas.** La tendencia (`monthlyTrend()`) usa las mismas reglas de caja que el resumen, mes por mes, y la gráfica son barras de CSS (sin librería; cada mes lleva un `aria-label` con sus cifras). "Por facturar" (`quotesToInvoice()`) son las cotizaciones aceptadas sin una factura **no anulada** que salga de ellas (`sourceId`): si la factura se anula, la cotización vuelve a la lista. El recordatorio de WhatsApp de "Por cobrar" reutiliza `overdueReminderLink()` y solo existe para facturas **vencidas** con teléfono.
- **Compras y proveedores (`/admin/compras`, 0073): pagar pasa SOLO por `pay_purchase()`.** `purchases.total` lo calcula `purchases_prepare()` (el navegador no lo manda: el grant de columnas lo excluye) y `purchase-rules.ts` es su espejo; `expense_id` tampoco se escribe desde el navegador. `pay_purchase()` crea el gasto en `business_expenses` y lo ata a la compra en una transacción (un indicador `xah.paying` deja pasar ese único cambio por el trigger), así Finanzas cuenta el gasto una vez. Una compra pagada no cambia de líneas ni de proveedor, no se cancela y no se borra: se borra primero su gasto en Finanzas y la compra vuelve a "por pagar" (`on delete set null`). Un proveedor con compras no se borra (`restrict`), se apaga. Pagar no toca el stock (recibir sí, ver el siguiente punto). **La migración va antes que el frontend.**
- **Recibir una compra suma al stock, y es el CUARTO sitio que lo mueve (0074).** Una línea de compra puede llevar `partId` (y `variantId` si el producto tiene opciones); `receive_purchase()` (solo admin, security definer) bloquea la compra, suma cada línea enlazada y la pasa a `recibida` con `stock_received_at`, todo o nada y una sola vez. Con opciones suma a la **opción** y `product_variants_sync` rehace `hub_parts.stock`: un producto con opciones no acepta una línea sin opción. Toma los candados en orden de producto y opción, como `create_order()`. Una compra con productos enlazados no pasa a `recibida` por un update normal (el trigger lo rechaza): solo por `receive_purchase()`; una recibida con stock ya no cambia de líneas, no vuelve atrás, no se cancela ni se borra (si se recibió por error, se corrige el stock a mano en el producto). `stock_received_at` no se escribe desde el navegador. En modo simulado recibir solo marca la compra: el catálogo simulado no se toca. Si cambias cómo se mueve el stock, ahora son cuatro sitios: `create_order()`, `set_order_status()`, el modo simulado de `OrderService` y `receive_purchase()`. **La migración va antes que el frontend.**
- **Ventas (`/admin/ventas`) es la tienda en línea, no Finanzas, y no guarda nada.** Una venta es un pedido con el pago ya confirmado (`paid`, `preparing`, `shipped`, `ready_for_pickup`, `delivered`); `pending`, `awaiting_payment` y `cancelled` no cuentan y lo que espera pago se muestra aparte (de hoy, sin importar el período). La fecha de la venta es `paymentConfirmedAt` o, si no consta, la del pedido (`sales-report.ts`). Reutiliza `periodRange`/`previousRange` de Finanzas. El margen es una **estimación**: ingreso menos unidades por el último costo de compra de esa pieza (`lastCosts()`), solo de las unidades con costo conocido, y la pantalla dice qué porcentaje cubre. Finanzas **sí** suma las ventas de la tienda a lo cobrado, pero como un ingreso aparte y apagable: `storeSales()` (`store-income.ts`) toma los pedidos con el pago confirmado (`isSale`) por su `total` el día de la venta, y `summarize()`/`monthlyTrend()`/`movements()` las reciben como un parámetro opcional (`store`); `workshopCollected` y `storeCollected` dicen de dónde vino cada parte y `collected` es la suma. Sin ese parámetro todo queda como antes. La pantalla lo recuerda en `localStorage` (`x-autohub.financeIncludeStore`, por defecto sí), carga los pedidos como un extra (`catchError`) y muestra el interruptor solo si hay ventas. `collectedByMethod` sigue siendo solo del taller (la tienda tiene sus propios medios de pago): la tienda sale como una fila aparte. **El costo de lo vendido** es otro extra apagable (por defecto apagado, `x-autohub.financeUseGoodsCost`): `goodsCost()` (`cost-of-goods.ts`) estima el costo de cada venta de la tienda con el último costo de compra de la pieza (lo sin costo conocido baja la cobertura y no se inventa) y marca qué gastos son compras de inventario (las que tienen piezas enlazadas y están pagadas); con la opción encendida esas compras **dejan de contar como gasto** y en su lugar se resta el costo de lo vendido el día de la venta, para no contar la mercancía dos veces. No incluye lo que el taller gasta en sus trabajos.
- **El flujo cotización → factura → cobro tiene sus reglas en la base (0075), y el navegador las espeja.** Una cotización tiene a lo sumo UNA factura no anulada (índice único parcial sobre `source_id`; anulada la factura, se puede volver a facturar). `business_documents_status_guard()` corre después de `business_documents_prepare`: un borrador no tiene abonos, una factura `pagada` tiene que estar cobrada por completo y una `emitida` ya saldada pasa sola a `pagada`. Espejo: `invoiceStatusProblem()` y `settleStatus()` (`document-payments.ts`), que usan `BusinessDocumentService.save()` y `setStatus()` y el desplegable del editor; si cambias una regla, cambia la otra y las pruebas de `verify-migrations.sh`. "Facturada" en una cotización no dice nada del cobro: es el enlace a su factura (derivado, nunca guardado). No se factura una cotización rechazada o anulada. **La migración va antes que el frontend.**
- **Cobrar una factura se hace en tres sitios, y los tres usan `addPayment()`.** Documentos (`/admin/documentos`, filtro "Por cobrar" o `?vista=porCobrar`, botón "Marcar pagada" en cada tarjeta), Finanzas (sección "Por cobrar", arriba) y dentro de la factura ("Registrar abono"). El botón rápido registra un abono tras una segunda pulsación, por el **monto que se escriba** (por defecto todo el saldo; uno menor registra un abono parcial y la factura sigue Emitida, uno mayor o en cero se rechaza: `paymentAmountProblem()`), con la **fecha de pago que se elija** (hoy por defecto; una pasada vale, una futura se rechaza: `paymentDateProblem()`), porque el cobro cuenta en Finanzas el día del abono y no el día en que se pulsa el botón; solo cobra una factura **emitida** (un borrador se emite antes, una cotización se pasa a factura antes: una cotización no se paga). "Pagada" no se escribe a mano: sale del saldo. Elegir "Pagada" en el desplegable de una factura registra el abono por el saldo (no solo cambia la etiqueta), y una factura que ya quedó "Pagada" sin abonos (con saldo) cuenta como por cobrar (`isOpenInvoice`) y se cobra con `addPayment()`; si no, no saldría en Por cobrar ni en Cobrado de Finanzas. Una cotización facturada muestra en qué va su factura (`invoiceStateText()`) y se cobra desde su propia tarjeta (`payTarget()` es la factura que salió de ella); si esa factura sigue en borrador, la tarjeta ofrece "Emitir" (`emit()`), que es lo que la deja cobrable. La constancia del cobro es la hoja de la factura: lista los abonos (fecha, método, nota) y lleva el sello Pagada; además cada abono tiene su **recibo** (`app-payment-receipt`, botón del recibo en la lista de cobros de la factura guardada): sale de `receiptOf()` (el saldo después de ese abono, con los abonos del más viejo al más nuevo) y su número es el de la factura y el lugar del abono (`FAC-0003-2`), no un consecutivo fiscal. Se manda por WhatsApp con `receiptWhatsAppLink()` (`document-whatsapp.ts`; el PDF lo adjunta quien envía, y sin teléfono del cliente no hay enlace). Se imprime con `printReceipt()`, que además de `xah-print-doc` pone `xah-print-receipt` en el `<body>` para que no salga la hoja de la factura (y imprimir la factura no saca el recibo abierto). Ventas (`/admin/ventas`) lista los pedidos sin pagar con un recordatorio de WhatsApp (`unpaidReminderLink()`), que lleva el enlace a `/pedido/:id` para subir el comprobante, y solo existe si el pedido trae teléfono.
- **Una cotización puede salir de una cita del taller (`/admin/documentos?cita=<id>`, botón "Hacer cotización" en Citas confirmadas, en curso o hechas).** `quoteFromAppointment()` (`appointment-quote.ts`) arma el borrador: cliente, teléfono y vehículo de la cita, la plantilla según la categoría del servicio y UNA línea con el servicio. El precio **no se inventa**: con "desde RD$ X" usa ese piso (y el aviso lo dice), y un servicio "a cotizar" queda "a determinar". Si el teléfono es de UN cliente guardado se enlaza a él (`customerByPhone()`; con dos coincidencias no adivina). No guarda nada hasta que se pulsa Guardar y no deja marca de qué cita la originó (no hay migración), así que abrirla dos veces da dos borradores.
- **"Por reponer" (pestaña de `/admin/compras`) es una foto de hoy y no guarda nada.** `restockList()` (`restock.ts`) toma las piezas de inventario propio, activas y que no son de prueba (cada opción activa de las que tienen opciones) cuyo stock más lo **ya pedido** (compras `pedida`) no pasa del mínimo; una recibida ya está en el stock y una cancelada no cuenta. El mínimo general (3 por defecto) vive en `localStorage`; cada pieza (u opción) puede tener el suyo en `stock_minimums` (0076, solo admin, una fila por pieza u opción, sin fila = el general; `restockList()` recibe esos mínimos propios y `StockMinimumService.set(..., null)` borra la fila). "Pedir" arma o completa una compra con la línea enlazada al producto y el último costo conocido; no crea nada hasta que se guarda. El mínimo por pieza es una tabla APARTE de `hub_parts` a propósito: tocar `hub_parts` marca el sitio para republicar (`mark_site_dirty()`) y un mínimo interno no debe lanzar un despliegue de la tienda (`verify-migrations.sh` lo comprueba). Borrar la pieza o la opción borra su mínimo (`on delete cascade`). **La migración va antes que el frontend.**
- **"Valor del stock" (pestaña de `/admin/compras`) es la foto de hoy y no guarda nada.** `stockValue()` (`stock-value.ts`) multiplica las existencias de inventario propio (con opciones, las de las opciones activas; sin pruebas ni agotados) por el último costo de compra conocido (`lastCosts()`, sin canceladas) y por el precio de venta actual. Una pieza que nunca se compró no tiene costo y **no se inventa**: sale aparte ("Sin costo") y no entra en lo invertido.
- **"Mercancía sin movimiento" (sección de `/admin/ventas`) es la foto de hoy y no guarda nada.** `slowStock()` (`slow-stock.ts`) toma las filas de `stockValue()` y deja las que no tienen una venta (pedido con pago confirmado, `isSale`) en los últimos 90 días, o ninguna; ordena por dinero parado (a costo si se conoce, si no a precio de venta). No sabe desde cuándo se tiene una pieza: una nueva sin ventas también sale. Ventas carga el catálogo como un extra (`catchError`): sin él la sección simplemente no aparece.
- **"Dinero pendiente" (franja de `/admin` y sección de Finanzas) es la foto de hoy y no guarda nada.** `moneySnapshot()` (`money-snapshot.ts`) junta por cobrar, vencido, por facturar y por pagar a proveedores reutilizando `openInvoices`, `quotesToInvoice` y `payableTotal`: no dupliques esas reglas. Las compras son un extra: si no cargan (`catchError`), la franja y Finanzas siguen sin esa parte. Los enlaces de la franja usan `?vista=vencidas|porFacturar` de `/admin/documentos`, que ignora cualquier otro valor.
- **La búsqueda entiende sinónimos, categoría, alias y errores de tecleo (0067), y `search_products()`/`suggest_products()` se reescribieron enteras.** La 0067 las vuelve a crear con las mismas firmas y columnas (la base es la 0023 más el número de parte de la 0051): **si las tocas de nuevo, parte de la definición viva, no de una migración vieja**, o pierdes `has_variants`/`variant_label` o el número de parte. `search_synonym_groups` (públicos de lectura, escribe un admin desde `/admin/busqueda`; un trigger normaliza minúsculas/sin tildes y exige 2 a 14 términos) se expande en `xah_query_words()`: la palabra escrita va **con prefijo** y los sinónimos **exactos** (si no, "ac" encontraría "acero"); desde 4 letras una palabra que es comienzo de un término entra al grupo ("bump" → bumper). Un error de tecleo solo se perdona con 5 letras o más (`word_similarity` ≥ 0,6 contra el nombre, `similarity` ≥ 0,35 contra la marca): con menos, "fren" encontraba "front mount". El nombre pesa más que la categoría al ordenar. **`search-synonyms.ts` y `product-search.ts` son el espejo del modo simulado**: si cambias la siembra o la regla en SQL, cámbialas ahí y en las pruebas de `verify-migrations.sh`. La siembra de la migración solo agrega grupos cuyo primer término no esté ya en alguno (repetirla no duplica ni pisa lo que el admin editó). **La migración va antes que el frontend.**
- **`part_number` y `cross_refs` solo llegan a la ficha y al formulario**, no a las listas (`search_products()` devuelve columnas explícitas);
  por eso son opcionales en `HubPartRow` y en `ProductModel`. Las normalizadas (`*_norm`) las escribe un trigger: no las mandes desde un formulario.

- **"Cuentas para pagar" (`/cuentas`) sale de `site_settings.bank_accounts`, sin las de ejemplo, y su PDF se arma en el navegador.** `buildBankAccountsPdf()` usa `simple-pdf.ts`, un escritor de PDF mínimo sin dependencias (Helvetica/Courier en Latin-1: tildes y ñ sí, emojis y comillas tipográficas se reemplazan; la prueba comprueba que la tabla `xref` apunte a cada objeto). La misma función da el PDF en `/cuentas`, en `/pedido/:id` y en Ajustes; la ruta lleva `noindex`. Si una página nueva necesita un PDF corto, se extiende `simple-pdf.ts` antes de sumar una librería.
- **El movimiento del sitio vive en `src/styles/_motion.scss`, y todo se apaga con `prefers-reduced-motion`.** Las animaciones de entrada usan `backwards` y no `both`, para no pisar los `transform` de hover de las tarjetas; el efecto de pulsación de los botones usa la propiedad `scale` (no `transform`) porque algunos botones se centran con `translate`. La aparición de tarjetas al hacer scroll usa `animation-timeline: view()` y **nunca dentro de un carrusel horizontal** (ahí la línea de tiempo no avanza y las tarjetas se quedan en opacidad 0). `body:has(.cart-modal, .vpm, …)` bloquea el scroll de fondo con una ventana abierta: una ventana nueva tiene que sumar su clase a esa lista, y solo puede existir en el DOM mientras está abierta (un `@if`), o la página se queda sin scroll.
- **El registro de cambios en el dinero (0077) lo escriben solo los triggers, y es de solo lectura.** `finance_audit` anota quién creó, cambió de estado, cambió el total, registró o quitó un abono, o borró una cotización, factura o gasto (`business_documents_audit`, `business_expenses_audit`, security definer). Un total solo se anota si el documento ya no es borrador, y los abonos solo en facturas (editar un abono sale como quitado + registrado). No tiene FK a propósito: la historia sobrevive al borrado. Nadie (ni un admin) inserta, edita ni borra desde el navegador; solo un admin lee. El texto de cada cambio ya viene escrito por la base: el navegador no lo arma. En modo simulado está vacío. `app-audit-list` lo pinta en Finanzas y en el editor de Documentos. **La migración va antes que el frontend.**
- **Las estadísticas del sitio (`/admin/estadisticas`, 0078) salen de `page_views`, sin cookies ni IP, y la tabla no la toca el navegador.** `AnalyticsService` (arranca en `App`) manda cada página vista del público con `track_page_view()` (anon puede llamarla; descarta rutas sin `/`, `/admin…` y visitantes inválidos, y tiene tope de 120 por visitante por hora): ruta sin parámetros ni ancla, el host de donde llegó, un uuid al azar guardado en `localStorage` (`x-autohub.visitor`) y el aparato por el ancho. **No cuenta** al admin ni al moderador (espera `auth.whenReady()`), ni Do Not Track, ni robots, ni el prerenderizado, ni el modo simulado. `site_stats()` y `content_views()` (solo admin, `42501` si no) devuelven todo ya sumado; las visitas por ficha (hoy, mes, total) se calculan de las mismas filas por prefijo de ruta, sin contador aparte. Los días son de `America/Santo_Domingo`. La conversión es una aproximación (pedidos pagados del período ÷ visitantes). No hay purga automática: si la tabla crece, hay que agregar un cron de limpieza. Una ruta de ficha nueva que se quiera contar por tipo se suma a `CONTENT_PREFIXES`. **La migración va antes que el frontend.**


---

## Documentos

| Archivo                  | Para qué                                                        |
| ------------------------ | --------------------------------------------------------------- |
| `docs/PIVOT-2026-10.md`  | **El plan vigente del producto**: decisiones, modelo de datos, fases y prompts |
| `docs/VISION.md`         | Qué es el producto, para quién, y el tono de la marca            |
| `docs/ARCHITECTURE.md`   | Estructura de carpetas, flujo de datos, dónde va cada archivo    |
| `docs/CONVENTIONS.md`    | Convenciones de TS, plantillas, SCSS, nombres, imágenes          |
| `docs/BACKEND.md`        | Supabase: puesta en marcha, esquema, RLS, tareas frecuentes      |
| `docs/ROADMAP.md`        | Trabajo pendiente, priorizado, con el por qué de cada punto      |
| `docs/IA.md`             | La IA: arquitectura, claves y secretos, topes, cómo apagarla, estado por bloque |
| `docs/AUDIT-2026-08-11.md` | Auditoría completa: qué se encontró, qué se arregló, qué queda |
| `brand/README.md`        | Assets originales de marca y cómo regenerar los favicons         |
