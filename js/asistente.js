// Asistente de regalos de ROSS CREATIONS: entiende presupuesto, para quién es, la ocasión y el tipo de producto,
// y responde con productos reales de la tienda (y combinaciones que caben en el presupuesto). Sin IA externa: gratis.
import { obtenerProductos, esc, precio, precioDe, enlace, FOTO_VACIA } from './datos.js?v=8fa3c9f6';
import { WHATSAPP } from './config.js?v=8fa3c9f6';
import { crearHoja, abrirHoja, agregarAlPedido, abrirVistaRapida, aviso, registrarProductos } from './interaccion.js?v=8fa3c9f6';

// ---------------- texto
const normal = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9ñ$.,\s]/g, ' ').replace(/\s+/g, ' ').trim();
const tiene = (t, palabras) => palabras.some((p) => new RegExp(`(^|[^a-z])${p}`).test(t));

// ---------------- números y presupuesto
const UNIDADES = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, ciento: 100,
  doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
function palabrasANumeros(t) {
  // «cinco mil quinientos» → «5500», «dos mil» → «2000», «mil» → «1000»
  return t.replace(/((?:\b(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|cien|ciento)\b\s*(?:y\s*)?)*)\bmil\b((?:\s*(?:y\s*)?\b(?:cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|cincuenta|veinte|treinta|cuarenta)\b)*)/g,
    (_, antes, despues) => {
      const suma = (s) => (s || '').trim().split(/\s+|y/).filter(Boolean).reduce((a, w) => a + (UNIDADES[w] || 0), 0);
      return String((suma(antes) || 1) * 1000 + suma(despues));
    });
}
function numeros(t) {
  const out = [];
  const re = /(?:rd\$?|\$)?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|mil|lucas?|pesos)?/g;
  let m;
  while ((m = re.exec(t))) {
    let v = m[1];
    v = /[.,]\d{3}\b/.test(v) ? Number(v.replace(/[.,]/g, '')) : Number(v.replace(',', '.'));
    if (m[2] && /^(k|mil|luca)/.test(m[2])) v *= 1000;
    if (v < 100 && !m[2]) continue;                      // «2 rosas», «12» no son pesos
    if (v >= 100) out.push({ valor: Math.round(v), pos: m.index });
  }
  return out;
}
function presupuesto(t) {
  t = t.replace(/(\d+(?:[.,]\d+)?)\s*(mil|k|lucas?)\b/g, (_, n) => String(Math.round(parseFloat(n.replace(',', '.')) * 1000)));
  const n = numeros(palabrasANumeros(t));
  if (!n.length) return null;
  if (n.length >= 2 && /\bentre\b/.test(t)) return { min: Math.min(n[0].valor, n[1].valor), max: Math.max(n[0].valor, n[1].valor), modo: 'rango' };
  const v = n[0].valor; const antes = t.slice(0, n[0].pos);
  if (/(mas de|desde|minimo|a partir de|arriba de)\s*$/.test(antes)) return { min: v, max: Infinity, modo: 'desde' };
  if (/(menos de|hasta|maximo|no mas de|por debajo de|tope)\s*$/.test(antes)) return { min: 0, max: v, modo: 'hasta' };
  if (/(cuesta|cuestan|precio|valor|como de|alrededor de|de unos|cerca de|aprox)/.test(antes) || /\bde\s*$/.test(antes) && !/(regalo|algo|combo)/.test(t))
    return { min: v * 0.8, max: v * 1.15, modo: 'cerca' };
  return { min: 0, max: v, modo: 'hasta' };
}

