/* Newsletter · suscriptores (Firestore, colección «newsletter»).
   El alta pública la hace el pie de la web (solo email + fecha); la baja pública, baja.html.
   Aquí se listan, filtran, añaden, editan, importan, exportan, dan de baja y borran.
   La redacción, las plantillas y el envío están en nl-compose.js. */
import {
  collection, getDocs, addDoc, updateDoc, doc, writeBatch, serverTimestamp, deleteField
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, $, el, toDate, fecha, ask, download, csvCell, EMAIL_RE } from './nl-ui.js';
import { initCompose, refreshCompose, showHistory } from './nl-compose.js';

const COLLECTION = 'newsletter';
const BATCH_LIMIT = 450;
const NEW_DAYS = 30;
const ORIGEN = { web: 'Web', panel: 'Panel', importado: 'Importado' };

let ctx = null;
let items = [];
let filter = 'activo';
const selected = new Set();

/* ---------- Datos ---------- */

const normalize = (d) => {
  const data = d.data();
  return {
    id: d.id,
    email: String(data.email || '').trim().toLowerCase(),
    nombre: String(data.nombre || ''),
    notas: String(data.notas || ''),
    estado: data.estado === 'baja' ? 'baja' : 'activo',
    origen: ORIGEN[data.origen] ? data.origen : 'web',
    fecha: data.fecha || null,
    fechaBaja: data.fechaBaja || null
  };
};

const time = (s) => (toDate(s.fecha) || new Date(0)).getTime();

/** Agrupa por correo, la suscripción más reciente primero (si se dio de baja y volvió, cuenta el alta). */
function groups() {
  const map = new Map();
  items.forEach((s) => map.set(s.email, [...(map.get(s.email) || []), s]));
  return [...map.values()].map((list) => [...list].sort((a, b) => time(b) - time(a)));
}

const bajaTime = (s) => (s.estado === 'baja' ? (toDate(s.fechaBaja) || toDate(s.fecha) || new Date(0)).getTime() : -1);

/**
 * Estado real de un correo con varias suscripciones: está de baja si alguna baja es posterior
 * al alta más reciente (p. ej., se dio de baja con el enlace de un correo antiguo).
 * @param {object[]} list documentos del mismo correo, el más reciente primero
 * @returns {'activo'|'baja'}
 */
function groupState(list) {
  const lastAlta = Math.max(...list.map(time));
  return list.some((s) => s.estado === 'baja' && bajaTime(s) >= lastAlta) ? 'baja' : 'activo';
}

/**
 * Un destinatario por correo, solo activos. Con `onlyIds`, solo los correos seleccionados.
 * @param {Set<string>|null} onlyIds
 * @returns {{e:string, i:string, n:string}[]}
 */
export function recipients(onlyIds = null) {
  return groups()
    .filter((list) => !onlyIds || list.some((s) => onlyIds.has(s.id)))
    .filter((list) => groupState(list) === 'activo')
    .map((list) => {
      const nombre = list.map((s) => s.nombre).find(Boolean) || '';
      return { e: list[0].email, i: list[0].id, n: nombre };
    });
}

export const selectedIds = () => new Set(selected);

/** Nombre guardado para un correo (para la prueba al propio administrador). */
export const nameFor = (email) => (items.find((s) => s.email === String(email).toLowerCase() && s.nombre) || {}).nombre || '';

export async function refreshNewsletter() {
  const snap = await getDocs(collection(db, COLLECTION));
  items = snap.docs.map(normalize).sort((a, b) => time(b) - time(a));
  [...selected].forEach((id) => { if (!items.some((s) => s.id === id)) selected.delete(id); });
  render();
  await refreshCompose();
}

/* ---------- Pintado ---------- */

function stats() {
  const g = groups();
  const since = Date.now() - NEW_DAYS * 864e5;
  const dupes = g.reduce((n, list) => n + list.length - 1, 0);
  const activos = g.filter((list) => groupState(list) === 'activo');
  $('nlStatActivos').textContent = String(activos.length);
  $('nlStatBajas').textContent = String(g.length - activos.length);
  $('nlStatNuevos').textContent = String(activos.filter((list) => time(list[0]) >= since).length);
  $('nlStatDuplicados').textContent = String(dupes);
  $('nlDupes').hidden = dupes === 0;
}

function visible() {
  const term = ($('nlSearch').value || '').trim().toLowerCase();
  return items
    .filter((s) => filter === 'all' || s.estado === filter)
    .filter((s) => !term || s.email.includes(term) || s.nombre.toLowerCase().includes(term));
}

