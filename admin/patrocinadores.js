/* Mecenas y patrocinadores del podcast: alta, modificación y borrado en _tools/data/patrocinadores.json.
   Igual que las opiniones: el archivo vive en el repositorio y cada cambio es un commit.
   El icono se sube a assets/img/patrocinadores/ con el mismo sistema de fotos que el catálogo. */
import { readText, putFile, toBase64, PATROCINADORES_PATH, SPONSOR_PHOTO_DIR } from './github.js';
import { addPendingPhoto, photoUrl, commitPhotos, discardPending, deleteCatalogPhotos, isPending } from './fotos.js';
import { isSafeUrl } from './url-safe.js';

const $ = (id) => document.getElementById(id);
const TIPOS = { mecenas: 'Mecenas', patrocinador: 'Patrocinador' };
const MAX_NOMBRE = 60;

let ctx = null;
let items = [];
let currentId = null;
let icon = '';          // ruta guardada o referencia pendiente (pending:<n>)
let originalIcon = '';  // icono al abrir el editor, para borrarlo si se sustituye
let freshUpload = '';   // icono ya subido en esta edición pero aún no guardado en el JSON
let saving = false;

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const slugify = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'patrocinador';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';

/** Icono para el listado y el editor: la foto o un círculo con las iniciales. */
function iconNode(ref, name, className) {
  const src = ref ? photoUrl(ref) : '';
  return src
    ? el('img', { className, src, alt: '', width: 64, height: 64, loading: 'lazy' })
    : el('span', { className: `${className} is-initials`, textContent: initials(name || '') });
}

function render() {
  $('patrocinadoresCount').textContent = String(items.length);
  $('patrocinadoresEmpty').hidden = items.length > 0;
  const nodes = items.map((p) => {
    const edit = el('button', { type: 'button', className: 'adm-btn adm-btn--ghost', textContent: 'Editar' });
    edit.addEventListener('click', () => open(p));
    const remove = el('button', { type: 'button', className: 'adm-btn adm-btn--danger-ghost', textContent: 'Borrar' });
    remove.addEventListener('click', () => del(p));
    return el('article', { className: `adm-sponsor${p.activo === false ? ' is-hidden' : ''}` }, [
      iconNode(p.icono, p.nombre, 'adm-sponsor__icon'),
      el('div', { className: 'adm-sponsor__body' }, [
        el('strong', { textContent: p.nombre }),
        el('span', { textContent: `${TIPOS[p.tipo] || TIPOS.patrocinador}${p.activo === false ? ' · Oculto' : ''}` })
      ]),
      el('div', { className: 'adm-sponsor__actions' }, [edit, remove])
    ]);
  });
  $('patrocinadoresList').replaceChildren(...nodes);
}

export async function refreshPatrocinadores() {
  const file = await readText(PATROCINADORES_PATH);
  items = file ? (JSON.parse(file.content) || []) : [];
  render();
}

function renderIcon() {
  $('pat-icon-preview').replaceChildren(iconNode(icon, $('pat-nombre').value, 'adm-sponsor__icon adm-sponsor__icon--lg'));
  $('pat-icon-remove').hidden = !icon;
}

function open(item) {
  currentId = item ? item.id : null;
  icon = item ? (item.icono || '') : '';
  originalIcon = icon;
  $('patrocinadorEditorEyebrow').textContent = item ? 'Editar patrocinador' : 'Nuevo patrocinador';
  $('patrocinadorEditorTitle').textContent = item ? item.nombre : 'Mecenas o patrocinador';
  $('pat-nombre').value = item ? item.nombre : '';
  $('pat-tipo').value = item && TIPOS[item.tipo] ? item.tipo : 'patrocinador';
  $('pat-enlace').value = item ? (item.enlace || '') : '';
  $('pat-activo').checked = item ? item.activo !== false : true;
  $('pat-delete').hidden = !item;
  $('patrocinadorError').textContent = '';
  renderIcon();
  $('patrocinadorEditor').showModal();
  $('pat-nombre').focus();
}

/** Suelta el icono actual si no llegó a guardarse (pendiente en memoria o subido en un guardado fallido). */
function dropUnsavedIcon() {
  if (isPending(icon)) discardPending([icon]);
  if (freshUpload && icon === freshUpload) {
    deleteCatalogPhotos([freshUpload], currentId || 'patrocinador', SPONSOR_PHOTO_DIR)
      .catch((error) => ctx.setStatus(`No se pudo borrar un icono sin usar: ${ctx.friendlyError(error)}`, 'error'));
  }
  freshUpload = '';
}

function close() {
  if (saving) return;
  dropUnsavedIcon();
  $('patrocinadorEditor').close();
}

function setSaving(on) {
  saving = on;
  ['pat-save', 'pat-delete', 'pat-icon-pick', 'pat-icon-remove'].forEach((id) => { $(id).disabled = on; });
  $('patrocinadorEditor').querySelectorAll('[data-close]').forEach((b) => { b.disabled = on; });
}

