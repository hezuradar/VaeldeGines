/* Cursos en vídeo: alta, edición y borrado.
   - Ficha pública (título, precio, enlace de compra, foto…) en _tools/data/cursos.json, como el resto
     de la web: cada cambio es un commit y «Publicar web» regenera cursos.html.
   - Lecciones (enlaces de los vídeos) y lista de documentos en Firestore cursosContenido/{id}: nunca
     en el repositorio, que es público. Solo las leen los administradores y los alumnos con acceso vigente.
   - Documentación (PDF, planos…): curso-docs.js; los archivos van troceados en cursosArchivos/{id}/partes.
   El identificador de un curso no cambia: es la clave de los accesos de los alumnos. */
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { readText, putFile, toBase64, CURSOS_PATH, CURSO_PHOTO_DIR } from './github.js';
import { addPendingPhoto, photoUrl, commitPhotos, discardPending, deleteCatalogPhotos, isPending } from './fotos.js';
import { parseVideo } from '../assets/js/video-embed.js';
import { leerDocumentos } from '../assets/js/curso-docs.js';
import { initDocs, abrirDocs, validarDocs, subirDocs, borrarQuitados, borrarTodos } from './curso-docs.js';

const $ = (id) => document.getElementById(id);
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX_VIDEOS = 200;
const TIPO_VIDEO = { youtube: 'YouTube', vimeo: 'Vimeo', archivo: 'Archivo de vídeo' };

let ctx = null;
let items = [];
let currentId = null;
let imagen = '';          // ruta guardada o referencia pendiente (pending:<n>)
let originalImagen = '';
let videos = [];          // [{ titulo, url, descripcion }] del curso abierto
let saving = false;

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const slugify = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'curso';

const precioTexto = (c) => c.precioTexto || (Number(c.precio) > 0
  ? `${Number(c.precio).toLocaleString('es-ES', { minimumFractionDigits: Number.isInteger(Number(c.precio)) ? 0 : 2 })} €`
  : 'Precio a consultar');

/** Cursos cargados (para el editor de alumnos). */
export const getCursos = () => items;

/* ---------- Listado ---------- */

function tile(c) {
  const edit = el('button', { type: 'button', className: 'adm-btn adm-btn--sm', textContent: 'Editar' });
  edit.addEventListener('click', () => open(c));
  const remove = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--danger-ghost', textContent: 'Borrar' });
  remove.addEventListener('click', () => del(c));
  const lecciones = Number(c.lecciones) || 0;
  return el('article', { className: `adm-tile${c.publicado === false ? ' is-draft' : ''}` }, [
    el('figure', { className: 'adm-tile__media' }, [
      el('img', { alt: '', loading: 'lazy', width: 400, height: 300, src: photoUrl(c.imagen) || '../assets/img/craft-plane.jpg' }),
      el('span', { className: 'adm-tile__cat', textContent: c.nivel || 'Curso' }),
      el('span', { className: 'adm-tile__photos', textContent: `${lecciones} ${lecciones === 1 ? 'lección' : 'lecciones'}` })
    ]),
    el('div', { className: 'adm-tile__body' }, [
      el('h3', { textContent: c.titulo }),
      el('p', { className: 'adm-tile__price', textContent: precioTexto(c) }),
      el('p', { className: 'adm-muted adm-tile__meta', textContent: `${c.publicado === false ? 'Oculto en la web' : 'Visible en la web'} · ${c.enlacePago ? 'Con enlace de compra' : 'Se solicita por contacto'}` })
    ]),
    el('footer', { className: 'adm-tile__foot' }, [el('span', { className: 'adm-spacer' }), remove, edit])
  ]);
}

function render() {
  $('cuCount').textContent = String(items.length);
  $('cuEmpty').hidden = items.length > 0;
  const nuevo = el('button', { type: 'button', className: 'adm-tile adm-tile--new' }, [
    el('span', { className: 'adm-tile__plus', textContent: '+', ariaHidden: 'true' }),
    el('strong', { textContent: 'Nuevo curso' }),
    el('span', { textContent: 'Ficha, precio y lecciones en vídeo' })
  ]);
  nuevo.addEventListener('click', () => open(null));
  $('cuGrid').replaceChildren(nuevo, ...items.map(tile));
}

export async function refreshCursos() {
  const file = await readText(CURSOS_PATH);
  items = (file ? JSON.parse(file.content) || [] : []).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  render();
}

