/* Newsletter · redacción del correo.
   - Plantillas (crear, modificar, duplicar, borrar): nl-templates.js.
   - Envío (desde Gmail con el Apps Script del taller) e historial: nl-send.js. */
import { buildEmail, fillPreview, sanitizeHtml, isHtmlTemplate } from './nl-email.js';
import { extractParams, extractBlocks, sourceDefaults } from './nl-html.js';
import { imageField, previewRecent, initImages, pickImage } from './nl-images.js';
import { linkField, pickLink, initLinks } from './nl-links.js';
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
let htmlSource = null; // código de la plantilla HTML en uso (null = diseño básico)

/* ---------- Campos del formulario ---------- */

const INPUTS = { asunto: 'nlAsunto', preheader: 'nlPreheader', titulo: 'nlTitulo', imagen: 'nlImagen', boton: 'nlBoton', botonUrl: 'nlBotonUrl' };

function bodyHtml() {
  return htmlMode ? $('nlHtml').value : $('nlEditor').innerHTML;
}

/* ---------- Plantillas de código HTML: formulario de campos ---------- */

const GENERAL_BLOCK = { id: 'general', label: 'General' };

function paramValues() {
  const valores = {};
  $('nlParamList').querySelectorAll('[data-key]').forEach((input) => { valores[input.dataset.key] = input.value; });
  return valores;
}

function hiddenBlocks() {
  return [...$('nlParamList').querySelectorAll('[data-block-toggle]')].filter((c) => !c.checked).map((c) => c.dataset.blockToggle);
}

function paramInput(p, value) {
  if (p.kind === 'image') return imageField(p, value, ctx.setStatus);
  if (p.kind === 'url') return linkField(p, value);
  const id = `nlp-${p.key.replace(/[^\w-]/g, '_')}`;
  const input = p.kind === 'textarea'
    ? el('textarea', { id, rows: 3, value })
    : el('input', { id, type: p.kind === 'email' ? 'email' : 'text', value });
  input.dataset.key = p.key;
  input.addEventListener('input', onEdit);
  return el('div', { className: 'adm-field' }, [el('label', { htmlFor: id, textContent: p.label }), input]);
}

/** Pinta un bloque de campos por cada bloque de la plantilla, con su interruptor. */
function renderParams(html, valores = {}, ocultos = []) {
  const params = extractParams(html);
  const blocks = [...(params.some((p) => p.block === 'general') ? [GENERAL_BLOCK] : []), ...extractBlocks(html)];
  const has = (k) => Object.prototype.hasOwnProperty.call(valores, k);
  const sets = blocks.map((b) => {
    const fields = params.filter((p) => p.block === b.id).map((p) => paramInput(p, has(p.key) ? String(valores[p.key]) : p.def));
    const off = ocultos.includes(b.id);
    const legendChildren = [el('span', { textContent: b.label })];
    if (b.id !== 'general') {
      const toggle = el('input', { type: 'checkbox', checked: !off });
      toggle.dataset.blockToggle = b.id;
      const sw = el('label', { className: 'adm-switch adm-switch--sm' }, [toggle, el('span', { className: 'adm-switch__track' }), el('span', { textContent: 'Incluir' })]);
      legendChildren.push(sw);
      toggle.addEventListener('change', () => { toggle.closest('fieldset').classList.toggle('is-off', !toggle.checked); onEdit(); });
    }
    const fieldset = el('fieldset', { className: `nl-param-block${off ? ' is-off' : ''}` }, [el('legend', {}, legendChildren), ...fields]);
    return fields.length || b.id !== 'general' ? fieldset : null;
  }).filter(Boolean);
  $('nlParamList').replaceChildren(...(sets.length ? sets : [el('p', { className: 'adm-muted', textContent: html.trim() ? 'Este código no tiene campos marcados con data-field ni imágenes.' : 'Pega el código HTML de la plantilla para ver aquí sus campos.' })]));
}

/** Cambio en el código de la plantilla: se vuelven a sacar los campos conservando lo ya escrito. */
const onSourceEdit = debounce(() => {
  const valores = paramValues();
  const ocultos = hiddenBlocks();
  htmlSource = $('nlSource').value;
  const defaults = sourceDefaults(htmlSource);
  if (!$('nlAsunto').value.trim() && defaults.asunto) $('nlAsunto').value = defaults.asunto;
  if (!$('nlPreheader').value.trim() && defaults.preheader) $('nlPreheader').value = defaults.preheader;
  renderParams(htmlSource, valores, ocultos);
  onEdit();
}, 500);

function showHtmlMode(on) {
  $('nlParams').hidden = !on;
  $('nlStdFields').hidden = on;
}

