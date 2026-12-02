-- =====================================================================
-- Contactos de los colegas con desarrollos (02/12/2026, pedido de Nahir).
-- Para anotar qué colega tiene contacto con qué desarrollo (o desarrollista) y pedirle, por ejemplo,
-- la lista de precios nueva.
--
-- SOLO AGREGA: una tabla nueva. No borra ni cambia datos.
-- PRIVADO: solo la administración (es_admin()), igual que "colegas" y el seguimiento comercial.
-- =====================================================================

create table if not exists public.contactos_desarrollo (
  id              uuid primary key default gen_random_uuid(),
  colega_id       uuid not null references public.colegas (id) on delete cascade,
  -- Uno de nuestros desarrollos…
  desarrollo_id   text references public.desarrollos (id) on delete set null,
  -- …u otro que no está en la página (nombre del desarrollo o del desarrollista).
  otro            text not null default '' check (length(otro) <= 120),
  -- Con quién habla el colega allá (nombre, cargo, teléfono…).
  contacto        text not null default '' check (length(contacto) <= 200),
  notas           text not null default '' check (length(notas) <= 1000),
  -- Última vez que le pedimos la lista de precios.
  ultimo_pedido   date,
  creado_en       timestamptz not null default now(),
  modificado_en   timestamptz not null default now(),
  creado_por      uuid references auth.users (id) on delete set null,
  modificado_por  uuid references auth.users (id) on delete set null,
  constraint contactos_desarrollo_que check (desarrollo_id is not null or length(btrim(otro)) > 0)
);
comment on table public.contactos_desarrollo is
  'Qué colega tiene contacto con qué desarrollo (para pedirle listas de precios, etc.). Solo administración.';
create index if not exists contactos_desarrollo_colega_idx on public.contactos_desarrollo (colega_id);
create index if not exists contactos_desarrollo_des_idx on public.contactos_desarrollo (desarrollo_id);

drop trigger if exists contactos_desarrollo_sellar on public.contactos_desarrollo;
create trigger contactos_desarrollo_sellar before insert or update on public.contactos_desarrollo
  for each row execute function public.sellar_cambios();

alter table public.contactos_desarrollo enable row level security;
revoke all on public.contactos_desarrollo from anon, authenticated;
grant select, insert, update, delete on public.contactos_desarrollo to authenticated;
drop policy if exists "contactos: solo admin ve" on public.contactos_desarrollo;
drop policy if exists "contactos: solo admin crea" on public.contactos_desarrollo;
drop policy if exists "contactos: solo admin modifica" on public.contactos_desarrollo;
drop policy if exists "contactos: solo admin borra" on public.contactos_desarrollo;
create policy "contactos: solo admin ve" on public.contactos_desarrollo for select to authenticated using ((select public.es_admin()));
create policy "contactos: solo admin crea" on public.contactos_desarrollo for insert to authenticated with check ((select public.es_admin()));
create policy "contactos: solo admin modifica" on public.contactos_desarrollo for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "contactos: solo admin borra" on public.contactos_desarrollo for delete to authenticated using ((select public.es_admin()));
