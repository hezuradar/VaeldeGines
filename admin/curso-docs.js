/* Panel → editor de cursos → «Documentación»: el taller añade, renombra, ordena, descarga y quita
   los documentos que el alumno se baja en el aula. Los archivos nuevos se quedan en memoria y se
   suben (por partes, en Firestore) al pulsar «Guardar» en el curso; los quitados se borran
   también al guardar. Almacenamiento y descarga: assets/js/curso-docs.js. */
import {
  MAX_DOCS, motivoRechazo, formatoTamano, extension, nombreSeguro, nuevoId,
  subirDocumento, borrarDocumento, descargarDocumento
} from '../assets/js/curso-docs.js';

const $ = (id) => document.getElementById(id);

let ctx = null;
let entradas = [];   // [{ id, titulo, nombre, tamano, partes, file? }]: file = pendiente de subir
let quitados = [];   // documentos ya guardados que se borrarán al guardar
let cursoAbierto = null;

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const tituloDe = (nombre) => nombre.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120) || 'Documento';

function boton(label, text, fn, { disabled = false, className = 'adm-btn adm-btn--ghost adm-btn--sm' } = {}) {
  const b = el('button', { type: 'button', className, textContent: text, disabled });
  b.setAttribute('aria-label', label);
  b.addEventListener('click', fn);
  return b;
}

function mover(i, to) {
  const next = [...entradas];
  [next[i], next[to]] = [next[to], next[i]];
  entradas = next;
  render();
}

function quitar(i) {
  const d = entradas[i];
  if (!d.file) quitados = [...quitados, d];
  entradas = entradas.filter((_, j) => j !== i);
  render();
}

async function descargar(d, b) {
  b.disabled = true;
  try {
    await descargarDocumento(ctx.db, cursoAbierto, d, (n, total) => { b.textContent = `${n}/${total}`; });
  } catch (error) {
    $('cursoError').textContent = `No se ha podido descargar «${d.nombre}»: ${ctx.friendlyError(error)}`;
  } finally {
    b.disabled = false;
    b.textContent = 'Descargar';
  }
}

function fila(d, i) {
  const titulo = el('input', { value: d.titulo, maxLength: 120, placeholder: 'Título que verá el alumno' });
  titulo.setAttribute('aria-label', `Título del documento ${i + 1}`);
  titulo.addEventListener('input', () => { entradas = entradas.map((x, j) => (j === i ? { ...x, titulo: titulo.value } : x)); });
  const meta = `${d.nombre} · ${formatoTamano(d.tamano)}${d.file ? ' · se subirá al guardar' : ''}`;
  const tools = [
    boton(`Subir el documento ${i + 1}`, '↑', () => mover(i, i - 1), { disabled: i === 0 }),
    boton(`Bajar el documento ${i + 1}`, '↓', () => mover(i, i + 1), { disabled: i === entradas.length - 1 }),
    boton(`Quitar el documento ${i + 1}`, '✕', () => quitar(i))
  ];
  if (!d.file && cursoAbierto) {
    const b = boton(`Descargar ${d.nombre}`, 'Descargar', () => descargar(d, b), { className: 'adm-btn adm-btn--sm' });
    tools.unshift(b);
  }
  return el('li', { className: `cu-doc${d.file ? ' is-pending' : ''}` }, [
    el('span', { className: 'cu-doc__ext', textContent: (extension(d.nombre) || 'doc').slice(0, 4) }),
    el('div', { className: 'cu-doc__info' }, [titulo, el('span', { className: 'adm-muted cu-doc__meta', textContent: meta })]),
    el('div', { className: 'cu-doc__tools' }, tools)
  ]);
}

function render() {
  $('cu-docs').replaceChildren(...(entradas.length
    ? entradas.map(fila)
    : [el('li', { className: 'adm-muted cu-doc-empty', textContent: 'Sin documentos.' })]));
  $('cu-doc-add').disabled = entradas.length >= MAX_DOCS;
}

function onFiles() {
  const files = [...$('cu-doc-file').files];
  $('cu-doc-file').value = '';
  const errores = [];
  const nuevas = [];
  files.forEach((file) => {
    const motivo = motivoRechazo(file);
    if (motivo) { errores.push(motivo); return; }
    if (entradas.length + nuevas.length >= MAX_DOCS) { errores.push(`Como máximo ${MAX_DOCS} documentos por curso.`); return; }
    const nombre = nombreSeguro(file.name);
    nuevas.push({ id: nuevoId(), titulo: tituloDe(nombre), nombre, tamano: file.size, partes: 0, file });
  });
  entradas = [...entradas, ...nuevas];
  $('cursoError').textContent = [...new Set(errores)].join(' ');
  render();
}

/** Prepara la sección para un curso (cursoId null = curso nuevo). lista = documentos guardados o null si están cargando. */
export function abrirDocs(cursoId, lista) {
  cursoAbierto = cursoId;
  entradas = lista ? lista.map((d) => ({ ...d })) : [];
  quitados = [];
  if (lista) { render(); return; }
  $('cu-docs').replaceChildren(el('li', { className: 'adm-muted', textContent: 'Cargando documentos…' }));
  $('cu-doc-add').disabled = true;
}

/** Comprueba que cada documento tiene título. Lanza un Error con el motivo. */
export function validarDocs() {
  const sin = entradas.findIndex((d) => !String(d.titulo).trim());
  if (sin >= 0) throw new Error(`Escribe el título del documento ${sin + 1}.`);
}

/** Sube los pendientes y devuelve la lista final para cursosContenido.documentos. */
export async function subirDocs(cursoId, onProgress) {
  const pendientes = entradas.filter((d) => d.file);
  let hecho = 0;
  for (const d of pendientes) {
    const partes = await subirDocumento(ctx.db, cursoId, d.id, d.file);
    hecho += 1;
    onProgress(hecho, pendientes.length);
    entradas = entradas.map((x) => (x.id === d.id ? { id: x.id, titulo: x.titulo, nombre: x.nombre, tamano: x.tamano, partes } : x));
  }
  return entradas.map((d) => ({ id: d.id, titulo: String(d.titulo).trim().slice(0, 120), nombre: d.nombre, tamano: d.tamano, partes: d.partes }));
}

/** Borra las partes de los documentos quitados (después de guardar la lista nueva). */
export async function borrarQuitados(cursoId) {
  const pendientes = quitados;
  quitados = [];
  await Promise.all(pendientes.map((d) => borrarDocumento(ctx.db, cursoId, d).catch(() => {})));
}

/** Borra todos los archivos de un curso (al borrar el curso). */
export async function borrarTodos(cursoId, lista) {
  await Promise.all(lista.map((d) => borrarDocumento(ctx.db, cursoId, d).catch(() => {})));
}

export function initDocs(context) {
  ctx = context;
  $('cu-doc-add').addEventListener('click', () => $('cu-doc-file').click());
  $('cu-doc-file').addEventListener('change', onFiles);
}
