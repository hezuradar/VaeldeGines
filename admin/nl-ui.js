/* Newsletter: utilidades compartidas del panel (DOM, fechas, confirmación, Firestore). */
import { initializeApp, getApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);

export const $ = (id) => document.getElementById(id);

export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

/** Crea un elemento con propiedades e hijos (texto siempre como textContent, nunca HTML). */
export function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  children.filter((c) => c !== null && c !== undefined && c !== false).forEach((c) => node.append(c));
  return node;
}

/** Fecha de Firestore, Date o texto → Date (o null). */
export function toDate(value) {
  if (!value) return null;
  const d = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fecha(value, withTime = false) {
  const d = toDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat('es-ES', withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

/**
 * Diálogo de confirmación propio (en lugar de window.confirm).
 * @param {{title:string, text:string|Node[], ok?:string, danger?:boolean}} options
 * @returns {Promise<boolean>}
 */
export function ask({ title, text, ok = 'Aceptar', danger = false }) {
  const dialog = $('nlConfirm');
  $('nlConfirmTitle').textContent = title;
  const body = Array.isArray(text) ? text : [el('p', { textContent: text })];
  $('nlConfirmText').replaceChildren(...body);
  const okButton = $('nlConfirmOk');
  okButton.textContent = ok;
  okButton.classList.toggle('adm-btn--danger', danger);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

/** Descarga un texto como archivo. */
export function download(filename, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type });
  const a = el('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Celda CSV segura: comillas escapadas y sin fórmulas (=, +, -, @) que Excel ejecutaría. */
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function debounce(fn, ms) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
