// Acceso a los datos: productos, categorías y sesión.
// Con ?demo en la dirección usa productos de ejemplo (sirve para probar sin Supabase).
import { SUPABASE_URL, SUPABASE_KEY, CATEGORIAS, LOGO_ORIGINAL } from './config.js?v=1332b762';

export const MODO_DEMO = new URLSearchParams(location.search).has('demo');

let clientePromesa = null;
export function cliente() {
  if (!clientePromesa) {
    clientePromesa = import('https://esm.sh/@supabase/supabase-js@2').then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_KEY)
    );
  }
  return clientePromesa;
}

async function demo() {
  return import('./demo.js?v=1332b762');
}

// ---------- Lectura pública ----------

export async function obtenerProductos() {
  if (MODO_DEMO) return (await demo()).PRODUCTOS_DEMO;
  const sb = await cliente();
  const { data, error } = await sb
    .from('productos')
    .select('*')
    .order('orden', { ascending: true })
    .order('creado', { ascending: false });
  if (error) throw error;
  return data;
}

export async function obtenerProducto(codigo) {
  if (MODO_DEMO) return (await demo()).PRODUCTOS_DEMO.find((p) => p.codigo === codigo) || null;
  const sb = await cliente();
  const { data, error } = await sb.from('productos').select('*').eq('codigo', codigo).maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- Ajustes de la tienda (logo y franja) ----------

const CLAVE_AJUSTES = 'ross-ajustes';
export const FRANJA_PREDETERMINADA = {
  activa: true,
  mensajes: ['Pide por WhatsApp', 'Creamos para ti'],
  fondo: '#111014', texto: '#F78BB8', emojis: '🌸✨', velocidad: 'normal',
};

export const HORARIO_PREDETERMINADO = {
  activo: false,
  dias: Object.fromEntries(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']
    .map((d) => [d, { abierto: d !== 'dom', desde: '09:00', hasta: '19:00' }])),
  mensajeCerrado: 'Ahora estamos cerrados. Puedes enviar tu pedido y te respondemos al abrir.',
  vacaciones: { activa: false, hasta: '', mensaje: 'Estamos de vacaciones. Volvemos pronto.' },
};

function leerJSON(texto, respaldo) {
  try { return { ...respaldo, ...JSON.parse(texto) }; } catch { return respaldo; }
}

function armarAjustes(filas) {
  const mapa = Object.fromEntries((filas || []).map((f) => [f.clave, f.valor]));
  return {
    logo: mapa.logo || LOGO_ORIGINAL,
    franja: mapa.franja ? leerJSON(mapa.franja, FRANJA_PREDETERMINADA) : FRANJA_PREDETERMINADA,
    efecto: mapa.efecto || 'auto',
    horario: mapa.horario ? leerJSON(mapa.horario, HORARIO_PREDETERMINADO) : HORARIO_PREDETERMINADO,
  };
}

// Lo último que se vio (para pintar al instante, sin parpadeo).
export function ajustesGuardados() {
  try {
    const t = localStorage.getItem(CLAVE_AJUSTES);
    if (t) return { logo: LOGO_ORIGINAL, franja: FRANJA_PREDETERMINADA, efecto: 'auto', horario: HORARIO_PREDETERMINADO, ...JSON.parse(t) };
  } catch { /* sin almacenamiento */ }
  return { logo: LOGO_ORIGINAL, franja: FRANJA_PREDETERMINADA, efecto: 'auto', horario: HORARIO_PREDETERMINADO };
}

export function logoGuardado() { return ajustesGuardados().logo; }

export async function obtenerAjustes() {
  if (MODO_DEMO) return armarAjustes([]);
  try {
    const sb = await cliente();
    const { data, error } = await sb.from('ajustes').select('clave, valor');
    if (error) throw error;
    const ajustes = armarAjustes(data);
    try { localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(ajustes)); } catch { /* sin almacenamiento */ }
    return ajustes;
  } catch {
    return ajustesGuardados();
  }
}

export async function guardarAjuste(clave, valor) {
  const sb = await cliente();
  const { error } = await sb.from('ajustes')
    .upsert({ clave, valor: typeof valor === 'string' ? valor : JSON.stringify(valor), actualizado: new Date().toISOString() });
  if (error) throw error;
}

// Cambia todas las imágenes marcadas con data-logo y el ícono de la pestaña.
export function aplicarLogo(url) {
  document.querySelectorAll('img[data-logo]').forEach((img) => { if (img.getAttribute('src') !== url) img.src = url; });
  document.querySelectorAll('link[rel="icon"]').forEach((l) => { l.href = url; });
}

