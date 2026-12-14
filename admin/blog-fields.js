/* Blog · formulario de cada tipo de módulo (lo que se ve dentro de cada tarjeta del constructor).
   Cada editor recibe el módulo y una función patch(cambios) que guarda los cambios sin volver a
   pintar la tarjeta (así no se pierde el foco al escribir). */
import { IMAGE_SIZES, sanitizeText, youtubeId } from './blog-blocks.js';
import { addPendingPhoto, photoUrl } from './fotos.js';
import { pickImage, viewUrl } from './nl-images.js';
import { linkField, pickLink, loadPages } from './nl-links.js';
import { el } from './nl-ui.js';

/** Dirección para ver una imagen en el panel: foto pendiente, de la web o recién subida. */
export const viewSrc = (ref) => photoUrl(ref) || viewUrl(ref);

let notify = () => {};
/** Mensajes de error de los editores (subidas fallidas…). */
export function setNotifier(fn) { notify = fn; }

/* ---------- Piezas comunes ---------- */

let uid = 0;
const fieldId = () => `bmf-${(uid += 1)}`;

function input(label, value, onInput, opts = {}) {
  const id = fieldId();
  const tag = opts.rows ? 'textarea' : 'input';
  const node = el(tag, { id, value: value || '', placeholder: opts.placeholder || '', maxLength: opts.max || 500, className: opts.className || '' });
  if (opts.rows) node.rows = opts.rows;
  node.addEventListener('input', () => onInput(node.value));
  return el('div', { className: 'adm-field' }, [el('label', { htmlFor: id, textContent: label }), node]);
}

/** Botones de opción única (tamaño de imagen, estilo del botón…). */
function segmented(label, options, value, onChange) {
  const buttons = options.map(([key, text]) => {
    const b = el('button', { type: 'button', textContent: text, className: key === value ? 'is-active' : '' });
    b.setAttribute('aria-pressed', String(key === value));
    b.addEventListener('click', () => {
      buttons.forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      onChange(key);
    });
    return b;
  });
  return el('div', { className: 'bm-seg-field' }, [el('span', { className: 'nl-label', textContent: label }), el('div', { className: 'bm-seg', role: 'group' }, buttons)]);
}

const button = (text, cls = 'adm-btn--ghost') => el('button', { type: 'button', className: `adm-btn adm-btn--sm ${cls}`, textContent: text });

function filePicker(multiple, onFiles) {
  const file = el('input', { type: 'file', accept: 'image/*', multiple, hidden: true });
  file.addEventListener('change', () => { const list = [...file.files]; file.value = ''; if (list.length) onFiles(list); });
  return file;
}

/** Prepara fotos en el navegador (quedan pendientes y se suben al guardar el artículo). */
async function prepare(files) {
  const refs = [];
  for (const f of files) {
    try { refs.push(await addPendingPhoto(f)); } catch (error) { notify(`No se ha podido preparar «${f.name}»: ${error.message}`); }
  }
  return refs;
}

/** Zona que acepta fotos arrastradas desde el ordenador. */
function dropZone(node, onFiles) {
  node.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); node.classList.add('is-over'); } });
  node.addEventListener('dragleave', () => node.classList.remove('is-over'));
  node.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    e.stopPropagation();
    node.classList.remove('is-over');
    onFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
  });
  return node;
}

/* ---------- Editores ---------- */

function tituloEditor(b, patch) {
  const big = el('input', { className: 'bm-title-input', value: b.texto || '', placeholder: 'Escribe el título de la sección…', maxLength: 160 });
  big.setAttribute('aria-label', 'Texto del título');
  big.addEventListener('input', () => patch({ texto: big.value }));
  return [big, segmented('Tamaño', [['2', 'Grande'], ['3', 'Mediano'], ['4', 'Pequeño']], String(b.nivel || 2), (v) => patch({ nivel: Number(v) }))];
}

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function textoEditor(b, patch) {
  const area = el('div', { className: 'bm-rich', contentEditable: 'true' });
  area.setAttribute('role', 'textbox');
  area.setAttribute('aria-multiline', 'true');
  area.setAttribute('aria-label', 'Texto');
  area.dataset.placeholder = 'Escribe aquí el texto…';
  area.innerHTML = sanitizeText(b.html);
  const save = () => patch({ html: area.innerHTML });
  area.addEventListener('input', save);
  area.addEventListener('focus', () => document.execCommand('defaultParagraphSeparator', false, 'p'));
  area.addEventListener('paste', (e) => {
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    const clean = html ? sanitizeText(html) : text.split(/\n{2,}/).map((p) => `<p>${escText(p).replace(/\n/g, '<br>')}</p>`).join('');
    document.execCommand('insertHTML', false, clean);
  });

  const tool = (label, title, run) => {
    const t = el('button', { type: 'button', innerHTML: label, title });
    t.addEventListener('mousedown', (e) => e.preventDefault()); // no quitar la selección
    t.addEventListener('click', async () => { await run(); save(); });
    return t;
  };
  const cmd = (name) => () => { area.focus(); document.execCommand(name, false, null); };
  const link = async () => {
    const sel = window.getSelection();
    const range = sel.rangeCount && area.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    const url = await pickLink();
    if (!url) return;
    area.focus();
    if (range) { sel.removeAllRanges(); sel.addRange(range); }
    if (range && !range.collapsed) { document.execCommand('createLink', false, url); return; }
    const label = (await pageTitle(url)) || url.replace(/^mailto:/, '');
    document.execCommand('insertHTML', false, `<a href="${url.replace(/"/g, '&quot;')}">${escText(label)}</a>`);
  };
  const tools = el('div', { className: 'bm-rich__tools', role: 'toolbar' }, [
    tool('<b>B</b>', 'Negrita', cmd('bold')),
    tool('<i>I</i>', 'Cursiva', cmd('italic')),
    tool('🔗 Enlace', 'Enlazar el texto marcado a una página', link),
    tool('• Lista', 'Lista', cmd('insertUnorderedList')),
    tool('1. Lista', 'Lista numerada', cmd('insertOrderedList')),
    tool('Quitar enlace', 'Quitar el enlace del texto marcado', cmd('unlink')),
    tool('Limpiar', 'Quitar negrita y cursiva del texto marcado', cmd('removeFormat'))
  ]);
  return [el('div', { className: 'bm-rich-wrap' }, [tools, area])];
}