function actionButton(label, className, onClick) {
  const button = el('button', { type: 'button', className: `adm-btn adm-btn--sm ${className}`, textContent: label });
  button.addEventListener('click', onClick);
  return button;
}

function row(s, dupeEmails) {
  const check = el('input', { type: 'checkbox', checked: selected.has(s.id) });
  check.setAttribute('aria-label', `Seleccionar ${s.email}`);
  check.addEventListener('change', () => {
    if (check.checked) selected.add(s.id); else selected.delete(s.id);
    check.closest('tr').classList.toggle('is-selected', check.checked);
    renderBulk();
  });

  const emailCell = el('td', { className: 'nl-email' }, [
    el('span', { textContent: s.email }),
    dupeEmails.has(s.email) ? el('span', { className: 'nl-tag', textContent: 'repetido' }) : null,
    s.notas ? el('small', { className: 'adm-muted nl-notes', textContent: s.notas }) : null
  ]);
  const alta = el('td', { className: 'adm-muted', textContent: fecha(s.fecha) });
  if (s.estado === 'baja' && s.fechaBaja) alta.title = `Baja: ${fecha(s.fechaBaja)}`;

  return el('tr', { className: selected.has(s.id) ? 'is-selected' : '' }, [
    el('td', { className: 'nl-check' }, [check]),
    emailCell,
    el('td', { textContent: s.nombre || '—' }),
    el('td', {}, [el('span', { className: `nl-badge nl-badge--${s.estado}`, textContent: s.estado === 'activo' ? 'Activo' : 'Baja' })]),
    el('td', { className: 'adm-muted', textContent: ORIGEN[s.origen] }),
    alta,
    el('td', { className: 'nl-row-actions' }, [
      actionButton('Editar', 'adm-btn--ghost', () => openSubscriber(s)),
      actionButton(s.estado === 'activo' ? 'Dar de baja' : 'Reactivar', 'adm-btn--ghost',
        () => setEstado([s.id], s.estado === 'activo' ? 'baja' : 'activo')),
      actionButton('Borrar', 'adm-btn--danger-ghost', () => removeMany([s.id]))
    ])
  ]);
}

function renderBulk() {
  const sel = recipients(selected).length;
  $('nlBulk').hidden = selected.size === 0;
  $('nlSelCount').textContent = String(selected.size);
  $('nlToSel').textContent = String(sel);
  $('nlToSelRadio').disabled = sel === 0;
  if (sel === 0 && $('nlToSelRadio').checked) document.querySelector('input[name="nlTo"][value="activos"]').checked = true;
  const shown = visible();
  const all = $('nlSelectAll');
  all.checked = shown.length > 0 && shown.every((s) => selected.has(s.id));
  all.indeterminate = !all.checked && shown.some((s) => selected.has(s.id));
}

function render() {
  stats();
  const dupeEmails = new Set(groups().filter((l) => l.length > 1).map((l) => l[0].email));
  const shown = visible();
  $('nlEmpty').hidden = shown.length > 0;
  $('nlTableWrap').hidden = shown.length === 0;
  $('nlExport').disabled = items.length === 0;
  $('nlList').replaceChildren(...shown.map((s) => row(s, dupeEmails)));
  $('nlToActivos').textContent = String(recipients().length);
  renderBulk();
}

/* ---------- Acciones ---------- */

async function run(message, action) {
  try {
    await action();
    ctx.setStatus(message, 'ok');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
  await refreshNewsletter().catch((error) => ctx.setStatus(ctx.friendlyError(error), 'error'));
}

/** Escribe en lotes (Firestore admite 500 operaciones por lote). */
async function batched(ids, apply) {
  for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    ids.slice(i, i + BATCH_LIMIT).forEach((id) => apply(batch, doc(db, COLLECTION, id)));
    await batch.commit();
  }
}

/** Ids de todas las suscripciones de los mismos correos (una baja o un alta afecta a todas). */
const withSameEmail = (ids) => {
  const emails = new Set(items.filter((s) => ids.includes(s.id)).map((s) => s.email));
  return items.filter((s) => emails.has(s.email)).map((s) => s.id);
};

function setEstado(selectedIdList, estado) {
  const ids = withSameEmail(selectedIdList);
  const data = estado === 'baja'
    ? { estado: 'baja', fechaBaja: serverTimestamp() }
    : { estado: 'activo', fechaBaja: deleteField() };
  const count = new Set(items.filter((s) => ids.includes(s.id)).map((s) => s.email)).size;
  return run(estado === 'baja' ? `${count} correo(s) dado(s) de baja.` : `${count} correo(s) reactivado(s).`,
    () => batched(ids, (batch, ref) => batch.update(ref, data)));
}

