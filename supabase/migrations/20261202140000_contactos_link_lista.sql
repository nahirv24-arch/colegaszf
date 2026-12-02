-- =====================================================================
-- Contactos con desarrollos: link de la lista de precios actualizada (02/12/2026, pedido de Nahir).
-- De algunos desarrollos ya hay un link con la lista al día: no hace falta pedírsela a nadie.
--
-- SOLO AGREGA: la columna "link" y permite que un contacto no tenga persona de ZF si tiene link.
-- No borra ni cambia datos (todos los contactos que ya existen tienen persona).
-- =====================================================================

alter table public.contactos_desarrollo add column if not exists link text not null default '';

do $$ begin
  alter table public.contactos_desarrollo add constraint contactos_desarrollo_link_valido
    check (length(link) <= 1000 and (link = '' or link ~* '^https?://'));
exception when duplicate_object then null; end $$;

alter table public.contactos_desarrollo alter column colega_id drop not null;

do $$ begin
  alter table public.contactos_desarrollo add constraint contactos_desarrollo_quien
    check (colega_id is not null or length(btrim(link)) > 0);
exception when duplicate_object then null; end $$;

comment on column public.contactos_desarrollo.link is 'Link a la lista de precios actualizada (si lo hay).';
