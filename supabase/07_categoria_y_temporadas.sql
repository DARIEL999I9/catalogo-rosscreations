-- Sin subcategorías: cada producto va directo en Flores, Detalles o Accesorios.
-- Temporadas (San Valentín, Navidad, Verano…): apartado propio; un producto puede estar en varias.
-- Ya aplicado al proyecto. Se puede ejecutar de nuevo sin romper nada.

-- 1. Categoría directa en cada producto
alter table public.productos add column if not exists categoria text;
update public.productos p set categoria = c.categoria
from public.categorias c where c.id = p.subcategoria_id and p.categoria is null;
update public.productos set categoria = 'Flores' where categoria is null;
alter table public.productos alter column categoria set not null;
alter table public.productos drop constraint if exists productos_categoria_check;
alter table public.productos add constraint productos_categoria_check
  check (categoria in ('Flores', 'Detalles', 'Accesorios'));
alter table public.productos alter column subcategoria_id drop not null;   -- ya no se usa
create index if not exists productos_categoria_idx on public.productos (categoria);

-- 2. Temporadas
create table if not exists public.temporadas (
  id          bigint generated always as identity primary key,
  nombre      text    not null,
  slug        text    not null unique,          -- para la dirección: temporada.html?t=san-valentin
  emoji       text    not null default '✨',
  descripcion text    not null default '',
  visible     boolean not null default true,
  orden       int     not null default 0,
  creado      timestamptz not null default now()
);

alter table public.temporadas enable row level security;
grant select on public.temporadas to anon, authenticated;
grant insert, update, delete on public.temporadas to authenticated;

drop policy if exists "publico ve temporadas visibles" on public.temporadas;
create policy "publico ve temporadas visibles" on public.temporadas
  for select to anon, authenticated using (visible or (select privado.es_admin()));

drop policy if exists "admin edita temporadas" on public.temporadas;
create policy "admin edita temporadas" on public.temporadas
  for all to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- Qué productos van en cada temporada (lista de ids de temporadas en el producto)
alter table public.productos add column if not exists temporada_ids bigint[] not null default '{}';
create index if not exists productos_temporadas_idx on public.productos using gin (temporada_ids);

-- Temporadas iniciales (se pueden cambiar, ocultar o borrar desde el panel)
insert into public.temporadas (nombre, slug, emoji, descripcion, visible, orden) values
  ('Navidad',           'navidad',           '🎄', 'Regalos, arreglos y detalles para compartir en Navidad.', true, 10),
  ('San Valentín',      'san-valentin',      '💘', 'Rosas, detalles y sorpresas para tu persona favorita.', true, 20),
  ('Día de las Madres', 'dia-de-las-madres', '🌸', 'Flores y regalos para consentir a mamá.', false, 30),
  ('Verano',            'verano',            '☀️', 'Colores frescos y accesorios para el verano.', false, 40)
on conflict (slug) do nothing;