async function removeMany(ids) {
  const first = items.find((s) => s.id === ids[0]);
  const ok = await ask({
    title: ids.length === 1 ? '¿Borrar este suscriptor?' : `¿Borrar ${ids.length} suscriptores?`,
    text: `${ids.length === 1 ? `Se borrará ${first ? first.email : 'el correo'} de la lista.` : 'Se borrarán definitivamente de la lista.'} Si solo quieres que deje de recibir correos, usa «Dar de baja».`,
    ok: 'Sí, borrar',
    danger: true
  });
  if (!ok) return;
  ids.forEach((id) => selected.delete(id));
  await run(`${ids.length} borrado(s) de la lista.`, () => batched(ids, (batch, ref) => batch.delete(ref)));
}

async function dedupe() {
  const extra = groups().filter((l) => l.length > 1);
  const ok = await ask({
    title: 'Limpiar duplicados',
    text: `Se conserva la suscripción más reciente de cada correo repetido (${extra.length}) y se borran las demás. El nombre y las notas de las copias pasan a la que se conserva.`,
    ok: 'Limpiar'
  });
  if (!ok) return;
  await run('Duplicados eliminados.', async () => {
    const batch = writeBatch(db);
    extra.forEach((list) => {
      const [keep, ...rest] = list;
      const nombre = keep.nombre || rest.map((r) => r.nombre).find(Boolean) || '';
      const notas = [keep.notas, ...rest.map((r) => r.notas)].filter(Boolean).join(' · ').slice(0, 500);
      const estado = groupState(list);
      const update = { nombre, notas, estado };
      if (estado === 'baja' && keep.estado !== 'baja') update.fechaBaja = serverTimestamp();
      batch.update(doc(db, COLLECTION, keep.id), update);
      rest.forEach((r) => batch.delete(doc(db, COLLECTION, r.id)));
    });
    await batch.commit();
  });
}

/* ---------- Alta y edición ---------- */

let editing = null;

function openSubscriber(s = null) {
  editing = s;
  $('nlSubTitle').textContent = s ? 'Editar suscriptor' : 'Añadir suscriptor';
  $('nlSubEmail').value = s ? s.email : '';
  $('nlSubNombre').value = s ? s.nombre : '';
  $('nlSubEstado').value = s ? s.estado : 'activo';
  $('nlSubNotas').value = s ? s.notas : '';
  $('nlSubError').textContent = '';
  $('nlSubDialog').showModal();
  $('nlSubEmail').focus();
}

function estadoChange(estado) {
  if (editing && editing.estado === estado) return {};
  if (estado === 'baja') return { fechaBaja: serverTimestamp() };
  return editing ? { fechaBaja: deleteField() } : {};
}

async function saveSubscriber(e) {
  e.preventDefault();
  const email = $('nlSubEmail').value.trim().toLowerCase();
  const nombre = $('nlSubNombre').value.trim().slice(0, 80);
  const notas = $('nlSubNotas').value.trim().slice(0, 500);
  const estado = $('nlSubEstado').value === 'baja' ? 'baja' : 'activo';
  if (!EMAIL_RE.test(email) || email.length > 120) { $('nlSubError').textContent = 'Escribe un correo válido.'; return; }
  if (items.some((s) => s.email === email && (!editing || s.id !== editing.id))) {
    $('nlSubError').textContent = 'Ese correo ya está en la lista.';
    return;
  }
  const data = { email, nombre, notas, estado, ...estadoChange(estado) };
  const target = editing;
  $('nlSubDialog').close();
  await run(target ? 'Suscriptor actualizado.' : 'Suscriptor añadido.', () => (target
    ? updateDoc(doc(db, COLLECTION, target.id), data)
    : addDoc(collection(db, COLLECTION), { ...data, origen: 'panel', fecha: serverTimestamp() })));
}

/* ---------- Importar y exportar ---------- */