/* ---------- Foto ---------- */

function renderCover() {
  const src = imagen ? photoUrl(imagen) : '';
  const pick = el('button', { type: 'button', className: 'adm-btn adm-btn--sm', textContent: imagen ? 'Cambiar foto' : 'Subir foto' });
  pick.addEventListener('click', () => $('cu-foto').click());
  const actions = [pick];
  if (imagen) {
    const quitar = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: 'Quitar' });
    quitar.addEventListener('click', () => { discardPending([imagen]); imagen = ''; renderCover(); });
    actions.push(quitar);
  }
  $('cu-cover').replaceChildren(
    src ? el('img', { src, alt: '' }) : el('span', { className: 'adm-cover__empty', textContent: 'Sin foto: se usará una del taller' }),
    el('div', { className: 'adm-cover__actions' }, actions)
  );
}

async function onPhoto() {
  const file = $('cu-foto').files[0];
  $('cu-foto').value = '';
  if (!file) return;
  try {
    if (isPending(imagen)) discardPending([imagen]);
    imagen = await addPendingPhoto(file);
    renderCover();
  } catch (error) {
    $('cursoError').textContent = error.message;
  }
}

/* ---------- Lecciones ---------- */

function videoRow(v, i) {
  const field = (label, input) => el('label', { className: 'cu-video__field' }, [el('span', { textContent: label }), input]);
  const titulo = el('input', { value: v.titulo || '', maxLength: 120, placeholder: `Lección ${i + 1}` });
  titulo.addEventListener('input', () => { videos[i] = { ...videos[i], titulo: titulo.value }; });
  const url = el('input', { type: 'url', value: v.url || '', maxLength: 400, placeholder: 'https://youtu.be/…', spellcheck: false });
  const tipo = el('span', { className: 'cu-video__tipo' });
  const showTipo = () => {
    const parsed = parseVideo(url.value);
    tipo.textContent = !url.value.trim() ? '' : (parsed ? `✓ ${TIPO_VIDEO[parsed.tipo]}` : (/drive\.google\./i.test(url.value) ? 'Google Drive no se admite: usa YouTube «no listado», Vimeo o un .mp4' : 'Enlace no reconocido'));
    tipo.classList.toggle('is-error', Boolean(url.value.trim()) && !parsed);
  };
  url.addEventListener('input', () => { videos[i] = { ...videos[i], url: url.value }; showTipo(); });
  showTipo();
  const texto = el('textarea', { value: v.descripcion || '', maxLength: 2000, rows: 2, placeholder: 'Qué se ve en esta lección (opcional)' });
  texto.addEventListener('input', () => { videos[i] = { ...videos[i], descripcion: texto.value }; });

  const tool = (label, text, fn, disabled = false) => {
    const b = el('button', { type: 'button', className: 'adm-btn adm-btn--ghost adm-btn--sm', textContent: text, disabled });
    b.setAttribute('aria-label', label);
    b.addEventListener('click', fn);
    return b;
  };
  const move = (to) => () => {
    const next = [...videos];
    [next[i], next[to]] = [next[to], next[i]];
    videos = next;
    renderVideos();
  };
  return el('li', { className: 'cu-video' }, [
    el('span', { className: 'cu-video__num', textContent: String(i + 1).padStart(2, '0') }),
    el('div', { className: 'cu-video__fields' }, [field('Título', titulo), field('Enlace del vídeo', url), tipo, field('Descripción', texto)]),
    el('div', { className: 'cu-video__tools' }, [
      tool(`Subir la lección ${i + 1}`, '↑', move(i - 1), i === 0),
      tool(`Bajar la lección ${i + 1}`, '↓', move(i + 1), i === videos.length - 1),
      tool(`Quitar la lección ${i + 1}`, '✕', () => { videos = videos.filter((_, j) => j !== i); renderVideos(); })
    ])
  ]);
}

function renderVideos() {
  $('cu-videos').replaceChildren(...videos.map(videoRow));
  $('cu-video-add').disabled = videos.length >= MAX_VIDEOS;
}

/* ---------- Editor ---------- */