// ---------------- rasgos de cada producto
const RASGOS = {
  flor: ['ramo', 'rosa', 'flor', 'girasol', 'bouquet', 'lirio', 'tulip', 'floral'],
  eterna: ['eterna'],
  bandeja: ['bandeja', 'charcut', 'picadera', 'fruta', 'desayuno', 'acetato', 'combo'],
  bebida: ['bebida', 'cerveza', 'vino', 'whisky', 'ron', 'corona', 'extra viejo', 'trago', 'botella', 'champan', 'licor'],
  accesorio: ['cadena', 'collar', 'pulsera', 'brazalete', 'anillo', 'arete', 'topo', 'choker', 'dije', 'joya', 'acero'],
  souvenir: ['termo', 'llavero', 'taza', 'souvenir', 'onzas', 'vaso'],
  globo: ['globo', 'burbuja'],
  peluche: ['peluche', 'oso', 'osito'],
  bebe: ['bebe', 'baby', 'nacimiento'],
  graduacion: ['gradua', 'birrete'],
  papa: ['papa', 'padre', 'caballero', 'hombre'],
  mama: ['mama', 'madre'],
  cumple: ['cumple', 'feliz cumple', 'birthday'],
  amor: ['amor', 'corazon', 'aniversario', 'te amo', 'novia', 'love', 'princesa'],
  dinero: ['dinero'],
  personal: ['inicial', 'nombre', 'personaliz'],
};
function rasgosDe(p) {
  const t = normal(`${p.nombre} ${p.descripcion || ''} ${p.categoria || ''}`);
  const r = new Set(Object.entries(RASGOS).filter(([, ps]) => ps.some((w) => t.includes(w))).map(([k]) => k));
  const cat = normal(p.categoria);
  if (cat.includes('floral') || cat.includes('flor')) r.add('flor');
  if (cat.includes('eterna')) r.add('eterna');
  if (cat.includes('bandeja') || cat.includes('charcut')) r.add('bandeja');
  if (cat.includes('accesorio')) r.add('accesorio');
  if (cat.includes('souvenir')) r.add('souvenir');
  if (cat.includes('globo')) r.add('globo');
  return r;
}
const grupoDe = (r) => ['bebe', 'graduacion', 'eterna', 'flor', 'bandeja', 'accesorio', 'souvenir', 'globo'].find((g) => r.has(g)) || 'otro';

// ---------------- para quién / ocasión / tipo
const PERFILES = {
  novio: { palabras: ['novio', 'esposo', 'marido', 'mi hombre', 'el novio', 'pareja hombre', 'enamorado'], etiqueta: 'tu novio', pesos: { bebida: 4, bandeja: 3.5, souvenir: 3, dinero: 2, accesorio: 0.5, eterna: 1, globo: 1, cumple: 0.5, flor: -2, peluche: -1, bebe: -9, mama: -3 } },
  papa: { palabras: ['papa', 'padre', 'abuelo', 'suegro', 'dia de los padres', 'dia del padre'], etiqueta: 'papá', pesos: { papa: 5, bebida: 3.5, bandeja: 3, souvenir: 2.5, flor: -2, peluche: -2, bebe: -9, mama: -4, amor: -1 } },
  hombre: { palabras: ['amigo', 'hermano', 'primo', 'jefe', 'companero', 'hombre', 'caballero'], etiqueta: 'él', pesos: { bebida: 3, bandeja: 3, souvenir: 3, papa: 1, flor: -1.5, peluche: -1, bebe: -9, mama: -3, amor: -2 } },
  novia: { palabras: ['novia', 'esposa', 'mi mujer', 'mi amor', 'enamorada', 'pareja'], etiqueta: 'tu novia', pesos: { flor: 3, eterna: 3, amor: 3, accesorio: 2.5, peluche: 2, globo: 1, bandeja: 1, bebe: -9, papa: -4, mama: -1, bebida: -0.5 } },
  mama: { palabras: ['mama', 'madre', 'abuela', 'suegra', 'dia de las madres', 'tia'], etiqueta: 'mamá', pesos: { mama: 4, flor: 3, eterna: 2.5, bandeja: 2, accesorio: 1.5, globo: 1, bebe: -9, papa: -4, amor: -0.5 } },
  mujer: { palabras: ['amiga', 'hermana', 'prima', 'jefa', 'companera', 'maestra', 'profesora', 'mujer', 'ella', 'hija'], etiqueta: 'ella', pesos: { flor: 2.5, eterna: 2.5, accesorio: 3, globo: 1, bandeja: 1.5, souvenir: 1, bebe: -9, papa: -4, amor: -1 } },
  bebe: { palabras: ['bebe', 'baby', 'nacimiento', 'baby shower', 'recien nacid', 'nueva mama'], etiqueta: 'el bebé', pesos: { bebe: 8, globo: 2, peluche: 2, flor: 0.5 } },
};
const OCASIONES = {
  cumple: { palabras: ['cumple', 'cumpleano', 'birthday'], etiqueta: 'su cumpleaños', pesos: { cumple: 4, globo: 2.5, bandeja: 1.5 } },
  amor: { palabras: ['aniversario', 'san valentin', '14 de febrero', 'enamorad', 'romantic', 'amor', 'te amo'], etiqueta: 'una ocasión romántica', pesos: { amor: 4, flor: 2, eterna: 2, peluche: 2 } },
  graduacion: { palabras: ['gradua', 'graduacion', 'se graduo', 'titulo'], etiqueta: 'su graduación', pesos: { graduacion: 8, flor: 2, globo: 1.5 } },
  perdon: { palabras: ['perdon', 'disculpa', 'me pelee', 'reconcilia', 'arreglar las cosas'], etiqueta: 'pedir perdón', pesos: { flor: 3, amor: 3, eterna: 2, peluche: 2 } },
  madres: { palabras: ['dia de las madres', 'dia de la madre'], etiqueta: 'el Día de las Madres', pesos: { mama: 5, flor: 3, eterna: 2 } },
  padres: { palabras: ['dia de los padres', 'dia del padre'], etiqueta: 'el Día de los Padres', pesos: { papa: 6, bebida: 3, bandeja: 2 } },
  navidad: { palabras: ['navidad', 'navideno', 'nochebuena', 'ano nuevo'], etiqueta: 'Navidad', pesos: { bandeja: 2, bebida: 2, souvenir: 1.5 } },
};
const TIPOS = {
  eterna: ['eterna', 'eternas'],
  flor: ['flores', 'flor', 'ramo', 'ramos', 'rosas', 'arreglo', 'arreglos', 'bouquet', 'girasol', 'girasoles'],
  bandeja: ['bandeja', 'bandejas', 'charcuteria', 'picadera', 'picaderas', 'frutas', 'desayuno', 'comida'],
  accesorio: ['accesorio', 'accesorios', 'cadena', 'cadenas', 'collar', 'pulsera', 'pulseras', 'brazalete', 'anillo', 'anillos', 'aretes', 'topos', 'choker', 'joya', 'joyas', 'prenda'],
  souvenir: ['termo', 'termos', 'llavero', 'llaveros', 'souvenir', 'souvenirs', 'taza'],
  globo: ['globo', 'globos'],
  bebida: ['bebida', 'bebidas', 'cerveza', 'vino', 'whisky', 'trago'],
  peluche: ['peluche', 'peluches', 'oso'],
};
function detectar(t, tabla) {
  for (const [clave, v] of Object.entries(tabla)) if (tiene(t, v.palabras || v)) return clave;
  return null;
}

