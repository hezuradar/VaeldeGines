/* Newsletter · redacción del correo.
   - Plantillas (crear, modificar, duplicar, borrar): nl-templates.js.
   - Envío (desde Gmail con el Apps Script del taller) e historial: nl-send.js. */
import { buildEmail, fillPreview, sanitizeHtml } from './nl-email.js';
import { initSend, refreshQuota } from './nl-send.js';
import {
  initTemplates, loadTemplates, renderTemplates, allTemplates, findTemplate, saveCurrentAs, isEditingTemplate
} from './nl-templates.js';
import { $, el, ask, debounce } from './nl-ui.js';

export { showHistory } from './nl-send.js';

const DRAFT_KEY = 'vdg-nl-borrador';

let ctx = null;
let currentTemplate = 'base-novedades';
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

function writeFields(f = {}) {
  Object.entries(INPUTS).forEach(([key, id]) => { $(id).value = f[key] || ''; });
  const cuerpo = sanitizeHtml(f.cuerpo || '');
  $('nlEditor').innerHTML = cuerpo;
  $('nlHtml').value = cuerpo;
  dirty = false;
  updatePreview();
}

/** Carga campos en el editor volviendo antes al modo visual. */
function loadFields(f) {
  if (htmlMode) syncMode(false);
  writeFields(f);
}

const textOf = (htmlText) => htmlText.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();

/* ---------- Vista previa y borrador ---------- */

function previewHtml(f = readFields()) {
  return fillPreview(buildEmail(f), { nombre: 'Ginés', email: 'suscriptor@ejemplo.com', baja: '#' });
}

// El borrador es el correo que se está redactando; mientras se edita una plantilla no se toca.
const saveDraft = debounce(() => {
  if (isEditingTemplate()) return;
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

/* ---------- Selector de plantilla del redactor ---------- */

function renderTemplateSelect() {
  const list = allTemplates();
  if (!findTemplate(currentTemplate) && list.length) currentTemplate = list[0].id;
  const option = (t) => el('option', { value: t.id, textContent: t.nombre, selected: t.id === currentTemplate });
  const groups = [
    ['Plantillas del taller', list.filter((t) => t.origen === 'taller')],
    ['Mis plantillas', list.filter((t) => t.origen === 'propia')]
  ].filter(([, items]) => items.length);
  $('nlTemplate').replaceChildren(...(groups.length
    ? groups.map(([label, items]) => el('optgroup', { label }, items.map(option)))
    : [el('option', { value: '', textContent: 'No hay plantillas' })]));
}

function refreshTemplatesUi() {
  renderTemplateSelect();
  renderTemplates();
}

async function applyTemplate(id) {
  const t = findTemplate(id);
  if (!t) return false;
  if (dirty && textOf(bodyHtml())) {
    const ok = await ask({ title: 'Cambiar de plantilla', text: 'Se sustituirá lo que has escrito por el contenido de la plantilla.', ok: 'Cambiar' });
    if (!ok) { renderTemplateSelect(); return false; }
  }
  currentTemplate = id;
  loadFields(t);
  renderTemplateSelect();
  saveDraft();
  return true;
}

/** «Usar» desde la pestaña Plantillas. */
async function useTemplate(id) {
  if (isEditingTemplate()) { ctx.setStatus('Guarda o cancela la plantilla que estás editando antes de usar otra.', 'error'); return; }
  if (await applyTemplate(id)) ctx.showTab('compose');
}

async function saveAsTemplate() {
  const id = await saveCurrentAs(readFields());
  if (!id) return;
  currentTemplate = id;
  dirty = false;
  renderTemplateSelect();
}

/* ---------- Arranque ---------- */

export async function refreshCompose() {
  await loadTemplates().catch((error) => ctx.setStatus(ctx.friendlyError(error), 'error'));
  if (!loaded) {
    loaded = true;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { draft = null; }
    if (draft && findTemplate(draft.plantilla)) currentTemplate = draft.plantilla;
    renderTemplateSelect();
    writeFields(draft || findTemplate(currentTemplate) || {});
    // Un borrador recuperado cuenta como trabajo sin guardar: no se pisa sin preguntar.
    if (draft && textOf(String(draft.cuerpo || ''))) dirty = true;
  }
  refreshTemplatesUi();
  refreshQuota();
}

async function reuse(campos) {
  if (isEditingTemplate()) { ctx.setStatus('Guarda o cancela la plantilla que estás editando antes de reutilizar un envío.', 'error'); return; }
  if (dirty && textOf(bodyHtml()) && !(await ask({ title: 'Reutilizar envío', text: 'Se sustituirá lo que estás redactando.', ok: 'Reutilizar' }))) return;
  loadFields(campos);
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
  $('nlSaveTemplate').addEventListener('click', saveAsTemplate);
  $('nlClear').addEventListener('click', async () => {
    if (!(await ask({ title: 'Vaciar el correo', text: 'Se borrará lo escrito y se cargará de nuevo la plantilla elegida.', ok: 'Vaciar' }))) return;
    loadFields(findTemplate(currentTemplate) || {});
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
  });
  document.querySelectorAll('[data-nl-device]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-nl-device]').forEach((c) => c.classList.toggle('is-active', c === b));
    $('nlFrameWrap').classList.toggle('is-mobile', b.dataset.nlDevice === 'mobile');
  }));

  initTemplates({
    readFields,
    loadFields,
    previewHtml,
    useTemplate,
    refresh: refreshTemplatesUi,
    showTab: ctx.showTab,
    setStatus: ctx.setStatus,
    friendlyError: ctx.friendlyError,
    getState: () => ({ fields: readFields(), template: currentTemplate, dirty }),
    setState: (s) => {
      currentTemplate = s.template;
      loadFields(s.fields);
      dirty = s.dirty;
      renderTemplateSelect();
    }
  });

  initSend({
    ...ctx,
    readFields,
    reuse,
    isEditingTemplate,
    templateName: () => (findTemplate(currentTemplate) || {}).nombre || '',
    onSent: () => {
      dirty = false;
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
    }
  });
}
