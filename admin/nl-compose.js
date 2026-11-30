/* Newsletter · redacción y plantillas.
   - Plantillas: las del taller (nl-email.js) + las guardadas en Firestore «newsletterPlantillas».
   - El envío (desde Gmail con el Apps Script del taller) y el historial están en nl-send.js. */
import {
  collection, getDocs, addDoc, setDoc, deleteDoc, doc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { BUILTIN_TEMPLATES, FIELDS, buildEmail, fillPreview, sanitizeHtml } from './nl-email.js';
import { initSend, refreshQuota } from './nl-send.js';
import { db, $, el, fecha, ask, debounce } from './nl-ui.js';

export { showHistory } from './nl-send.js';

const TEMPLATES = 'newsletterPlantillas';
const DRAFT_KEY = 'vdg-nl-borrador';

let ctx = null;
let userTemplates = [];
let currentTemplate = BUILTIN_TEMPLATES[0].id;
let htmlMode = false;
let dirty = false;
let loaded = false;

/* ---------- Campos del formulario ---------- */

const INPUTS = { asunto: 'nlAsunto', preheader: 'nlPreheader', titulo: 'nlTitulo', imagen: 'nlImagen', boton: 'nlBoton', botonUrl: 'nlBotonUrl' };

function bodyHtml() {
  return htmlMode ? $('nlHtml').value : $('nlEditor').innerHTML;
}

function readFields() {
  const f = { cuerpo: bodyHtml().trim() };
  Object.entries(INPUTS).forEach(([key, id]) => { f[key] = $(id).value.trim(); });
  return f;
}

function writeFields(f) {
  Object.entries(INPUTS).forEach(([key, id]) => { $(id).value = f[key] || ''; });
  const cuerpo = sanitizeHtml(f.cuerpo || '');
  $('nlEditor').innerHTML = cuerpo;
  $('nlHtml').value = cuerpo;
  dirty = false;
  updatePreview();
}

const allTemplates = () => [...BUILTIN_TEMPLATES, ...userTemplates];
const findTemplate = (id) => allTemplates().find((t) => t.id === id);
const textOf = (htmlText) => htmlText.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();

/* ---------- Vista previa y borrador ---------- */

function previewHtml(f = readFields()) {
  return fillPreview(buildEmail(f), { nombre: 'Ginés', email: 'suscriptor@ejemplo.com', baja: '#' });
}

const saveDraft = debounce(() => {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...readFields(), plantilla: currentTemplate })); } catch { /* sin almacenamiento */ }
}, 400);

function updatePreview() {
  const f = readFields();
  $('nlPrevSubject').textContent = f.asunto || 'Sin asunto';
  $('nlPrevPre').textContent = f.preheader ? ` — ${f.preheader}` : '';
  $('nlFrame').srcdoc = previewHtml(f);
}

const onEdit = debounce(() => {
  dirty = true;
  updatePreview();
  saveDraft();
}, 250);

/* ---------- Editor ---------- */

function syncMode(toHtml) {
  if (toHtml) $('nlHtml').value = $('nlEditor').innerHTML;
  else $('nlEditor').innerHTML = sanitizeHtml($('nlHtml').value);
  htmlMode = toHtml;
  $('nlHtml').hidden = !toHtml;
  $('nlEditor').hidden = toHtml;
  $('nlMode').textContent = toHtml ? 'Ver editor' : 'Ver HTML';
  $('nlTools').querySelectorAll('button:not(#nlMode)').forEach((b) => { b.disabled = toHtml; });
}

function command(button) {
  $('nlEditor').focus();
  if (button.dataset.cmd) document.execCommand(button.dataset.cmd);
  if (button.dataset.block) document.execCommand('formatBlock', false, button.dataset.block);
  if (button.dataset.var) document.execCommand('insertText', false, button.dataset.var);
  if (button.hasAttribute('data-link')) {
    const url = window.prompt('Dirección del enlace (https://… o una página de la web, p. ej. guitarras.html):');
    if (url) document.execCommand('createLink', false, url.trim());
  }
  if (button.hasAttribute('data-image')) {
    const url = window.prompt('Imagen: ruta de la web (assets/img/…) o dirección completa (https://…):');
    if (url) document.execCommand('insertHTML', false, `<p><img src="${url.trim().replace(/"/g, '&quot;')}" alt=""></p>`);
  }
  onEdit();
}

/* ---------- Plantillas ---------- */

function renderTemplateSelect() {
  const option = (t) => el('option', { value: t.id, textContent: t.nombre, selected: t.id === currentTemplate });
  const own = userTemplates.length
    ? [el('optgroup', { label: 'Mis plantillas' }, userTemplates.map(option))]
    : [];
  $('nlTemplate').replaceChildren(el('optgroup', { label: 'Plantillas del taller' }, BUILTIN_TEMPLATES.map(option)), ...own);
}

async function applyTemplate(id) {
  const t = findTemplate(id);
  if (!t) return;
  if (dirty && textOf(bodyHtml())) {
    const ok = await ask({ title: 'Cambiar de plantilla', text: 'Se sustituirá lo que has escrito por el contenido de la plantilla.', ok: 'Cambiar' });
    if (!ok) { renderTemplateSelect(); return; }
  }
  currentTemplate = id;
  if (htmlMode) syncMode(false);
  writeFields(t);
  renderTemplateSelect();
  saveDraft();
}