// ---------------- catálogo
let catalogo = null;
async function cargar() {
  if (catalogo) return catalogo;
  const lista = (await obtenerProductos()).filter((p) => p.disponible !== false);
  registrarProductos(lista);
  catalogo = lista.map((p) => {
    const r = rasgosDe(p);
    return { p, r, grupo: grupoDe(r), conPrecio: (p.modo_precio || 'fijo') !== 'consultar', valor: Number(p.precio) || 0,
             texto: normal(`${p.nombre} ${p.descripcion || ''} ${p.categoria || ''}`) };
  });
  return catalogo;
}

function puntuar(item, ctx) {
  let s = item.p.destacado ? 0.8 : 0;
  if (item.r.has('graduacion') && ctx.ocasion !== 'graduacion') s -= 4;
  if (item.r.has('bebe') && ctx.quien !== 'bebe') s -= 6;
  if (item.r.has('papa') && !['papa', 'hombre'].includes(ctx.quien) && ctx.ocasion !== 'padres') s -= 3;
  const sumar = (pesos) => { for (const [k, w] of Object.entries(pesos)) if (item.r.has(k)) s += w; };
  if (ctx.quien) sumar(PERFILES[ctx.quien].pesos);
  if (ctx.ocasion) sumar(OCASIONES[ctx.ocasion].pesos);
  if (ctx.tipo) s += item.r.has(ctx.tipo) ? 6 : -4;
  if (ctx.palabras?.length) s += ctx.palabras.filter((w) => item.texto.includes(w)).length * 2;
  s += (item.p.fotos?.length || 0) > 1 ? 0.3 : 0;
  return s;
}

// combinaciones que caben en el presupuesto, con productos de grupos distintos
function combinar(items, max) {
  const usables = items.filter((i) => i.conPrecio && i.valor > 0 && i.valor <= max && i.puntos > -1);
  const combos = [];
  const principales = usables.filter((i) => i.valor >= max * 0.3).slice(0, 10);
  for (const prin of (principales.length ? principales : usables.slice(0, 6))) {
    const elegidos = [prin]; let total = prin.valor;
    for (const i of usables) {
      if (elegidos.length >= 4) break;
      if (elegidos.includes(i) || elegidos.some((e) => e.grupo === i.grupo)) continue;
      if (total + i.valor <= max) { elegidos.push(i); total += i.valor; }
    }
    const clave = elegidos.map((e) => e.p.codigo).sort().join();
    if (combos.some((c) => c.clave === clave)) continue;
    combos.push({ clave, items: elegidos, total, nota: elegidos.reduce((a, e) => a + e.puntos, 0) + (total / max) * 6 });
  }
  return combos.filter((c) => c.items.length > 1 || c.total >= max * 0.6)
    .sort((a, b) => b.nota - a.nota)
    .filter((c, i, arr) => arr.findIndex((o) => o.items[0] === c.items[0]) === i)
    .slice(0, 3);
}

