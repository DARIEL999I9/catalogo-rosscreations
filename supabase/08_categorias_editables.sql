-- Categorías principales editables desde el panel (Flores, Detalles, Accesorios y las que se creen).
-- Ya aplicado al proyecto. Se puede ejecutar de nuevo sin romper nada.
create table if not exists public.categorias_tienda (
  id      bigint generated always as identity primary key,
  nombre  text    not null unique,
  slug    text    not null unique,                -- para la dirección: categoria.html?c=flores
  prefijo text    not null unique check (prefijo ~ '^[A-Z]{2,3}$'),   -- para los códigos: FL-001
  texto   text    not null default '',
  emoji   text    not null default '🛍️',
  visible boolean not null default true,
  orden   int     not null default 0,
  creado  timestamptz not null default now()
);

alter table public.categorias_tienda enable row level security;
grant select on public.categorias_tienda to anon, authenticated;
grant insert, update, delete on public.categorias_tienda to authenticated;

drop policy if exists "publico ve categorias de la tienda" on public.categorias_tienda;
create policy "publico ve categorias de la tienda" on public.categorias_tienda
  for select to anon, authenticated using (visible or (select privado.es_admin()));

drop policy if exists "admin edita categorias de la tienda" on public.categorias_tienda;
create policy "admin edita categorias de la tienda" on public.categorias_tienda
  for all to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

insert into public.categorias_tienda (nombre, slug, prefijo, texto, emoji, orden) values
  ('Flores',     'flores',     'FL', 'Arreglos, ramos y cajas',           '🌹', 10),
  ('Detalles',   'detalles',   'DE', 'Bandejas y regalos personalizados', '🎁', 20),
  ('Accesorios', 'accesorios', 'AC', 'Cadenas, pulseras y más',           '💎', 30)
on conflict (nombre) do nothing;

-- El producto apunta al nombre de su categoría; si se cambia el nombre, los productos se actualizan solos.
-- No se puede borrar una categoría que todavía tenga productos.
alter table public.productos drop constraint if exists productos_categoria_check;
alter table public.productos drop constraint if exists productos_categoria_fkey;
alter table public.productos add constraint productos_categoria_fkey
  foreign key (categoria) references public.categorias_tienda (nombre) on update cascade on delete restrict;