function imagenEditor(b, patch, refresh) {
  const setSrc = (src) => { patch({ src }); refresh(); };
  const file = filePicker(false, async (files) => { const [ref] = await prepare(files); if (ref) setSrc(ref); });
  const thumb = el('div', { className: `bm-img__drop${b.src ? ' has-image' : ''}`, tabIndex: 0 }, [b.src
    ? el('img', { src: viewSrc(b.src), alt: '' })
    : el('span', { innerHTML: '<strong>Arrastra aquí una foto</strong><br>o pulsa para elegirla del ordenador' })]);
  thumb.setAttribute('role', 'button');
  thumb.setAttribute('aria-label', 'Subir foto');
  thumb.addEventListener('click', () => file.click());
  thumb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  dropZone(thumb, async (files) => { const [ref] = await prepare(files.slice(0, 1)); if (ref) setSrc(ref); });

  const upload = button('Subir foto', '');
  upload.addEventListener('click', () => file.click());
  const gallery = button('Galería');
  gallery.addEventListener('click', async () => { const path = await pickImage(); if (path) setSrc(path); });
  const remove = button('Quitar', 'adm-btn--danger-ghost');
  remove.hidden = !b.src;
  remove.addEventListener('click', () => setSrc(''));

  return [el('div', { className: 'bm-img' }, [
    thumb,
    el('div', { className: 'bm-img__side' }, [
      el('div', { className: 'nl-img-card__buttons' }, [upload, gallery, remove, file]),
      segmented('Tamaño', IMAGE_SIZES, b.ancho || 'completa', (v) => patch({ ancho: v })),
      input('Pie de foto (opcional)', b.pie, (v) => patch({ pie: v }), { placeholder: 'Se ve debajo de la foto' }),
      input('Descripción para buscadores y lectores de pantalla', b.alt, (v) => patch({ alt: v }), { placeholder: 'Qué se ve en la foto' })
    ])
  ])];
}

function galeriaEditor(b, patch, refresh) {
  const list = () => (b.imagenes || []).map((i) => ({ ...i }));
  const add = (refs) => { if (refs.length) { patch({ imagenes: [...list(), ...refs.map((src) => ({ src, alt: '' }))] }); refresh(); } };
  const file = filePicker(true, async (files) => add(await prepare(files)));
  const thumbs = list().map((img, i) => {
    const x = el('button', { type: 'button', className: 'bm-gal__remove', textContent: '×', title: 'Quitar esta foto' });
    x.setAttribute('aria-label', `Quitar la foto ${i + 1}`);
    x.addEventListener('click', () => { patch({ imagenes: list().filter((_, j) => j !== i) }); refresh(); });
    const kids = [el('img', { src: viewSrc(img.src), alt: '' }), x];
    if (i > 0) {
      const left = el('button', { type: 'button', className: 'bm-gal__move', textContent: '‹', title: 'Mover a la izquierda' });
      left.setAttribute('aria-label', `Mover la foto ${i + 1} a la izquierda`);
      left.addEventListener('click', () => {
        const next = list();
        [next[i - 1], next[i]] = [next[i], next[i - 1]];
        patch({ imagenes: next });
        refresh();
      });
      kids.push(left);
    }
    return el('div', { className: 'bm-gal__item' }, kids);
  });
  const addTile = dropZone(el('button', { type: 'button', className: 'bm-gal__add', innerHTML: '<strong>+ Añadir fotos</strong><br>o arrástralas aquí' }), async (files) => add(await prepare(files)));
  addTile.addEventListener('click', () => file.click());
  const gallery = button('Elegir de la galería');
  gallery.addEventListener('click', async () => { const path = await pickImage(); if (path) add([path]); });
  return [
    el('div', { className: 'bm-gal' }, [...thumbs, addTile]),
    el('div', { className: 'nl-img-card__buttons' }, [gallery, file]),
    input('Pie de la galería (opcional)', b.pie, (v) => patch({ pie: v }))
  ];
}