async function open(item) {
  currentId = item ? item.id : null;
  imagen = item ? (item.imagen || '') : '';
  originalImagen = imagen;
  videos = [];
  $('cursoEditorEyebrow').textContent = item ? 'Editar curso' : 'Nuevo curso';
  $('cursoEditorTitle').textContent = item ? item.titulo : 'Curso';
  $('cu-titulo').value = item ? item.titulo : '';
  $('cu-id').value = item ? item.id : '';
  $('cu-id').readOnly = Boolean(item);
  $('cu-orden').value = item ? (item.orden ?? 0) : items.length;
  ['subtitulo', 'nivel', 'duracion', 'precioTexto', 'enlacePago', 'descripcion'].forEach((k) => { $(`cu-${k}`).value = item ? (item[k] || '') : ''; });
  $('cu-precio').value = item && item.precio ? item.precio : '';
  $('cu-incluye').value = item && Array.isArray(item.incluye) ? item.incluye.join('\n') : '';
  $('cu-publicado').checked = item ? item.publicado !== false : true;
  $('cu-delete').hidden = !item;
  $('cursoError').textContent = '';
  renderCover();
  renderVideos();
  abrirDocs(item ? item.id : null, item ? null : []);
  $('cursoEditor').showModal();
  $('cu-titulo').focus();
  if (!item) return;
  $('cu-video-add').disabled = true;
  $('cu-videos').replaceChildren(el('li', { className: 'adm-muted', textContent: 'Cargando lecciones…' }));
  try {
    const snap = await getDoc(doc(ctx.db, 'cursosContenido', item.id));
    if (currentId !== item.id) return;
    videos = snap.exists() && Array.isArray(snap.data().videos) ? snap.data().videos : [];
    renderVideos();
    abrirDocs(item.id, leerDocumentos(snap.exists() ? snap.data() : null));
  } catch (error) {
    $('cursoError').textContent = `No se han podido cargar las lecciones y los documentos: ${ctx.friendlyError(error)}`;
    $('cu-videos').replaceChildren();
    $('cu-docs').replaceChildren();
  }
}