// ---------------- conversación
const ctx = { quien: null, ocasion: null, tipo: null, pres: null };

// ---------------- personalidad: Rosi 🌸
let ultimaFrase = '';
function variar(opciones) {
  const libres = opciones.filter((o) => o !== ultimaFrase);
  ultimaFrase = libres[Math.floor(Math.random() * libres.length)] || opciones[0];
  return ultimaFrase;
}
const CHARLA = [
  { si: /^(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|saludos|hey|klk|que lo que|dime a ver|wepa|ola)\b/, max: 4, r: [
    '¡Holaaa! 🌸 Soy Rosi, la asistente de ROSS CREATIONS. ¿A quién vamos a enamorar hoy?',
    '¡Klk! 😄 Aquí Rosi, lista pa\' ayudarte a encontrar el regalo perfecto. ¿Para quién es?',
    '¡Hola, hola! 💕 Dime para quién es el regalo y cuánto quieres gastar, y yo hago la magia ✨',
  ] },
  { si: /(como estas|como tu ta|como te va|que tal estas|como andas|todo bien)/, r: [
    '¡Feliz como un ramo recién hecho! 🌹 ¿Y tú? ¿Buscando un detallito para alguien especial?',
    'Aquí, oliendo a rosas todo el día 😌🌸. ¿En qué te ayudo?',
    '¡De lo más bien! Rodeada de flores y bandejas, imagínate 😋. ¿Qué andas buscando?',
  ] },
  { si: /(quien eres|como te llamas|tu nombre|eres un bot|eres real|eres humana|eres una ia|eres robot)/, r: [
    'Soy Rosi 🌸, la asistente virtual de ROSS CREATIONS. No como, no duermo… pero sí sé qué regalo le va a encantar a tu persona favorita 😉',
    'Me llamo Rosi, una asistente virtual 🤖💕. Para cosas como envíos o pagos, la dueña te atiende en persona por WhatsApp.',
  ] },
  { si: /(que es ross|que venden|que hacen|a que se dedican|que tienen|que ofrecen)/, r: [
    'En ROSS CREATIONS creamos detalles que enamoran: arreglos florales, rosas eternas, bandejas de charcutería, accesorios, souvenirs y globos personalizados 🎁. ¡Todo hecho con amor!',
  ], chips: ['Lo más pedido ⭐', 'Regalo con RD$ 3,000', 'Rosas eternas 🌹'] },
  { si: /(chiste|algo gracioso|hazme reir|cuentame algo)/, r: [
    '¿Sabes por qué las rosas nunca pelean? 🌹 Porque siempre arreglan sus diferencias… ¡en un arreglo floral! 😂',
    '—Amor, ¿qué me vas a regalar? —Nada… —¡¿Nada?! —…nada más y nada menos que una bandeja de ROSS CREATIONS 😎🧺',
    'Dicen que el dinero no compra la felicidad… pero sí compra flores, y es casi lo mismo 🌸😌',
    '¿Qué le dijo un girasol al otro? «Tú sí que me alegras el día» 🌻😄',
  ] },
  { si: /(te amo|te quiero|eres linda|eres bella|que bonita|me gustas|casate conmigo)/, r: [
    'Ay, me sonrojé 🙈💕 Pero guarda ese amor para quien le vas a regalar… ¿te ayudo a elegir?',
    '¡Qué lindo! 🥹 Yo también te quiero… ¡como cliente! 😂 ¿Buscamos algo especial?',
  ] },
  { si: /(jaja|jeje|jiji|lol|xd|😂|🤣)/, r: ['😂 ¡Me alegra sacarte una risa! ¿Seguimos buscando el regalo?', 'Jajaja 😄 Bueno, bueno, volvamos a lo importante: ¿para quién es el detalle?'] },
  { si: /(estoy pelao|estoy pelado|sin cuartos|no tengo cuartos|no tengo dinero|poco dinero|ando pelao|presupuesto bajo|algo baratito)/, barato: true, r: [
    '¡Tranquilo/a, que aquí hay amor pa\' todos los bolsillos! 😅💸 Mira estas opciones económicas:',
    'Lo importante es el detalle, no el precio 💕. Estas son de las más económicas:',
  ] },
  { si: /(esta brava|esta molesta|esta enojada|metí la pata|meti la pata|me pelee|esta peleada|la cague|necesito perdon)/, perdon: true, r: [
    'Uy… 😬 Tranquilo/a, que unas flores arreglan más de lo que crees 🌹. Mira estas:',
    'Modo reconciliación activado 💐🙏 Te recomiendo estos:',
  ] },
  { si: /^(gracias|muchas gracias|mil gracias|thank|grax)/, r: [
    '¡De nada! 🌸 Cuando estés listo/a, toca «Mi pedido» y lo envías por WhatsApp.',
    '¡Con mucho gusto! 💕 Aquí estoy si necesitas otra idea.',
    '¡Para eso estoy! 😊 Que le encante ese regalo.',
  ] },
  { si: /^(ok|okay|oki|perfecto|listo|dale|vale|bien|genial|super|chevere|nitido|brutal)\b/, max: 3, r: [
    '¡Nítido! 😎 ¿Te muestro algo más?', '¡Perfecto! 💕 ¿Quieres que te arme otra opción?', '¡Dale! Aquí sigo para lo que necesites 🌸',
  ] },
  { si: /^(adios|bye|chao|nos vemos|hasta luego|me voy)/, r: [
    '¡Chao! 👋 Vuelve cuando quieras, que aquí siempre hay flores frescas 🌸',
    '¡Hasta pronto! 💕 Y recuerda: un detalle a tiempo vale más que mil excusas 😉',
  ] },
  { si: /^(ayuda|help|que puedo preguntar|como funciona|que sabes hacer)/, r: [
    'Puedo buscarte productos por precio, por persona o por ocasión, y hasta armarte combos 🎁. Prueba con: «regalo para mi novio con 5 mil», «flores de menos de 2000» o «algo para mamá».',
  ] },
];
const INTRO_COMBO = ['Con {m}{p} te armé estas opciones 🎁 (toca un producto para verlo):', '¡Mira lo que se puede hacer con {m}{p}! 😍 Toca un producto para verlo:',
  'Con {m}{p} vas a quedar como la realeza 👑. Estas son mis ideas:'];
