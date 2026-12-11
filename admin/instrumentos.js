/* Instrumentos de folclore: fichas propias en _tools/data/instrumentos.json.
   Igual que el catálogo: el archivo vive en el repositorio y cada cambio es un commit.
   Cada ficha genera instrumento-<slug>.html con sus textos, fotos y vídeo. */
import { readText, putFile, toBase64, INSTRUMENTOS_PATH, INSTRUMENT_PHOTO_DIR } from './github.js';
import {
  addPendingPhoto, photoUrl, commitPhotos, discardPending, deleteCatalogPhotos, isPhotoRef, isCatalogPhoto
} from './fotos.js';

const $ = (id) => document.getElementById(id);
const SLUG = /^[a-z0-9-]{1,60}$/;
const MAX_PHOTOS = 10;
const VIDEO = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)[\w-]{11}(?:[?&#].*)?$/i;

let ctx = null;
let items = [];
let currentSlug = null;
let gallery = [];
let heroRef = '';
let original = [];
let preparing = 0;
let saved = false;
let slugTouched = false;

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const slugify = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'instrumento';

const youtubeId = (url) => {
  const match = String(url || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return match ? match[1] : '';
};

/* ---------- Fotos ---------- */

function moveTo(from, to) {
  if (to < 0 || to >= gallery.length) return;
  const next = [...gallery];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  gallery = next;
  renderPhotos();
}

function photoItem(ref, index) {
  const img = el('img', { alt: `Foto ${index + 1}`, width: 160, height: 160, src: photoUrl(ref) });
  const actions = el('div', { className: 'adm-photo__actions' });
  const button = (label, title, onClick, disabled = false) => {
    const b = el('button', { type: 'button', textContent: label, title, ariaLabel: title, disabled });
    b.addEventListener('click', onClick);
    actions.append(b);
  };
  button('★', 'Hacer principal', () => moveTo(index, 0), index === 0);
  button('←', 'Mover a la izquierda', () => moveTo(index, index - 1), index === 0);
  button('→', 'Mover a la derecha', () => moveTo(index, index + 1), index === gallery.length - 1);
  button('×', 'Quitar foto', () => { gallery = gallery.filter((_, i) => i !== index); renderPhotos(); });
  const badge = index === 0 ? [el('span', { className: 'adm-photo__main', textContent: 'Principal' })] : [];
  return el('li', { className: 'adm-photo' }, [img, ...badge, actions]);
}

/* ---------- Foto de cabecera: se elige pulsando la miniatura ---------- */

/** Cabecera vigente: la elegida si sigue en la galería; si no, la primera foto. */
const currentHero = () => (gallery.includes(heroRef) ? heroRef : (gallery[0] || ''));

function setHero(ref) {
  heroRef = ref;
  renderHeroPicker();
  const picked = $('inst-hero').querySelector('[aria-checked="true"]');
  if (picked) picked.focus();
}

/** Flechas para moverse entre miniaturas, como en un grupo de opciones. */
function onHeroKey(e, index) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  setHero(gallery[(index + step + gallery.length) % gallery.length]);
}

function heroOption(ref, index, selected) {
  const option = el('button', {
    type: 'button',
    className: `adm-hero-option${selected ? ' is-selected' : ''}`,
    tabIndex: selected ? 0 : -1,
    title: selected ? 'Foto de cabecera actual' : 'Usar esta foto como cabecera',
    ariaLabel: `Foto ${index + 1}${selected ? ', cabecera actual' : ''}`
  }, [
    el('img', { alt: '', width: 120, height: 90, src: photoUrl(ref), loading: 'lazy' }),
    ...(selected ? [el('span', { className: 'adm-hero-option__badge', textContent: '✓ Cabecera' })] : [])
  ]);
  option.setAttribute('role', 'radio');
  option.setAttribute('aria-checked', String(selected));
  option.addEventListener('click', () => setHero(ref));
  option.addEventListener('keydown', (e) => onHeroKey(e, index));
  return option;
}

function renderHeroPicker() {
  const hero = currentHero();
  $('inst-hero').replaceChildren(...gallery.map((ref, i) => heroOption(ref, i, ref === hero)));
  $('instHeroEmpty').hidden = gallery.length > 0;
}

function renderPhotos() {
  const nodes = gallery.map(photoItem);
  for (let i = 0; i < preparing; i += 1) {
    nodes.push(el('li', { className: 'adm-photo is-loading' }, [el('span', { textContent: 'Optimizando…' })]));
  }
  $('instPhotoList').replaceChildren(...nodes);
  $('instDrop').classList.toggle('is-full', gallery.length >= MAX_PHOTOS);
  renderHeroPicker();
}

async function addFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/')).slice(0, MAX_PHOTOS - gallery.length);
  if (!files.length) return;
  $('instError').textContent = '';
  preparing += files.length;
  renderPhotos();
  for (const file of files) {
    try {
      gallery = [...gallery, await addPendingPhoto(file)];
    } catch (error) {
      $('instError').textContent = `«${file.name}»: ${error.message || ctx.friendlyError(error)}`;
    } finally {
      preparing -= 1;
      renderPhotos();
    }
  }
}

$('instFileInput').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
['dragenter', 'dragover'].forEach((type) => $('instDrop').addEventListener(type, (e) => {
  e.preventDefault();
  $('instDrop').classList.add('is-over');
}));
['dragleave', 'drop'].forEach((type) => $('instDrop').addEventListener(type, () => $('instDrop').classList.remove('is-over')));
$('instDrop').addEventListener('drop', (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });

/* ---------- Especificaciones ---------- */

function specRow(nombre = '', valor = '') {
  const k = el('input', { value: nombre, placeholder: 'Tipo', maxLength: 60, ariaLabel: 'Nombre de la especificación' });
  const v = el('input', { value: valor, placeholder: 'Guitarro murciano', maxLength: 120, ariaLabel: 'Valor de la especificación' });
  const remove = el('button', { type: 'button', className: 'adm-icon', textContent: '×', ariaLabel: 'Quitar especificación' });
  const wrap = el('div', { className: 'adm-spec' }, [k, v, remove]);
  remove.addEventListener('click', () => wrap.remove());
  return wrap;
}

$('instAddSpec').addEventListener('click', () => $('instSpecs').append(specRow()));

/* ---------- Lista de fichas ---------- */

export async function refreshInstrumentos() {
  const file = await readText(INSTRUMENTOS_PATH);
  items = file ? (JSON.parse(file.content) || []) : [];
  items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  render($('instSearch') ? $('instSearch').value : '');
}

function render(filter = '') {
  const term = filter.trim().toLowerCase();
  const visible = items
    .filter((i) => !term || `${i.name} ${i.slug} ${i.subtitle || ''}`.toLowerCase().includes(term));
  $('instCount').textContent = String(items.length);
  $('instCountPublished').textContent = String(items.filter((i) => i.published !== false).length);
  $('instEmpty').hidden = items.length > 0;

  const newTile = el('button', { type: 'button', className: 'adm-tile adm-tile--new' }, [
    el('span', { className: 'adm-tile__plus', textContent: '+', ariaHidden: 'true' }),
    el('strong', { textContent: 'Nuevo instrumento' }),
    el('span', { textContent: 'Ficha, fotos y vídeo' })
  ]);
  newTile.addEventListener('click', () => open(null));
  $('instGrid').replaceChildren(newTile, ...visible.map(card));
}

function card(instrument) {
  const photos = (instrument.gallery || []).filter(Boolean);
  const img = el('img', {
    alt: '', loading: 'lazy', width: 400, height: 300,
    src: photoUrl(photos[0] || instrument.image) || '../assets/img/folk-guitarro.jpg'
  });
  const toggle = el('input', { type: 'checkbox', checked: instrument.published !== false, ariaLabel: `Mostrar ${instrument.name} en la web` });
  toggle.addEventListener('change', () => setPublished(instrument, toggle));
  const sw = el('label', { className: 'adm-switch adm-switch--sm' }, [
    toggle, el('span', { className: 'adm-switch__track', ariaHidden: 'true' }),
    instrument.published !== false ? 'Visible' : 'Oculto'
  ]);

  const edit = el('button', { type: 'button', className: 'adm-btn adm-btn--sm', textContent: 'Editar' });
  edit.addEventListener('click', () => open(instrument));
  const remove = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--danger-ghost', textContent: 'Borrar' });
  remove.addEventListener('click', () => del(instrument));
  const media = el('a', {
    className: 'adm-tile__media-link',
    href: `../instrumento-${instrument.slug}.html`, target: '_blank', rel: 'noopener',
    title: `Ver la ficha de ${instrument.name}`, ariaLabel: `Ver la ficha de ${instrument.name}`
  }, [
    el('figure', { className: 'adm-tile__media' }, [
      img,
      el('span', { className: 'adm-tile__cat', textContent: 'Folclore' }),
      el('span', { className: 'adm-tile__photos', textContent: `${photos.length} foto${photos.length === 1 ? '' : 's'}` }),
      ...(instrument.video ? [el('span', { className: 'adm-tile__home', textContent: 'Con vídeo' })] : [])
    ])
  ]);

  return el('article', { className: `adm-tile${instrument.published === false ? ' is-draft' : ''}` }, [
    media,
    el('div', { className: 'adm-tile__body' }, [
      el('h3', { textContent: instrument.name }),
      el('p', { className: 'adm-muted adm-tile__meta', textContent: instrument.subtitle || 'Sin subtítulo' }),
      el('p', { className: 'adm-muted adm-tile__meta', textContent: `Orden ${instrument.order ?? 0}` }),
      ...(instrument.published !== false ? [el('a', {
        className: 'adm-tile__view', textContent: 'Ver ficha ↗',
        href: `../instrumento-${instrument.slug}.html`, target: '_blank', rel: 'noopener'
      })] : [])
    ]),
    el('footer', { className: 'adm-tile__foot' }, [
      sw, el('span', { className: 'adm-spacer' }), remove, edit
    ])
  ]);
}

async function setPublished(instrument, toggle) {
  toggle.disabled = true;
  try {
    const published = toggle.checked;
    await updateInstruments(
      (list) => list.map((i) => (i.slug === instrument.slug ? { ...i, published, updated: new Date().toISOString() } : i)),
      `Panel: ${published ? 'muestra' : 'oculta'} ${instrument.name}`
    );
    ctx.onSaved(`«${instrument.name}» ${published ? 'visible' : 'oculto'}. La web se actualizará en 2 o 3 minutos.`);
    render($('instSearch').value);
  } catch (error) {
    toggle.checked = !toggle.checked;
    toggle.disabled = false;
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

/* ---------- Datos ---------- */

async function updateInstruments(change, message) {
  const file = await readText(INSTRUMENTOS_PATH);
  const latest = file ? JSON.parse(file.content) : [];
  const next = change(latest).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  await putFile(INSTRUMENTOS_PATH, toBase64(`${JSON.stringify(next, null, 1)}\n`), message, file ? file.sha : undefined);
  items = next;
}

/* ---------- Editor ---------- */

function open(instrument) {
  currentSlug = instrument ? instrument.slug : null;
  saved = false;
  preparing = 0;
  slugTouched = false;
  original = [...((instrument && instrument.gallery) || [])];
  gallery = [...original];
  heroRef = instrument ? (instrument.image || gallery[0] || '') : '';

  $('instEyebrow').textContent = instrument ? 'Editar instrumento' : 'Nuevo instrumento';
  $('instEditorTitle').textContent = instrument ? instrument.name : 'Instrumento';
  $('inst-name').value = instrument ? instrument.name : '';
  $('inst-slug').value = instrument ? instrument.slug : '';
  $('inst-slug').disabled = Boolean(instrument);
  $('instSlugPreview').textContent = instrument ? instrument.slug : '…';
  $('inst-subtitle').value = instrument ? (instrument.subtitle || '') : '';
  $('inst-intro').value = instrument ? (instrument.intro || '') : '';
  $('inst-body').value = instrument ? (instrument.body || '') : '';
  $('inst-caption').value = instrument ? (instrument.imageCaption || '') : '';
  $('inst-icon').value = instrument ? (instrument.icon || 'instrument') : 'instrument';
  $('inst-features').value = instrument ? (instrument.features || []).join('\n') : '';
  $('inst-video').value = instrument ? (instrument.video || '') : '';
  $('inst-video-title').value = instrument ? (instrument.videoTitle || '') : '';
  $('inst-order').value = instrument ? (instrument.order ?? 0) : items.length;
  $('inst-published').checked = instrument ? instrument.published !== false : true;
  $('instSpecs').replaceChildren(...((instrument && instrument.specs) || []).map((s) => specRow(s.nombre, s.valor)));
  $('instDelete').hidden = !instrument;
  $('instError').textContent = '';
  renderPhotos();
  $('instrumentEditor').showModal();
  $('inst-name').focus();
}

$('inst-name').addEventListener('input', () => {
  const name = $('inst-name').value.trim();
  $('instEditorTitle').textContent = name || 'Instrumento';
  if (!currentSlug && !slugTouched) {
    $('inst-slug').value = slugify(name);
    $('instSlugPreview').textContent = $('inst-slug').value || '…';
  }
});
$('inst-slug').addEventListener('input', () => {
  slugTouched = true;
  $('instSlugPreview').textContent = $('inst-slug').value || '…';
});

function readForm() {
  const name = $('inst-name').value.trim();
  const slug = $('inst-slug').value.trim();
  const video = $('inst-video').value.trim();
  const order = Number($('inst-order').value);
  const specs = [...$('instSpecs').querySelectorAll('.adm-spec')]
    .map((row) => {
      const [k, v] = row.querySelectorAll('input');
      return { nombre: k.value.trim(), valor: v.value.trim() };
    })
    .filter((s) => s.nombre && s.valor);

  const errors = [];
  if (!name) errors.push('El nombre es obligatorio.');
  if (!SLUG.test(slug)) errors.push('La dirección web solo admite minúsculas, números y guiones.');
  if (!gallery.length) errors.push('Añade al menos una foto.');
  if (gallery.some((g) => !isPhotoRef(g))) errors.push('Hay una foto no válida.');
  if (preparing) errors.push('Espera a que terminen de prepararse las fotos.');
  if (video && !VIDEO.test(video)) errors.push('El vídeo debe ser un enlace de YouTube.');
  if (!currentSlug && items.some((i) => i.slug === slug)) errors.push('Ya existe un instrumento con esa dirección web.');

  const data = {
    slug,
    name,
    subtitle: $('inst-subtitle').value.trim(),
    intro: $('inst-intro').value.trim(),
    body: $('inst-body').value.trim(),
    imageCaption: $('inst-caption').value.trim(),
    icon: $('inst-icon').value,
    features: $('inst-features').value.split('\n').map((f) => f.trim()).filter(Boolean),
    specs,
    image: currentHero(),
    gallery: [...gallery],
    video,
    videoTitle: $('inst-video-title').value.trim(),
    order: Number.isFinite(order) ? order : 0,
    published: $('inst-published').checked
  };
  return { data, errors };
}

$('instrumentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data, errors } = readForm();
  if (errors.length) { $('instError').textContent = errors.join(' '); return; }
  $('instSave').disabled = true;
  $('instSave').textContent = 'Guardando…';
  try {
    // La posición se toma antes de subir: las fotos nuevas cambian de referencia al subirse.
    const heroIndex = gallery.indexOf(currentHero());
    gallery = await commitPhotos(data.slug, gallery, INSTRUMENT_PHOTO_DIR);
    const imageRef = heroIndex >= 0 ? gallery[heroIndex] : (gallery[0] || '');
    const instrument = { ...data, image: imageRef, gallery: [...gallery], updated: new Date().toISOString() };
    await updateInstruments((latest) => (latest.some((i) => i.slug === data.slug)
      ? latest.map((i) => (i.slug === data.slug ? instrument : i))
      : [...latest, instrument]), `Panel: ${currentSlug ? 'edita' : 'añade'} ${data.name}`);
    saved = true;
    const inUse = new Set(items.flatMap((i) => i.gallery || []));
    const removed = original.filter((ref) => isCatalogPhoto(ref, INSTRUMENT_PHOTO_DIR)
      && !gallery.includes(ref) && !inUse.has(ref));
    await deleteCatalogPhotos(removed, data.slug, INSTRUMENT_PHOTO_DIR).catch(() => {});
    $('instrumentEditor').close();
    render($('instSearch').value);
    ctx.onSaved(`«${data.name}» guardado. La web se actualizará sola en 2 o 3 minutos.`);
  } catch (error) {
    $('instError').textContent = ctx.friendlyError(error);
  } finally {
    $('instSave').disabled = false;
    $('instSave').textContent = 'Guardar ficha';
  }
});

$('instrumentEditor').addEventListener('close', () => {
  if (!saved) discardPending(gallery);
});

document.querySelectorAll('[data-inst-close]').forEach((b) => b.addEventListener('click', () => $('instrumentEditor').close()));

async function del(instrument) {
  if (!window.confirm(`¿Borrar la ficha de ${instrument.name}? También se retirarán las fotos subidas desde el panel.`)) return;
  try {
    await updateInstruments((latest) => latest.filter((i) => i.slug !== instrument.slug), `Panel: borra ${instrument.name}`);
    // Solo se borran las fotos que no usa otra ficha.
    const inUse = new Set(items.flatMap((i) => i.gallery || []));
    const orphans = (instrument.gallery || [])
      .filter((ref) => isCatalogPhoto(ref, INSTRUMENT_PHOTO_DIR) && !inUse.has(ref));
    await deleteCatalogPhotos([...new Set(orphans)], instrument.slug, INSTRUMENT_PHOTO_DIR).catch(() => {});
    if ($('instrumentEditor').open) $('instrumentEditor').close();
    render($('instSearch').value);
    ctx.onSaved(`«${instrument.name}» borrado. La web se actualizará en 2 o 3 minutos.`);
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

$('instDelete').addEventListener('click', () => {
  const instrument = items.find((i) => i.slug === currentSlug);
  if (instrument) del(instrument);
});

/* ---------- Vista previa ---------- */

function previewDoc() {
  const name = esc($('inst-name').value.trim() || 'Nombre del instrumento');
  const subtitle = esc($('inst-subtitle').value.trim());
  const intro = esc($('inst-intro').value.trim());
  const caption = esc($('inst-caption').value.trim());
  const body = $('inst-body').value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('\n');
  const features = $('inst-features').value.split('\n').map((f) => f.trim()).filter(Boolean)
    .map((f) => `<li><span aria-hidden="true">✓</span>${esc(f)}</li>`).join('');
  const specs = [...$('instSpecs').querySelectorAll('.adm-spec')].map((row) => {
    const [k, v] = row.querySelectorAll('input');
    return k.value.trim() && v.value.trim()
      ? `<div class="product__spec"><dt>${esc(k.value.trim())}</dt><dd>${esc(v.value.trim())}</dd></div>` : '';
  }).join('');
  const photos = gallery.map((ref) => photoUrl(ref)).filter(Boolean);
  const heroRefPicked = currentHero();
  const heroIdx = gallery.indexOf(heroRefPicked);
  const heroPhoto = heroIdx >= 0 ? photos[heroIdx] : (photos[0] || '');
  const hero = photos.length
    ? `<img src="${esc(heroPhoto)}" alt="${name}" style="width:100%;aspect-ratio:4/3;object-fit:cover">`
    : '<div class="instrument-ghost" style="aspect-ratio:4/3"><span>Sin foto principal</span></div>';
  const galleryHtml = photos.slice(1).map((src, index) => `<figure><img src="${esc(src)}" alt="Detalle ${index + 1}"></figure>`).join('');
  const videoId = youtubeId($('inst-video').value.trim());
  const videoTitle = esc($('inst-video-title').value.trim());
  const videoHtml = videoId ? `
    <section class="section"><div class="container"><div class="section-head section-head--center"><div class="section-head__body">
    <p class="eyebrow eyebrow--center">El instrumento en movimiento</p><h2 class="h2">Su sonido, <em>en primera persona.</em></h2>
    ${videoTitle ? `<p class="text-muted mx-auto measure">${videoTitle}</p>` : ''}</div></div>
    <figure class="post-video"><div class="post-video__frame"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="${videoTitle || `Vídeo de ${name}`}" allowfullscreen></iframe></div></figure>
    </div></section>` : '';

  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <base href="${esc(document.baseURI)}">
  <link rel="stylesheet" href="../assets/css/styles.css">
  <style>.page-hero{padding-top:48px}.reveal{opacity:1!important;transform:none!important}</style></head><body>
  <section class="page-hero"><div class="container page-hero__grid"><div>
    <p class="eyebrow">Instrumentos de folclore</p>
    <h1 class="page-hero__title">${name}</h1>
    ${subtitle ? `<p class="instrument-hero__subtitle">${subtitle}</p>` : ''}
    <div class="page-hero__text">${intro ? `<p class="lead">${intro}</p>` : ''}</div>
  </div><div class="page-hero__media">${hero}${caption ? `<span class="page-hero__caption">${caption}</span>` : ''}</div></div></section>
  <section class="section"><div class="container instrument-detail"><div class="instrument-detail__body">
    <p class="eyebrow">El oficio detrás del instrumento</p><h2 class="h2">Un instrumento<br><em>con carácter.</em></h2>
    ${body || '<p class="text-muted">Añade la descripción del instrumento.</p>'}
    ${features ? `<h3 class="instrument-detail__subtitle">Lo que cuidamos en cada pieza</h3><ul class="instrument-features">${features}</ul>` : ''}
  </div><aside class="instrument-facts"><p class="eyebrow">Ficha del instrumento</p><h2>${name}</h2>
    ${specs ? `<dl class="product__specs">${specs}</dl>` : ''}
  </aside></div></section>
  ${galleryHtml ? `<section class="section section--cream"><div class="container"><div class="section-head"><div class="section-head__body">
    <p class="eyebrow">El instrumento, en detalle</p><h2 class="h2">Oficio, madera<br><em>y acabado.</em></h2></div></div>
    <div class="instrument-gallery">${galleryHtml}</div></div></section>` : ''}
  ${videoHtml}
  </body></html>`;
}

$('instPreviewBtn').addEventListener('click', () => {
  $('instPreviewFrame').srcdoc = previewDoc();
  $('instPreviewDialog').showModal();
});
document.querySelectorAll('[data-inst-preview-close]').forEach((b) => b.addEventListener('click', () => $('instPreviewDialog').close()));

/* ---------- Arranque ---------- */

export function initInstrumentos(context) {
  ctx = context;
  $('instNew').addEventListener('click', () => open(null));
  $('instSearch').addEventListener('input', () => render($('instSearch').value));
}
