-- =====================================================================
-- Contactos con desarrollos: orden de las personas (02/12/2026, pedido de Nahir).
-- En cada desarrollo pueden tener contacto varias personas de ZF; se anotan en orden (a quién pedirle primero).
--
-- SOLO AGREGA la columna "orden" (0 = primero). Los contactos que ya existen quedan con 0.
-- =====================================================================

alter table public.contactos_desarrollo add column if not exists orden smallint not null default 0;

comment on column public.contactos_desarrollo.orden is 'Orden dentro del desarrollo (0 = a quién pedirle primero).';