const INTRO_LISTA = ['Mis recomendaciones{p} 💕', '¡Uff, estas son de las más lindas{p}! 😍', 'Mira lo que encontré{p} 👇', 'Esto le va a encantar{p} ✨'];

async function responder(mensaje) {
  const t = normal(mensaje);
  const items = await cargar();
  if (!t) return { texto: '¿En qué te ayudo? 😊', chips: chipsInicio() };
  // charla: saludos, chistes, etc. Si el mensaje también trae una búsqueda, la charla solo pone el tono.
  let tono = null;
  for (const c of CHARLA) {
    if (!c.si.test(t)) continue;
    const corto = t.split(' ').length <= (c.max || 6);
    if (c.barato || c.perdon) { tono = c; break; }
    if (corto || !/\d|para|regalo|flor|ramo|bandeja|rosa|cadena|termo|globo/.test(t)) return { texto: variar(c.r), chips: c.chips || chipsInicio() };
  }
  if (tiene(t, ['horario', 'abren', 'abierto', 'cierran', 'hora'])) return { texto: 'Puedes ver si estamos abiertos al final de la página. Para coordinar tu pedido, escríbenos por WhatsApp 💬', whatsapp: true };
  if (tiene(t, ['envio', 'delivery', 'entrega', 'llevan', 'donde estan', 'ubicacion', 'direccion', 'pago', 'transferencia'])) return { texto: 'Eso te lo confirmamos directo por WhatsApp (envíos, zona y forma de pago) 💬', whatsapp: true };

  // lo que dijo ahora
  const quien = detectar(t, Object.fromEntries(Object.entries(PERFILES).map(([k, v]) => [k, v.palabras])));
  const ocasion = detectar(t, Object.fromEntries(Object.entries(OCASIONES).map(([k, v]) => [k, v.palabras]))) || (tono?.perdon ? 'perdon' : null);
  const tipo = detectar(t, TIPOS);
  const pres = presupuesto(t);
  const barato = tiene(t, ['barat', 'economic', 'mas bajo', 'menor precio', 'sencill', 'poco dinero']) || !!tono?.barato;
  const caro = tiene(t, ['caro', 'lujo', 'grande', 'mas bonito', 'especial', 'premium']);
  const popular = tiene(t, ['vendido', 'popular', 'pedido', 'recomienda', 'recomiendas', 'favorito', 'destacado', 'mejor']);
  const quiereCombo = tiene(t, ['armar', 'arma', 'combo', 'combinar', 'regalo', 'que puedo comprar', 'que le compro', 'que le regalo', 'con eso', 'paquete']);
  const otraPersona = tiene(t, ['otra persona', 'otro regalo', 'empezar']);

  // memoria: «y con 3 mil?», «más barato», o solo un monto → sigue la misma búsqueda; si no, empieza de cero
  const soloMonto = pres && !quien && !ocasion && !tipo && t.replace(/[\d.,$?]|\brd\b|pesos|\bmil\b|\bcon\b|\by\b|\bde\b|\ba\b|\bk\b/g, '').trim().length < 4;
  const seguimiento = !otraPersona && (/^(y |con |y con|mas |menos |pero |entonces |ahora |otra opcion|otras)/.test(t) || soloMonto || ((barato || caro) && !quien && !ocasion && !tipo));
  if (!seguimiento) Object.assign(ctx, { quien: null, ocasion: null, tipo: null, pres: null });
  if (quien) ctx.quien = quien;
  if (ocasion) ctx.ocasion = ocasion;
  if (tipo) ctx.tipo = tipo;
  if (pres) ctx.pres = pres;

  const reconocido = quien || ocasion || tipo || pres || barato || caro || popular || ctx.quien || ctx.ocasion || ctx.tipo;
  const VACIAS = /^(cual|cuales|cuando|donde|porque|quien|esto|esta|este|eso|para|quiero|tienes|tiene|algo|regalo|regalar|busco|como|cuanto|cuesta|precio|pesos|favor|tienen|hay|unos|unas|mas|menos|barat|econom)/;
  const palabras = t.split(' ').filter((w) => w.length > 3 && !VACIAS.test(w)).map((w) => w.replace(/(es|s)$/, ''));
  const c = { ...ctx, palabras };
  const lista = items.map((i) => ({ ...i, puntos: puntuar(i, c) }));

  // búsqueda libre por palabras del nombre
  if (!reconocido) {
    const encontrados = lista.filter((i) => palabras.some((w) => w.length > 3 && new RegExp(`(^|\\s)${w}`).test(i.texto))).sort((a, b) => b.puntos - a.puntos).slice(0, 8);
    if (encontrados.length) return { texto: variar(['¡Encontré esto! 👇', 'Mira, de eso tenemos 😍👇', 'Aquí tienes 👇✨']), productos: encontrados, chips: chipsInicio() };
    return { texto: variar(['Mmm, esa no me la sé 🤔😅. Prueba con algo como «regalo para mi novia con 3 mil» o «algo para papá».',
      'Ay, me perdí un poquito 🙈. Dime para quién es el regalo o cuánto quieres gastar, y te ayudo.',
      'Eso se lo tendrás que preguntar a la dueña por WhatsApp 😄. Yo soy experta en regalos: ¿para quién buscas?']), chips: chipsInicio() };
  }

  const para = [ctx.quien && PERFILES[ctx.quien].etiqueta, ctx.ocasion && OCASIONES[ctx.ocasion].etiqueta].filter(Boolean);
  const paraTxt = para.length ? ` para ${para.join(' por ')}` : '';
  const tipoTxt = ctx.tipo ? ` (${{ flor: 'flores', eterna: 'rosas eternas', bandeja: 'bandejas', accesorio: 'accesorios', souvenir: 'souvenirs', globo: 'globos', bebida: 'con bebida', peluche: 'peluches' }[ctx.tipo]})` : '';
  let candidatos = lista.filter((i) => i.puntos > (ctx.quien || ctx.ocasion ? 1 : ctx.tipo ? 0 : -99));
  if (ctx.tipo) candidatos = candidatos.filter((i) => i.r.has(ctx.tipo));

  // presupuesto
  if (ctx.pres) {
    const { min, max, modo } = ctx.pres;
    const caben = candidatos.filter((i) => i.conPrecio && i.valor >= min && i.valor <= max);
    const orden = (a, b) => (barato ? a.valor - b.valor : caro ? b.valor - a.valor : b.puntos - a.puntos || b.valor - a.valor);
    const unicos = caben.sort(orden).slice(0, 8);
    const resp = { productos: unicos };
    const rango = modo === 'hasta' ? `con ${precio(max)}` : modo === 'desde' ? `desde ${precio(min)}` : modo === 'rango' ? `entre ${precio(min)} y ${precio(max)}` : `de unos ${precio(Math.round((min / 0.8 + max / 1.15) / 2))}`;
    if (modo === 'hasta' && (quiereCombo || ctx.quien || ctx.ocasion) && max >= 900) {
      const combos = combinar(candidatos.sort((a, b) => b.puntos - a.puntos), max);
      if (combos.length) {
        resp.texto = variar(INTRO_COMBO).replace('{m}', precio(max)).replace('{p}', paraTxt + tipoTxt);
        resp.combos = combos;
        resp.textoProductos = unicos.length ? 'O si prefieres un solo detalle que quepa en tu presupuesto:' : '';
      }
    }
    if (!resp.texto) resp.texto = unicos.length ? `Opciones${paraTxt}${tipoTxt} ${rango} 👇` : `No encontré algo exacto${paraTxt}${tipoTxt} ${rango} 😕. Mira estas opciones cercanas:`;
    if (!unicos.length && !resp.combos) resp.productos = candidatos.filter((i) => i.conPrecio).sort((a, b) => Math.abs(a.valor - max) - Math.abs(b.valor - max)).slice(0, 6);
    const consultar = candidatos.filter((i) => !i.conPrecio).sort((a, b) => b.puntos - a.puntos).slice(0, 3);
    if (consultar.length && (ctx.tipo === 'flor' || ctx.quien === 'novia' || ctx.ocasion === 'amor')) resp.extra = { texto: 'Estos los cotizamos por WhatsApp (el precio cambia según la temporada):', productos: consultar };
    resp.chips = chipsTras(ctx);
    return resp;
  }

  // sin presupuesto
  let orden = (a, b) => b.puntos - a.puntos;
  if (barato) orden = (a, b) => (a.conPrecio ? a.valor : 1e9) - (b.conPrecio ? b.valor : 1e9);
  if (caro) orden = (a, b) => b.valor - a.valor;
  if (popular && !ctx.quien && !ctx.ocasion && !ctx.tipo) candidatos = lista.filter((i) => i.p.destacado).concat(lista.filter((i) => !i.p.destacado));
  const top = candidatos.sort(orden).slice(0, 8);
  const titulo = tono ? variar(tono.r) : popular && !paraTxt ? '¡Los favoritos de la casa! ⭐ Estos vuelan:' : barato ? `Lo más económico${paraTxt}${tipoTxt} 👇 (bonito y sin romper el bolsillo 😉)` : caro ? `Lo más especial${paraTxt}${tipoTxt} ✨ Para quedar como un rey o una reina 👑` : variar(INTRO_LISTA).replace('{p}', paraTxt + tipoTxt);
  return { texto: `${titulo}${ctx.quien || ctx.ocasion ? '\n¿Cuánto quieres gastar? Así te armo un regalo completo.' : ''}`, productos: top, chips: chipsTras(ctx) };
}