function readFields() {
  const base = { asunto: $('nlAsunto').value.trim(), preheader: $('nlPreheader').value.trim() };
  if (htmlSource !== null) {
    return { tipo: 'html', ...base, html: htmlSource, valores: paramValues(), ocultos: hiddenBlocks() };
  }
  const f = { cuerpo: bodyHtml().trim() };
  Object.entries(INPUTS).forEach(([key, id]) => { f[key] = $(id).value.trim(); });
  return f;
}

function writeFields(f = {}) {
  Object.entries(INPUTS).forEach(([key, id]) => { $(id).value = f[key] || ''; });
  // Imagen y enlace del diseño básico: tarjetas visuales; «Por defecto» = imagen de la plantilla.
  $('nlImagen').dataset.def = (findTemplate(currentTemplate) || {}).imagen || '';
  ['nlImagen', 'nlBotonUrl'].forEach((id) => $(id).dispatchEvent(new Event('nl:refresh')));
  if (isHtmlTemplate(f)) {
    htmlSource = String(f.html || '');
    $('nlSource').value = htmlSource;
    $('nlSourceBox').open = !htmlSource.trim();
    renderParams(htmlSource, f.valores || {}, f.ocultos || []);
    showHtmlMode(true);
  } else {
    htmlSource = null;
    const cuerpo = sanitizeHtml(f.cuerpo || '');
    $('nlEditor').innerHTML = cuerpo;
    $('nlHtml').value = cuerpo;
    showHtmlMode(false);
  }
  dirty = false;
  updatePreview();
}

/** Carga campos en el editor volviendo antes al modo visual. */
function loadFields(f) {
  if (htmlMode) syncMode(false);
  writeFields(f);
}

const textOf = (htmlText) => htmlText.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
/** ¿Hay algo escrito que se perdería al cambiar de plantilla? */
const hasWork = () => dirty && (htmlSource !== null || Boolean(textOf(bodyHtml())));

/* ---------- Vista previa y borrador ---------- */

function previewHtml(f = readFields()) {
  return previewRecent(fillPreview(buildEmail(f), { nombre: 'Ginés', email: 'suscriptor@ejemplo.com', baja: '#' }));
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

const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Selección del editor antes de abrir un diálogo (al cerrarlo se recupera para insertar ahí). */
function saveSelection() {
  const sel = window.getSelection();
  return sel.rangeCount && $('nlEditor').contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
}

function restoreSelection(range) {
  $('nlEditor').focus();
  if (!range) return;
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

/** «Enlace»: se elige la página en el selector visual. Sin texto marcado, se inserta su nombre. */
async function insertLink() {
  const range = saveSelection();
  const url = await pickLink();
  if (!url) return;
  restoreSelection(range);
  if (range && !range.collapsed) document.execCommand('createLink', false, url);
  else document.execCommand('insertHTML', false, `<a href="${attr(url)}">${attr(url.replace(/^mailto:/, ''))}</a>`);
  onEdit();
}

/** «Imagen»: se elige en la galería o se sube en ese momento. */
async function insertImage() {
  const range = saveSelection();
  const path = await pickImage();
  if (!path) return;
  restoreSelection(range);
  document.execCommand('insertHTML', false, `<p><img src="${attr(path)}" alt=""></p>`);
  onEdit();
}

function command(button) {
  if (button.hasAttribute('data-link')) { insertLink(); return; }
  if (button.hasAttribute('data-image')) { insertImage(); return; }
  $('nlEditor').focus();
  if (button.dataset.cmd) document.execCommand(button.dataset.cmd);
  if (button.dataset.block) document.execCommand('formatBlock', false, button.dataset.block);
  if (button.dataset.var) document.execCommand('insertText', false, button.dataset.var);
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
  if (hasWork()) {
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
    if (draft && (isHtmlTemplate(draft) || textOf(String(draft.cuerpo || '')))) dirty = true;
  }
  refreshTemplatesUi();
  refreshQuota();
}

async function reuse(campos) {
  if (isEditingTemplate()) { ctx.setStatus('Guarda o cancela la plantilla que estás editando antes de reutilizar un envío.', 'error'); return; }
  if (hasWork() && !(await ask({ title: 'Reutilizar envío', text: 'Se sustituirá lo que estás redactando.', ok: 'Reutilizar' }))) return;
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
  $('nlSource').addEventListener('input', onSourceEdit);
  $('nlParamList').addEventListener('input', (e) => { if (e.target.closest('.nl-img-card, .nl-link-card')) onEdit(); });
  initImages();
  initLinks();
  // Diseño básico: imagen de cabecera y enlace del botón como tarjetas visuales.
  $('nlImagenSlot').append(imageField({ label: 'Imagen de cabecera', def: '' }, '', ctx.setStatus, { id: 'nlImagen' }));
  $('nlBotonUrlSlot').append(linkField({ label: 'Enlace del botón' }, '', { id: 'nlBotonUrl', allowEmpty: true, emptyText: 'Sin enlace: el correo sale sin botón' }));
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
