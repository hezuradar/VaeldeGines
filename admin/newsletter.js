/* Newsletter: suscriptores en Firestore y envío por GitHub Actions + Resend.
   El alta la hace el visitante en el pie de la web; aquí solo se consulta,
   se exporta, se borra y se lanza el correo a toda la lista. */
import { initializeApp, getApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore, collection, getDocs, deleteDoc, doc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { dispatchWorkflow } from './github.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);

let ctx = null;
let items = [];

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const fecha = (value) => {
  const d = value && typeof value.toDate === 'function' ? value.toDate() : (value ? new Date(value) : null);
  return d && !Number.isNaN(d.getTime())
    ? new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)
    : '—';
};

function render() {
  const term = ($('nlSearch').value || '').trim().toLowerCase();
  const shown = items.filter((s) => !term || s.email.toLowerCase().includes(term));
  $('nlCount').textContent = String(items.length);
  $('nlEmpty').hidden = items.length > 0;
  $('nlExport').disabled = items.length === 0;

  const rows = shown.map((s) => {
    const remove = el('button', { type: 'button', className: 'adm-btn adm-btn--danger-ghost', textContent: 'Borrar' });
    remove.addEventListener('click', async () => {
      if (!confirm(`Borrar ${s.email} de la lista?`)) return;
      try {
        await deleteDoc(doc(db, 'newsletter', s.id));
        ctx.setStatus('Correo borrado de la lista.', 'ok');
        await refreshNewsletter();
      } catch (error) {
        ctx.setStatus(ctx.friendlyError(error), 'error');
      }
    });
    return el('div', { className: 'adm-nl-row' }, [
      el('span', { className: 'adm-nl-email', textContent: s.email }),
      el('span', { className: 'adm-muted', textContent: fecha(s.fecha) }),
      remove
    ]);
  });
  $('nlList').replaceChildren(...rows);
}

export async function refreshNewsletter() {
  const snap = await getDocs(collection(db, 'newsletter'));
  items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const da = a.fecha?.toDate?.() || new Date(a.fecha || 0);
      const db2 = b.fecha?.toDate?.() || new Date(b.fecha || 0);
      return db2 - da;
    });
  render();
}

function exportCsv() {
  const header = 'email,fecha\n';
  const body = items.map((s) => `"${String(s.email).replace(/"/g, '""')}","${fecha(s.fecha)}"`).join('\n');
  const blob = new Blob(['\uFEFF' + header + body + '\n'], { type: 'text/csv;charset=utf-8' });
  const a = el('a', {
    href: URL.createObjectURL(blob),
    download: `newsletter-${new Date().toISOString().slice(0, 10)}.csv`
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function initNewsletter(context) {
  ctx = context;
  $('nlSearch').addEventListener('input', render);
  $('nlExport').addEventListener('click', exportCsv);

  $('nlForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const asunto = $('nlAsunto').value.trim();
    const titulo = $('nlTitulo').value.trim();
    const mensaje = $('nlMensaje').value.trim();
    if (!asunto || !mensaje) { ctx.setStatus('Escribe el asunto y el mensaje.', 'error'); return; }
    if (!items.length) { ctx.setStatus('No hay suscriptores en la lista.', 'error'); return; }
    if (items.length > 500) { ctx.setStatus('Hay más de 500 suscriptores. Reduce la lista antes de enviar.', 'error'); return; }
    if (!confirm(`Enviar la newsletter a ${items.length} direcciones? Se enviará un correo individual a cada una.`)) return;

    ctx.setStatus('Lanzando el envío…');
    $('nlSend').disabled = true;
    try {
      await dispatchWorkflow('newsletter.yml', {
        asunto,
        titulo,
        mensaje,
        correos: JSON.stringify(items.map((s) => s.email))
      });
      ctx.setStatus('Envío lanzado. Puedes seguirlo en la pestaña Actions de GitHub.', 'ok');
      $('nlForm').reset();
    } catch (error) {
      if (error.status === 404) {
        ctx.setStatus('Falta el flujo «Enviar newsletter» en el repositorio o el token no puede ver Actions.', 'error');
      } else {
        ctx.setStatus(ctx.friendlyError(error), 'error');
      }
    } finally {
      $('nlSend').disabled = false;
    }
  });
}
