/* Newsletter · imágenes de las plantillas HTML de forma visual.
   Cada imagen de la plantilla se muestra como una tarjeta con su miniatura y estas acciones:
   - Subir: la foto se reduce en el navegador a JPG (o PNG si tiene transparencias; Outlook no
     muestra WebP) y se guarda en el repositorio, en assets/email/subidas/. La web se republica
     sola en 1–2 minutos; mientras tanto la vista previa usa la copia de GitHub.
   - Galería: imágenes ya subidas para correos y fotos de la web.
   - Quitar: el correo sale sin esa imagen.  - Por defecto: vuelve a la imagen de la plantilla. */
import { putFile, listDir, readText, rawUrl } from './github.js';
import { absolute } from './nl-email.js';
import { $, el } from './nl-ui.js';

export const UPLOAD_DIR = 'assets/email/subidas';
const EMAIL_DIR = 'assets/email';
const MAX_SIDE = 1200;
const QUALITIES = [0.85, 0.75, 0.65, 0.55];
const MAX_BASE64 = 900000;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const IMAGE_FILE = /\.(jpe?g|png|gif)$/i;

/** Rutas subidas en esta sesión: aún pueden no estar publicadas en la web. */
const recent = new Set();
let galleryTarget = null;

/** Dirección para ver una imagen en el panel (la copia de GitHub si se acaba de subir). */
export function viewUrl(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  return recent.has(v) ? rawUrl(v) : absolute(v);
}

/** Cambia en el HTML de la vista previa las imágenes recién subidas por su copia de GitHub. */
export function previewRecent(html) {
  let out = html;
  recent.forEach((path) => { out = out.split(absolute(path)).join(rawUrl(path)); });
  return out;
}

/* ---------- Subida ---------- */

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

function hasTransparency(ctx, w, h) {
  const { data } = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < data.length; i += 16) if (data[i] < 250) return true;
  return false;
}

/** Reduce la imagen (máx. 1200 px) a JPG, o a PNG si tiene transparencias. */
async function compressForEmail(file) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('La imagen supera 25 MB.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (file.type === 'image/png' && hasTransparency(ctx, canvas.width, canvas.height)) {
      const data = await blobToBase64(await toBlob(canvas, 'image/png'));
      if (data.length < MAX_BASE64) return { data, ext: 'png' };
    }
    // JPG: fondo crema donde hubiera transparencia.
    const flat = document.createElement('canvas');
    flat.width = canvas.width;
    flat.height = canvas.height;
    const fctx = flat.getContext('2d');
    fctx.fillStyle = '#fffdf8';
    fctx.fillRect(0, 0, flat.width, flat.height);
    fctx.drawImage(canvas, 0, 0);
    for (const quality of QUALITIES) {
      const data = await blobToBase64(await toBlob(flat, 'image/jpeg', quality));
      if (data.length < MAX_BASE64) return { data, ext: 'jpg' };
    }
  } finally {
    bitmap.close();
  }
  throw new Error('No se ha podido reducir la imagen lo suficiente.');
}

