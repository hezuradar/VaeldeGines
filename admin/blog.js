/* Artículos del blog: alta, modificación y borrado en _tools/data/blog-posts.json.
   El cuerpo se construye por módulos (blog-builder.js: texto, imágenes, enlaces, vídeo…) con una
   vista previa en directo. Al guardar, los módulos se convierten en el HTML del artículo
   (content), que es lo que publica la web, y se guardan también (bloques) para seguir editándolos.
   Las fotos nuevas quedan pendientes en el navegador y se suben a assets/img/blog/ al guardar. */
import { readText, putFile, toBase64, BLOG_PATH, BLOG_PHOTO_DIR } from './github.js';
import { addPendingPhoto, photoUrl, commitPhotos, isPending, deleteCatalogPhotos } from './fotos.js';
import { blocksToHtml, htmlToBlocks, hasContent } from './blog-blocks.js';
import { initBuilder, setBlocks, getBlocks } from './blog-builder.js';
import { viewSrc } from './blog-fields.js';

const $ = (id) => document.getElementById(id);
let ctx = null;
let items = [];
let currentId = null;
let slugTouched = false;
let liveTimer = 0;
let focusedBlock = null;
let device = 'desktop';

const LIVE_WIDTH = { desktop: 1280, mobile: 390 };

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const slugify = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'articulo';

const fecha = (iso) => {
  const d = new Date(iso || '2026-01-01');
  return Number.isNaN(d.getTime()) ? String(iso || '') : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
};

/* ---------- Lista de artículos ---------- */

function render(filter = '') {
  const q = filter.trim().toLowerCase();
  const shown = items.filter((a) => !q || `${a.title} ${a.excerpt} ${a.label}`.toLowerCase().includes(q));
  $('blogCount').textContent = String(items.length);
  $('blogEmpty').hidden = items.length > 0;
  const nodes = shown.map((a) => {
    const media = el('div', { className: 'adm-tile__media' });
    media.append(el('img', { src: photoUrl(a.image) || '../assets/img/workshop-1.jpg', alt: '', loading: 'lazy' }));
    const body = el('div', { className: 'adm-tile__body' }, [
      el('span', { className: 'adm-tile__cat', textContent: `${fecha(a.iso)} · ${a.label || 'Artículo'}` }),
      el('h3', { textContent: a.title }),
      el('p', { textContent: (a.excerpt || '').slice(0, 140) }),
      ...(a.publicado === false ? [el('span', { className: 'adm-tile__home', textContent: 'Oculto' })] : [])
    ]);
    const edit = el('button', { type: 'button', className: 'adm-btn adm-btn--ghost', textContent: 'Editar' });
    edit.addEventListener('click', () => open(a));
    const remove = el('button', { type: 'button', className: 'adm-btn adm-btn--danger-ghost', textContent: 'Borrar' });
    remove.addEventListener('click', () => del(a));
    body.append(el('div', { className: 'adm-opinion__actions' }, [edit, remove]));
    return el('article', { className: 'adm-tile' }, [media, body]);
  });
  $('blogList').replaceChildren(...nodes);
}

export async function refreshBlog() {
  const file = await readText(BLOG_PATH);
  items = file ? (JSON.parse(file.content) || []) : [];
  render($('blogSearch') ? $('blogSearch').value : '');
}

/* ---------- Pestañas, portada y vista previa ---------- */

function showTab(name) {
  document.querySelectorAll('[data-blog-tab]').forEach((b) => {
    const on = b.dataset.blogTab === name;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', String(on));
  });
  $('blogPaneData').hidden = name !== 'data';
  $('blogPaneContent').hidden = name !== 'content';
  if (name === 'content') { fitLive(); updateLive(); }
}

function coverPreview() {
  const img = $('blogPreview');
  const src = photoUrl($('blog-image').value.trim()) || $('blog-image').value.trim();
  const ok = /^https?:\/\//.test(src) || src.startsWith('../') || src.startsWith('data:');
  img.hidden = !ok;
  $('blogCoverEmpty').hidden = ok;
  $('blogRemoveCover').hidden = !ok;
  if (ok) img.src = src;
}

