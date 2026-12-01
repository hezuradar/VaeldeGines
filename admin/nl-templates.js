/* Newsletter · plantillas: crear, modificar, duplicar y borrar.
   - Las 4 plantillas del taller viven en el código (nl-email.js). Si se modifican, la versión
     nueva se guarda en Firestore «newsletterPlantillas» con el mismo id (base-…); si se borran,
     se guarda una marca { borrada: true } y se pueden recuperar.
   - Las plantillas propias son documentos con id aleatorio en la misma colección.
   - Se editan en el mismo redactor del correo, en «modo plantilla»: mientras tanto no se puede
     enviar nada y, al guardar o cancelar, se recupera el correo que se estaba redactando. */
import {
  collection, getDocs, addDoc, setDoc, deleteDoc, doc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { BUILTIN_TEMPLATES, pickFields, isHtmlTemplate } from './nl-email.js';
import { db, $, el, fecha, ask } from './nl-ui.js';

const COLLECTION = 'newsletterPlantillas';
const BUILTIN_IDS = new Set(BUILTIN_TEMPLATES.map((t) => t.id));
const BLANK = { asunto: '', preheader: '', titulo: '', imagen: '', cuerpo: '<p>Hola, {{nombre}}:</p><p></p>', boton: '', botonUrl: '' };
const BLANK_HTML = { tipo: 'html', asunto: '', preheader: '', html: '', valores: {}, ocultos: [] };

let docs = [];
let ui = null;
let editing = null; // { id, original } mientras se edita una plantilla
let snapshot = null; // correo que se estaba redactando antes de entrar en modo plantilla

export const isBuiltin = (id) => BUILTIN_IDS.has(id);
export const isEditingTemplate = () => editing !== null;

const byName = (a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es');

/** Todas las plantillas visibles: las del taller (con sus cambios) y las propias. */
export function allTemplates() {
  const saved = new Map(docs.map((d) => [d.id, d]));
  const base = BUILTIN_TEMPLATES
    .map((b) => {
      const o = saved.get(b.id);
      if (!o) return { ...b, origen: 'taller' };
      return o.borrada ? null : { ...b, ...o, origen: 'taller', modificada: true };
    })
    .filter(Boolean);
  const own = docs.filter((d) => !isBuiltin(d.id) && !d.borrada).map((d) => ({ ...d, origen: 'propia' })).sort(byName);
  return [...base, ...own];
}

export const findTemplate = (id) => allTemplates().find((t) => t.id === id);
const deletedBuiltins = () => docs.filter((d) => isBuiltin(d.id) && d.borrada);

export async function loadTemplates() {
  const snap = await getDocs(collection(db, COLLECTION));
  docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Nombre libre: «Copia de X», «Copia de X (2)»… */
function freeName(wanted, exceptId = null) {
  const taken = new Set(allTemplates().filter((t) => t.id !== exceptId).map((t) => t.nombre.toLowerCase()));
  let name = wanted.slice(0, 60);
  for (let i = 2; taken.has(name.toLowerCase()); i += 1) name = `${wanted.slice(0, 54)} (${i})`;
  return name;
}

async function run(message, action) {
  try {
    await action();
    await loadTemplates();
    ui.refresh();
    ui.setStatus(message, 'ok');
  } catch (error) {
    ui.setStatus(ui.friendlyError(error), 'error');
  }
}

/* ---------- Guardar desde el redactor («Guardar como plantilla») ---------- */

export async function saveCurrentAs(fields) {
  const nombre = (window.prompt('Nombre de la nueva plantilla:', '') || '').trim().slice(0, 60);
  if (!nombre) return null;
  const existing = allTemplates().find((t) => t.nombre.toLowerCase() === nombre.toLowerCase());
  if (existing && !(await ask({ title: 'Sustituir plantilla', text: `Ya existe «${existing.nombre}». ¿Quieres sustituir su contenido por el de este correo?`, ok: 'Sustituir' }))) return null;
  const data = { ...pickFields(fields), nombre, descripcion: existing ? (existing.descripcion || '') : '', actualizada: serverTimestamp() };
  let id = existing ? existing.id : null;
  await run(`Plantilla «${nombre}» guardada.`, async () => {
    if (id) await setDoc(doc(db, COLLECTION, id), data);
    else id = (await addDoc(collection(db, COLLECTION), data)).id;
  });
  return id;
}

/* ---------- Modo plantilla en el redactor ---------- */

function setMode(on, title = '') {
  $('nlForm').classList.toggle('is-template-mode', on);
  $('nlTplEdit').hidden = !on;
  $('nlTplTitle').textContent = title;
}

const editorSnapshot = () => JSON.stringify({ f: pickFields(ui.readFields()), n: $('nlTplName').value.trim(), d: $('nlTplDesc').value.trim() });

/**
 * Abre una plantilla en el redactor. Sin `t`, una nueva: del diseño básico o, con
 * `blank = 'html'`, una de código HTML para pegar.
 * @param {object|null} t
 * @param {'basic'|'html'} [blank]
 */
export async function editTemplate(t = null, blank = 'basic') {
  if (editing && !(await leaveEditing())) return;
  snapshot = ui.getState();
  editing = { id: t ? t.id : null, original: '' };
  $('nlTplName').value = t ? t.nombre : '';
  $('nlTplDesc').value = t ? (t.descripcion || '') : '';
  ui.loadFields(t ? pickFields(t) : (blank === 'html' ? BLANK_HTML : BLANK));
  setMode(true, t ? `Editando «${t.nombre}»` : (blank === 'html' ? 'Nueva plantilla desde código HTML' : 'Nueva plantilla'));
  editing.original = editorSnapshot();
  ui.showTab('compose');
  $('nlTplName').focus();
}

function finishEditing() {
  editing = null;
  setMode(false);
  if (snapshot) ui.setState(snapshot);
  snapshot = null;
}

/** Sale del modo plantilla; si hay cambios sin guardar, pregunta. */
async function leaveEditing() {
  if (editing && editorSnapshot() !== editing.original) {
    const ok = await ask({ title: 'Descartar cambios', text: 'Hay cambios en la plantilla que no se han guardado. ¿Salir sin guardarlos?', ok: 'Descartar', danger: true });
    if (!ok) return false;
  }
  finishEditing();
  return true;
}

async function saveEditing() {
  const nombre = $('nlTplName').value.trim().slice(0, 60);
  const descripcion = $('nlTplDesc').value.trim().slice(0, 120);
  const error = $('nlTplError');
  if (!nombre) { error.textContent = 'Ponle un nombre a la plantilla.'; $('nlTplName').focus(); return; }
  if (allTemplates().some((t) => t.id !== editing.id && t.nombre.toLowerCase() === nombre.toLowerCase())) {
    error.textContent = `Ya hay otra plantilla llamada «${nombre}».`;
    return;
  }
  error.textContent = '';
  const fields = pickFields(ui.readFields());
  if (isHtmlTemplate(fields) && !fields.html.trim()) { error.textContent = 'Pega el código HTML de la plantilla.'; return; }
  const data = { ...fields, nombre, descripcion, actualizada: serverTimestamp() };
  const target = editing.id;
  try {
    if (target) await setDoc(doc(db, COLLECTION, target), data);
    else await addDoc(collection(db, COLLECTION), data);
  } catch (err) {
    ui.setStatus(ui.friendlyError(err), 'error');
    return;
  }
  finishEditing();
  await loadTemplates().catch(() => {});
  ui.refresh();
  ui.setStatus(`Plantilla «${nombre}» guardada.`, 'ok');
  ui.showTab('templates');
}

/* ---------- Acciones de las tarjetas ---------- */

function duplicate(t) {
  const nombre = freeName(`Copia de ${t.nombre}`);
  return run(`Plantilla duplicada como «${nombre}».`, () => addDoc(collection(db, COLLECTION), {
    ...pickFields(t), nombre, descripcion: t.descripcion || '', actualizada: serverTimestamp()
  }));
}

async function remove(t) {
  const builtin = isBuiltin(t.id);
  const ok = await ask({
    title: 'Borrar plantilla',
    text: builtin
      ? `Se quitará la plantilla del taller «${t.nombre}». Podrás recuperarla con «Recuperar plantillas del taller».`
      : `Se borrará la plantilla «${t.nombre}». Esta acción no se puede deshacer; los envíos ya hechos no cambian.`,
    ok: 'Borrar',
    danger: true
  });
  if (!ok) return;
  await run('Plantilla borrada.', () => (builtin
    ? setDoc(doc(db, COLLECTION, t.id), { borrada: true, nombre: t.nombre, actualizada: serverTimestamp() })
    : deleteDoc(doc(db, COLLECTION, t.id))));
}

async function restoreOriginal(t) {
  const ok = await ask({ title: 'Volver al original', text: `«${t.nombre}» volverá a su versión original del taller y se perderán tus cambios.`, ok: 'Restaurar' });
  if (ok) await run('Plantilla restaurada.', () => deleteDoc(doc(db, COLLECTION, t.id)));
}

function restoreDeleted() {
  const list = deletedBuiltins();
  return run(`${list.length} plantilla(s) del taller recuperada(s).`, () => Promise.all(list.map((d) => deleteDoc(doc(db, COLLECTION, d.id)))));
}

function cardButton(text, cls, onClick) {
  const b = el('button', { type: 'button', className: `adm-btn adm-btn--sm ${cls}`, textContent: text });
  b.addEventListener('click', onClick);
  return b;
}

function card(t) {
  const frame = el('iframe', { title: `Vista previa de ${t.nombre}`, loading: 'lazy', tabIndex: -1 });
  frame.setAttribute('sandbox', '');
  frame.srcdoc = ui.previewHtml(t);
  const label = [
    t.origen === 'taller' ? 'Del taller' : 'Mi plantilla',
    t.modificada ? 'modificada' : '',
    isHtmlTemplate(t) ? 'HTML' : ''
  ].filter(Boolean).join(' · ');
  const meta = t.actualizada ? `Guardada el ${fecha(t.actualizada)}` : '';
  return el('article', { className: 'nl-template' }, [
    el('div', { className: 'nl-template__thumb' }, [frame]),
    el('div', { className: 'nl-template__body' }, [
      el('p', { className: 'adm-eyebrow', textContent: label }),
      el('h3', { textContent: t.nombre }),
      el('p', { className: 'adm-muted', textContent: [t.descripcion, meta].filter(Boolean).join(' · ') || ' ' })
    ]),
    el('div', { className: 'nl-template__foot' }, [
      cardButton('Usar', '', () => ui.useTemplate(t.id)),
      cardButton('Editar', 'adm-btn--ghost', () => editTemplate(t)),
      cardButton('Duplicar', 'adm-btn--ghost', () => duplicate(t)),
      t.modificada ? cardButton('Original', 'adm-btn--ghost', () => restoreOriginal(t)) : null,
      cardButton('Borrar', 'adm-btn--danger-ghost', () => remove(t))
    ])
  ]);
}

export function renderTemplates() {
  const list = allTemplates();
  $('nlTemplatesEmpty').hidden = list.length > 0;
  $('nlTemplates').replaceChildren(...list.map(card));
  const deleted = deletedBuiltins().length;
  $('nlTplRestore').hidden = deleted === 0;
  $('nlTplRestore').textContent = `Recuperar plantillas del taller (${deleted})`;
}

/**
 * @param {object} api funciones del redactor: readFields, loadFields, getState, setState,
 *   previewHtml, useTemplate, refresh, showTab, setStatus, friendlyError
 */
export function initTemplates(api) {
  ui = api;
  $('nlTplNew').addEventListener('click', () => editTemplate(null));
  $('nlTplNewHtml').addEventListener('click', () => editTemplate(null, 'html'));
  $('nlTplRestore').addEventListener('click', restoreDeleted);
  $('nlTplSave').addEventListener('click', saveEditing);
  $('nlTplCancel').addEventListener('click', leaveEditing);
  ['nlTplName', 'nlTplDesc'].forEach((id) => $(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveEditing(); }
  }));
}