const slugOf = (name) => String(name).replace(/\.[^.]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'imagen';

/** Sube una imagen para correos y devuelve su ruta (assets/email/subidas/…). */
export async function uploadEmailImage(file) {
  const { data, ext } = await compressForEmail(file);
  const path = `${UPLOAD_DIR}/${Date.now().toString(36)}-${slugOf(file.name)}.${ext}`;
  await putFile(path, data, 'Panel: imagen para la newsletter');
  recent.add(path);
  return path;
}

/* ---------- Galería ---------- */

async function galleryItems() {
  const own = await listDir(UPLOAD_DIR).catch(() => []);
  const email = await listDir(EMAIL_DIR).catch(() => []);
  let site = [];
  try {
    // Lista de fotos de la web (_tools no se publica: se lee del repositorio con la conexión del panel).
    const file = await readText('_tools/data/images.json');
    const manifest = file ? JSON.parse(file.content) : {};
    site = Object.keys(manifest).filter((p) => IMAGE_FILE.test(p) && !/\/(404|blog)\//.test(p)).map((p) => ({ path: p }));
  } catch { /* sin manifiesto: solo las de correo */ }
  const fromRepo = (list) => list.filter((f) => IMAGE_FILE.test(f.name)).map((f) => ({ path: f.path }));
  return [
    ['Subidas para correos', fromRepo(own).reverse()],
    ['Imágenes de correo del taller', fromRepo(email)],
    ['Fotos de la web', site]
  ].filter(([, items]) => items.length);
}

/**
 * Abre la galería para elegir (o subir) una imagen.
 * @returns {Promise<string|null>} ruta de la imagen o null si se cierra sin elegir
 */
export function pickImage() {
  return new Promise((resolve) => {
    let done = false;
    $('nlGallery').addEventListener('close', () => { if (!done) resolve(null); }, { once: true });
    openGallery((path) => { done = true; resolve(path); });
  });
}

async function openGallery(target) {
  galleryTarget = target;
  $('nlGalleryStatus').textContent = '';
  const box = $('nlGalleryList');
  box.replaceChildren(el('p', { className: 'adm-muted', textContent: 'Cargando imágenes…' }));
  $('nlGallery').showModal();
  const groups = await galleryItems();
  box.replaceChildren(...(groups.length ? groups.map(([title, items]) => el('section', {}, [
    el('h3', { textContent: title }),
    el('div', { className: 'nl-gallery__grid' }, items.map((it) => {
      const b = el('button', { type: 'button', title: it.path }, [el('img', { src: viewUrl(it.path), alt: '', loading: 'lazy' })]);
      b.addEventListener('click', () => { galleryTarget(it.path); $('nlGallery').close(); });
      return b;
    }))
  ])) : [el('p', { className: 'adm-muted', textContent: 'No hay imágenes todavía. Usa «Subir imagen nueva».' })]));
}

/* ---------- Tarjeta de imagen del formulario ---------- */

/**
 * Campo visual para una imagen de la plantilla.
 * @param {{key:string, label:string, def:string}} p
 * @param {string} value valor actual ('' = sin imagen)
 * @param {(msg:string, type?:string)=>void} setStatus
 * @param {{id?:string}} [opts] id del campo (para el formulario de las plantillas normales)
 * @returns {HTMLElement}
 */
export function imageField(p, value, setStatus, opts = {}) {
  const input = el('input', { type: 'text', value, placeholder: 'assets/email/… o https://…' });
  if (opts.id) input.id = opts.id;
  if (p.key) input.dataset.key = p.key;
  // «Por defecto» = imagen de la plantilla; se puede cambiar después (data-def) al cargar otra.
  input.dataset.def = p.def || '';
  const thumb = el('img', { alt: '' });
  const empty = el('span', { className: 'nl-img-card__empty', textContent: 'Sin imagen: el correo sale sin ella' });
  const status = el('small', { className: 'adm-muted' });
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const btn = (text, cls) => el('button', { type: 'button', className: `adm-btn adm-btn--sm ${cls}`, textContent: text });
  const upload = btn('Subir imagen', '');
  const gallery = btn('Galería', 'adm-btn--ghost');
  const remove = btn('Quitar', 'adm-btn--danger-ghost');
  const reset = btn('Por defecto', 'adm-btn--ghost');

  const refresh = () => {
    const v = input.value.trim();
    thumb.hidden = !v;
    empty.hidden = Boolean(v);
    if (v) thumb.src = viewUrl(v);
    remove.disabled = !v;
    reset.hidden = v === input.dataset.def;
  };
  const set = (v) => {
    input.value = v;
    refresh();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  upload.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    upload.disabled = true;
    status.textContent = 'Subiendo…';
    try {
      set(await uploadEmailImage(f));
      status.textContent = 'Subida. La web la publica en 1–2 minutos; antes de enviar se comprueba que ya esté.';
    } catch (error) {
      status.textContent = '';
      setStatus(`No se ha podido subir la imagen: ${error.message}`, 'error');
    } finally {
      upload.disabled = false;
    }
  });
  gallery.addEventListener('click', () => openGallery((path) => { set(path); status.textContent = ''; }));
  remove.addEventListener('click', () => { set(''); status.textContent = ''; });
  reset.addEventListener('click', () => { set(input.dataset.def); status.textContent = ''; });
  input.addEventListener('input', refresh);
  input.addEventListener('nl:refresh', () => { status.textContent = ''; refresh(); });
  thumb.addEventListener('error', () => { status.textContent = 'No se puede ver esta imagen: revisa la dirección.'; });
  thumb.addEventListener('load', () => { if (status.textContent.startsWith('No se puede')) status.textContent = ''; });
  refresh();

  return el('div', { className: 'nl-img-card' }, [
    el('span', { className: 'nl-label', textContent: p.label }),
    el('div', { className: 'nl-img-card__body' }, [
      el('div', { className: 'nl-img-card__thumb' }, [thumb, empty]),
      el('div', { className: 'nl-img-card__actions' }, [
        el('div', { className: 'nl-img-card__buttons' }, [upload, gallery, remove, reset]),
        status,
        el('details', { className: 'nl-img-card__url' }, [el('summary', { textContent: 'Dirección de la imagen' }), input]),
        file
      ])
    ])
  ]);
}

export function initImages() {
  document.querySelectorAll('[data-nl-gallery-close]').forEach((b) => b.addEventListener('click', () => $('nlGallery').close()));
  // «Subir imagen nueva» dentro de la galería: se sube y queda elegida.
  $('nlGalleryUpload').addEventListener('click', () => $('nlGalleryFile').click());
  $('nlGalleryFile').addEventListener('change', async () => {
    const f = $('nlGalleryFile').files[0];
    $('nlGalleryFile').value = '';
    if (!f) return;
    $('nlGalleryUpload').disabled = true;
    $('nlGalleryStatus').textContent = 'Subiendo…';
    try {
      const path = await uploadEmailImage(f);
      if (galleryTarget) galleryTarget(path);
      $('nlGallery').close();
    } catch (error) {
      $('nlGalleryStatus').textContent = `No se ha podido subir: ${error.message}`;
    } finally {
      $('nlGalleryUpload').disabled = false;
    }
  });
}