/** Página completa del artículo con los estilos de la web (vista previa). */
function articleDoc({ live = false } = {}) {
  const title = $('blog-title').value.trim() || 'Título del artículo';
  const label = $('blog-label').value.trim() || 'Artículo';
  const date = fecha($('blog-date').value || '2026-01-01');
  const cover = $('blog-image').value.trim();
  const coverUrl = photoUrl(cover) || cover || '../assets/img/workshop-1.jpg';
  const content = blocksToHtml(getBlocks(), { src: viewSrc, wrap: live });
  const liveCss = live ? `
    .bm-mark{position:relative;transition:outline-color .2s;outline:2px solid transparent;outline-offset:8px}
    .bm-mark.is-focus{outline-color:#b08a4a}
    .bm-empty{padding:18px;border:1px dashed #c9bda8;color:#8a7f72;font-size:14px;text-align:center}` : '';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="stylesheet" href="../assets/css/styles.css"><style>.reveal{opacity:1!important;transform:none!important}${liveCss}</style></head><body>
  <section class="article-hero" style="background-image:url('${esc(coverUrl)}')">
    <div class="article-hero__shade" aria-hidden="true"></div>
    <div class="container article-hero__inner"><div class="article-hero__body"><p class="eyebrow">${esc(label)}</p><h1 class="article-hero__title">${esc(title)}</h1>
    <div class="article__meta article__meta--light"><span>Por Ginés Martínez</span><span class="dot"></span><span>${esc(date)}</span></div></div></div>
  </section>
  <section class="section section--tight"><div class="container article-layout"><article><div class="prose">${content || '<p class="bm-empty">Añade módulos para ver aquí el artículo.</p>'}</div></article>
  <aside class="article-sidebar"><div class="sidebar-card sidebar-summary"><h3>Este artículo</h3><p>${esc($('blog-resumen').value.trim() || $('blog-excerpt').value.trim() || 'Resumen del artículo')}</p></div></aside>
  </div></section>
  </body></html>`;
}

/** Escala el iframe de la vista previa para que se vea la página a su ancho real. */
function fitLive() {
  const wrap = $('blogLiveWrap');
  const frame = $('blogLive');
  if (!wrap || !wrap.clientWidth) return;
  const width = LIVE_WIDTH[device];
  const scale = Math.min(1, wrap.clientWidth / width);
  frame.style.width = `${width}px`;
  frame.style.height = `${wrap.clientHeight / scale}px`;
  frame.style.transform = `scale(${scale})`;
  frame.style.left = `${Math.max(0, (wrap.clientWidth - width * scale) / 2)}px`;
}

function markFocus() {
  const doc = $('blogLive').contentDocument;
  if (!doc || !focusedBlock) return;
  doc.querySelectorAll('.bm-mark.is-focus').forEach((n) => n.classList.remove('is-focus'));
  const target = doc.querySelector(`[data-bm="${focusedBlock}"]`);
  if (target) { target.classList.add('is-focus'); target.scrollIntoView({ block: 'center' }); }
}

function updateLive() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    if ($('blogPaneContent').hidden) return;
    const frame = $('blogLive');
    const y = frame.contentWindow ? frame.contentWindow.scrollY : 0;
    frame.onload = () => {
      frame.contentWindow.scrollTo(0, y);
      const target = focusedBlock && frame.contentDocument.querySelector(`[data-bm="${focusedBlock}"]`);
      if (target) target.classList.add('is-focus');
    };
    frame.srcdoc = articleDoc({ live: true });
  }, 350);
}

function showPreviewDialog() {
  $('blogPreviewTitle').textContent = $('blog-title').value.trim() || 'Artículo';
  $('blogPreviewFrame').srcdoc = articleDoc();
  $('blogPreviewDialog').showModal();
}

/* ---------- Abrir y guardar ---------- */

function open(item) {
  currentId = item ? item.id : null;
  slugTouched = Boolean(item);
  focusedBlock = null;
  $('blogEditorEyebrow').textContent = item ? 'Editar artículo' : 'Nuevo artículo';
  $('blogEditorTitle').textContent = item ? item.title : 'Artículo nuevo';
  $('blog-title').value = item ? item.title : '';
  $('blog-titulo-seo').value = item ? (item.tituloSeo || '') : '';
  updateSeoCount();
  $('blog-slug').value = item ? item.slug : '';
  $('blog-label').value = item ? (item.label || '') : '';
  $('blog-date').value = item ? String(item.iso || '2026-01-01').slice(0, 10) : new Date().toISOString().slice(0, 10);
  $('blog-excerpt').value = item ? (item.excerpt || '') : '';
  $('blog-resumen').value = item ? (item.resumen || item.excerpt || '') : '';
  $('blog-image').value = item ? (item.image || '') : '';
  $('blog-publicado').checked = item ? item.publicado !== false : true;
  const blocks = item && Array.isArray(item.bloques) && item.bloques.length ? item.bloques : htmlToBlocks(item ? item.content : '');
  setBlocks(blocks);
  $('blog-delete').hidden = !item;
  $('blogError').textContent = '';
  coverPreview();
  $('blogEditor').showModal();
  showTab(item ? 'content' : 'data');
  if (!item) $('blog-title').focus();
}

/** Rutas de las fotos de los módulos (para subir las pendientes al guardar). */
function blockImages(blocks) {
  return blocks.flatMap((b) => [
    ...(b.tipo === 'imagen' && b.src ? [b.src] : []),
    ...(b.tipo === 'galeria' ? (b.imagenes || []).map((i) => i.src).filter(Boolean) : [])
  ]);
}

/** Cambia las referencias pendientes por las rutas definitivas (sin tocar los módulos originales). */
function withPaths(blocks, map) {
  const fix = (src) => map[src] || src;
  return blocks.map((b) => {
    if (b.tipo === 'imagen') return { ...b, src: fix(b.src) };
    if (b.tipo === 'galeria') return { ...b, imagenes: (b.imagenes || []).map((i) => ({ ...i, src: fix(i.src) })) };
    return b;
  });
}

/** Cuenta los caracteres del título que verá Google y avisa si el largo se cortará. */
function updateSeoCount() {
  const seo = $('blog-titulo-seo').value.trim();
  const shown = seo || $('blog-title').value.trim();
  const length = [...shown].length;
  $('blogSeoCount').textContent = length
    ? `· ${length}/65${!seo && length > 65 ? ' — el título es largo: escribe aquí una versión corta' : ''}`
    : '';
}

function validate(title, slug, blocks) {
  if (!title || !/^[a-z0-9_-]{1,80}$/.test(slug)) return { tab: 'data', msg: 'Escribe el título y una dirección web válida (minúsculas, números y guiones).' };
  if (!currentId && items.some((a) => a.slug === slug)) return { tab: 'data', msg: 'Ya existe un artículo con esa dirección web.' };
  if (!hasContent(blocks)) return { tab: 'content', msg: 'El artículo necesita contenido: añade al menos un módulo con texto o una imagen.' };
  return null;
}

async function save(e) {
  e.preventDefault();
  const title = $('blog-title').value.trim();
  const slug = $('blog-slug').value.trim();
  const iso = `${$('blog-date').value || '2026-01-01'}T00:00:00`;
  const blocks = getBlocks();
  const problem = validate(title, slug, blocks);
  if (problem) { $('blogError').textContent = problem.msg; showTab(problem.tab); return; }

  $('blog-save').disabled = true;
  $('blog-save').textContent = 'Guardando…';
  try {
    const image = $('blog-image').value.trim();
    const refs = [...new Set([image, ...blockImages(blocks)].filter(isPending))];
    const paths = await commitPhotos(slug, refs, BLOG_PHOTO_DIR);
    const map = Object.fromEntries(refs.map((r, i) => [r, paths[i]]));
    const bloques = withPaths(blocks, map);
    const content = blocksToHtml(bloques);
    const excerpt = $('blog-excerpt').value.trim()
      || content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    const label = $('blog-label').value.trim() || 'Artículo';
    const previous = items.find((a) => a.id === currentId) || {};
    const data = {
      id: currentId || `blog-${slug}`,
      slug, title, tituloSeo: $('blog-titulo-seo').value.trim().slice(0, 65), excerpt: excerpt.slice(0, 300),
      resumen: $('blog-resumen').value.trim().slice(0, 500) || excerpt.slice(0, 240),
      date: new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }),
      iso, label, filter: previous.filter || 'lutheria', categories: [label],
      image: map[image] || image || 'assets/img/workshop-1.jpg',
      link: previous.link || '',
      content, bloques, publicado: $('blog-publicado').checked
    };
    await updateBlog((latest) => {
      const index = currentId ? latest.findIndex((a) => a.id === currentId) : -1;
      const at = Math.max(index, 0);
      const rest = latest.filter((a) => a.id !== data.id);
      return [...rest.slice(0, at), data, ...rest.slice(at)];
    }, `Panel: ${currentId ? 'edita' : 'añade'} artículo ${title}`);
    $('blogEditor').close();
    ctx.onSaved(`«${title}» guardado. La web generará su página en 2 o 3 minutos.`);
    render($('blogSearch').value);
  } catch (error) {
    $('blogError').textContent = ctx.friendlyError(error);
  } finally {
    $('blog-save').disabled = false;
    $('blog-save').textContent = 'Guardar artículo';
  }
}

/** Aplica un cambio sobre la versión más reciente de blog-posts.json (no sobre la lista cargada al
    abrir la sección) para no pisar lo que se haya guardado desde otra pestaña u otro ordenador. */
async function updateBlog(change, message) {
  const file = await readText(BLOG_PATH);
  const latest = file ? JSON.parse(file.content) : [];
  const next = change(latest);
  await putFile(BLOG_PATH, toBase64(`${JSON.stringify(next, null, 1)}\n`), message, file ? file.sha : null);
  items = next;
}

/** Fotos propias del blog (assets/img/blog/…) que usa un artículo: portada y cuerpo. */
function blogImages(article) {
  const found = [...String(article.content || '').matchAll(/src="(assets\/img\/blog\/[\w\-/]+\.(?:jpe?g|png|webp))"/g)].map((m) => m[1]);
  if (article.image && article.image.startsWith(`${BLOG_PHOTO_DIR}/`)) found.push(article.image);
  return found;
}

async function del(item) {
  if (!window.confirm(`¿Borrar el artículo «${item.title}»?`)) return;
  try {
    const images = blogImages(item);
    await updateBlog((latest) => latest.filter((a) => a.id !== item.id), `Panel: borra artículo ${item.title}`);
    // Solo se borran las fotos que no usa ningún otro artículo (las de la galería pueden estar compartidas).
    const inUse = new Set(items.flatMap(blogImages));
    const orphans = images.filter((src) => !inUse.has(src));
    let warning = '';
    try {
      await deleteCatalogPhotos([...new Set(orphans)], item.slug, BLOG_PHOTO_DIR);
    } catch (error) {
      warning = ` Ojo: no se han podido borrar sus fotos (${ctx.friendlyError(error)}).`;
    }
    if ($('blogEditor').open) $('blogEditor').close();
    ctx.onSaved(`Artículo «${item.title}» borrado. La web se actualizará en 2 o 3 minutos.${warning}`);
    render($('blogSearch').value);
  } catch (error) {
    ctx.setStatus(ctx.friendlyError(error), 'error');
  }
}

/* ---------- Arranque ---------- */

export function initBlog(context) {
  ctx = context;
  initBuilder({
    onChange: updateLive,
    onFocus: (id) => { focusedBlock = id; markFocus(); },
    notify: (msg) => { $('blogError').textContent = msg; }
  });
  $('blog-titulo-seo').addEventListener('input', updateSeoCount);
  $('blog-title').addEventListener('input', () => {
    updateSeoCount();
    $('blogEditorTitle').textContent = $('blog-title').value.trim() || 'Artículo nuevo';
    if (!slugTouched) $('blog-slug').value = slugify($('blog-title').value);
  });
  $('blog-slug').addEventListener('input', () => { slugTouched = true; });
  ['blog-label', 'blog-date', 'blog-excerpt', 'blog-resumen'].forEach((id) => $(id).addEventListener('input', updateLive));
  document.querySelectorAll('[data-blog-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.blogTab)));
  document.querySelectorAll('[data-blog-device]').forEach((b) => b.addEventListener('click', () => {
    device = b.dataset.blogDevice;
    document.querySelectorAll('[data-blog-device]').forEach((c) => c.classList.toggle('is-active', c === b));
    fitLive();
  }));
  if ('ResizeObserver' in window) new ResizeObserver(fitLive).observe($('blogLiveWrap'));
  $('blogRemoveCover').addEventListener('click', () => { $('blog-image').value = ''; coverPreview(); updateLive(); });
  $('blogPreviewBtn').addEventListener('click', showPreviewDialog);
  $('blogPreviewDialog').querySelector('[data-close-preview]').addEventListener('click', () => $('blogPreviewDialog').close());
  $('nuevoArticulo').addEventListener('click', () => open(null));
  $('blogForm').addEventListener('submit', save);
  $('blog-delete').addEventListener('click', () => {
    const item = items.find((a) => a.id === currentId);
    if (item) del(item);
  });
  $('blogEditor').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $('blogEditor').close()));
  $('blog-image').addEventListener('input', () => { coverPreview(); updateLive(); });
  $('blogUploadCover').addEventListener('click', () => $('blogFile').click());
  $('blogFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      $('blog-image').value = await addPendingPhoto(file);
      coverPreview();
      updateLive();
    } catch (error) {
      ctx.setStatus(ctx.friendlyError(error), 'error');
    }
  });
  $('blogSearch').addEventListener('input', (e) => render(e.target.value));
}