// ---------- Temporadas (San Valentín, Navidad…) ----------

export async function obtenerTemporadas() {
  if (MODO_DEMO) return (await demo()).TEMPORADAS_DEMO;
  const sb = await cliente();
  const { data, error } = await sb.from('temporadas').select('*').order('orden').order('creado');
  if (error) throw error;
  return data;
}

// Temporadas visibles que tienen al menos un producto disponible, con su conteo
export function temporadasConProductos(temporadas, productos) {
  return temporadas
    .filter((t) => t.visible !== false)
    .map((t) => ({ ...t, productos: productos.filter((p) => p.disponible && (p.temporada_ids || []).includes(t.id)) }))
    .filter((t) => t.productos.length);
}

// ---------- Lookbook ----------

export async function obtenerLooks() {
  if (MODO_DEMO) return (await demo()).LOOKS_DEMO;
  const sb = await cliente();
  const { data, error } = await sb.from('looks').select('*').order('orden').order('creado', { ascending: false });
  if (error) throw error;
  return data;
}

// ---------- Reseñas ----------

export async function obtenerResenas() {
  if (MODO_DEMO) return (await demo()).RESENAS_DEMO;
  const sb = await cliente();
  const { data, error } = await sb.from('resenas').select('*').order('creado', { ascending: false });
  if (error) throw error;
  return data;
}

// ---------- Sesión ----------

export async function sesionAdmin() {
  if (MODO_DEMO) return null;
  const sb = await cliente();
  const { data } = await sb.auth.getSession();
  const usuario = data.session?.user;
  if (!usuario) return null;
  const { data: fila } = await sb.from('admins').select('user_id').eq('user_id', usuario.id).maybeSingle();
  return fila ? usuario : null;
}

// ---------- Utilidades ----------

// ---------- Categorías principales (editables en el panel) ----------

const CLAVE_CATEGORIAS = 'ross-categorias';

// Las últimas que se vieron (para pintar el menú al instante); si no hay, las de respaldo
export function categoriasGuardadas() {
  try {
    const t = localStorage.getItem(CLAVE_CATEGORIAS);
    if (t) { const lista = JSON.parse(t); if (Array.isArray(lista) && lista.length) return lista; }
  } catch { /* sin almacenamiento */ }
  return CATEGORIAS;
}

// Pide la lista actual a Supabase y la recuerda. Incluye las ocultas solo si quien pregunta es la dueña.
export async function obtenerCategoriasTienda() {
  if (MODO_DEMO) return CATEGORIAS;
  try {
    const sb = await cliente();
    const { data, error } = await sb.from('categorias_tienda').select('*').order('orden').order('creado');
    if (error) throw error;
    const visibles = data.filter((c) => c.visible);
    try { localStorage.setItem(CLAVE_CATEGORIAS, JSON.stringify(visibles)); } catch { /* sin almacenamiento */ }
    return data;
  } catch {
    return categoriasGuardadas();
  }
}

export function categoriaPorSlug(slug, lista = categoriasGuardadas()) {
  return lista.find((c) => c.slug === slug) || null;
}

export function categoriaPorNombre(nombre, lista = categoriasGuardadas()) {
  return lista.find((c) => c.nombre === nombre) || null;
}

const formato = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 });
export function precio(valor) {
  return 'RD$ ' + formato.format(Number(valor) || 0);
}

// Cómo se muestra el precio según lo que eligió la dueña: fijo, «Desde …» o «Consultar precio al privado»
export const MODOS_PRECIO = {
  fijo: 'Precio fijo',
  desde: 'Desde… (precio mínimo)',
  consultar: 'Consultar precio al privado',
};
export function precioDe(p) {
  const modo = p?.modo_precio || 'fijo';
  if (modo === 'consultar') return 'Consultar precio al privado';
  if (modo === 'desde') return 'Desde ' + precio(p.precio);
  return precio(p.precio);
}

export function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Mantiene ?demo al navegar entre páginas en modo de prueba.
export function enlace(ruta) {
  if (!MODO_DEMO) return ruta;
  return ruta + (ruta.includes('?') ? '&' : '?') + 'demo';
}

export const FOTO_VACIA =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#FCE4EC"/>' +
      '<g fill="none" stroke="#C9789A" stroke-width="10" stroke-linecap="round"><circle cx="200" cy="170" r="46"/>' +
      '<path d="M200 216v90M200 270c-30-6-48-24-56-44M200 260c30-6 48-24 56-44"/></g></svg>'
  );