/** Valida el formulario y devuelve { curso, lecciones } o lanza un Error con el motivo. */
function readForm() {
  const titulo = $('cu-titulo').value.trim();
  if (!titulo) throw new Error('Escribe el título del curso.');
  const id = currentId || ($('cu-id').value.trim() || slugify(titulo));
  if (!ID.test(id)) throw new Error('El identificador solo puede llevar minúsculas, números y guiones.');
  if (!currentId && items.some((c) => c.id === id)) throw new Error(`Ya hay un curso con el identificador «${id}». Cámbialo.`);
  const enlacePago = $('cu-enlacePago').value.trim();
  if (enlacePago && !/^https:\/\/[^\s"<>]+$/i.test(enlacePago)) throw new Error('El enlace de compra tiene que empezar por https://');
  const lecciones = videos
    .map((v) => ({ titulo: String(v.titulo || '').trim().slice(0, 120), url: String(v.url || '').trim(), descripcion: String(v.descripcion || '').trim().slice(0, 2000) }))
    .filter((v) => v.url || v.titulo);
  const mala = lecciones.findIndex((v) => !parseVideo(v.url));
  if (mala >= 0) throw new Error(`La lección ${mala + 1} no tiene un enlace de vídeo válido (YouTube, Vimeo o .mp4 con https).`);
  validarDocs();
  const precio = Number($('cu-precio').value);
  return {
    lecciones,
    curso: {
      id,
      titulo: titulo.slice(0, 90),
      subtitulo: $('cu-subtitulo').value.trim().slice(0, 140),
      descripcion: $('cu-descripcion').value.trim().slice(0, 2000),
      nivel: $('cu-nivel').value.trim().slice(0, 40),
      duracion: $('cu-duracion').value.trim().slice(0, 40),
      lecciones: lecciones.length,
      precio: Number.isFinite(precio) && precio > 0 ? Math.round(precio * 100) / 100 : null,
      precioTexto: $('cu-precioTexto').value.trim().slice(0, 40),
      enlacePago,
      incluye: $('cu-incluye').value.split('\n').map((t) => t.trim().slice(0, 120)).filter(Boolean).slice(0, 12),
      orden: Math.max(0, Math.min(999, parseInt($('cu-orden').value, 10) || 0)),
      publicado: $('cu-publicado').checked,
      actualizado: new Date().toISOString()
    }
  };
}

/** Aplica un cambio sobre la última versión de cursos.json (no la cargada al abrir) y lo guarda. */
async function updateCursos(change, message) {
  const file = await readText(CURSOS_PATH);
  const latest = file ? JSON.parse(file.content) || [] : [];
  const next = change(latest).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  await putFile(CURSOS_PATH, toBase64(`${JSON.stringify(next, null, 1)}\n`), message, file ? file.sha : null);
  items = next;
}

async function save(e) {
  e.preventDefault();
  if (saving) return;
  $('cursoError').textContent = '';
  let data;
  try { data = readForm(); } catch (error) { $('cursoError').textContent = error.message; return; }
  const { curso, lecciones } = data;
  saving = true;
  $('cu-save').disabled = true;
  $('cu-save').textContent = 'Guardando…';
  try {
    const [foto] = imagen ? await commitPhotos(curso.id, [imagen], CURSO_PHOTO_DIR) : [''];
    // Primero los documentos y las lecciones (privados) y después la ficha pública, que dispara la publicación.
    const documentos = await subirDocs(curso.id, (n, total) => { $('cu-save').textContent = `Subiendo documentos ${n}/${total}…`; });
    $('cu-save').textContent = 'Guardando…';
    await setDoc(doc(ctx.db, 'cursosContenido', curso.id), { videos: lecciones, documentos, actualizado: serverTimestamp() });
    await borrarQuitados(curso.id);
    const record = { ...curso, imagen: foto || '' };
    await updateCursos((latest) => (latest.some((c) => c.id === record.id)
      ? latest.map((c) => (c.id === record.id ? record : c))
      : [...latest, record]), `Panel: ${currentId ? 'edita' : 'añade'} el curso ${record.titulo}`);
    if (originalImagen && originalImagen !== record.imagen) {
      await deleteCatalogPhotos([originalImagen], record.id, CURSO_PHOTO_DIR).catch(() => {});
    }
    $('cursoEditor').close();
    render();
    ctx.onSaved(`Curso «${record.titulo}» guardado. La web se actualizará en 2 o 3 minutos.`);
  } catch (error) {
    $('cursoError').textContent = ctx.friendlyError(error);
  } finally {
    saving = false;
    $('cu-save').disabled = false;
    $('cu-save').textContent = 'Guardar';
  }
}

async function del(c) {
  if (!window.confirm(`¿Borrar el curso «${c.titulo}»? Sus lecciones y documentos dejarán de verse en el aula de todos los alumnos.`)) return;
  try {
    await updateCursos((latest) => latest.filter((x) => x.id !== c.id), `Panel: borra el curso ${c.titulo}`);
    const contenido = await getDoc(doc(ctx.db, 'cursosContenido', c.id));
    await borrarTodos(c.id, leerDocumentos(contenido.exists() ? contenido.data() : null));
    await deleteDoc(doc(ctx.db, 'cursosContenido', c.id));
    await deleteCatalogPhotos([c.imagen].filter(Boolean), c.id, CURSO_PHOTO_DIR).catch(() => {});
    if ($('cursoEditor').open) $('cursoEditor').close();
    render();
    ctx.onSaved(`Curso «${c.titulo}» borrado. La web se actualizará en 2 o 3 minutos.`);
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

function selectTab(name) {
  document.querySelectorAll('[data-cu-tab]').forEach((t) => {
    const on = t.dataset.cuTab === name;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('[data-cu-panel]').forEach((p) => { p.hidden = p.dataset.cuPanel !== name; });
}

export function initCursos(context) {
  ctx = context;
  initDocs(context);
  $('aulaLink').href = new URL('../aula.html', window.location.href).href;
  document.querySelectorAll('[data-cu-tab]').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.cuTab)));
  $('cursoForm').addEventListener('submit', save);
  $('cu-foto').addEventListener('change', onPhoto);
  $('cu-video-add').addEventListener('click', () => { videos = [...videos, { titulo: '', url: '', descripcion: '' }]; renderVideos(); });
  $('cu-titulo').addEventListener('input', () => { if (!currentId) $('cu-id').placeholder = slugify($('cu-titulo').value); });
  $('cu-delete').addEventListener('click', () => { const c = items.find((x) => x.id === currentId); if (c) del(c); });
  $('cursoEditor').addEventListener('close', () => { if (isPending(imagen) && !saving) discardPending([imagen]); });
  $('cursoEditor').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $('cursoEditor').close()));
}