/** «correo» o «correo, nombre» por línea (también ; o tabulador). Devuelve los válidos y nuevos. */
function parseImport(text) {
  const known = new Set(items.map((s) => s.email));
  const seen = new Set();
  const result = { rows: [], invalid: 0, repeated: 0 };
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const cells = line.split(/[;,\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
    const email = (cells.find((c) => EMAIL_RE.test(c)) || '').toLowerCase();
    if (!email) {
      if (!/correo|email|e-mail/i.test(line)) result.invalid += 1; // la cabecera del CSV no es un error
      return;
    }
    if (known.has(email) || seen.has(email)) { result.repeated += 1; return; }
    seen.add(email);
    const nombre = cells.find((c) => c && !EMAIL_RE.test(c) && !/^(activo|baja|web|panel|importado)$/i.test(c) && !/\d/.test(c)) || '';
    result.rows.push({ email, nombre: nombre.slice(0, 80) });
  });
  return result;
}

function updateImportSummary() {
  const text = $('nlImportText').value;
  const { rows, invalid, repeated } = parseImport(text);
  $('nlImportSummary').textContent = text.trim()
    ? `${rows.length} nuevos · ${repeated} ya estaban o repetidos · ${invalid} líneas sin correo válido`
    : '';
  $('nlImportGo').disabled = rows.length === 0;
}

async function importSubscribers(e) {
  e.preventDefault();
  const { rows } = parseImport($('nlImportText').value);
  if (!rows.length) return;
  $('nlImportDialog').close();
  await run(`${rows.length} suscriptores importados.`, async () => {
    for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      rows.slice(i, i + BATCH_LIMIT).forEach((r) => {
        batch.set(doc(collection(db, COLLECTION)), { ...r, notas: '', estado: 'activo', origen: 'importado', fecha: serverTimestamp() });
      });
      await batch.commit();
    }
  });
}

function exportCsv() {
  const header = ['email', 'nombre', 'estado', 'origen', 'alta', 'baja', 'notas'].join(',');
  const lines = items.map((s) => [s.email, s.nombre, s.estado, ORIGEN[s.origen], fecha(s.fecha), s.estado === 'baja' ? fecha(s.fechaBaja) : '', s.notas]
    .map(csvCell).join(','));
  download(`newsletter-${new Date().toISOString().slice(0, 10)}.csv`, `﻿${header}\n${lines.join('\n')}\n`);
}

/* ---------- Pestañas ---------- */

export function showTab(name) {
  document.querySelectorAll('[data-nl-tab]').forEach((b) => {
    const active = b.dataset.nlTab === name;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-nl-panel]').forEach((p) => { p.hidden = p.dataset.nlPanel !== name; });
  if (name === 'history') showHistory();
}

/* ---------- Arranque ---------- */

function initSelection() {
  $('nlSelectAll').addEventListener('change', () => {
    visible().forEach((s) => { if ($('nlSelectAll').checked) selected.add(s.id); else selected.delete(s.id); });
    render();
  });
  $('nlBulkClear').addEventListener('click', () => { selected.clear(); render(); });
  $('nlBulkBaja').addEventListener('click', () => setEstado([...selected], 'baja'));
  $('nlBulkAlta').addEventListener('click', () => setEstado([...selected], 'activo'));
  $('nlBulkDelete').addEventListener('click', () => removeMany([...selected]));
  $('nlBulkSend').addEventListener('click', () => {
    $('nlToSelRadio').checked = true;
    showTab('compose');
  });
}

function initImport() {
  $('nlImport').addEventListener('click', () => {
    $('nlImportForm').reset();
    updateImportSummary();
    $('nlImportDialog').showModal();
  });
  $('nlImportText').addEventListener('input', updateImportSummary);
  $('nlImportFile').addEventListener('change', async () => {
    const file = $('nlImportFile').files[0];
    if (!file) return;
    if (file.size > 2e6) { $('nlImportSummary').textContent = 'El archivo es demasiado grande (máx. 2 MB).'; return; }
    $('nlImportText').value = await file.text();
    updateImportSummary();
  });
  $('nlImportForm').addEventListener('submit', importSubscribers);
}

export function initNewsletter(context) {
  ctx = context;
  document.querySelectorAll('[data-nl-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.nlTab)));
  document.querySelectorAll('[data-nl-filter]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.nlFilter;
    document.querySelectorAll('[data-nl-filter]').forEach((c) => c.classList.toggle('is-active', c === b));
    render();
  }));
  document.querySelectorAll('[data-nl-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  $('nlSearch').addEventListener('input', render);
  $('nlExport').addEventListener('click', exportCsv);
  $('nlAdd').addEventListener('click', () => openSubscriber());
  $('nlSubForm').addEventListener('submit', saveSubscriber);
  $('nlDedupe').addEventListener('click', dedupe);
  initSelection();
  initImport();

  initCompose({ ...ctx, recipients, selectedIds, nameFor, showTab });
}
