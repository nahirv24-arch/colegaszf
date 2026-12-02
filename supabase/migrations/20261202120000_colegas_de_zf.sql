-- =====================================================================
-- Cuentas «de ZF» (02/12/2026, pedido de Nahir): gente de la inmobiliaria que entra a la página con
-- usuario de colega pero ve TODOS los precios de la tabla a la vista (sin «Ver precio» de a una unidad).
--
-- SOLO AGREGA: la columna colegas.de_zf (falsa para todos) y el dato "de_zf" en la cuenta que devuelve
-- estado_pagina(). Solo la administración puede cambiarla (las políticas de "colegas" ya son solo admin).
-- No cambia contenido_publico() ni lo que ve un colega común.
-- =====================================================================

alter table public.colegas add column if not exists de_zf boolean not null default false;
comment on column public.colegas.de_zf is
  'Es de ZF Propiedades: en la página ve todos los precios de la tabla a la vista. Solo lo cambia la administración.';

-- Igual a la de 20261126150000, más 'de_zf' dentro de 'cuenta'.
create or replace function public.estado_pagina()
returns json language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'cerrada', public.pagina_cerrada(),
    'admin', public.es_admin(),
    'cuenta', (select json_build_object('nombre', c.nombre_apellido, 'usuario', c.usuario,
                                        'clave_provisoria', c.clave_provisoria, 'activa', c.acceso_activo,
                                        'pendiente', c.pendiente, 'de_zf', c.de_zf)
               from public.colegas c where c.user_id = (select auth.uid()) and auth.uid() is not null limit 1),
    'logo', coalesce((select public._ruta_publica(m.bucket, m.ruta) from public.medios m
                      where m.tipo = 'logo' and m.eliminado_en is null order by m.orden limit 1), ''));
$$;

revoke all on function public.estado_pagina() from public;
grant execute on function public.estado_pagina() to anon, authenticated;
