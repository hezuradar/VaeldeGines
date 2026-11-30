/* Newsletter · redacción, plantillas, envío e historial.
   - Plantillas: las del taller (nl-email.js) + las guardadas en Firestore «newsletterPlantillas».
   - Envío: el panel genera el HTML final y lanza .github/workflows/newsletter.yml, que manda
     un correo individual a cada destinatario con Resend. Listas largas → varios lotes.
   - Historial: Firestore «newsletterEnvios» + estado de las ejecuciones en GitHub Actions. */
import {
  collection, getDocs, addDoc, setDoc, updateDoc, deleteDoc, doc, query, orderBy, limit, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { dispatchWorkflow, workflowRuns } from './github.js';
import { BUILTIN_TEMPLATES, FIELDS, buildEmail, fillPreview, siteBase, sanitizeHtml } from './nl-email.js';
import { db, $, el, fecha, ask, debounce } from './nl-ui.js';

const TEMPLATES = 'newsletterPlantillas';
const SENDS = 'newsletterEnvios';
const DRAFT_KEY = 'vdg-nl-borrador';
const WORKFLOW = 'newsletter.yml';
// GitHub limita a 65 535 caracteres los datos de un lanzamiento: se deja margen y se reparte en lotes.
const DISPATCH_BUDGET = 60000;
const MAX_PER_BATCH = 300;
const MAX_HTML = 45000;
const RESEND_FREE_DAILY = 100;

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

/* ---------- Envío ---------- */

/** Reparte la lista en lotes que quepan en un lanzamiento de GitHub. */
function chunk(list, html, asunto) {
  // Se mide el texto ya escapado en JSON, que es como lo cuenta GitHub.
  const size = (value) => JSON.stringify(value).length;
  const budget = DISPATCH_BUDGET - size(html) - size(asunto) - size(siteBase()) - 200;
  if (budget < 2000) throw new Error('El correo es demasiado largo para enviarlo. Acorta el texto o quita imágenes pegadas.');
  const batches = [];
  let current = [];
  list.forEach((r) => {
    const next = [...current, r];
    if (current.length && (size(JSON.stringify(next)) > budget || next.length > MAX_PER_BATCH)) {
      batches.push(current);
      current = [r];
    } else {
      current = next;
    }
  });
  if (current.length) batches.push(current);
  return batches;
}

function validate(f) {
  if (!f.asunto) return 'Escribe el asunto.';
  if (!textOf(f.cuerpo)) return 'Escribe el mensaje.';
  if (/data:image\//i.test(f.cuerpo)) return 'Hay imágenes pegadas dentro del texto. Usa imágenes de la web (assets/img/…) o direcciones https://.';
  if (f.boton && !f.botonUrl) return 'Falta el enlace del botón.';
  return '';
}

function friendlySendError(error) {
  if (error.status === 404) return 'Falta el flujo «Enviar newsletter» en el repositorio o el token no puede ver Actions.';
  if (error.status === 403) return 'El token de GitHub no puede lanzar flujos. En GitHub, edita el token y pon «Actions» en «Read and write».';
  if (error.status === 422) return 'GitHub no ha aceptado los datos del envío (puede que el correo sea demasiado largo).';
  return ctx.friendlyError(error);
}

/**
 * Registra el envío y lanza un lote por ejecución. Si un lote falla, los que faltan quedan
 * guardados en el historial («Lanzar pendientes») para no repetir a quien ya lo recibió.
 * @returns {Promise<{lanzados:number, total:number}>}
 */
async function dispatch(list, f, html, prueba, campos = f) {
  const batches = chunk(list, html, f.asunto);
  const template = findTemplate(currentTemplate);
  // Si el historial no se puede guardar (p. ej., reglas de Firestore sin publicar), se envía igualmente.
  const record = await addDoc(collection(db, SENDS), {
    asunto: f.asunto,
    campos,
    html,
    plantilla: template ? template.nombre : '',
    destinatarios: list.length,
    lotes: batches.length,
    lotesLanzados: 0,
    pendientes: list,
    prueba,
    fecha: serverTimestamp(),
    por: ctx.getUserEmail()
  }).catch(() => null);
  return launchBatches(record ? record.id : null, batches, f.asunto, html, prueba);
}

async function launchBatches(recordId, batches, asunto, html, prueba) {
  let lanzados = 0;
  try {
    for (const batch of batches) {
      await dispatchWorkflow(WORKFLOW, {
        asunto,
        html,
        destinatarios: JSON.stringify(batch),
        web: siteBase(),
        lote: prueba ? 'prueba' : `${lanzados + 1}/${batches.length}`
      });
      lanzados += 1;
    }
  } finally {
    if (recordId) await updateDoc(doc(db, SENDS, recordId), {
      lotesLanzados: lanzados,
      pendientes: batches.slice(lanzados).flat()
    }).catch(() => { /* el historial es secundario */ });
  }
  return { lanzados, total: batches.length };
}

async function launchPending(s) {
  const pending = Array.isArray(s.pendientes) ? s.pendientes : [];
  if (!pending.length) return;
  const ok = await ask({ title: 'Lanzar pendientes', text: `Se enviará «${s.asunto}» a las ${pending.length} direcciones que no llegaron a lanzarse.`, ok: 'Lanzar' });
  if (!ok) return;
  try {
    const { total } = await launchBatches(s.id, chunk(pending, s.html, s.asunto), s.asunto, s.html, Boolean(s.prueba));
    ctx.setStatus(`Pendientes lanzados (${total} lote(s)).`, 'ok');
  } catch (error) {
    ctx.setStatus(`${friendlySendError(error)} Lo que no se lanzó sigue como pendiente en el historial.`, 'error');
  }
  showHistory();
}

async function sendTest() {
  const f = readFields();
  const problem = validate(f);
  if (problem) { ctx.setStatus(problem, 'error'); return; }
  const email = ctx.getUserEmail();
  if (!email) { ctx.setStatus('No se ha podido leer tu correo de inicio de sesión.', 'error'); return; }
  $('nlTest').disabled = true;
  ctx.setStatus('Lanzando la prueba…');
  try {
    await dispatch([{ e: email, i: '', n: ctx.nameFor(email) }], { ...f, asunto: `[Prueba] ${f.asunto}` }, buildEmail(f), true, f);
    ctx.setStatus(`Prueba lanzada a ${email}. Llegará en uno o dos minutos.`, 'ok');
  } catch (error) {
    ctx.setStatus(friendlySendError(error), 'error');
  } finally {
    $('nlTest').disabled = false;
  }
}

async function sendAll(e) {
  e.preventDefault();
  const f = readFields();
  const problem = validate(f);
  if (problem) { ctx.setStatus(problem, 'error'); return; }
  const onlySelected = document.querySelector('input[name="nlTo"]:checked').value === 'seleccion';
  const list = ctx.recipients(onlySelected ? ctx.selectedIds() : null);
  if (!list.length) { ctx.setStatus('No hay destinatarios activos.', 'error'); return; }

  const html = buildEmail(f);
  if (html.length > MAX_HTML) { ctx.setStatus('El correo es demasiado largo. Acorta el texto.', 'error'); return; }
  let batches;
  try { batches = chunk(list, html, f.asunto).length; } catch (error) { ctx.setStatus(error.message, 'error'); return; }

  const text = [
    el('p', {}, [el('strong', { textContent: f.asunto })]),
    el('p', { textContent: `Se enviará un correo individual a ${list.length} ${list.length === 1 ? 'persona' : 'personas'}${onlySelected ? ' (selección)' : ''}${batches > 1 ? `, en ${batches} lotes` : ''}. Tardará unos ${Math.max(1, Math.ceil(list.length / 60))} min.` }),
    list.length > RESEND_FREE_DAILY
      ? el('p', { className: 'nl-warn', textContent: `Atención: el plan gratuito de Resend permite ${RESEND_FREE_DAILY} correos al día. Los que pasen de ese límite fallarán; revisa el resultado en el historial.` })
      : null
  ].filter(Boolean);
  if (!(await ask({ title: 'Enviar la newsletter', text, ok: 'Enviar ahora' }))) return;

  $('nlSend').disabled = true;
  ctx.setStatus('Lanzando el envío…');
  try {
    const { total } = await dispatch(list, f, html, false);
    ctx.setStatus(`Envío lanzado a ${list.length} suscriptores${total > 1 ? ` en ${total} lotes` : ''}. Puedes seguirlo en «Historial».`, 'ok');
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
    dirty = false;
    ctx.showTab('history');
  } catch (error) {
    ctx.setStatus(`${friendlySendError(error)} Si se llegó a lanzar algún lote, el resto queda como pendiente en «Historial»: no vuelvas a enviarlo entero.`, 'error');
    ctx.showTab('history');
  } finally {
    $('nlSend').disabled = false;
  }
}

/* ---------- Historial ---------- */

const RUN_STATE = {
  queued: ['En cola', 'pending'], in_progress: ['Enviando…', 'pending'], waiting: ['En espera', 'pending'],
  success: ['Enviado', 'ok'], failure: ['Con errores', 'error'], cancelled: ['Cancelado', 'error'], skipped: ['Omitido', 'error']
};

function runRow(r) {
  const [label, state] = RUN_STATE[r.conclusion || r.status] || [r.conclusion || r.status, 'pending'];
  return el('a', { className: 'nl-run', href: r.html_url, target: '_blank', rel: 'noopener' }, [
    el('span', { className: `nl-run__dot nl-run__dot--${state}` }),
    el('span', { className: 'nl-run__title', textContent: r.display_title || r.name }),
    el('span', { className: 'adm-muted', textContent: fecha(r.created_at, true) }),
    el('strong', { className: `nl-run__state nl-run__state--${state}`, textContent: label })
  ]);
}

function sendRow(s) {
  const view = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: 'Ver' });
  view.addEventListener('click', () => {
    $('nlViewTitle').textContent = s.asunto || 'Correo enviado';
    $('nlViewMeta').textContent = `${fecha(s.fecha, true)} · ${s.destinatarios} destinatario(s)`;
    $('nlViewFrame').srcdoc = fillPreview(String(s.html || ''), { nombre: 'Ginés', email: 'suscriptor@ejemplo.com', baja: '#' });
    $('nlViewDialog').showModal();
  });
  const reuse = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: 'Reutilizar' });
  reuse.addEventListener('click', async () => {
    if (dirty && textOf(bodyHtml()) && !(await ask({ title: 'Reutilizar envío', text: 'Se sustituirá lo que estás redactando.', ok: 'Reutilizar' }))) return;
    if (htmlMode) syncMode(false);
    writeFields(s.campos || {});
    ctx.showTab('compose');
  });
  const pending = Array.isArray(s.pendientes) ? s.pendientes.length : 0;
  const pendingButton = pending
    ? el('button', { type: 'button', className: 'adm-btn adm-btn--sm', textContent: `Lanzar pendientes (${pending})` })
    : null;
  if (pendingButton) pendingButton.addEventListener('click', () => launchPending(s));
  return el('div', { className: 'nl-send' }, [
    el('div', {}, [
      el('strong', { textContent: s.asunto || '(sin asunto)' }),
      s.prueba ? el('span', { className: 'nl-tag', textContent: 'prueba' }) : null,
      pending ? el('span', { className: 'nl-tag nl-tag--warn', textContent: `${pending} sin lanzar` }) : null,
      el('p', { className: 'adm-muted', textContent: `${fecha(s.fecha, true)} · ${s.destinatarios} destinatario(s)${s.plantilla ? ` · ${s.plantilla}` : ''}${s.por ? ` · ${s.por}` : ''}` })
    ]),
    el('div', { className: 'nl-send__actions' }, [pendingButton, view, reuse])
  ]);
}

