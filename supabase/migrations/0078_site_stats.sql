-- 0078: estadísticas de visitas del sitio, sin cookies ni IP.
-- Cada página vista del público anota ruta (sin parámetros), de qué sitio llegó, un número al azar por navegador y el tipo de aparato.
-- La tabla no la lee ni la escribe nadie desde el navegador: solo se entra por track_page_view() (cualquiera, con validación y tope)
-- y se lee por site_stats() (solo admin), que devuelve todo ya sumado.

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null default ((now() at time zone 'America/Santo_Domingo')::date),
  path text not null check (path like '/%' and char_length(path) <= 200),
  referrer text not null default '' check (char_length(referrer) <= 100),
  visitor text not null check (char_length(visitor) between 8 and 64),
  device text not null default 'desconocido' check (device in ('movil', 'tablet', 'escritorio', 'desconocido'))
);

create index if not exists page_views_day_idx on public.page_views (day);
create index if not exists page_views_visitor_idx on public.page_views (visitor, at desc);

alter table public.page_views enable row level security;
revoke all on public.page_views from public, anon, authenticated;

create or replace function public.track_page_view(p_path text, p_referrer text, p_visitor text, p_device text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_path text := split_part(split_part(coalesce(p_path, ''), '#', 1), '?', 1);
begin
  -- Lo que no tiene sentido se descarta en silencio: es un contador, no debe romper la página de nadie.
  if v_path !~ '^/' or char_length(v_path) > 200 or v_path like '/admin%' then return; end if;
  if p_visitor is null or char_length(p_visitor) not between 8 and 64 then return; end if;
  -- Tope por visitante: un script no puede inflar las cifras ni llenar la tabla.
  if (select count(*) from public.page_views where visitor = p_visitor and at > now() - interval '1 hour') >= 120 then return; end if;

  insert into public.page_views (path, referrer, visitor, device)
  values (
    v_path,
    left(lower(coalesce(p_referrer, '')), 100),
    p_visitor,
    case when p_device in ('movil', 'tablet', 'escritorio') then p_device else 'desconocido' end
  );
end;
$$;

create or replace function public.site_stats(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver las estadísticas.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'Rango de fechas no válido.' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'views', (select count(*) from page_views where day between p_from and p_to),
    'visitors', (select count(distinct visitor) from page_views where day between p_from and p_to),
    'live', (select count(distinct visitor) from page_views where at > now() - interval '5 minutes'),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views, 'visitors', d.visitors) order by d.day)
      from (select day, count(*) as views, count(distinct visitor) as visitors from page_views where day between p_from and p_to group by day) d
    ), '[]'::jsonb),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views, 'visitors', p.visitors) order by p.views desc, p.path)
      from (select path, count(*) as views, count(distinct visitor) as visitors from page_views where day between p_from and p_to
            group by path order by count(*) desc, path limit 15) p
    ), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(jsonb_build_object('host', r.referrer, 'visitors', r.visitors) order by r.visitors desc, r.referrer)
      from (select referrer, count(distinct visitor) as visitors from page_views where day between p_from and p_to
            group by referrer order by count(distinct visitor) desc, referrer limit 10) r
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('device', v.device, 'visitors', v.visitors) order by v.visitors desc, v.device)
      from (select device, count(distinct visitor) as visitors from page_views where day between p_from and p_to group by device) v
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end;
$$;

revoke all on function public.track_page_view(text, text, text, text) from public;
grant execute on function public.track_page_view(text, text, text, text) to anon, authenticated;
revoke all on function public.site_stats(date, date) from public, anon;
grant execute on function public.site_stats(date, date) to authenticated;

-- Visitas por publicación y artículo: hoy, este mes y el total, para las rutas que empiecen por alguno de los prefijos dados
-- (/tienda/p/, /auto-hub-details/, /car-details/, /news/…). Sale de las mismas visitas: no hay un contador aparte que se desfase.
create or replace function public.content_views(p_prefixes text[], p_limit integer default 50)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'America/Santo_Domingo')::date;
  v_month date := date_trunc('month', v_today)::date;
  v_out jsonb;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver las estadísticas.' using errcode = '42501';
  end if;
  if p_prefixes is null or cardinality(p_prefixes) = 0 or cardinality(p_prefixes) > 10 then
    raise exception 'Prefijos no válidos.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'path', c.path, 'today', c.today, 'month', c.month, 'total', c.total, 'visitors', c.visitors
         ) order by c.total desc, c.path), '[]'::jsonb)
    into v_out
    from (
      select pv.path,
             count(*) filter (where pv.day = v_today) as today,
             count(*) filter (where pv.day >= v_month) as month,
             count(*) as total,
             count(distinct pv.visitor) as visitors
        from page_views pv
       where exists (select 1 from unnest(p_prefixes) p where pv.path like replace(replace(p, '%', ''), '_', '') || '%')
       group by pv.path
       order by count(*) desc, pv.path
       limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) c;

  return v_out;
end;
$$;

revoke all on function public.content_views(text[], integer) from public, anon;
grant execute on function public.content_views(text[], integer) to authenticated;