async function saveTemplate() {
  const current = findTemplate(currentTemplate);
  const own = current && !current.builtin && !current.id.startsWith('base-') ? current : null;
  const nombre = (window.prompt('Nombre de la plantilla:', own ? own.nombre : '') || '').trim().slice(0, 60);
  if (!nombre) return;
  const existing = userTemplates.find((t) => t.nombre.toLowerCase() === nombre.toLowerCase());
  if (existing && !(await ask({ title: 'Sustituir plantilla', text: `Ya existe «${nombre}». ¿Quieres sobrescribirla?`, ok: 'Sobrescribir' }))) return;
  const data = { nombre, descripcion: 'Plantilla guardada desde el panel.', actualizada: serverTimestamp() };
  const f = readFields();
  FIELDS.forEach((k) => { data[k] = f[k] || ''; });
  try {
    if (existing) await setDoc(doc(db, TEMPLATES, existing.id), data);
    const id = existing ? existing.id : (await addDoc(collection(db, TEMPLATES), data)).id;
    await loadTemplates();
    currentTemplate = id;
    dirty = false;
    renderTemplateSelect();
    renderTemplates();
    ctx.setStatus(`Plantilla «${nombre}» guardada.`, 'ok');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

async function deleteTemplate(t) {
  if (!(await ask({ title: 'Borrar plantilla', text: `Se borrará la plantilla «${t.nombre}». Los envíos ya hechos no cambian.`, ok: 'Borrar', danger: true }))) return;
  try {
    await deleteDoc(doc(db, TEMPLATES, t.id));
    await loadTemplates();
    if (currentTemplate === t.id) currentTemplate = BUILTIN_TEMPLATES[0].id;
    renderTemplateSelect();
    renderTemplates();
    ctx.setStatus('Plantilla borrada.', 'ok');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

function templateCard(t) {
  const own = !t.id.startsWith('base-');
  const frame = el('iframe', { title: `Vista previa de ${t.nombre}`, loading: 'lazy', tabIndex: -1 });
  frame.setAttribute('sandbox', '');
  frame.srcdoc = previewHtml(t);
  const use = el('button', { type: 'button', className: 'adm-btn adm-btn--sm', textContent: 'Usar' });
  use.addEventListener('click', async () => { await applyTemplate(t.id); ctx.showTab('compose'); });
  const remove = own ? el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--danger-ghost', textContent: 'Borrar' }) : null;
  if (remove) remove.addEventListener('click', () => deleteTemplate(t));
  return el('article', { className: 'nl-template' }, [
    el('div', { className: 'nl-template__thumb' }, [frame]),
    el('div', { className: 'nl-template__body' }, [
      el('p', { className: 'adm-eyebrow', textContent: own ? 'Mi plantilla' : 'Del taller' }),
      el('h3', { textContent: t.nombre }),
      el('p', { className: 'adm-muted', textContent: own && t.actualizada ? `Guardada el ${fecha(t.actualizada)}` : (t.descripcion || '') })
    ]),
    el('div', { className: 'nl-template__foot' }, [use, remove])
  ]);
}

function renderTemplates() {
  $('nlTemplates').replaceChildren(...allTemplates().map(templateCard));
}

async function loadTemplates() {
  const snap = await getDocs(collection(db, TEMPLATES));
  userTemplates = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
}

/* ---------- Arranque ---------- */

export async function refreshCompose() {
  await loadTemplates().catch((error) => ctx.setStatus(ctx.friendlyError(error), 'error'));
  if (!loaded) {
    loaded = true;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { draft = null; }
    if (draft && findTemplate(draft.plantilla)) currentTemplate = draft.plantilla;
    writeFields(draft || findTemplate(currentTemplate));
    // Un borrador recuperado cuenta como trabajo sin guardar: no se pisa sin preguntar.
    if (draft && textOf(String(draft.cuerpo || ''))) dirty = true;
  }
  renderTemplateSelect();
  renderTemplates();
  refreshQuota();
}

async function reuse(campos) {
  if (dirty && textOf(bodyHtml()) && !(await ask({ title: 'Reutilizar envío', text: 'Se sustituirá lo que estás redactando.', ok: 'Reutilizar' }))) return;
  if (htmlMode) syncMode(false);
  writeFields(campos);
  ctx.showTab('compose');
}

export function initCompose(context) {
  ctx = context;
  $('nlTools').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('nlTools').querySelectorAll('button:not(#nlMode)').forEach((b) => b.addEventListener('click', () => command(b)));
  $('nlMode').addEventListener('click', () => { syncMode(!htmlMode); onEdit(); });
  $('nlEditor').addEventListener('input', onEdit);
  $('nlHtml').addEventListener('input', onEdit);
  Object.values(INPUTS).forEach((id) => $(id).addEventListener('input', onEdit));
  $('nlTemplate').addEventListener('change', () => applyTemplate($('nlTemplate').value));
  $('nlSaveTemplate').addEventListener('click', saveTemplate);
  $('nlClear').addEventListener('click', async () => {
    if (!(await ask({ title: 'Vaciar el correo', text: 'Se borrará lo escrito y se cargará de nuevo la plantilla elegida.', ok: 'Vaciar' }))) return;
    if (htmlMode) syncMode(false);
    writeFields(findTemplate(currentTemplate) || {});
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
  });
  document.querySelectorAll('[data-nl-device]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-nl-device]').forEach((c) => c.classList.toggle('is-active', c === b));
    $('nlFrameWrap').classList.toggle('is-mobile', b.dataset.nlDevice === 'mobile');
  }));

  initSend({
    ...ctx,
    readFields,
    reuse,
    templateName: () => (findTemplate(currentTemplate) || {}).nombre || '',
    onSent: () => {
      dirty = false;
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
    }
  });
}
