// Panel de administración: inicio de sesión y edición de productos.
// Con ?demo funciona con datos de ejemplo en memoria (nada se guarda).
import { LOGO_ORIGINAL } from './config.js?v=6152747f';
import { MODO_DEMO, cliente, esc, precio, precioDe, MODOS_PRECIO, FOTO_VACIA, enlace, obtenerAjustes, guardarAjuste, FRANJA_PREDETERMINADA, obtenerResenas, HORARIO_PREDETERMINADO, obtenerLooks, obtenerTemporadas } from './datos.js?v=6152747f';
import { htmlFranja, separarEmojis } from './franja.js?v=6152747f';
import { estrellasHTML } from './resenas.js?v=6152747f';
import { iniciarPetalos, resolverEfecto, efectoDeHoy, EFECTOS } from './petalos.js?v=6152747f';
import { estadoTienda, NOMBRES_DIAS } from './horario.js?v=6152747f';

// Hay que leer la dirección ANTES de crear el cliente de Supabase, porque él la limpia.
const HASH_INICIAL = location.hash;
const VIENE_A_ELEGIR_CLAVE = /type=(invite|recovery)/.test(HASH_INICIAL);
const EDITAR_INICIAL = decodeURIComponent((HASH_INICIAL.match(/editar=([^&]+)/) || [])[1] || '');

const $ = (id) => document.getElementById(id);
const vistas = ['vista-precios', 'vista-categoria-form', 'vista-temporada-form', 'vista-cargando', 'vista-login', 'vista-clave', 'vista-sin-permiso', 'vista-panel', 'vista-form', 'vista-tienda', 'vista-resenas', 'vista-resena-form', 'vista-looks', 'vista-look-form'];
function mostrar(vista) {
  vistas.forEach((v) => $(v).classList.toggle('oculto', v !== vista));
  const conPestanas = ['vista-panel', 'vista-precios', 'vista-tienda', 'vista-resenas', 'vista-looks'].includes(vista);
  $('pestanas').classList.toggle('oculto', !conPestanas);
  $('pestanas').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.vista === vista)));
  window.scrollTo(0, 0);
}

let temporizadorAviso;
function aviso(texto) {
  const caja = $('aviso');
  caja.textContent = texto;
  caja.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => caja.classList.remove('visible'), 2800);
}

// =============================================================
// Acceso a datos (real con Supabase o de ejemplo)
// =============================================================
const BUCKET = 'fotos';

