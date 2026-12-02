-- =====================================================================
-- Mapa para clientes (02/12/2026, pedido de Nahir).
-- Un link (/mapa) que se puede pasar a un cliente: muestra SOLO el mapa de los desarrollos, sin usuario
-- ni contraseña y sin acceso al resto de la página.
--
-- SOLO AGREGA la función mapa_publico(). No cambia tablas, datos ni contenido_publico().
-- Devuelve únicamente lo que se ve en el mapa de cada desarrollo publicado, visible y con ubicación:
-- nombre, dirección, posesión, foto de portada y coordenadas (de la versión publicada). Nada de
-- unidades, precios, planos, brochure ni otros archivos. También el logo, para el encabezado.
-- =====================================================================

create or replace function public.mapa_publico()
returns json language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'logo', coalesce((select public._ruta_publica(m.bucket, m.ruta) from public.medios m
                      where m.tipo = 'logo' and m.eliminado_en is null order by m.orden limit 1), ''),
    'puntos', coalesce((
      select json_agg(json_build_object(
               'id', d.id,
               'nombre', coalesce(p.contenido ->> 'nombre', ''),
               'direccion', coalesce(p.contenido ->> 'direccion', ''),
               'posesion', coalesce(p.contenido ->> 'posesion', ''),
               'portada', coalesce(p.contenido ->> 'portada', ''),
               'lat', d.lat,
               'lng', d.lng) order by d.posicion, d.id)
      from public.publicaciones p
      join public.desarrollos d on d.id = p.desarrollo_id
      where p.vigente and d.estado = 'publicado' and d.visible and d.eliminado_en is null
        and d.lat is not null and d.lng is not null
        and coalesce(p.contenido ->> 'publicado', 'true') <> 'false'), '[]'::json));
$$;

comment on function public.mapa_publico() is
  'Mapa para clientes (/mapa): nombre, dirección, posesión, portada y ubicación de los desarrollos publicados. Sin iniciar sesión.';

revoke all on function public.mapa_publico() from public;
grant execute on function public.mapa_publico() to anon, authenticated, service_role;