export async function showHistory() {
  try {
    const snap = await getDocs(query(collection(db, SENDS), orderBy('fecha', 'desc'), limit(40)));
    const sends = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $('nlHistoryEmpty').hidden = sends.length > 0;
    $('nlHistory').replaceChildren(...sends.map(sendRow));
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
  try {
    const runs = await workflowRuns(WORKFLOW, 15);
    $('nlRuns').replaceChildren(...(runs.length ? runs.map(runRow) : [el('p', { className: 'adm-muted', textContent: 'Sin ejecuciones todavía.' })]));
  } catch (error) {
    $('nlRuns').replaceChildren(el('p', { className: 'adm-muted', textContent: `No se ha podido consultar GitHub: ${error.message}` }));
  }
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
  $('nlForm').addEventListener('submit', sendAll);
  $('nlTest').addEventListener('click', sendTest);
  $('nlClear').addEventListener('click', async () => {
    if (!(await ask({ title: 'Vaciar el correo', text: 'Se borrará lo escrito y se cargará de nuevo la plantilla elegida.', ok: 'Vaciar' }))) return;
    if (htmlMode) syncMode(false);
    writeFields(findTemplate(currentTemplate) || {});
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* sin almacenamiento */ }
  });
  $('nlHistoryRefresh').addEventListener('click', showHistory);
  document.querySelectorAll('[data-nl-device]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-nl-device]').forEach((c) => c.classList.toggle('is-active', c === b));
    $('nlFrameWrap').classList.toggle('is-mobile', b.dataset.nlDevice === 'mobile');
  }));
}