const apiReal = {
  async listar() {
    const sb = await cliente();
    const { data, error } = await sb.from('productos').select('*').order('orden').order('creado', { ascending: false });
    if (error) throw error;
    return data;
  },
  async categorias() {
    const sb = await cliente();
    const { data, error } = await sb.from('categorias_tienda').select('*').order('orden').order('creado');
    if (error) throw error;
    return data;
  },
  async guardarCategoria(datos, id) {
    const sb = await cliente();
    const consulta = id ? sb.from('categorias_tienda').update(datos).eq('id', id) : sb.from('categorias_tienda').insert(datos);
    const { data, error } = await consulta.select().single();
    if (error) throw error;
    return data;
  },
  async borrarCategoria(id) {
    const sb = await cliente();
    const { error } = await sb.from('categorias_tienda').delete().eq('id', id);
    if (error) throw error;
  },
  temporadas: () => obtenerTemporadas(),
  async guardarTemporada(datos, id) {
    const sb = await cliente();
    const consulta = id ? sb.from('temporadas').update(datos).eq('id', id) : sb.from('temporadas').insert(datos);
    const { data, error } = await consulta.select().single();
    if (error) throw error;
    return data;
  },
  async borrarTemporada(id) {
    const sb = await cliente();
    const { error } = await sb.from('temporadas').delete().eq('id', id);
    if (error) throw error;
  },
  async guardar(datos, id) {
    const sb = await cliente();
    const consulta = id
      ? sb.from('productos').update(datos).eq('id', id)
      : sb.from('productos').insert(datos);
    const { data, error } = await consulta.select().single();
    if (error) throw error;
    return data;
  },
  async guardarOrden(cambios) {
    const sb = await cliente();
    const resultados = await Promise.all(cambios.map(({ id, orden }) => sb.from('productos').update({ orden }).eq('id', id)));
    const fallo = resultados.find((r) => r.error);
    if (fallo) throw fallo.error;
  },
  async cambiar(id, campos) {
    const sb = await cliente();
    const { error } = await sb.from('productos').update(campos).eq('id', id);
    if (error) throw error;
  },
  async borrar(id) {
    const sb = await cliente();
    const { error } = await sb.from('productos').delete().eq('id', id);
    if (error) throw error;
  },
  async subirFoto(blob, codigo) {
    const sb = await cliente();
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const ruta = `${codigo.replace(/[^A-Za-z0-9-]/g, '')}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
  },
  async subirArchivo(blob, ruta) {
    const sb = await cliente();
    const { error } = await sb.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
  },
  ajustes: () => obtenerAjustes(),
  guardarAjuste: (clave, valor) => guardarAjuste(clave, valor),
  resenas: () => obtenerResenas(),
  looks: () => obtenerLooks(),
  async guardarLook(datos, id) {
    const sb = await cliente();
    const consulta = id ? sb.from('looks').update(datos).eq('id', id) : sb.from('looks').insert(datos);
    const { data, error } = await consulta.select().single();
    if (error) throw error;
    return data;
  },
  async borrarLook(id) {
    const sb = await cliente();
    const { error } = await sb.from('looks').delete().eq('id', id);
    if (error) throw error;
  },
  async guardarResena(datos, id) {
    const sb = await cliente();
    const consulta = id ? sb.from('resenas').update(datos).eq('id', id) : sb.from('resenas').insert(datos);
    const { data, error } = await consulta.select().single();
    if (error) throw error;
    return data;
  },
  async borrarResena(id) {
    const sb = await cliente();
    const { error } = await sb.from('resenas').delete().eq('id', id);
    if (error) throw error;
  },
  async borrarFotos(urls) {
    const marca = `/object/public/${BUCKET}/`;
    const rutas = urls.filter((u) => u.includes(marca)).map((u) => decodeURIComponent(u.split(marca)[1]));
    if (!rutas.length) return;
    const sb = await cliente();
    await sb.storage.from(BUCKET).remove(rutas);
  },
};

async function crearApiDemo() {
  const { PRODUCTOS_DEMO, RESENAS_DEMO, LOOKS_DEMO, TEMPORADAS_DEMO } = await import('./demo.js?v=6152747f');
  const { CATEGORIAS } = await import('./config.js?v=6152747f');
  const categoriasDemo = CATEGORIAS.map((c, i) => ({ ...c, id: i + 1, orden: (i + 1) * 10 }));
  const temporadasDemo = TEMPORADAS_DEMO.map((t) => ({ ...t }));
  const looksDemo = LOOKS_DEMO.map((l) => ({ ...l }));
  const resenasDemo = RESENAS_DEMO.map((r) => ({ ...r }));
  let siguiente = 1;
  const productos = PRODUCTOS_DEMO.map((p) => ({ ...p, id: siguiente++ }));
  return {
    async listar() { return productos.map((p) => ({ ...p })); },
    async categorias() { return categoriasDemo.map((c) => ({ ...c })); },
    async guardarCategoria(datos, id) {
      if (categoriasDemo.some((c) => (c.nombre === datos.nombre || c.slug === datos.slug || c.prefijo === datos.prefijo) && c.id !== id)) throw { code: '23505' };
      if (id) {
        const c = categoriasDemo.find((x) => x.id === id);
        productos.forEach((p) => { if (p.categoria === c.nombre && datos.nombre) p.categoria = datos.nombre; });
        Object.assign(c, datos); return { ...c };
      }
      const nueva = { ...datos, id: Date.now() }; categoriasDemo.push(nueva); return { ...nueva };
    },
    async borrarCategoria(id) {
      const c = categoriasDemo.find((x) => x.id === id);
      if (productos.some((p) => p.categoria === c.nombre)) throw { code: '23503' };
      categoriasDemo.splice(categoriasDemo.indexOf(c), 1);
    },
    temporadas: async () => temporadasDemo.map((t) => ({ ...t })),
    async guardarTemporada(datos, id) {
      if (temporadasDemo.some((t) => t.slug === datos.slug && t.id !== id)) throw { code: '23505' };
      if (id) { Object.assign(temporadasDemo.find((t) => t.id === id), datos); return { ...temporadasDemo.find((t) => t.id === id) }; }
      const nueva = { ...datos, id: Date.now() }; temporadasDemo.push(nueva); return { ...nueva };
    },
    async borrarTemporada(id) { temporadasDemo.splice(temporadasDemo.findIndex((t) => t.id === id), 1); },
    async guardar(datos, id) {
      if (productos.some((p) => p.codigo === datos.codigo && p.id !== id)) throw { code: '23505' };
      if (id) { Object.assign(productos.find((p) => p.id === id), datos); return { ...datos, id }; }
      const nuevo = { ...datos, id: siguiente++, creado: new Date().toISOString() };
      productos.unshift(nuevo);
      return nuevo;
    },
    async cambiar(id, campos) { Object.assign(productos.find((p) => p.id === id), campos); },
    async guardarOrden(cambios) { cambios.forEach(({ id, orden }) => { productos.find((p) => p.id === id).orden = orden; }); },
    async borrar(id) { productos.splice(productos.findIndex((p) => p.id === id), 1); },
    async subirFoto(blob) {
      return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    },
    async borrarFotos() {},
    async subirArchivo(blob) { return this.subirFoto(blob); },
    ajustes: () => obtenerAjustes(),
    async guardarAjuste() {},
    resenas: async () => resenasDemo.map((r) => ({ ...r })),
    looks: async () => looksDemo.map((l) => ({ ...l, piezas: l.piezas.map((p) => ({ ...p })) })),
    async guardarLook(datos, id) {
      if (id) { Object.assign(looksDemo.find((l) => l.id === id), datos); return { ...datos, id }; }
      const nuevo = { ...datos, id: Date.now() }; looksDemo.unshift(nuevo); return { ...nuevo };
    },
    async borrarLook(id) { looksDemo.splice(looksDemo.findIndex((l) => l.id === id), 1); },
    async guardarResena(datos, id) {
      if (id) { Object.assign(resenasDemo.find((r) => r.id === id), datos); return { ...datos, id }; }
      const nueva = { ...datos, id: Date.now(), creado: new Date().toISOString() };
      resenasDemo.unshift(nueva); return { ...nueva };
    },
    async borrarResena(id) { resenasDemo.splice(resenasDemo.findIndex((r) => r.id === id), 1); },
  };
}

const api = MODO_DEMO ? await crearApiDemo() : apiReal;

// =============================================================
// Sesión
// =============================================================
async function esAdmin(usuario) {
  const sb = await cliente();
  const { data } = await sb.from('admins').select('user_id').eq('user_id', usuario.id).maybeSingle();
  return !!data;
}

async function arrancar() {
  if (MODO_DEMO) {
    $('ver-tienda').href = enlace('index.html');
    return entrarAlPanel();
  }

  const sb = await cliente();
  sb.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') mostrar('vista-clave');
  });

  const { data } = await sb.auth.getSession();
  const usuario = data.session?.user;
  if (!usuario) return mostrar('vista-login');
  $('salir').classList.remove('oculto');
  if (VIENE_A_ELEGIR_CLAVE) return mostrar('vista-clave');
  if (!(await esAdmin(usuario))) return mostrar('vista-sin-permiso');
  entrarAlPanel();
}

$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const correo = $('login-correo').value.trim();
  const clave = $('login-clave').value;
  const error = $('login-error');
  if (!correo || !clave) { error.textContent = 'Escribe tu correo y tu clave.'; return; }
  error.textContent = '';
  const boton = e.submitter; boton.disabled = true; boton.textContent = 'Entrando…';
  try {
    const sb = await cliente();
    const { data, error: fallo } = await sb.auth.signInWithPassword({ email: correo, password: clave });
    if (fallo) throw fallo;
    $('salir').classList.remove('oculto');
    if (!(await esAdmin(data.user))) return mostrar('vista-sin-permiso');
    entrarAlPanel();
  } catch (fallo) {
    console.error(fallo);
    error.textContent = /invalid/i.test(fallo.message || '')
      ? 'El correo o la clave no son correctos.'
      : 'No se pudo entrar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Entrar';
  }
});

$('olvide').addEventListener('click', async () => {
  const correo = $('login-correo').value.trim();
  const error = $('login-error');
  if (!correo) { error.textContent = 'Escribe tu correo arriba y vuelve a tocar «¿Olvidaste tu clave?».'; return; }
  const sb = await cliente();
  const { error: fallo } = await sb.auth.resetPasswordForEmail(correo, { redirectTo: location.origin + location.pathname });
  error.textContent = '';
  aviso(fallo ? 'No se pudo enviar el correo. Inténtalo más tarde.' : 'Te enviamos un correo para cambiar la clave.');
});

$('form-clave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nueva = $('clave-nueva').value;
  const error = $('clave-error');
  if (nueva.length < 8) { error.textContent = 'La clave debe tener al menos 8 caracteres.'; return; }
  if (nueva !== $('clave-repetir').value) { error.textContent = 'Las dos claves no coinciden.'; return; }
  const sb = await cliente();
  const { data, error: fallo } = await sb.auth.updateUser({ password: nueva });
  if (fallo) { error.textContent = 'No se pudo guardar la clave. Inténtalo de nuevo.'; return; }
  history.replaceState(null, '', location.pathname);
  aviso('Clave guardada.');
  if (!(await esAdmin(data.user))) return mostrar('vista-sin-permiso');
  entrarAlPanel();
});

async function salir() {
  if (!MODO_DEMO) await (await cliente()).auth.signOut();
  location.href = 'index.html';
}
$('salir').addEventListener('click', salir);
$('salir-sin-permiso').addEventListener('click', salir);

// =============================================================
// Lista de productos
// =============================================================
let productos = [];
let categorias = [];   // categorías principales (Flores, Detalles…)
let temporadas = [];

async function entrarAlPanel() {
  mostrar('vista-cargando');
  try {
    [productos, categorias, temporadas] = await Promise.all([api.listar(), api.categorias(), api.temporadas().catch(() => [])]);
  } catch (e) {
    console.error(e);
    $('vista-cargando').innerHTML = '<p class="vacio">No se pudieron cargar los productos. Recarga la página.</p>';
    return;
  }
  llenarSelects();
  pintarLista();
  pintarCategoriasAdmin();
  pintarTemporadasAdmin();
  mostrar('vista-panel');
  api.ajustes().then(cargarAjustesTienda).catch(console.error);
  cargarResenas();
  cargarLooks();
  if (EDITAR_INICIAL) {
    const p = productos.find((x) => x.codigo === EDITAR_INICIAL);
    if (p) abrirFormulario(p);
    history.replaceState(null, '', location.pathname + location.search);
  }
}

const categoriaDe = (nombre) => categorias.find((c) => c.nombre === nombre);

function llenarSelects() {
  $('filtro-categoria').innerHTML = '<option value="">Todas las categorías</option>' +
    categorias.map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('');
  const actual = $('f-categoria').value;
  $('f-categoria').innerHTML = '<option value="">Elige una categoría</option>' +
    categorias.map((c) => `<option value="${esc(c.nombre)}">${esc(c.emoji || '')} ${esc(c.nombre)}${c.visible ? '' : ' (oculta)'}</option>`).join('');
  $('f-categoria').value = actual;
}

function pintarLista() {
  const q = $('buscar').value.trim().toLowerCase();
  const cat = $('filtro-categoria').value;
  const estado = $('filtro-estado').value;
  const vista = productos.filter((p) => {
    if (cat && p.categoria !== cat) return false;
    if (estado === 'disponible' && !p.disponible) return false;
    if (estado === 'oculto' && p.disponible) return false;
    if (estado === 'destacado' && !p.destacado) return false;
    return !q || (p.nombre + ' ' + p.codigo).toLowerCase().includes(q);
  });

  $('conteo').textContent = `(${productos.length})`;
  if (ordenando) return pintarListaOrden();
  $('lista').innerHTML = vista.length ? vista.map((p) => {
    const emojisTemporada = temporadas.filter((t) => (p.temporada_ids || []).includes(t.id)).map((t) => t.emoji).join(' ');
    return `
      <li class="fila-producto ${p.disponible ? '' : 'apagado'}" data-id="${p.id}">
        <img src="${esc(p.fotos?.[0] || FOTO_VACIA)}" alt="" loading="lazy">
        <div class="datos">
          <strong>${esc(p.nombre)}</strong>
          <small>${esc(p.codigo)} · ${esc(p.categoria || 'Sin categoría')}${emojisTemporada ? ' · ' + esc(emojisTemporada) : ''}</small>
          <span class="precio">${esc(precioDe(p))}</span>
        </div>
        <div class="controles">
          <div class="mini-interruptores">
            <button type="button" class="mini" data-campo="disponible" aria-pressed="${p.disponible}" title="Mostrar u ocultar en la tienda">${p.disponible ? 'Visible' : 'Oculto'}</button>
            <button type="button" class="mini destacar" data-campo="destacado" aria-pressed="${p.destacado}" title="Destacar en la portada">★</button>
          </div>
          <button type="button" class="boton boton-claro boton-chico" data-accion="editar">Editar</button>
        </div>
      </li>`;
  }).join('') : `<li class="vacio">${productos.length ? 'Ningún producto coincide con el filtro.' : 'Todavía no hay productos. Toca «+ Nuevo» para agregar el primero.'}</li>`;
}

// ----- Ordenar productos -----
let ordenando = false;
function pintarListaOrden() {
  $('lista').innerHTML = productos.map((p, i) => `
    <li class="fila-producto fila-orden ${p.disponible ? '' : 'apagado'}" data-id="${p.id}">
      <img src="${esc(p.fotos?.[0] || FOTO_VACIA)}" alt="" loading="lazy">
      <div class="datos"><strong>${i + 1}. ${esc(p.nombre)}</strong><small>${esc(p.codigo)}</small></div>
      <div class="flechas-orden">
        <button type="button" data-mover="-1" aria-label="Subir ${esc(p.nombre)}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-mover="1" aria-label="Bajar ${esc(p.nombre)}" ${i === productos.length - 1 ? 'disabled' : ''}>↓</button>
      </div>
    </li>`).join('');
}

$('modo-ordenar').addEventListener('click', () => {
  ordenando = !ordenando;
  $('modo-ordenar').setAttribute('aria-pressed', String(ordenando));
  $('modo-ordenar').textContent = ordenando ? '✓ Listo' : '↕ Ordenar productos';
  $('ayuda-ordenar').classList.toggle('oculto', !ordenando);
  document.querySelector('.panel-filtros').classList.toggle('oculto', ordenando);
  pintarLista();
});

let guardandoOrden = Promise.resolve();
$('lista').addEventListener('click', (e) => {
  const flecha = e.target.closest('[data-mover]');
  if (!flecha || !ordenando) return;
  const i = productos.findIndex((p) => String(p.id) === flecha.closest('[data-id]').dataset.id);
  const j = i + Number(flecha.dataset.mover);
  if (j < 0 || j >= productos.length) return;
  [productos[i], productos[j]] = [productos[j], productos[i]];
  // Renumerar de 10 en 10 y guardar solo los que cambiaron
  const cambios = [];
  productos.forEach((p, k) => { const orden = (k + 1) * 10; if (p.orden !== orden) { p.orden = orden; cambios.push({ id: p.id, orden }); } });
  pintarLista();
  $('lista').querySelector(`[data-id="${productos[j].id}"] [data-mover="${flecha.dataset.mover}"]`)?.focus();
  guardandoOrden = guardandoOrden.then(() => api.guardarOrden(cambios)).catch((fallo) => {
    console.error(fallo);
    aviso('No se pudo guardar el orden. Recarga la página.');
  });
}, true);

['buscar', 'filtro-categoria', 'filtro-estado'].forEach((id) =>
  $(id).addEventListener(id === 'buscar' ? 'input' : 'change', pintarLista));

$('lista').addEventListener('click', async (e) => {
  if (ordenando) return;
  const fila = e.target.closest('.fila-producto');
  if (!fila) return;
  const p = productos.find((x) => x.id === Number(fila.dataset.id));
  if (e.target.closest('[data-accion="editar"]')) return abrirFormulario(p);
  const boton = e.target.closest('[data-campo]');
  if (!boton) return;
  const campo = boton.dataset.campo;
  const valor = !p[campo];
  boton.disabled = true;
  try {
    await api.cambiar(p.id, { [campo]: valor });
    p[campo] = valor;
    pintarLista();
    aviso(campo === 'disponible'
      ? (valor ? 'Ahora se ve en la tienda.' : 'Oculto de la tienda.')
      : (valor ? 'Destacado en la portada.' : 'Ya no está destacado.'));
  } catch (fallo) {
    console.error(fallo);
    aviso('No se pudo guardar el cambio.');
    boton.disabled = false;
  }
});

// =============================================================
// Formulario
// =============================================================
let editando = null;      // producto que se edita (null = nuevo)
let fotos = [];           // [{ url, blob? }] en el orden en que se verán
let fotosQuitadas = [];   // enlaces ya subidos que hay que borrar al guardar

function abrirFormulario(p = null) {
  editando = p;
  fotos = (p?.fotos || []).map((url) => ({ url }));
  fotosQuitadas = [];
  $('form-titulo').textContent = p ? 'Editar producto' : 'Nuevo producto';
  $('f-nombre').value = p?.nombre || '';
  $('f-categoria').value = p?.categoria || '';
  pintarSelectorTemporadas(p?.temporada_ids || []);
  $('f-precio').value = p ? Number(p.precio) : '';
  $('f-modo-precio').value = p?.modo_precio || 'fijo';
  explicarModo();
  $('f-codigo').value = p?.codigo || '';
  $('f-descripcion').value = p?.descripcion || '';
  $('f-etiqueta').value = p?.etiqueta || '';
  $('f-disponible').checked = p ? p.disponible : true;
  $('f-destacado').checked = !!p?.destacado;
  $('f-personalizable').checked = !!p?.personalizable;
  $('borrar').classList.toggle('oculto', !p);
  $('duplicar').classList.toggle('oculto', !p);
  $('form-error').textContent = '';
  pintarFotos();
  mostrar('vista-form');
}

$('nuevo').addEventListener('click', () => abrirFormulario());

function siguienteCodigo(prefijo) {
  const usados = productos.map((p) => p.codigo).filter((c) => c.startsWith(prefijo + '-'))
    .map((c) => parseInt(c.split('-')[1], 10)).filter(Number.isFinite);
  return `${prefijo}-${String((usados.length ? Math.max(...usados) : 0) + 1).padStart(3, '0')}`;
}

$('duplicar').addEventListener('click', () => {
  if (!editando) return;
  const original = editando;
  const cat = categoriaDe(original.categoria);
  abrirFormulario({ ...original, id: undefined, nombre: `${original.nombre} (copia)`, codigo: cat ? siguienteCodigo(cat.prefijo) : '' });
  editando = null;                       // se guardará como producto nuevo
  $('form-titulo').textContent = 'Copia de producto';
  $('borrar').classList.add('oculto');
  $('duplicar').classList.add('oculto');
  aviso('Copia lista: cambia lo que quieras y toca «Guardar».');
});
$('volver').addEventListener('click', () => { liberarVistasPrevias(); mostrar('vista-panel'); });

// Código automático según la categoría: FL-001, FL-002…
$('f-categoria').addEventListener('change', () => {
  if (editando) return;
  const cat = categoriaDe($('f-categoria').value);
  if (!cat) return;
  // Pone el código automático (o lo cambia si todavía era el automático de otra categoría)
  const actual = $('f-codigo').value.trim();
  if (!actual || /^[A-Z]{2,3}-\d{3}$/.test(actual)) $('f-codigo').value = siguienteCodigo(cat.prefijo);
});

function pintarSelectorTemporadas(marcadas) {
  $('f-temporadas').innerHTML = temporadas.length
    ? temporadas.map((t) => `<label class="chip-marcar"><input type="checkbox" value="${t.id}" ${marcadas.includes(t.id) ? 'checked' : ''}>
        <span>${esc(t.emoji)} ${esc(t.nombre)}${t.visible ? '' : ' (oculta)'}</span></label>`).join('')
    : '<span class="ayuda">Todavía no hay temporadas. Créalas en la pestaña «Tienda».</span>';
}

function pintarFotos() {
  $('fotos').innerHTML = fotos.map((f, i) => `
    <div class="foto-item">
      <img src="${esc(f.url)}" alt="Foto ${i + 1}">
      ${i === 0 ? '<span class="portada-marca">Portada</span>' : ''}
      <div class="botones">
        <button type="button" data-mover="-1" data-i="${i}" aria-label="Mover a la izquierda" ${i === 0 ? 'disabled' : ''}>‹</button>
        <button type="button" class="quitar" data-quitar="${i}" aria-label="Quitar foto">✕</button>
        <button type="button" data-mover="1" data-i="${i}" aria-label="Mover a la derecha" ${i === fotos.length - 1 ? 'disabled' : ''}>›</button>
      </div>
    </div>`).join('');
}

$('fotos').addEventListener('click', (e) => {
  const quitar = e.target.closest('[data-quitar]');
  const mover = e.target.closest('[data-mover]');
  if (quitar) {
    const [f] = fotos.splice(Number(quitar.dataset.quitar), 1);
    if (f.blob) URL.revokeObjectURL(f.url); else fotosQuitadas.push(f.url);
  } else if (mover) {
    const i = Number(mover.dataset.i), j = i + Number(mover.dataset.mover);
    [fotos[i], fotos[j]] = [fotos[j], fotos[i]];
  } else return;
  pintarFotos();
});

// Reduce la foto a máximo 1200 px y la convierte a WebP (o JPG si el celular no puede).
async function comprimir(archivo) {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, 1200 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close?.();
  const aBlob = (tipo) => new Promise((ok) => lienzo.toBlob(ok, tipo, 0.82));
  let blob = await aBlob('image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await aBlob('image/jpeg');
  return blob;
}

$('input-fotos').addEventListener('change', async (e) => {
  const archivos = [...e.target.files];
  e.target.value = '';
  if (!archivos.length) return;
  aviso(archivos.length > 1 ? `Preparando ${archivos.length} fotos…` : 'Preparando la foto…');
  for (const archivo of archivos) {
    try {
      const blob = await comprimir(archivo);
      fotos.push({ url: URL.createObjectURL(blob), blob });
    } catch (fallo) {
      console.error(fallo);
      aviso(`No se pudo leer «${archivo.name}».`);
    }
  }
  pintarFotos();
});

// Fotos que siguen en uso en otro lado (una copia de producto comparte las fotos del original)
function fotosEnUso(exceptoProductoId) {
  const enUso = new Set();
  productos.forEach((p) => { if (p.id !== exceptoProductoId) (p.fotos || []).forEach((u) => enUso.add(u)); });
  (typeof resenas !== 'undefined' ? resenas : []).forEach((r) => r.foto && enUso.add(r.foto));
  (typeof looks !== 'undefined' ? looks : []).forEach((l) => l.foto && enUso.add(l.foto));
  return enUso;
}

function liberarVistasPrevias() {
  fotos.filter((f) => f.blob).forEach((f) => URL.revokeObjectURL(f.url));
}

$('form-producto').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('form-error');
  const datos = {
    nombre: $('f-nombre').value.trim(),
    categoria: $('f-categoria').value || null,
    temporada_ids: [...$('f-temporadas').querySelectorAll('input:checked')].map((i) => Number(i.value)),
    precio: Number($('f-precio').value),
    modo_precio: $('f-modo-precio').value || 'fijo',
    codigo: $('f-codigo').value.trim().toUpperCase(),
    descripcion: $('f-descripcion').value.trim(),
    etiqueta: $('f-etiqueta').value || null,
    disponible: $('f-disponible').checked,
    destacado: $('f-destacado').checked,
    personalizable: $('f-personalizable').checked,
  };
  if (!datos.nombre) return (error.textContent = 'Falta el nombre.');
  if (!datos.categoria) return (error.textContent = 'Elige una categoría.');
  if ($('f-precio').value === '' || !(datos.precio >= 0)) return (error.textContent = 'Escribe un precio válido.');
  if (!datos.codigo) return (error.textContent = 'Falta el código.');
  error.textContent = '';

  const boton = $('guardar');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    // 1. Subir las fotos nuevas, en orden
    const enlaces = [];
    for (const [i, f] of fotos.entries()) {
      if (f.blob) {
        boton.textContent = `Subiendo foto ${i + 1} de ${fotos.length}…`;
        enlaces.push(await api.subirFoto(f.blob, datos.codigo));
      } else enlaces.push(f.url);
    }
    datos.fotos = enlaces;

    // 2. Guardar el producto
    boton.textContent = 'Guardando…';
    const guardado = await api.guardar(datos, editando?.id);

    // 3. Borrar del almacenamiento las fotos que se quitaron
    if (fotosQuitadas.length) {
      const enUso = fotosEnUso(editando?.id);
      const sobrantes = fotosQuitadas.filter((u) => !enUso.has(u) && !enlaces.includes(u));
      if (sobrantes.length) await api.borrarFotos(sobrantes).catch(console.error);
    }

    liberarVistasPrevias();
    if (editando) Object.assign(editando, guardado);
    else productos.unshift(guardado);
    pintarLista();
    mostrar('vista-panel');
    aviso(editando ? 'Cambios guardados.' : 'Producto agregado.');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = fallo?.code === '23505'
      ? `Ya existe otro producto con el código ${datos.codigo}.`
      : 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar';
  }
});

$('borrar').addEventListener('click', async () => {
  if (!editando) return;
  if (!confirm(`¿Borrar «${editando.nombre}»? Esto no se puede deshacer.\n\nSi solo está agotado, mejor apaga «Disponible».`)) return;
  try {
    await api.borrar(editando.id);
    const enUso = fotosEnUso(editando.id);
    await api.borrarFotos((editando.fotos || []).filter((u) => !enUso.has(u))).catch(console.error);
    productos = productos.filter((p) => p.id !== editando.id);
    pintarLista();
    mostrar('vista-panel');
    aviso('Producto borrado.');
  } catch (fallo) {
    console.error(fallo);
    aviso('No se pudo borrar el producto.');
  }
});

// =============================================================
// Pestañas, logo y franja
// =============================================================
$('pestanas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vista]');
  if (!b) return;
  if (cambiosPrecio.size && b.dataset.vista !== 'vista-precios'
    && !confirm(`Tienes ${cambiosPrecio.size} ${cambiosPrecio.size === 1 ? 'precio' : 'precios'} sin guardar. ¿Salir sin guardar?`)) return;
  if (b.dataset.vista !== 'vista-precios') cambiosPrecio.clear();
  mostrar(b.dataset.vista);
  if (b.dataset.vista === 'vista-precios') pintarPrecios();
  if (b.dataset.vista === 'vista-tienda') {
    const actual = $('opciones-efecto').querySelector('[aria-checked="true"]')?.dataset.efecto || 'auto';
    mostrarEfecto(actual);
  }
});

let logoActual = '';
let franjaGuardada = FRANJA_PREDETERMINADA;

function cargarAjustesTienda(ajustes) {
  logoActual = ajustes.logo === LOGO_ORIGINAL ? '' : ajustes.logo;
  $('logo-vista').src = ajustes.logo;
  franjaGuardada = ajustes.franja;
  llenarFranja(ajustes.franja);
  mostrarEfecto(ajustes.efecto || 'auto');
  llenarHorario(ajustes.horario || HORARIO_PREDETERMINADO);
}

// ----- Horario -----
const ORDEN_DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
$('tabla-horario').innerHTML = ORDEN_DIAS.map((d) => `
  <div class="fila-dia" data-dia="${d}">
    <label class="interruptor chico"><input type="checkbox" data-campo="abierto"><span>${NOMBRES_DIAS[d]}</span></label>
    <input type="time" data-campo="desde" aria-label="${NOMBRES_DIAS[d]}: abre">
    <span aria-hidden="true">a</span>
    <input type="time" data-campo="hasta" aria-label="${NOMBRES_DIAS[d]}: cierra">
  </div>`).join('');

function llenarHorario(h) {
  $('horario-activo').checked = !!h.activo;
  ORDEN_DIAS.forEach((d) => {
    const fila = $('tabla-horario').querySelector(`[data-dia="${d}"]`);
    const dia = h.dias?.[d] || { abierto: false, desde: '09:00', hasta: '18:00' };
    fila.querySelector('[data-campo="abierto"]').checked = !!dia.abierto;
    fila.querySelector('[data-campo="desde"]').value = dia.desde;
    fila.querySelector('[data-campo="hasta"]').value = dia.hasta;
  });
  $('horario-mensaje').value = h.mensajeCerrado || '';
  $('vacaciones-activa').checked = !!h.vacaciones?.activa;
  $('vacaciones-hasta').value = h.vacaciones?.hasta || '';
  $('vacaciones-mensaje').value = h.vacaciones?.mensaje || '';
  previaHorario();
}

function horarioDelFormulario() {
  const dias = {};
  ORDEN_DIAS.forEach((d) => {
    const fila = $('tabla-horario').querySelector(`[data-dia="${d}"]`);
    dias[d] = {
      abierto: fila.querySelector('[data-campo="abierto"]').checked,
      desde: fila.querySelector('[data-campo="desde"]').value || '09:00',
      hasta: fila.querySelector('[data-campo="hasta"]').value || '18:00',
    };
  });
  return {
    activo: $('horario-activo').checked,
    dias,
    mensajeCerrado: $('horario-mensaje').value.trim(),
    vacaciones: { activa: $('vacaciones-activa').checked, hasta: $('vacaciones-hasta').value, mensaje: $('vacaciones-mensaje').value.trim() },
  };
}

function previaHorario() {
  const h = horarioDelFormulario();
  $('tabla-horario').querySelectorAll('.fila-dia').forEach((f) =>
    f.classList.toggle('cerrado', !f.querySelector('[data-campo="abierto"]').checked));
  const estado = estadoTienda(h);
  $('horario-previa').textContent = estado ? `Así se ve ahora: ${estado.texto}` : 'El horario está apagado: la tienda no muestra avisos.';
}
$('form-horario').addEventListener('input', previaHorario);
$('form-horario').addEventListener('change', previaHorario);

$('form-horario').addEventListener('submit', async (e) => {
  e.preventDefault();
  const h = horarioDelFormulario();
  const error = $('horario-error');
  const malo = ORDEN_DIAS.find((d) => h.dias[d].abierto && h.dias[d].desde >= h.dias[d].hasta);
  if (malo) { error.textContent = `${NOMBRES_DIAS[malo]}: la hora de cierre debe ser después de la de apertura.`; return; }
  if (h.vacaciones.activa && !h.vacaciones.mensaje) { error.textContent = 'Escribe un mensaje para las vacaciones.'; return; }
  error.textContent = '';
  const boton = $('horario-guardar');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    await api.guardarAjuste('horario', h);
    aviso(MODO_DEMO ? 'Modo prueba: el horario no se guardó.' : 'Horario guardado.');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar horario';
  }
});

// ----- Efecto de la portada -----
let efectoPrevio = null;
function mostrarEfecto(valor) {
  $('opciones-efecto').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.efecto === valor)));
  efectoPrevio?.detener();
  const tipo = resolverEfecto(valor);
  efectoPrevio = tipo ? iniciarPetalos($('efecto-lienzo'), { tipo, petalos: 16, destellos: 10 }) : null;
  $('efecto-etiqueta').textContent = valor === 'auto'
    ? `Hoy se ve: ${EFECTOS[efectoDeHoy()].nombre.toLowerCase()}`
    : (tipo ? EFECTOS[tipo].nombre : 'Sin efecto');
}

$('opciones-efecto').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-efecto]');
  if (!b) return;
  mostrarEfecto(b.dataset.efecto);
  try {
    await api.guardarAjuste('efecto', b.dataset.efecto);
    aviso(MODO_DEMO ? 'Modo prueba: el efecto no se guardó.' : 'Efecto guardado. Ya se ve en la portada.');
  } catch (fallo) {
    console.error(fallo);
    aviso('No se pudo guardar el efecto.');
  }
});

// ----- Logo -----
async function comprimirLogo(archivo) {
  const imagen = await createImageBitmap(archivo);
  const lado = Math.min(imagen.width, imagen.height);
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 512;
  lienzo.getContext('2d').drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, 512, 512);
  imagen.close?.();
  const aBlob = (tipo) => new Promise((ok) => lienzo.toBlob(ok, tipo, 0.9));
  let blob = await aBlob('image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await aBlob('image/png');  // png conserva la transparencia
  return blob;
}

$('input-logo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  aviso('Subiendo el logo…');
  try {
    const blob = await comprimirLogo(archivo);
    const url = await api.subirArchivo(blob, `marca/logo-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`);
    await api.guardarAjuste('logo', url);
    if (logoActual) api.borrarFotos([logoActual]).catch(console.error);
    logoActual = url;
    $('logo-vista').src = url;
    aviso(MODO_DEMO ? 'Modo prueba: el logo no se guardó.' : 'Logo actualizado. Ya se ve en la tienda.');
  } catch (fallo) {
    console.error(fallo);
    aviso('No se pudo subir el logo.');
  }
});

$('logo-original').addEventListener('click', async () => {
  if (!logoActual) { aviso('Ya estás usando el logo original.'); return; }
  if (!confirm('¿Volver al logo original de la web?')) return;
  try {
    await api.guardarAjuste('logo', '');
    api.borrarFotos([logoActual]).catch(console.error);
    logoActual = '';
    $('logo-vista').src = LOGO_ORIGINAL;
    aviso('Listo, volviste al logo original.');
  } catch (fallo) {
    console.error(fallo);
    aviso('No se pudo cambiar el logo.');
  }
});

// ----- Franja -----
const PLANTILLAS = [
  { nombre: 'ROSS (original)', ...FRANJA_PREDETERMINADA,
    mensajes: ['Pide por WhatsApp al 829-352-9902', 'Síguenos en Instagram @ross_.creations', 'Creamos para ti'] },
  { nombre: 'Black Friday', fondo: '#000000', texto: '#F78BB8', emojis: '🖤🛍️💸',
    mensajes: ['BLACK FRIDAY: descuentos en toda la tienda', 'Solo por tiempo limitado', 'Pide por WhatsApp'] },
  { nombre: 'Navidad', fondo: '#A50F1C', texto: '#FFFFFF', emojis: '🎄🎁❄️✨',
    mensajes: ['Feliz Navidad: arreglos y regalos navideños', 'Reserva tu pedido con tiempo', 'Creamos para ti'] },
  { nombre: 'San Valentín', fondo: '#F78BB8', texto: '#111014', emojis: '💖🌹💌',
    mensajes: ['Especial de San Valentín', 'Rosas, detalles y sorpresas para tu persona favorita'] },
  { nombre: 'Día de las Madres', fondo: '#FFEAF3', texto: '#B5286A', emojis: '🌸💐🌷',
    mensajes: ['Feliz Día de las Madres', 'Flores y detalles para mamá'] },
];

$('franja-plantillas').innerHTML = PLANTILLAS.map((p, i) =>
  `<button type="button" class="chip" data-plantilla="${i}">${esc(p.nombre)}</button>`).join('');
$('franja-plantillas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-plantilla]');
  if (!b) return;
  const { nombre, ...p } = PLANTILLAS[Number(b.dataset.plantilla)];
  llenarFranja({ ...franjaDelFormulario(), ...p, activa: true });
  aviso(`Plantilla «${nombre}» aplicada. Toca «Guardar franja» para publicarla.`);
});

function llenarFranja(f) {
  $('franja-activa').checked = !!f.activa;
  $('franja-mensajes').value = (f.mensajes || []).join('\n');
  $('franja-emojis').value = f.emojis || '';
  $('franja-fondo').value = f.fondo || '#111014';
  $('franja-texto').value = f.texto || '#F78BB8';
  $('franja-velocidad').value = f.velocidad || 'normal';
  previaFranja();
}

function franjaDelFormulario() {
  return {
    activa: $('franja-activa').checked,
    mensajes: $('franja-mensajes').value.split('\n').map((m) => m.trim()).filter(Boolean),
    emojis: separarEmojis($('franja-emojis').value).slice(0, 6).join(''),
    fondo: $('franja-fondo').value,
    texto: $('franja-texto').value,
    velocidad: $('franja-velocidad').value,
  };
}

function luminancia(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

function previaFranja() {
  const f = franjaDelFormulario();
  $('franja-previa').innerHTML = htmlFranja({ ...f, activa: true }) ||
    '<p class="ayuda">Escribe al menos un mensaje para ver la franja.</p>';
  const c = contraste(f.fondo, f.texto);
  $('franja-contraste').textContent = c < 3
    ? '⚠️ Esos colores se parecen mucho: las letras costarán leerse. Prueba un fondo más oscuro o letras más claras.'
    : (f.activa ? '' : 'La franja está apagada: no se mostrará en la tienda.');
}
['franja-activa', 'franja-mensajes', 'franja-emojis', 'franja-fondo', 'franja-texto', 'franja-velocidad']
  .forEach((id) => $(id).addEventListener('input', previaFranja));

$('form-franja').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = franjaDelFormulario();
  const error = $('franja-error');
  if (f.activa && !f.mensajes.length) { error.textContent = 'Escribe al menos un mensaje, o apaga la franja.'; return; }
  error.textContent = '';
  const boton = $('franja-guardar');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    await api.guardarAjuste('franja', f);
    franjaGuardada = f;
    aviso(MODO_DEMO ? 'Modo prueba: la franja no se guardó.' : 'Franja guardada. Ya se ve en la tienda.');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar franja';
  }
});

// =============================================================
// Reseñas
// =============================================================
let resenas = [];
let resenaEditando = null;
let resenaFoto = { url: '', blob: null };   // foto elegida en el formulario
let resenaFotoQuitada = '';                 // foto ya subida que hay que borrar al guardar
let estrellasElegidas = 5;

async function cargarResenas() {
  try { resenas = await api.resenas(); } catch (e) { console.error(e); resenas = []; }
  pintarResenasAdmin();
}

function pintarResenasAdmin() {
  $('conteo-resenas').textContent = `(${resenas.length})`;
  $('lista-resenas').innerHTML = resenas.length ? resenas.map((r) => `
    <li class="fila-producto ${r.visible ? '' : 'apagado'}" data-id="${r.id}">
      ${r.foto ? `<img src="${esc(r.foto)}" alt="" loading="lazy">` : `<span class="resena-inicial-admin">${esc((r.nombre || '?').charAt(0).toUpperCase())}</span>`}
      <div class="datos">
        <strong>${esc(r.nombre)}</strong>
        <small>${esc(r.texto)}</small>
        ${estrellasHTML(r.estrellas)}
      </div>
      <div class="controles">
        <button type="button" class="mini" data-resena-visible aria-pressed="${r.visible}">${r.visible ? 'Visible' : 'Oculta'}</button>
        <button type="button" class="boton boton-claro boton-chico" data-resena-editar>Editar</button>
      </div>
    </li>`).join('') : '<li class="vacio">Todavía no hay reseñas. Cuando un cliente te escriba algo bonito, toca «+ Nueva» y súbelo.</li>';
}

$('lista-resenas').addEventListener('click', async (e) => {
  const fila = e.target.closest('[data-id]');
  if (!fila) return;
  const r = resenas.find((x) => String(x.id) === fila.dataset.id);
  if (e.target.closest('[data-resena-editar]')) return abrirResena(r);
  if (e.target.closest('[data-resena-visible]')) {
    try {
      await api.guardarResena({ visible: !r.visible }, r.id);
      r.visible = !r.visible;
      pintarResenasAdmin();
      aviso(r.visible ? 'La reseña se ve en la tienda.' : 'Reseña oculta.');
    } catch (fallo) { console.error(fallo); aviso('No se pudo guardar el cambio.'); }
  }
});

function pintarEstrellasSelector() {
  $('r-estrellas').querySelectorAll('button').forEach((b) => {
    const activa = Number(b.dataset.n) <= estrellasElegidas;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-checked', String(Number(b.dataset.n) === estrellasElegidas));
  });
}
$('r-estrellas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-n]');
  if (!b) return;
  estrellasElegidas = Number(b.dataset.n);
  pintarEstrellasSelector();
});

function pintarFotoResena() {
  const tiene = !!resenaFoto.url;
  $('r-foto-vista').classList.toggle('oculto', !tiene);
  if (tiene) $('r-foto-vista').src = resenaFoto.url;
  $('r-foto-quitar').classList.toggle('oculto', !tiene);
  $('r-foto-texto').textContent = tiene ? 'Cambiar foto' : 'Agregar foto';
}

function abrirResena(r = null) {
  resenaEditando = r;
  if (resenaFoto.blob) URL.revokeObjectURL(resenaFoto.url);
  resenaFoto = { url: r?.foto || '', blob: null };
  resenaFotoQuitada = '';
  estrellasElegidas = r?.estrellas || 5;
  $('resena-titulo').textContent = r ? 'Editar reseña' : 'Nueva reseña';
  $('r-nombre').value = r?.nombre || '';
  $('r-texto').value = r?.texto || '';
  $('r-visible').checked = r ? r.visible : true;
  $('r-producto').innerHTML = '<option value="">Ninguno</option>' + productos
    .map((p) => `<option value="${esc(p.codigo)}">${esc(p.nombre)} (${esc(p.codigo)})</option>`).join('');
  $('r-producto').value = r?.producto_codigo || '';
  $('borrar-resena').classList.toggle('oculto', !r);
  $('resena-error').textContent = '';
  pintarEstrellasSelector();
  pintarFotoResena();
  mostrar('vista-resena-form');
}

$('nueva-resena').addEventListener('click', () => abrirResena());
$('volver-resena').addEventListener('click', () => mostrar('vista-resenas'));

$('r-foto').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    const blob = await comprimir(archivo);
    if (resenaFoto.blob) URL.revokeObjectURL(resenaFoto.url);
    else if (resenaFoto.url) resenaFotoQuitada = resenaFoto.url;
    resenaFoto = { url: URL.createObjectURL(blob), blob };
    pintarFotoResena();
  } catch (fallo) { console.error(fallo); aviso('No se pudo leer la foto.'); }
});

$('r-foto-quitar').addEventListener('click', () => {
  if (resenaFoto.blob) URL.revokeObjectURL(resenaFoto.url);
  else if (resenaFoto.url) resenaFotoQuitada = resenaFoto.url;
  resenaFoto = { url: '', blob: null };
  pintarFotoResena();
});

$('form-resena').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('resena-error');
  const datos = {
    nombre: $('r-nombre').value.trim(),
    texto: $('r-texto').value.trim(),
    estrellas: estrellasElegidas,
    producto_codigo: $('r-producto').value || null,
    visible: $('r-visible').checked,
  };
  if (!datos.nombre) return (error.textContent = 'Falta el nombre del cliente.');
  if (!datos.texto) return (error.textContent = 'Falta el comentario.');
  error.textContent = '';
  const boton = $('guardar-resena');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    if (resenaFoto.blob) {
      boton.textContent = 'Subiendo foto…';
      datos.foto = await api.subirArchivo(resenaFoto.blob, `resenas/${Date.now()}.${resenaFoto.blob.type === 'image/webp' ? 'webp' : 'jpg'}`);
    } else datos.foto = resenaFoto.url;
    const guardada = await api.guardarResena(datos, resenaEditando?.id);
    if (resenaFotoQuitada) api.borrarFotos([resenaFotoQuitada]).catch(console.error);
    if (resenaEditando) Object.assign(resenaEditando, guardada);
    else resenas.unshift(guardada);
    pintarResenasAdmin();
    mostrar('vista-resenas');
    aviso(resenaEditando ? 'Reseña actualizada.' : 'Reseña publicada. ¡Gracias, cliente feliz!');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar reseña';
  }
});

$('borrar-resena').addEventListener('click', async () => {
  if (!resenaEditando || !confirm(`¿Borrar la reseña de ${resenaEditando.nombre}? Si solo quieres esconderla, apaga «Mostrar en la tienda».`)) return;
  try {
    await api.borrarResena(resenaEditando.id);
    if (resenaEditando.foto) api.borrarFotos([resenaEditando.foto]).catch(console.error);
    resenas = resenas.filter((r) => r.id !== resenaEditando.id);
    pintarResenasAdmin();
    mostrar('vista-resenas');
    aviso('Reseña borrada.');
  } catch (fallo) { console.error(fallo); aviso('No se pudo borrar la reseña.'); }
});

// =============================================================
// Lookbook
// =============================================================
let looks = [];
let lookEditando = null;
let lookFoto = { url: '', blob: null };
let lookFotoAnterior = '';
let puntos = [];   // [{ codigo, x, y }]

async function cargarLooks() {
  try { looks = await api.looks(); } catch (e) { console.error(e); looks = []; }
  pintarLooksAdmin();
}

function pintarLooksAdmin() {
  $('conteo-looks').textContent = `(${looks.length})`;
  $('lista-looks').innerHTML = looks.length ? looks.map((l) => `
    <li class="fila-producto ${l.visible ? '' : 'apagado'}" data-id="${l.id}">
      <img src="${esc(l.foto)}" alt="" loading="lazy">
      <div class="datos">
        <strong>${esc(l.titulo || 'Look sin título')}</strong>
        <small>${(l.piezas || []).length} ${(l.piezas || []).length === 1 ? 'pieza marcada' : 'piezas marcadas'}</small>
      </div>
      <div class="controles">
        <button type="button" class="mini" data-look-visible aria-pressed="${l.visible}">${l.visible ? 'Visible' : 'Oculto'}</button>
        <button type="button" class="boton boton-claro boton-chico" data-look-editar>Editar</button>
      </div>
    </li>`).join('') : '<li class="vacio">Todavía no hay looks. Toca «+ Nuevo» y sube una foto con modelo.</li>';
}

$('lista-looks').addEventListener('click', async (e) => {
  const fila = e.target.closest('[data-id]');
  if (!fila) return;
  const l = looks.find((x) => String(x.id) === fila.dataset.id);
  if (e.target.closest('[data-look-editar]')) return abrirLook(l);
  if (e.target.closest('[data-look-visible]')) {
    try {
      await api.guardarLook({ visible: !l.visible }, l.id);
      l.visible = !l.visible;
      pintarLooksAdmin();
      aviso(l.visible ? 'El look se ve en la tienda.' : 'Look oculto.');
    } catch (fallo) { console.error(fallo); aviso('No se pudo guardar el cambio.'); }
  }
});

function abrirLook(l = null) {
  lookEditando = l;
  if (lookFoto.blob) URL.revokeObjectURL(lookFoto.url);
  lookFoto = { url: l?.foto || '', blob: null };
  lookFotoAnterior = '';
  puntos = (l?.piezas || []).map((p) => ({ ...p }));
  $('look-titulo-form').textContent = l ? 'Editar look' : 'Nuevo look';
  $('look-titulo').value = l?.titulo || '';
  $('look-texto').value = l?.texto || '';
  $('look-visible').checked = l ? l.visible : true;
  $('borrar-look').classList.toggle('oculto', !l);
  $('look-error').textContent = '';
  pintarEditorLook();
  mostrar('vista-look-form');
}

$('nuevo-look').addEventListener('click', () => abrirLook());
$('volver-look').addEventListener('click', () => mostrar('vista-looks'));

const opcionesProductos = () => '<option value="">Elige el producto…</option>' + productos
  .map((p) => `<option value="${esc(p.codigo)}">${esc(p.nombre)} (${esc(p.codigo)})</option>`).join('');

function pintarEditorLook() {
  const hayFoto = !!lookFoto.url;
  $('editor-look').classList.toggle('oculto', !hayFoto);
  $('look-foto-texto').textContent = hayFoto ? 'Cambiar foto' : 'Elegir foto';
  $('look-instrucciones').textContent = hayFoto
    ? 'Toca la foto donde está cada pieza para poner un punto. Arrastra un punto para moverlo.'
    : 'Primero elige una foto.';
  if (hayFoto && $('look-imagen').getAttribute('src') !== lookFoto.url) $('look-imagen').src = lookFoto.url;
  $('editor-look').querySelectorAll('.punto-editor').forEach((el) => el.remove());
  puntos.forEach((p, i) => $('editor-look').insertAdjacentHTML('beforeend',
    `<button type="button" class="punto-editor" data-i="${i}" style="left:${p.x}%;top:${p.y}%" aria-label="Punto ${i + 1}">${i + 1}</button>`));
  $('lista-puntos').innerHTML = puntos.map((p, i) => `
    <li data-i="${i}">
      <span class="numero-punto">${i + 1}</span>
      <select data-i="${i}" aria-label="Producto del punto ${i + 1}">${opcionesProductos()}</select>
      <button type="button" class="enlace-simple" data-quitar-punto="${i}">Quitar</button>
    </li>`).join('');
  $('lista-puntos').querySelectorAll('select').forEach((sel) => { sel.value = puntos[Number(sel.dataset.i)].codigo || ''; });
}

$('lista-puntos').addEventListener('change', (e) => {
  const sel = e.target.closest('select');
  if (sel) puntos[Number(sel.dataset.i)].codigo = sel.value;
});
$('lista-puntos').addEventListener('click', (e) => {
  const q = e.target.closest('[data-quitar-punto]');
  if (!q) return;
  puntos.splice(Number(q.dataset.quitarPunto), 1);
  pintarEditorLook();
});

// Tocar la foto agrega un punto; arrastrar un punto lo mueve
(() => {
  const editor = $('editor-look');
  let arrastrando = null;
  const posicion = (e) => {
    const r = $('look-imagen').getBoundingClientRect();
    return {
      x: Math.round(Math.min(98, Math.max(2, ((e.clientX - r.left) / r.width) * 100)) * 10) / 10,
      y: Math.round(Math.min(98, Math.max(2, ((e.clientY - r.top) / r.height) * 100)) * 10) / 10,
    };
  };
  editor.addEventListener('pointerdown', (e) => {
    const punto = e.target.closest('.punto-editor');
    if (punto) {
      arrastrando = { i: Number(punto.dataset.i), el: punto, inicio: [e.clientX, e.clientY], movio: false };
      punto.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.target !== $('look-imagen')) return;
    const { x, y } = posicion(e);
    puntos.push({ codigo: '', x, y });
    pintarEditorLook();
    const ultimo = $('lista-puntos').querySelector(`select[data-i="${puntos.length - 1}"]`);
    ultimo?.focus();
    ultimo?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  editor.addEventListener('pointermove', (e) => {
    if (!arrastrando) return;
    if (Math.hypot(e.clientX - arrastrando.inicio[0], e.clientY - arrastrando.inicio[1]) > 4) arrastrando.movio = true;
    const { x, y } = posicion(e);
    Object.assign(puntos[arrastrando.i], { x, y });
    arrastrando.el.style.left = `${x}%`;
    arrastrando.el.style.top = `${y}%`;
  });
  const soltar = () => {
    if (!arrastrando) return;
    if (!arrastrando.movio) $('lista-puntos').querySelector(`select[data-i="${arrastrando.i}"]`)?.focus();
    arrastrando = null;
  };
  editor.addEventListener('pointerup', soltar);
  editor.addEventListener('pointercancel', soltar);
})();

$('look-foto').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    const blob = await comprimir(archivo);
    if (lookFoto.blob) URL.revokeObjectURL(lookFoto.url);
    else if (lookFoto.url) lookFotoAnterior = lookFoto.url;
    lookFoto = { url: URL.createObjectURL(blob), blob };
    if (puntos.length) aviso('Foto cambiada: revisa que los puntos sigan en su sitio.');
    pintarEditorLook();
  } catch (fallo) { console.error(fallo); aviso('No se pudo leer la foto.'); }
});

$('form-look').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('look-error');
  if (!lookFoto.url) return (error.textContent = 'Elige una foto con modelo.');
  const piezas = puntos.filter((p) => p.codigo);
  if (!piezas.length) return (error.textContent = 'Pon al menos un punto y elige su producto.');
  if (piezas.length < puntos.length) return (error.textContent = 'Hay puntos sin producto: elige uno o quítalos.');
  error.textContent = '';
  const boton = $('guardar-look');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    const datos = { titulo: $('look-titulo').value.trim(), texto: $('look-texto').value.trim(), visible: $('look-visible').checked, piezas };
    if (lookFoto.blob) {
      boton.textContent = 'Subiendo foto…';
      datos.foto = await api.subirArchivo(lookFoto.blob, `lookbook/${Date.now()}.${lookFoto.blob.type === 'image/webp' ? 'webp' : 'jpg'}`);
    } else datos.foto = lookFoto.url;
    const guardado = await api.guardarLook(datos, lookEditando?.id);
    if (lookFotoAnterior && !fotosEnUso().has(lookFotoAnterior)) api.borrarFotos([lookFotoAnterior]).catch(console.error);
    if (lookEditando) Object.assign(lookEditando, guardado);
    else looks.unshift(guardado);
    pintarLooksAdmin();
    mostrar('vista-looks');
    aviso(lookEditando ? 'Look actualizado.' : 'Look publicado.');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar look';
  }
});

$('borrar-look').addEventListener('click', async () => {
  if (!lookEditando || !confirm('¿Borrar este look? Si solo quieres esconderlo, apaga «Mostrar en la tienda».')) return;
  try {
    await api.borrarLook(lookEditando.id);
    looks = looks.filter((l) => l.id !== lookEditando.id);
    if (lookEditando.foto && !fotosEnUso().has(lookEditando.foto)) api.borrarFotos([lookEditando.foto]).catch(console.error);
    pintarLooksAdmin();
    mostrar('vista-looks');
    aviso('Look borrado.');
  } catch (fallo) { console.error(fallo); aviso('No se pudo borrar el look.'); }
});

// =============================================================
// Categorías y temporadas (pestaña «Tienda»)
// =============================================================
const slugDe = (texto) => String(texto).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'seccion';
const contarEnCategoria = (nombre) => productos.filter((p) => p.categoria === nombre).length;
const contarEnTemporada = (id) => productos.filter((p) => (p.temporada_ids || []).includes(id)).length;

document.querySelectorAll('[data-volver-tienda]').forEach((b) => b.addEventListener('click', () => mostrar('vista-tienda')));

// ----- Categorías -----
let categoriaEditando = null;

function pintarCategoriasAdmin() {
  $('lista-categorias').innerHTML = categorias.map((c, i) => `
    <li class="${c.visible ? '' : 'apagado'}" data-id="${c.id}">
      <span class="ls-emoji" aria-hidden="true">${esc(c.emoji || '🛍️')}</span>
      <div class="ls-datos"><strong>${esc(c.nombre)}</strong><small>${esc(c.prefijo)} · ${contarEnCategoria(c.nombre)} productos${c.visible ? '' : ' · oculta'}</small></div>
      <div class="ls-acciones">
        <button type="button" data-mover-cat="-1" aria-label="Subir ${esc(c.nombre)}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-mover-cat="1" aria-label="Bajar ${esc(c.nombre)}" ${i === categorias.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="boton boton-claro boton-chico" data-editar-cat>Editar</button>
      </div>
    </li>`).join('') || '<li class="vacio">No hay categorías.</li>';
}

$('lista-categorias').addEventListener('click', async (e) => {
  const fila = e.target.closest('[data-id]');
  if (!fila) return;
  const i = categorias.findIndex((c) => String(c.id) === fila.dataset.id);
  if (e.target.closest('[data-editar-cat]')) return abrirCategoria(categorias[i]);
  const mover = e.target.closest('[data-mover-cat]');
  if (!mover) return;
  const j = i + Number(mover.dataset.moverCat);
  if (j < 0 || j >= categorias.length) return;
  [categorias[i], categorias[j]] = [categorias[j], categorias[i]];
  pintarCategoriasAdmin();
  try {
    await Promise.all(categorias.map((c, k) => (c.orden === (k + 1) * 10 ? null
      : api.guardarCategoria({ orden: (c.orden = (k + 1) * 10) }, c.id))));
    llenarSelects();
    aviso('Orden guardado: así se ve en el menú de la tienda.');
  } catch (fallo) { console.error(fallo); aviso('No se pudo guardar el orden.'); }
});

function abrirCategoria(c = null) {
  categoriaEditando = c;
  $('categoria-titulo-form').textContent = c ? 'Editar categoría' : 'Nueva categoría';
  $('c-emoji').value = c?.emoji || '';
  $('c-nombre').value = c?.nombre || '';
  $('c-texto').value = c?.texto || '';
  $('c-prefijo').value = c?.prefijo || '';
  $('c-prefijo').disabled = !!c && contarEnCategoria(c.nombre) > 0;   // no cambiar letras si ya hay códigos
  $('c-visible').checked = c ? c.visible : true;
  $('borrar-categoria').classList.toggle('oculto', !c);
  $('categoria-error').textContent = '';
  mostrar('vista-categoria-form');
}
$('nueva-categoria').addEventListener('click', () => abrirCategoria());

// Sugerir las letras del código a partir del nombre
$('c-nombre').addEventListener('input', () => {
  if (categoriaEditando || $('c-prefijo').dataset.tocado) return;
  $('c-prefijo').value = slugDe($('c-nombre').value).replace(/-/g, '').slice(0, 2).toUpperCase();
});
$('c-prefijo').addEventListener('input', () => {
  $('c-prefijo').dataset.tocado = '1';
  $('c-prefijo').value = $('c-prefijo').value.toUpperCase().replace(/[^A-Z]/g, '');
});

$('form-categoria').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('categoria-error');
  const datos = {
    nombre: $('c-nombre').value.trim(),
    emoji: $('c-emoji').value.trim() || '🛍️',
    texto: $('c-texto').value.trim(),
    prefijo: $('c-prefijo').value.trim().toUpperCase(),
    visible: $('c-visible').checked,
  };
  if (!datos.nombre) return (error.textContent = 'Falta el nombre.');
  if (!/^[A-Z]{2,3}$/.test(datos.prefijo)) return (error.textContent = 'Las letras del código deben ser 2 o 3 letras, sin acentos (ej.: PE).');
  if (categorias.some((c) => c !== categoriaEditando && c.nombre.toLowerCase() === datos.nombre.toLowerCase()))
    return (error.textContent = 'Ya hay una categoría con ese nombre.');
  if (categorias.some((c) => c !== categoriaEditando && c.prefijo === datos.prefijo))
    return (error.textContent = `Las letras ${datos.prefijo} ya las usa otra categoría.`);
  if (!categoriaEditando) {
    datos.slug = slugDe(datos.nombre);
    datos.orden = (Math.max(0, ...categorias.map((c) => c.orden || 0)) + 10);
  }
  if (categoriaEditando && contarEnCategoria(categoriaEditando.nombre) > 0) delete datos.prefijo;
  error.textContent = '';
  const boton = $('guardar-categoria');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    const nombreAnterior = categoriaEditando?.nombre;
    const guardada = await api.guardarCategoria(datos, categoriaEditando?.id);
    if (categoriaEditando) {
      // los productos se actualizan solos en Supabase; aquí también, para que la lista coincida
      if (nombreAnterior !== guardada.nombre) productos.forEach((p) => { if (p.categoria === nombreAnterior) p.categoria = guardada.nombre; });
      Object.assign(categoriaEditando, guardada);
    } else categorias.push(guardada);
    llenarSelects(); pintarCategoriasAdmin(); pintarLista();
    mostrar('vista-tienda');
    aviso(categoriaEditando ? 'Categoría actualizada.' : 'Categoría creada. Ya puedes poner productos en ella.');
  } catch (fallo) {
    console.error(fallo);
    error.textContent = fallo?.code === '23505' ? 'Ese nombre o esas letras ya existen.' : 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar categoría';
  }
});

$('borrar-categoria').addEventListener('click', async () => {
  const c = categoriaEditando;
  if (!c) return;
  const n = contarEnCategoria(c.nombre);
  if (n) { $('categoria-error').textContent = `Tiene ${n} ${n === 1 ? 'producto' : 'productos'}. Muévelos a otra categoría o bórralos primero. Si solo quieres esconderla, apaga «Mostrar en la tienda».`; return; }
  if (categorias.length === 1) { $('categoria-error').textContent = 'Tiene que quedar al menos una categoría.'; return; }
  if (!confirm(`¿Borrar la categoría «${c.nombre}»?`)) return;
  try {
    await api.borrarCategoria(c.id);
    categorias = categorias.filter((x) => x.id !== c.id);
    llenarSelects(); pintarCategoriasAdmin();
    mostrar('vista-tienda');
    aviso('Categoría borrada.');
  } catch (fallo) {
    console.error(fallo);
    $('categoria-error').textContent = fallo?.code === '23503' ? 'Todavía tiene productos: muévelos primero.' : 'No se pudo borrar.';
  }
});

// ----- Temporadas -----
let temporadaEditando = null;
let marcadosTemporada = new Set();

function pintarTemporadasAdmin() {
  $('lista-temporadas').innerHTML = temporadas.map((t) => `
    <li class="${t.visible ? '' : 'apagado'}" data-id="${t.id}">
      <span class="ls-emoji" aria-hidden="true">${esc(t.emoji || '✨')}</span>
      <div class="ls-datos"><strong>${esc(t.nombre)}</strong><small>${contarEnTemporada(t.id)} productos · ${t.visible ? 'visible' : 'oculta'}</small></div>
      <div class="ls-acciones">
        <button type="button" class="mini" data-visible-temp aria-pressed="${t.visible}">${t.visible ? 'Visible' : 'Oculta'}</button>
        <button type="button" class="boton boton-claro boton-chico" data-editar-temp>Editar</button>
      </div>
    </li>`).join('') || '<li class="vacio">Todavía no hay temporadas. Toca «+ Nueva».</li>';
}

$('lista-temporadas').addEventListener('click', async (e) => {
  const fila = e.target.closest('[data-id]');
  if (!fila) return;
  const t = temporadas.find((x) => String(x.id) === fila.dataset.id);
  if (e.target.closest('[data-editar-temp]')) return abrirTemporada(t);
  if (e.target.closest('[data-visible-temp]')) {
    try {
      await api.guardarTemporada({ visible: !t.visible }, t.id);
      t.visible = !t.visible;
      pintarTemporadasAdmin();
      aviso(t.visible ? `${t.nombre} ya se ve en la tienda.` : `${t.nombre} quedó oculta.`);
    } catch (fallo) { console.error(fallo); aviso('No se pudo guardar el cambio.'); }
  }
});

function pintarProductosTemporada() {
  const q = $('t-buscar').value.trim().toLowerCase();
  const lista = productos.filter((p) => !q || (p.nombre + ' ' + p.codigo).toLowerCase().includes(q));
  $('t-productos').innerHTML = lista.map((p) => `
    <label class="fila-marcar">
      <input type="checkbox" value="${p.id}" ${marcadosTemporada.has(p.id) ? 'checked' : ''}>
      <img src="${esc(p.fotos?.[0] || FOTO_VACIA)}" alt="" loading="lazy">
      <span><strong>${esc(p.nombre)}</strong><small>${esc(p.codigo)} · ${esc(p.categoria || '')}</small></span>
    </label>`).join('') || '<p class="ayuda">No hay productos con ese nombre.</p>';
}
$('t-buscar').addEventListener('input', pintarProductosTemporada);
$('t-productos').addEventListener('change', (e) => {
  const c = e.target.closest('input[type="checkbox"]');
  if (!c) return;
  const id = Number(c.value);
  if (c.checked) marcadosTemporada.add(id); else marcadosTemporada.delete(id);
});

function abrirTemporada(t = null) {
  temporadaEditando = t;
  $('temporada-titulo-form').textContent = t ? 'Editar temporada' : 'Nueva temporada';
  $('t-emoji').value = t?.emoji || '';
  $('t-nombre').value = t?.nombre || '';
  $('t-descripcion').value = t?.descripcion || '';
  $('t-visible').checked = t ? t.visible : true;
  $('t-buscar').value = '';
  marcadosTemporada = new Set(t ? productos.filter((p) => (p.temporada_ids || []).includes(t.id)).map((p) => p.id) : []);
  pintarProductosTemporada();
  $('borrar-temporada').classList.toggle('oculto', !t);
  $('temporada-error').textContent = '';
  mostrar('vista-temporada-form');
}
$('nueva-temporada').addEventListener('click', () => abrirTemporada());

// Pone o quita la temporada en los productos que cambiaron
async function aplicarTemporadaAProductos(temporadaId, debenTenerla) {
  const cambios = [];
  productos.forEach((p) => {
    const ids = p.temporada_ids || [];
    const tiene = ids.includes(temporadaId);
    const debe = debenTenerla.has(p.id);
    if (tiene === debe) return;
    const nuevos = debe ? [...ids, temporadaId] : ids.filter((x) => x !== temporadaId);
    cambios.push(api.cambiar(p.id, { temporada_ids: nuevos }).then(() => { p.temporada_ids = nuevos; }));
  });
  await Promise.all(cambios);
}

$('form-temporada').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('temporada-error');
  const datos = {
    nombre: $('t-nombre').value.trim(),
    emoji: $('t-emoji').value.trim() || '✨',
    descripcion: $('t-descripcion').value.trim(),
    visible: $('t-visible').checked,
  };
  if (!datos.nombre) return (error.textContent = 'Falta el nombre.');
  const slug = slugDe(datos.nombre);
  if (temporadas.some((t) => t !== temporadaEditando && t.slug === slug)) return (error.textContent = 'Ya hay una temporada con ese nombre.');
  if (!temporadaEditando || temporadaEditando.slug !== slug) datos.slug = slug;
  if (!temporadaEditando) datos.orden = Math.max(0, ...temporadas.map((t) => t.orden || 0)) + 10;
  error.textContent = '';
  const boton = $('guardar-temporada');
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    const guardada = await api.guardarTemporada(datos, temporadaEditando?.id);
    if (temporadaEditando) Object.assign(temporadaEditando, guardada); else temporadas.push(guardada);
    boton.textContent = 'Actualizando productos…';
    await aplicarTemporadaAProductos(guardada.id, marcadosTemporada);
    pintarTemporadasAdmin(); pintarLista();
    mostrar('vista-tienda');
    aviso(temporadaEditando ? 'Temporada actualizada.' : `Temporada «${guardada.nombre}» creada.`);
  } catch (fallo) {
    console.error(fallo);
    error.textContent = fallo?.code === '23505' ? 'Ya hay una temporada con ese nombre.' : 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.';
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar temporada';
  }
});

$('borrar-temporada').addEventListener('click', async () => {
  const t = temporadaEditando;
  if (!t || !confirm(`¿Borrar la temporada «${t.nombre}»? Los productos no se borran: solo salen de este apartado. Si la vas a usar el próximo año, mejor apágala.`)) return;
  try {
    await aplicarTemporadaAProductos(t.id, new Set());
    await api.borrarTemporada(t.id);
    temporadas = temporadas.filter((x) => x.id !== t.id);
    pintarTemporadasAdmin(); pintarLista();
    mostrar('vista-tienda');
    aviso('Temporada borrada.');
  } catch (fallo) { console.error(fallo); $('temporada-error').textContent = 'No se pudo borrar.'; }
});

// =============================================================
// Precios: cambiar uno o muchos a la vez
// =============================================================
const cambiosPrecio = new Map();        // id → { precio, modo_precio } pendientes de guardar
let filtroPrecioCat = '';
const CLAVE_DESHACER = 'ross-precios-deshacer';

$('f-modo-precio').innerHTML = Object.entries(MODOS_PRECIO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const AYUDA_MODO = {
  fijo: 'La tienda muestra el precio tal cual: RD$ 1,500.',
  desde: 'La tienda muestra «Desde RD$ 1,500». Ideal para arreglos que cambian de precio según la flor o la temporada.',
  consultar: 'La tienda muestra «Consultar precio al privado» y no enseña el número. El cliente te escribe y tú le das el precio del día.',
};
function explicarModo() { $('f-modo-ayuda').textContent = AYUDA_MODO[$('f-modo-precio').value] || ''; }
$('f-modo-precio').addEventListener('change', explicarModo);

const valorPendiente = (p) => ({ precio: Number(p.precio), modo_precio: p.modo_precio || 'fijo', ...cambiosPrecio.get(p.id) });

function marcarCambio(p, campos) {
  const nuevo = { ...valorPendiente(p), ...campos };
  if (nuevo.precio === Number(p.precio) && nuevo.modo_precio === (p.modo_precio || 'fijo')) cambiosPrecio.delete(p.id);
  else cambiosPrecio.set(p.id, nuevo);
}

function llenarGruposAjuste() {
  const n = (lista) => ` (${lista.length})`;
  $('am-grupo').innerHTML = `<option value="todos">Todos los productos${n(productos)}</option>
    <optgroup label="Categoría">${categorias.map((c) =>
      `<option value="cat:${esc(c.nombre)}">${esc(c.emoji || '')} ${esc(c.nombre)}${n(productos.filter((p) => p.categoria === c.nombre))}</option>`).join('')}</optgroup>
    ${temporadas.length ? `<optgroup label="Temporada">${temporadas.map((t) =>
      `<option value="temp:${t.id}">${esc(t.emoji || '')} ${esc(t.nombre)}${n(productos.filter((p) => (p.temporada_ids || []).includes(t.id)))}</option>`).join('')}</optgroup>` : ''}
    <option value="visibles">Solo lo que está pintado abajo (búsqueda actual)</option>`;
}

function productosFiltradosPrecio() {
  const q = $('pr-buscar').value.trim().toLowerCase();
  return productos.filter((p) => (!filtroPrecioCat || p.categoria === filtroPrecioCat)
    && (!q || (p.nombre + ' ' + p.codigo).toLowerCase().includes(q)));
}

function pintarPrecios() {
  const grupoElegido = $('am-grupo').value;
  llenarGruposAjuste();
  if (grupoElegido && [...$('am-grupo').options].some((o) => o.value === grupoElegido)) $('am-grupo').value = grupoElegido;
  $('pr-chips').innerHTML = [['', 'Todas'], ...categorias.map((c) => [c.nombre, `${c.emoji || ''} ${c.nombre}`])]
    .map(([v, t]) => `<button type="button" class="chip" data-cat="${esc(v)}" aria-pressed="${filtroPrecioCat === v}">${esc(t.trim())}</button>`).join('');
  const lista = productosFiltradosPrecio();
  const grupos = categorias.map((c) => [c, lista.filter((p) => p.categoria === c.nombre)]).filter(([, l]) => l.length);
  const sinCat = lista.filter((p) => !categorias.some((c) => c.nombre === p.categoria));
  if (sinCat.length) grupos.push([{ nombre: 'Sin categoría', emoji: '❔' }, sinCat]);
  $('lista-precios').innerHTML = grupos.map(([c, l]) => `
    <h2 class="grupo-precios">${esc(c.emoji || '')} ${esc(c.nombre)} <small>${l.length}</small></h2>
    <ul class="lista-precios">${l.map(filaPrecio).join('')}</ul>`).join('')
    || '<p class="vacio">No hay productos con esa búsqueda.</p>';
  pintarBarraPrecios();
}

function filaPrecio(p) {
  const v = valorPendiente(p);
  const cambiado = cambiosPrecio.has(p.id);
  const antes = Number(p.precio);
  const dif = v.precio - antes;
  return `
    <li class="fila-precio${cambiado ? ' cambiado' : ''}${p.disponible ? '' : ' apagado'}" data-id="${p.id}">
      <img src="${esc(p.fotos?.[0] || FOTO_VACIA)}" alt="" loading="lazy">
      <div class="fp-datos">
        <strong>${esc(p.nombre)}</strong>
        <small>${esc(p.codigo)}${cambiado && dif ? ` · antes ${precio(antes)} <b class="${dif > 0 ? 'sube' : 'baja'}">${dif > 0 ? '▲' : '▼'} ${precio(Math.abs(dif))}</b>` : ''}</small>
      </div>
      <select class="fp-modo" aria-label="Cómo se muestra el precio de ${esc(p.nombre)}">
        ${Object.entries(MODOS_PRECIO).map(([m, t]) => `<option value="${m}" ${v.modo_precio === m ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <label class="fp-precio">
        <span>RD$</span>
        <input type="number" inputmode="numeric" min="0" step="1" value="${v.precio}" aria-label="Precio de ${esc(p.nombre)} en pesos">
      </label>
    </li>`;
}

function pintarBarraPrecios() {
  const n = cambiosPrecio.size;
  $('barra-precios').classList.toggle('oculto', !n);
  $('cuenta-cambios').textContent = `${n} ${n === 1 ? 'cambio' : 'cambios'} sin guardar`;
  let ultimo = null;
  try { ultimo = JSON.parse(localStorage.getItem(CLAVE_DESHACER) || 'null'); } catch { /* sin almacenamiento */ }
  const boton = $('deshacer-precios');
  boton.classList.toggle('oculto', !ultimo?.antes?.length || !!n);
  if (ultimo?.antes?.length) {
    const cuando = new Date(ultimo.fecha).toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    boton.textContent = `↩ Deshacer el último cambio (${ultimo.antes.length} ${ultimo.antes.length === 1 ? 'precio' : 'precios'}, ${cuando})`;
  }
}

// Actualiza solo la fila tocada, sin repintar (para no perder el teclado)
function refrescarFila(li, p) {
  const v = valorPendiente(p);
  li.classList.toggle('cambiado', cambiosPrecio.has(p.id));
  const dif = v.precio - Number(p.precio);
  li.querySelector('small').innerHTML = `${esc(p.codigo)}${cambiosPrecio.has(p.id) && dif ? ` · antes ${precio(Number(p.precio))} <b class="${dif > 0 ? 'sube' : 'baja'}">${dif > 0 ? '▲' : '▼'} ${precio(Math.abs(dif))}</b>` : ''}`;
  pintarBarraPrecios();
}

$('lista-precios').addEventListener('input', (e) => {
  const li = e.target.closest('[data-id]');
  if (!li || e.target.type !== 'number') return;
  const p = productos.find((x) => String(x.id) === li.dataset.id);
  const valor = e.target.value === '' ? Number(p.precio) : Math.max(0, Math.round(Number(e.target.value)));
  marcarCambio(p, { precio: valor });
  refrescarFila(li, p);
});
$('lista-precios').addEventListener('change', (e) => {
  const li = e.target.closest('[data-id]');
  if (!li || !e.target.classList.contains('fp-modo')) return;
  const p = productos.find((x) => String(x.id) === li.dataset.id);
  marcarCambio(p, { modo_precio: e.target.value });
  refrescarFila(li, p);
});
// Al tocar el número se selecciona todo, para escribir encima directo
$('lista-precios').addEventListener('focusin', (e) => { if (e.target.type === 'number') e.target.select(); });

$('pr-buscar').addEventListener('input', pintarPrecios);
$('pr-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  filtroPrecioCat = b.dataset.cat;
  pintarPrecios();
});

$('am-aplicar').addEventListener('click', () => {
  const error = $('am-error');
  const cantidad = Number($('am-cantidad').value);
  if (!(cantidad > 0)) return (error.textContent = 'Escribe cuánto quieres subir o bajar.');
  const sentido = Number(document.querySelector('input[name="am-sentido"]:checked').value);
  const porciento = $('am-unidad').value === '%';
  if (porciento && sentido < 0 && cantidad >= 100) return (error.textContent = 'No se puede bajar 100 % o más.');
  const paso = Number($('am-redondeo').value);
  const grupo = $('am-grupo').value;
  const elegidos = grupo === 'todos' ? productos
    : grupo === 'visibles' ? productosFiltradosPrecio()
    : grupo.startsWith('cat:') ? productos.filter((p) => p.categoria === grupo.slice(4))
    : productos.filter((p) => (p.temporada_ids || []).includes(Number(grupo.slice(5))));
  if (!elegidos.length) return (error.textContent = 'Ese grupo no tiene productos.');
  error.textContent = '';
  elegidos.forEach((p) => {
    const base = valorPendiente(p).precio;
    let nuevo = porciento ? base * (1 + sentido * cantidad / 100) : base + sentido * cantidad;
    nuevo = Math.max(0, Math.round(nuevo / paso) * paso);
    marcarCambio(p, { precio: nuevo });
  });
  // Mostrar justo ese grupo para revisar
  filtroPrecioCat = grupo.startsWith('cat:') ? grupo.slice(4) : (grupo === 'visibles' ? filtroPrecioCat : '');
  if (grupo !== 'visibles') $('pr-buscar').value = '';
  $('ajuste-masivo').open = false;
  pintarPrecios();
  aviso(`${elegidos.length} ${elegidos.length === 1 ? 'precio listo' : 'precios listos'} para revisar. Toca «Guardar» para aplicarlos.`);
  $('lista-precios').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('descartar-precios').addEventListener('click', () => {
  cambiosPrecio.clear();
  pintarPrecios();
  aviso('Cambios descartados.');
});

async function guardarPrecios(lista) {
  // lista: [{ p, precio, modo_precio }]
  await Promise.all(lista.map(({ p, precio: valor, modo_precio }) =>
    api.cambiar(p.id, { precio: valor, modo_precio }).then(() => { p.precio = valor; p.modo_precio = modo_precio; })));
}

$('guardar-precios').addEventListener('click', async () => {
  const boton = $('guardar-precios');
  const lista = [...cambiosPrecio].map(([id, v]) => ({ p: productos.find((x) => x.id === id), ...v }));
  const antes = lista.map(({ p }) => ({ id: p.id, precio: Number(p.precio), modo_precio: p.modo_precio || 'fijo' }));
  boton.disabled = true; boton.textContent = 'Guardando…';
  try {
    await guardarPrecios(lista);
    try { localStorage.setItem(CLAVE_DESHACER, JSON.stringify({ fecha: Date.now(), antes })); } catch { /* sin almacenamiento */ }
    cambiosPrecio.clear();
    pintarPrecios(); pintarLista();
    aviso(`Listo: ${lista.length} ${lista.length === 1 ? 'precio actualizado' : 'precios actualizados'} en la tienda.`);
  } catch (fallo) {
    console.error(fallo);
    // Lo que sí se guardó ya quedó en «productos»; quitamos esos de pendientes
    lista.forEach(({ p, precio: valor, modo_precio }) => { if (Number(p.precio) === valor && (p.modo_precio || 'fijo') === modo_precio) cambiosPrecio.delete(p.id); });
    pintarPrecios(); pintarLista();
    aviso('Algunos precios no se pudieron guardar. Revisa tu conexión y toca «Guardar» otra vez.');
  } finally {
    boton.disabled = false; boton.textContent = 'Guardar';
  }
});

$('deshacer-precios').addEventListener('click', async () => {
  let ultimo = null;
  try { ultimo = JSON.parse(localStorage.getItem(CLAVE_DESHACER) || 'null'); } catch { /* sin almacenamiento */ }
  const lista = (ultimo?.antes || []).map((a) => ({ p: productos.find((x) => x.id === a.id), precio: a.precio, modo_precio: a.modo_precio })).filter((x) => x.p);
  if (!lista.length || !confirm(`¿Volver ${lista.length} ${lista.length === 1 ? 'precio' : 'precios'} a como estaban antes del último cambio?`)) return;
  try {
    await guardarPrecios(lista);
    try { localStorage.removeItem(CLAVE_DESHACER); } catch { /* sin almacenamiento */ }
    pintarPrecios(); pintarLista();
    aviso('Precios devueltos a como estaban.');
  } catch (fallo) { console.error(fallo); aviso('No se pudo deshacer. Inténtalo de nuevo.'); }
});

window.addEventListener('beforeunload', (e) => { if (cambiosPrecio.size) { e.preventDefault(); e.returnValue = ''; } });

arrancar().catch((fallo) => {
  console.error(fallo);
  $('vista-cargando').innerHTML = '<p class="vacio">No se pudo conectar. Revisa tu internet y recarga la página.</p>';
  mostrar('vista-cargando');
});
