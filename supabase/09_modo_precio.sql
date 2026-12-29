-- Forma de mostrar el precio: fijo (RD$ 1,500), desde (Desde RD$ 1,500) o consultar (Precio por WhatsApp)
alter table public.productos add column if not exists modo_precio text not null default 'fijo';
alter table public.productos drop constraint if exists productos_modo_precio_check;
alter table public.productos add constraint productos_modo_precio_check check (modo_precio in ('fijo','desde','consultar'));