async function pickIcon(e) {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  try {
    const next = await addPendingPhoto(file);
    dropUnsavedIcon();
    icon = next;
    $('patrocinadorError').textContent = '';
    renderIcon();
  } catch (error) {
    $('patrocinadorError').textContent = error.message;
  }
}

/** Aplica un cambio sobre la versión más reciente del JSON (no sobre la lista cargada al abrir la sección)
    para no pisar lo que se haya guardado desde otra pestaña u otro ordenador. */
async function updatePatrocinadores(change, message) {
  const file = await readText(PATROCINADORES_PATH);
  const latest = file ? JSON.parse(file.content) : [];
  const next = change(latest);
  await putFile(PATROCINADORES_PATH, toBase64(`${JSON.stringify(next, null, 1)}\n`), message, file ? file.sha : null);
  items = next;
}

function readForm() {
  const nombre = $('pat-nombre').value.trim().slice(0, MAX_NOMBRE);
  const enlace = $('pat-enlace').value.trim();
  if (!nombre) throw new Error('Escribe el nombre.');
  if (enlace && (!/^https?:\/\//i.test(enlace) || !isSafeUrl(enlace))) {
    throw new Error('El enlace tiene que empezar por https:// (o déjalo vacío).');
  }
  return {
    id: currentId || `${slugify(nombre)}-${Date.now().toString(36)}`,
    nombre,
    tipo: TIPOS[$('pat-tipo').value] ? $('pat-tipo').value : 'patrocinador',
    enlace,
    activo: $('pat-activo').checked
  };
}

async function save(e) {
  e.preventDefault();
  let data;
  try {
    data = readForm();
  } catch (error) {
    $('patrocinadorError').textContent = error.message;
    return;
  }
  setSaving(true);
  try {
    if (isPending(icon)) {
      [icon] = await commitPhotos(data.id, [icon], SPONSOR_PHOTO_DIR);
      freshUpload = icon;
    }
    const iconChanged = icon !== originalIcon;
    let entry = null;
    let replaced = '';   // icono anterior que deja de usarse y hay que borrar
    await updatePatrocinadores((latest) => {
      const index = latest.findIndex((p) => p.id === data.id);
      if (currentId && index < 0) throw new Error('Este patrocinador se ha borrado desde otra ventana. Cierra y vuelve a crearlo si hace falta.');
      // Si aquí no se tocó el icono, se respeta el que haya ahora en el repositorio (otra ventana pudo cambiarlo).
      const current = index >= 0 ? (latest[index].icono || '') : '';
      entry = { ...data, icono: iconChanged ? icon : current };
      replaced = iconChanged && current !== icon ? current : '';
      return index >= 0 ? latest.map((p, i) => (i === index ? entry : p)) : [...latest, entry];
    }, `Panel: ${currentId ? 'edita' : 'añade'} patrocinador ${data.nombre}`);
    freshUpload = '';
    icon = entry.icono;
    if (replaced) {
      await deleteCatalogPhotos([replaced], entry.id, SPONSOR_PHOTO_DIR).catch(() => {});
    }
    setSaving(false);
    $('patrocinadorEditor').close();
    ctx.onSaved(`«${entry.nombre}» guardado. La web se actualizará en 2 o 3 minutos.`);
    render();
  } catch (error) {
    $('patrocinadorError').textContent = ctx.friendlyError(error);
  } finally {
    setSaving(false);
  }
}

async function del(item) {
  if (saving) return;
  if (!window.confirm(`¿Borrar a ${item.nombre} de los patrocinadores?`)) return;
  try {
    await updatePatrocinadores((latest) => latest.filter((p) => p.id !== item.id), `Panel: borra patrocinador ${item.nombre}`);
    if (item.icono) await deleteCatalogPhotos([item.icono], item.id, SPONSOR_PHOTO_DIR).catch(() => {});
    if ($('patrocinadorEditor').open) close();
    ctx.onSaved(`«${item.nombre}» borrado. La web se actualizará en 2 o 3 minutos.`);
    render();
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

export function initPatrocinadores(context) {
  ctx = context;
  $('nuevoPatrocinador').addEventListener('click', () => open(null));
  $('patrocinadorForm').addEventListener('submit', save);
  $('pat-icon-file').addEventListener('change', pickIcon);
  $('pat-icon-pick').addEventListener('click', () => $('pat-icon-file').click());
  $('pat-icon-remove').addEventListener('click', () => {
    dropUnsavedIcon();
    icon = '';
    renderIcon();
  });
  $('pat-nombre').addEventListener('input', () => { if (!icon) renderIcon(); });
  $('pat-delete').addEventListener('click', () => {
    const item = items.find((p) => p.id === currentId);
    if (item) del(item);
  });
  $('patrocinadorEditor').addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  $('patrocinadorEditor').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
}