function chipsInicio() {
  return ['Regalo para mi novia 💕', 'Para mi novio 💙', 'Algo para mamá 🌸', 'Regalo con RD$ 3,000', 'Lo más pedido ⭐', 'Flores de menos de 2,000'];
}
function chipsTras(c) {
  if (c.pres && c.pres.modo === 'hasta') {
    const m = c.pres.max;
    return [`Con ${precio(Math.round(m * 0.6 / 100) * 100)}`, `Con ${precio(Math.round(m * 1.5 / 100) * 100)}`, 'Lo más económico', 'Para otra persona'];
  }
  if (c.quien || c.ocasion) return ['Con RD$ 2,000', 'Con RD$ 3,500', 'Con RD$ 5,000', 'Lo más económico'];
  return chipsInicio().slice(0, 4);
}

// ---------------- interfaz
let hoja, lista, entrada, ultimoCombo = new Map();

function tarjetaProd(i) {
  const p = i.p;
  return `<button type="button" class="asis-prod" data-codigo="${esc(p.codigo)}">
    <img src="${esc(p.fotos?.[0] || FOTO_VACIA)}" alt="" loading="lazy" width="140" height="140">
    <span class="asis-nombre">${esc(p.nombre)}</span>
    <span class="asis-precio">${esc(precioDe(p))}</span>
  </button>`;
}

