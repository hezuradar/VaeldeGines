/* Orden de la tienda por disponibilidad (sección «Catálogo» del panel).
   Se guarda en _tools/data/tienda.json → { ordenDisponibilidad: ['inmediata', 'encargo', 'vendido'] | null }.
   Con null (o sin archivo) la tienda sigue solo el «Orden en el catálogo» de cada pieza. */
import { readText, putFile, toBase64, TIENDA_PATH } from './github.js';

const NOMBRES = { inmediata: 'Entrega inmediata', encargo: 'Por encargo', vendido: 'Vendido' };
const POR_DEFECTO = Object.keys(NOMBRES);
const $ = (id) => document.getElementById(id);

let ctx = null;
let guardado = { activo: false, orden: POR_DEFECTO };
let actual = guardado;
let ocupado = false;

/** Lista completa y sin repetidos: ignora valores desconocidos y añade al final los que falten. */
function completar(lista) {
  const validos = [...new Set((Array.isArray(lista) ? lista : []).filter((d) => NOMBRES[d]))];
  return [...validos, ...POR_DEFECTO.filter((d) => !validos.includes(d))];
}

const leer = (file) => (file ? JSON.parse(file.content) : {});
const haCambiado = () => actual.activo !== guardado.activo
  || (actual.activo && actual.orden.join() !== guardado.orden.join());

/** Piezas en el orden en que salen en la tienda, según lo último guardado. */
export function ordenarComoTienda(items) {
  if (!guardado.activo) return items;
  const puesto = (p) => guardado.orden.indexOf(NOMBRES[p.disponibilidad] ? p.disponibilidad : 'encargo');
  return [...items].sort((a, b) => puesto(a) - puesto(b) || (a.orden ?? 0) - (b.orden ?? 0));
}

function mover(indice, salto) {
  const orden = [...actual.orden];
  const [d] = orden.splice(indice, 1);
  orden.splice(indice + salto, 0, d);
  actual = { ...actual, orden };
  pintar();
  // El foco sigue a la fila movida; en los extremos pasa al otro botón.
  const botones = [...$('ordenLista').children[indice + salto].querySelectorAll('button')];
  const mismo = botones[salto < 0 ? 0 : 1];
  (mismo.disabled ? botones.find((b) => !b.disabled) : mismo)?.focus();
  $('ordenAviso').textContent = `${NOMBRES[d]}: puesto ${indice + salto + 1} de ${orden.length}.`;
}

function boton(texto, etiqueta, desactivado, alPulsar) {
  const b = Object.assign(document.createElement('button'), {
    type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: texto, disabled: desactivado
  });
  b.setAttribute('aria-label', etiqueta);
  b.addEventListener('click', alPulsar);
  return b;
}

function fila(d, i) {
  const li = Object.assign(document.createElement('li'), { className: 'ot-fila' });
  const num = Object.assign(document.createElement('span'), { className: 'ot-fila__num', textContent: String(i + 1) });
  const nombre = Object.assign(document.createElement('strong'), { textContent: NOMBRES[d] });
  li.append(
    num,
    nombre,
    boton('↑', `Subir «${NOMBRES[d]}»`, ocupado || i === 0, () => mover(i, -1)),
    boton('↓', `Bajar «${NOMBRES[d]}»`, ocupado || i === actual.orden.length - 1, () => mover(i, 1))
  );
  return li;
}

function pintar() {
  $('ordenActivo').checked = actual.activo;
  $('ordenActivo').disabled = ocupado;
  $('ordenLista').hidden = !actual.activo;
  $('ordenLista').replaceChildren(...actual.orden.map(fila));
  $('ordenGuardar').disabled = ocupado || !haCambiado();
}

async function guardar() {
  const nuevo = actual;
  ocupado = true;
  pintar();
  ctx.setStatus('Guardando el orden de la tienda…');
  try {
    const file = await readText(TIENDA_PATH);
    const datos = { ...leer(file), ordenDisponibilidad: nuevo.activo ? nuevo.orden : null };
    await putFile(TIENDA_PATH, toBase64(`${JSON.stringify(datos, null, 1)}\n`), 'Panel: cambia el orden de la tienda', file ? file.sha : undefined);
    guardado = nuevo;
    ctx.onSaved('Orden de la tienda guardado. La web se actualizará en 2 o 3 minutos.');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  } finally {
    ocupado = false;
    pintar();
  }
}

export async function refreshOrdenTienda() {
  const { ordenDisponibilidad } = leer(await readText(TIENDA_PATH));
  guardado = { activo: Array.isArray(ordenDisponibilidad), orden: completar(ordenDisponibilidad) };
  actual = guardado;
  pintar();
  $('ordenTienda').hidden = false;
}

/** @param {{friendlyError: Function, setStatus: Function, onSaved: Function}} options */
export function initOrdenTienda(options) {
  ctx = options;
  $('ordenActivo').addEventListener('change', () => {
    actual = { ...actual, activo: $('ordenActivo').checked };
    pintar();
  });
  $('ordenGuardar').addEventListener('click', guardar);
}