function citaEditor(b, patch) {
  return [
    input('Frase', b.texto, (v) => patch({ texto: v }), { rows: 3, max: 600, className: 'bm-quote-input', placeholder: '«La madera habla cuando sabes escucharla»' }),
    input('Autor (opcional)', b.autor, (v) => patch({ autor: v }), { max: 120 })
  ];
}

/** Nombre de la página de la web que corresponde a una dirección (o ''). */
async function pageTitle(url) {
  const page = (await loadPages()).find((p) => p.url === url);
  return page ? page.titulo : '';
}

function botonEditor(b, patch) {
  const text = input('Texto del botón', b.texto, (v) => patch({ texto: v }), { max: 60, placeholder: 'Ver la guitarra Paloma' });
  const link = linkField({ label: 'A dónde lleva' }, b.url || '');
  link.addEventListener('input', async (e) => {
    patch({ url: e.target.value });
    const textInput = text.querySelector('input');
    if (textInput.value.trim()) return;
    const title = await pageTitle(e.target.value);
    if (title) { textInput.value = title; patch({ texto: title }); }
  });
  return [text, link, segmented('Estilo', [['relleno', 'Relleno oscuro'], ['contorno', 'Solo borde']], b.estilo || 'relleno', (v) => patch({ estilo: v }))];
}

function enlacesEditor(b, patch, refresh) {
  const items = () => (b.items || []).map((i) => ({ ...i }));
  const rows = items().map((item, i) => {
    const text = input(`Enlace ${i + 1} · texto`, item.texto, (v) => { const list = items(); list[i].texto = v; patch({ items: list }); }, { max: 120 });
    const link = linkField({ label: `Enlace ${i + 1} · a dónde lleva` }, item.url || '');
    link.addEventListener('input', async (e) => {
      const list = items();
      list[i].url = e.target.value;
      patch({ items: list });
      if (list[i].texto) return;
      const title = await pageTitle(e.target.value);
      if (!title) return;
      text.querySelector('input').value = title;
      const now = items();
      now[i].texto = title;
      patch({ items: now });
    });
    const remove = button('Quitar', 'adm-btn--danger-ghost');
    remove.addEventListener('click', () => { patch({ items: items().filter((_, j) => j !== i) }); refresh(); });
    return el('div', { className: 'bm-link-row' }, [text, link, remove]);
  });
  const add = button('+ Añadir enlace', '');
  add.addEventListener('click', () => { patch({ items: [...items(), { texto: '', url: '' }] }); refresh(); });
  return [input('Título de la lista (opcional)', b.titulo, (v) => patch({ titulo: v }), { max: 80 }), ...rows, add];
}

function videoEditor(b, patch) {
  const thumb = el('div', { className: 'bm-video__thumb' });
  const paint = (url) => {
    const id = youtubeId(url);
    thumb.replaceChildren(id
      ? el('img', { src: `https://img.youtube.com/vi/${id}/hqdefault.jpg`, alt: 'Miniatura del vídeo' })
      : el('span', { textContent: url ? 'Ese enlace no es de un vídeo de YouTube' : 'Pega el enlace del vídeo y aquí verás su miniatura' }));
    thumb.classList.toggle('is-error', Boolean(url) && !id);
  };
  paint(b.url);
  return [el('div', { className: 'bm-video' }, [thumb, el('div', {}, [
    input('Enlace de YouTube', b.url, (v) => { patch({ url: v }); paint(v); }, { placeholder: 'https://www.youtube.com/watch?v=…' }),
    input('Título o pie del vídeo (opcional)', b.titulo, (v) => patch({ titulo: v }), { max: 140 })
  ])])];
}

function destacadoEditor(b, patch) {
  return [
    input('Título del recuadro', b.titulo, (v) => patch({ titulo: v }), { max: 80 }),
    input('Texto', b.texto, (v) => patch({ texto: v }), { rows: 4, max: 1200 })
  ];
}

function htmlEditor(b, patch) {
  return [
    el('p', { className: 'adm-muted', textContent: 'Código HTML tal cual. Úsalo solo si ningún otro módulo sirve.' }),
    input('Código', b.codigo, (v) => patch({ codigo: v }), { rows: 6, max: 20000, className: 'bm-code' })
  ];
}

const EDITORS = {
  titulo: tituloEditor,
  texto: textoEditor,
  imagen: imagenEditor,
  galeria: galeriaEditor,
  cita: citaEditor,
  boton: botonEditor,
  enlaces: enlacesEditor,
  video: videoEditor,
  destacado: destacadoEditor,
  separador: () => [el('div', { className: 'bm-sep', 'aria-hidden': 'true' })],
  html: htmlEditor
};

/**
 * Contenido del formulario de un módulo.
 * @param {object} block
 * @param {(changes:object)=>void} patch guarda cambios sin repintar
 * @param {()=>void} refresh repinta la tarjeta (tras cambios de estructura: fotos, filas…)
 * @returns {Node[]}
 */
export function blockEditor(block, patch, refresh) {
  return (EDITORS[block.tipo] || htmlEditor)(block, patch, refresh);
}