function pintarRespuesta(r) {
  let html = `<p>${esc(r.texto).replace(/\n/g, '<br>')}</p>`;
  if (r.combos) {
    r.combos.forEach((c, k) => {
      const id = `combo-${Date.now()}-${k}`;
      ultimoCombo.set(id, c);
      const sobra = (ctx.pres?.max || 0) - c.total;
      html += `<div class="asis-combo">
        <div class="asis-combo-titulo">Opción ${k + 1} · <strong>${esc(precio(c.total))}</strong>${sobra > 0 ? ` <small>(te sobran ${esc(precio(sobra))})</small>` : ''}</div>
        <div class="asis-fila">${c.items.map(tarjetaProd).join('')}</div>
        <div class="asis-acciones">
          <button type="button" class="boton boton-chico" data-agregar-combo="${id}">🛒 Agregar todo</button>
          <a class="boton boton-claro boton-chico" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
            'Hola, me interesa este regalo:\n' + c.items.map((i) => `• ${i.p.codigo} · ${i.p.nombre} — ${precioDe(i.p)}`).join('\n') + `\nTotal: ${precio(c.total)}`)}">Pedir por WhatsApp</a>
        </div>
      </div>`;
    });
    if (r.textoProductos) html += `<p class="asis-sub">${esc(r.textoProductos)}</p>`;
  }
  if (r.productos?.length) html += `<div class="asis-fila">${r.productos.map(tarjetaProd).join('')}</div>`;
  if (r.extra) html += `<p class="asis-sub">${esc(r.extra.texto)}</p><div class="asis-fila">${r.extra.productos.map(tarjetaProd).join('')}</div>`;
  if (r.whatsapp) html += `<a class="boton boton-chico" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}">💬 Escribir por WhatsApp</a>`;
  burbuja('bot', html);
  pintarChips(r.chips || []);
}

