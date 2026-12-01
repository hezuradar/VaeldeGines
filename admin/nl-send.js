/* Newsletter · envío e historial.
   Los correos salen desde Gmail con el Apps Script del taller (nl-mailer.js), igual que en la
   web de HezurAdar: el panel manda la lista por tandas y guarda el resultado en Firestore
   «newsletterEnvios». Lo que no se envía (cuota diaria de Gmail agotada, fallo de conexión)
   queda como pendiente y se lanza con «Enviar pendientes» sin repetir a nadie. */
import {
  collection, getDocs, addDoc, updateDoc, doc, query, orderBy, limit, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { buildEmail, fillPreview, siteBase, isHtmlTemplate } from './nl-email.js';
import { mailerReady, mailerStatus, mailerSend, PER_CALL } from './nl-mailer.js';
import { db, $, el, fecha, ask } from './nl-ui.js';

const SENDS = 'newsletterEnvios';
const MAX_HTML = 90000;
const MAX_FAILURES_KEPT = 200;

let ctx = null;
let busy = false;

const textOf = (htmlText) => String(htmlText || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
const idToken = () => ctx.getIdToken();

/* ---------- Cuota de Gmail ---------- */

function showQuota(status) {
  const box = $('nlQuota');
  if (!mailerReady()) {
    box.dataset.state = 'error';
    box.textContent = 'El envío de correo aún no está conectado: falta publicar el Apps Script del taller y poner su dirección en admin/nl-mailer.js.';
    return;
  }
  if (!status) { box.dataset.state = ''; box.textContent = 'Comprobando el servicio de correo…'; return; }
  box.dataset.state = status.cuota > 0 ? 'ok' : 'error';
  box.textContent = `Sale desde ${status.remitente} · Gmail permite enviar hoy ${status.cuota} correo(s) más.`;
}

async function quota() {
  const status = await mailerStatus(await idToken());
  showQuota(status);
  return status;
}

export async function refreshQuota() {
  showQuota(null);
  if (!mailerReady()) return;
  try { await quota(); } catch (error) {
    $('nlQuota').dataset.state = 'error';
    $('nlQuota').textContent = `No se ha podido consultar el servicio de correo: ${error.message}`;
  }
}

/* ---------- Envío por tandas ---------- */

function validate(f) {
  if (ctx.isEditingTemplate && ctx.isEditingTemplate()) return 'Estás editando una plantilla: guárdala o cancela antes de enviar.';
  if (!f.asunto) return 'Escribe el asunto.';
  if (isHtmlTemplate(f) ? !String(f.html || '').trim() : !textOf(f.cuerpo)) return 'Escribe el mensaje.';
  if (/data:image\//i.test(isHtmlTemplate(f) ? JSON.stringify(f.valores || {}) : f.cuerpo)) return 'Hay imágenes pegadas dentro del texto. Usa imágenes de la web (assets/img/…) o direcciones https://.';
  if (f.boton && !f.botonUrl) return 'Falta el enlace del botón.';
  if (!mailerReady()) return 'El envío de correo aún no está conectado (ver el aviso sobre los botones).';
  return '';
}

/**
 * Comprueba que las imágenes de la propia web que lleva el correo ya están publicadas
 * (una recién subida tarda 1–2 minutos). Devuelve las que aún no se pueden ver.
 */
async function missingImages(html) {
  const base = siteBase();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const own = [...new Set([...doc.images].map((i) => i.getAttribute('src') || '').filter((src) => src.startsWith(base)))];
  const results = await Promise.all(own.map(async (src) => {
    try { return (await fetch(src, { method: 'HEAD', cache: 'no-store' })).ok ? null : src; } catch { return src; }
  }));
  return results.filter(Boolean);
}

async function imagesReady(html) {
  const missing = await missingImages(html);
  if (!missing.length) return true;
  ctx.setStatus(`Hay ${missing.length} imagen(es) que la web todavía está publicando (tarda 1–2 minutos tras subirlas). Espera un momento y vuelve a enviar.`, 'error');
  return false;
}

/**
 * Envía `pending` por tandas y va guardando el progreso en el registro del envío.
 * Se detiene si Gmail se queda sin cuota o si falla la conexión: lo que falte queda pendiente.
 */
async function runSend(recordId, { asunto, html }, pending, previous = {}) {
  let enviados = previous.enviados || 0;
  let fallidos = [...(previous.fallidos || [])];
  let queue = [...pending];
  const total = enviados + fallidos.length + queue.length;
  const save = (estado) => (recordId ? updateDoc(doc(db, SENDS, recordId), {
    enviados, fallidos: fallidos.slice(0, MAX_FAILURES_KEPT), pendientes: queue, estado
  }).catch(() => { /* el historial es secundario */ }) : Promise.resolve());

  try {
    while (queue.length) {
      const batch = queue.slice(0, PER_CALL);
      ctx.setStatus(`Enviando… ${enviados + fallidos.length} de ${total}`);
      const result = await mailerSend(await idToken(), { asunto, html, web: siteBase(), destinatarios: batch });
      const left = Array.isArray(result.pendientes) ? result.pendientes : [];
      enviados += result.enviados || 0;
      fallidos = [...fallidos, ...(result.fallidos || [])];
      queue = [...left, ...queue.slice(batch.length)];
      if (left.length) break; // Gmail sin cuota hoy
      await save('enviando');
    }
  } finally {
    await save(queue.length ? 'pendiente' : (fallidos.length ? 'con errores' : 'completado'));
  }
  return { enviados, fallidos, pendientes: queue.length, total };
}

function summary({ enviados, fallidos, pendientes, total }) {
  const parts = [`Enviados ${enviados} de ${total}.`];
  if (fallidos.length) parts.push(`${fallidos.length} con error (detalle en «Historial» → Ver).`);
  if (pendientes) parts.push(`${pendientes} pendientes: Gmail no permite más envíos hoy. Lánzalos mañana desde «Historial».`);
  return parts.join(' ');
}

function createRecord(f, list, html, prueba, campos) {
  return addDoc(collection(db, SENDS), {
    asunto: f.asunto,
    campos,
    html,
    plantilla: ctx.templateName(),
    destinatarios: list.length,
    enviados: 0,
    fallidos: [],
    pendientes: list,
    estado: 'enviando',
    prueba,
    fecha: serverTimestamp(),
    por: ctx.getUserEmail()
  }).then((r) => r.id).catch(() => null); // sin las reglas publicadas se envía igualmente
}

async function guarded(button, action) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    ctx.setStatus(`${error.message} Lo que no se haya enviado queda como pendiente en «Historial».`, 'error');
  } finally {
    busy = false;
    button.disabled = false;
    refreshQuota();
  }
}

function sendTest() {
  const f = ctx.readFields();
  const problem = validate(f);
  if (problem) { ctx.setStatus(problem, 'error'); return undefined; }
  const email = ctx.getUserEmail();
  return guarded($('nlTest'), async () => {
    const html = buildEmail(f);
    if (!(await imagesReady(html))) return;
    const test = { ...f, asunto: `[Prueba] ${f.asunto}` };
    const list = [{ e: email, i: '', n: ctx.nameFor(email) }];
    const recordId = await createRecord(test, list, html, true, f);
    const result = await runSend(recordId, { asunto: test.asunto, html }, list);
    ctx.setStatus(result.enviados ? `Prueba enviada a ${email}.` : summary(result), result.enviados ? 'ok' : 'error');
  });
}

async function sendAll(e) {
  e.preventDefault();
  const f = ctx.readFields();
  const problem = validate(f);
  if (problem) { ctx.setStatus(problem, 'error'); return; }
  const onlySelected = document.querySelector('input[name="nlTo"]:checked').value === 'seleccion';
  const list = ctx.recipients(onlySelected ? ctx.selectedIds() : null);
  if (!list.length) { ctx.setStatus('No hay destinatarios activos.', 'error'); return; }
  const html = buildEmail(f);
  if (html.length > MAX_HTML) { ctx.setStatus('El correo es demasiado largo. Acorta el texto.', 'error'); return; }
  if (!(await imagesReady(html))) return;

  let status;
  try { status = await quota(); } catch (error) { ctx.setStatus(`No se ha podido consultar Gmail: ${error.message}`, 'error'); return; }
  const today = Math.min(status.cuota, list.length);
  const text = [
    el('p', {}, [el('strong', { textContent: f.asunto })]),
    el('p', { textContent: `Se enviará un correo individual desde ${status.remitente} a ${list.length} ${list.length === 1 ? 'persona' : 'personas'}${onlySelected ? ' (selección)' : ''}.` }),
    list.length > status.cuota
      ? el('p', { className: 'nl-warn', textContent: `Gmail solo permite enviar ${status.cuota} correo(s) más hoy. Se enviarán ${today} ahora y los otros ${list.length - today} quedarán pendientes para lanzarlos mañana desde «Historial».` })
      : null
  ].filter(Boolean);
  if (!(await ask({ title: 'Enviar la newsletter', text, ok: 'Enviar ahora' }))) return;

  await guarded($('nlSend'), async () => {
    const recordId = await createRecord(f, list, html, false, f);
    const result = await runSend(recordId, { asunto: f.asunto, html }, list);
    ctx.setStatus(summary(result), result.fallidos.length || result.pendientes ? 'error' : 'ok');
    ctx.onSent();
    ctx.showTab('history');
  });
}

async function sendPending(s, button) {
  const pending = Array.isArray(s.pendientes) ? s.pendientes : [];
  if (!pending.length) return;
  let status;
  try { status = await quota(); } catch (error) { ctx.setStatus(error.message, 'error'); return; }
  if (!status.cuota) { ctx.setStatus('Gmail no permite más envíos hoy. Vuelve a intentarlo mañana.', 'error'); return; }
  const ok = await ask({
    title: 'Enviar pendientes',
    text: `Se enviará «${s.asunto}» a ${Math.min(status.cuota, pending.length)} de las ${pending.length} direcciones pendientes.`,
    ok: 'Enviar'
  });
  if (!ok) return;
  await guarded(button, async () => {
    const result = await runSend(s.id, { asunto: s.asunto, html: s.html }, pending, { enviados: s.enviados, fallidos: s.fallidos });
    ctx.setStatus(summary(result), result.fallidos.length || result.pendientes ? 'error' : 'ok');
  });
  showHistory();
}

/* ---------- Historial ---------- */

const STATE = {
  completado: ['Enviado', 'ok'],
  'con errores': ['Con errores', 'error'],
  pendiente: ['Pendiente', 'pending'],
  enviando: ['Sin terminar', 'pending']
};

function openView(s) {
  const fails = Array.isArray(s.fallidos) ? s.fallidos : [];
  $('nlViewTitle').textContent = s.asunto || 'Correo enviado';
  $('nlViewMeta').textContent = `${fecha(s.fecha, true)} · ${s.enviados || 0} de ${s.destinatarios} enviados`;
  $('nlViewFails').hidden = fails.length === 0;
  $('nlViewFailList').replaceChildren(...fails.map((x) => el('li', { textContent: `${x.e}: ${x.error}` })));
  $('nlViewFrame').srcdoc = fillPreview(String(s.html || ''), { nombre: 'Ginés', email: 'suscriptor@ejemplo.com', baja: '#' });
  $('nlViewDialog').showModal();
}

function rowButton(text, cls, onClick) {
  const b = el('button', { type: 'button', className: `adm-btn adm-btn--sm ${cls}`, textContent: text });
  b.addEventListener('click', () => onClick(b));
  return b;
}

function sendRow(s) {
  const pending = Array.isArray(s.pendientes) ? s.pendientes.length : 0;
  const fails = Array.isArray(s.fallidos) ? s.fallidos.length : 0;
  const [label, state] = STATE[s.estado] || (pending ? STATE.pendiente : STATE.completado);
  const detail = [
    fecha(s.fecha, true),
    `${s.enviados || 0} de ${s.destinatarios} enviados`,
    fails ? `${fails} con error` : '',
    pending ? `${pending} pendientes` : '',
    s.plantilla || ''
  ].filter(Boolean).join(' · ');
  return el('div', { className: 'nl-send' }, [
    el('span', { className: `nl-run__dot nl-run__dot--${state}`, title: label }),
    el('div', { className: 'nl-send__main' }, [
      el('strong', { textContent: s.asunto || '(sin asunto)' }),
      s.prueba ? el('span', { className: 'nl-tag', textContent: 'prueba' }) : null,
      el('p', { className: 'adm-muted', textContent: detail })
    ]),
    el('strong', { className: `nl-run__state nl-run__state--${state}`, textContent: label }),
    el('div', { className: 'nl-send__actions' }, [
      pending ? rowButton(`Enviar pendientes (${pending})`, '', (b) => sendPending(s, b)) : null,
      rowButton('Ver', 'adm-btn--ghost', () => openView(s)),
      rowButton('Reutilizar', 'adm-btn--ghost', () => ctx.reuse(s.campos || {}))
    ])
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
}

/**
 * @param {object} context ctx del panel más readFields, templateName, reuse, onSent y getIdToken.
 */
export function initSend(context) {
  ctx = context;
  $('nlForm').addEventListener('submit', sendAll);
  $('nlTest').addEventListener('click', sendTest);
  $('nlHistoryRefresh').addEventListener('click', showHistory);
  showQuota(null);
}
