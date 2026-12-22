/* Panel → Cursos → «Reseñas»: opiniones que dejan los alumnos en el aula (1-5 estrellas y texto).
   - Interruptor «Mostrar las reseñas en la página de cursos»: Firestore ajustes/cursos { resenas }.
     cursos.html lo lee en directo (assets/js/cursos-resenas.js): no hace falta republicar la web.
   - Lista de todas las reseñas (resenas/{cursoId}__{uid}) con ocultar/mostrar y borrar.
     Una reseña oculta no sale en la web y el alumno no puede volver a mostrarla. */
import {
  collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getCursos } from './cursos.js';

const $ = (id) => document.getElementById(id);
const fecha = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

let ctx = null;
let resenas = [];   // [{ id, cursoId, nombre, estrellas, texto, fecha: Date|null, visible }]
let filtro = '';

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const tituloCurso = (id) => (getCursos().find((c) => c.id === id) || { titulo: `${id} (borrado)` }).titulo;
const estrellasTexto = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

function resumen() {
  const visibles = resenas.filter((r) => r.visible);
  const media = visibles.length ? visibles.reduce((s, r) => s + r.estrellas, 0) / visibles.length : 0;
  $('reCount').textContent = String(resenas.length);
  $('reResumen').textContent = resenas.length
    ? `${visibles.length} visibles · media ${media.toLocaleString('es-ES', { maximumFractionDigits: 1 })} de 5`
    : '';
}

async function cambiarVisible(r) {
  try {
    await updateDoc(doc(ctx.db, 'resenas', r.id), { visible: !r.visible });
    resenas = resenas.map((x) => (x.id === r.id ? { ...x, visible: !r.visible } : x));
    render();
    ctx.setStatus(r.visible ? 'Reseña oculta en la web.' : 'Reseña visible en la web.', 'ok');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

async function borrar(r) {
  if (!window.confirm(`¿Borrar la reseña de ${r.nombre} sobre «${tituloCurso(r.cursoId)}»? No se puede deshacer.`)) return;
  try {
    await deleteDoc(doc(ctx.db, 'resenas', r.id));
    resenas = resenas.filter((x) => x.id !== r.id);
    render();
    ctx.setStatus('Reseña borrada.', 'ok');
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

function fila(r) {
  const ver = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: r.visible ? 'Ocultar' : 'Mostrar' });
  ver.addEventListener('click', () => cambiarVisible(r));
  const quitar = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--danger-ghost', textContent: 'Borrar' });
  quitar.addEventListener('click', () => borrar(r));
  const stars = el('span', { className: 're-stars', textContent: estrellasTexto(r.estrellas) });
  stars.setAttribute('aria-label', `${r.estrellas} de 5 estrellas`);
  return el('tr', { className: r.visible ? '' : 'is-muted' }, [
    el('td', {}, [el('strong', { textContent: r.nombre }), el('br'), el('span', { className: 'adm-muted', textContent: tituloCurso(r.cursoId) })]),
    el('td', {}, [stars]),
    el('td', { className: 're-texto', textContent: r.texto }),
    el('td', { textContent: r.fecha ? fecha.format(r.fecha) : '—' }),
    el('td', {}, [el('span', { className: `nl-badge ${r.visible ? 'nl-badge--activo' : 'nl-badge--baja'}`, textContent: r.visible ? 'Visible' : 'Oculta' })]),
    el('td', { className: 'nl-actions' }, [ver, quitar])
  ]);
}

function render() {
  resumen();
  const lista = resenas.filter((r) => !filtro || r.cursoId === filtro);
  $('reEmpty').hidden = lista.length > 0;
  $('reTableWrap').hidden = !lista.length;
  $('reBody').replaceChildren(...lista.map(fila));
  const actual = $('reCurso').value;
  $('reCurso').replaceChildren(
    el('option', { value: '', textContent: 'Todos los cursos' }),
    ...getCursos().map((c) => el('option', { value: c.id, textContent: c.titulo }))
  );
  $('reCurso').value = getCursos().some((c) => c.id === actual) ? actual : '';
}

export async function refreshResenas() {
  const [snap, ajuste] = await Promise.all([
    getDocs(collection(ctx.db, 'resenas')),
    getDoc(doc(ctx.db, 'ajustes', 'cursos'))
  ]);
  resenas = snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      cursoId: String(x.cursoId || ''),
      nombre: String(x.nombre || 'Alumno'),
      estrellas: Math.min(5, Math.max(1, Number(x.estrellas) || 1)),
      texto: String(x.texto || ''),
      fecha: x.fecha && typeof x.fecha.toDate === 'function' ? x.fecha.toDate() : null,
      visible: x.visible !== false
    };
  }).sort((a, b) => (b.fecha ? b.fecha.getTime() : 0) - (a.fecha ? a.fecha.getTime() : 0));
  $('reActivo').checked = ajuste.exists() && ajuste.data().resenas === true;
  render();
}

async function onSwitch() {
  const activo = $('reActivo').checked;
  $('reActivo').disabled = true;
  try {
    await setDoc(doc(ctx.db, 'ajustes', 'cursos'), { resenas: activo, actualizado: serverTimestamp() });
    ctx.setStatus(activo ? 'Las reseñas ya se muestran en la página de cursos.' : 'Las reseñas ya no se muestran en la página de cursos.', 'ok');
  } catch (error) {
    $('reActivo').checked = !activo;
    ctx.setStatus(ctx.friendlyError(error), 'error');
  } finally {
    $('reActivo').disabled = false;
  }
}

export function initResenas(context) {
  ctx = context;
  $('reActivo').addEventListener('change', onSwitch);
  $('reCurso').addEventListener('change', () => { filtro = $('reCurso').value; render(); });
  $('reRefresh').addEventListener('click', () => refreshResenas().catch((error) => ctx.setStatus(ctx.friendlyError(error), 'error')));
}