function burbuja(quien, html) {
  const div = document.createElement('div');
  div.className = `asis-msg asis-${quien}`;
  div.innerHTML = html;
  lista.append(div);
  requestAnimationFrame(() => {
    if (quien === 'bot') div.scrollIntoView({ block: 'start', behavior: 'smooth' });
    else lista.scrollTop = lista.scrollHeight;
  });
  return div;
}

function pintarChips(chips) {
  const caja = hoja.querySelector('.asis-chips');
  caja.innerHTML = chips.map((c) => `<button type="button" class="asis-chip">${esc(c)}</button>`).join('');
}

async function enviar(texto) {
  texto = texto.trim();
  if (!texto) return;
  burbuja('yo', `<p>${esc(texto)}</p>`);
  entrada.value = '';
  const escribiendo = burbuja('bot', '<p class="asis-escribe"><i></i><i></i><i></i></p>');
  try {
    const [r] = await Promise.all([responder(texto), new Promise((ok) => setTimeout(ok, 450))]);
    escribiendo.remove();
    pintarRespuesta(r);
  } catch (e) {
    console.error(e);
    escribiendo.remove();
    burbuja('bot', '<p>Uy, no pude cargar los productos 😕. Revisa tu conexión e inténtalo de nuevo.</p>');
  }
}

function montar() {
  hoja = crearHoja('hoja-asistente', 'Asistente de regalos');
  hoja.classList.add('hoja-asistente');
  hoja.querySelector('.hoja-cuerpo').innerHTML = `
    <div class="asis-cabeza"><span class="asis-avatar" aria-hidden="true">🌸</span>
      <div><strong>Rosi · ROSS CREATIONS</strong><small>Tu asistente de regalos 🎁</small></div></div>
    <div class="asis-lista" aria-live="polite"></div>
    <div class="asis-chips"></div>
    <form class="asis-form">
      <input type="text" enterkeyhint="send" autocomplete="off" maxlength="200" aria-label="Escribe tu pregunta"
        placeholder="Ej.: regalo para mi novio con 5 mil">
      <button type="submit" aria-label="Enviar">➤</button>
    </form>`;
  lista = hoja.querySelector('.asis-lista');
  entrada = hoja.querySelector('input');
  hoja.querySelector('.asis-form').addEventListener('submit', (e) => { e.preventDefault(); enviar(entrada.value); });
  hoja.addEventListener('click', async (e) => {
    const chip = e.target.closest('.asis-chip');
    if (chip) return enviar(chip.textContent);
    const prod = e.target.closest('.asis-prod');
    if (prod) {
      const item = (await cargar()).find((i) => i.p.codigo === prod.dataset.codigo);
      if (item) abrirVistaRapida(item.p);
      return;
    }
    const comboBtn = e.target.closest('[data-agregar-combo]');
    if (comboBtn) {
      const c = ultimoCombo.get(comboBtn.dataset.agregarCombo);
      c?.items.forEach((i) => agregarAlPedido(i.p));
      aviso(`Agregaste ${c.items.length} productos a tu pedido 🎁`);
      comboBtn.textContent = '✓ Agregado'; comboBtn.disabled = true;
    }
  });
  burbuja('bot', `<p>¡Hola! Soy <strong>Rosi</strong> 🌸, la asistente de <strong>ROSS CREATIONS</strong>.<br>Cuéntame para quién es el regalo, la ocasión o cuánto quieres gastar… ¡y yo hago la magia! ✨</p>`);
  pintarChips(chipsInicio());
  cargar().catch(() => {});
}

export function abrirAsistente(pregunta = '') {
  if (!hoja) montar();
  abrirHoja(hoja);
  if (pregunta) setTimeout(() => enviar(pregunta), 250);
}

// para probar desde la consola o pruebas automáticas
export const _probar = { responder, presupuesto, normal, palabrasANumeros, ctx };
