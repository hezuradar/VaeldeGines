/* Blog · constructor visual del artículo por módulos.
   Pinta una tarjeta por módulo (con su formulario, de blog-fields.js) y entre tarjetas un «+» que
   abre la paleta de módulos. Las tarjetas se reordenan arrastrándolas por el asa o con ↑ ↓, y se
   pueden duplicar o borrar (con «Deshacer»). Cada cambio avisa a blog.js (vista previa en directo). */
import { TYPES, createBlock, cloneBlock } from './blog-blocks.js';
import { blockEditor, setNotifier } from './blog-fields.js';
import { $, el } from './nl-ui.js';

let blocks = [];
let openInserter = -1;     // posición de la paleta abierta (-1 = ninguna)
let trash = null;          // último módulo borrado { block, index }
let dragId = null;
let hooks = { onChange: () => {}, onFocus: () => {}, notify: () => {} };

const root = () => $('blogBlocks');

/* ---------- Estado ---------- */

/** Módulos actuales (copia: quien la reciba no puede cambiar el estado del constructor). */
export function getBlocks() {
  return JSON.parse(JSON.stringify(blocks));
}

/** Carga los módulos de un artículo. */
export function setBlocks(list) {
  blocks = JSON.parse(JSON.stringify(list || []));
  openInserter = blocks.length ? -1 : 0;
  trash = null;
  render();
}

function changed() { hooks.onChange(); }

function insertAt(index, tipo) {
  const block = createBlock(tipo);
  blocks = [...blocks.slice(0, index), block, ...blocks.slice(index)];
  openInserter = -1;
  render();
  changed();
  focusCard(block.id);
}

function move(id, delta) {
  const i = blocks.findIndex((b) => b.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= blocks.length) return;
  const next = [...blocks];
  [next[i], next[j]] = [next[j], next[i]];
  blocks = next;
  render();
  changed();
  focusCard(id, true);
}

function moveTo(id, targetIndex) {
  const block = blocks.find((b) => b.id === id);
  if (!block) return;
  const rest = blocks.filter((b) => b.id !== id);
  const at = Math.max(0, Math.min(targetIndex, rest.length));
  blocks = [...rest.slice(0, at), block, ...rest.slice(at)];
  render();
  changed();
  focusCard(id, true);
}

function duplicate(id) {
  const i = blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  const copy = cloneBlock(blocks[i]);
  blocks = [...blocks.slice(0, i + 1), copy, ...blocks.slice(i + 1)];
  render();
  changed();
  focusCard(copy.id);
}

function remove(id) {
  const index = blocks.findIndex((b) => b.id === id);
  if (index < 0) return;
  trash = { block: blocks[index], index };
  blocks = blocks.filter((b) => b.id !== id);
  if (!blocks.length) openInserter = 0;
  render();
  changed();
}

function undo() {
  if (!trash) return;
  const { block, index } = trash;
  trash = null;
  blocks = [...blocks.slice(0, index), block, ...blocks.slice(index)];
  openInserter = -1;
  render();
  changed();
  focusCard(block.id);
}

/* ---------- Pintado ---------- */

function focusCard(id, keepScroll = false) {
  requestAnimationFrame(() => {
    const card = root().querySelector(`[data-id="${id}"]`);
    if (!card) return;
    if (!keepScroll) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const field = card.querySelector('.bm-card__body input, .bm-card__body textarea, .bm-card__body [contenteditable]');
    if (field && !keepScroll) field.focus({ preventScroll: true });
    hooks.onFocus(id);
  });
}

function palette(index) {
  const close = el('button', { type: 'button', className: 'adm-icon bm-palette__close', textContent: '×' });
  close.setAttribute('aria-label', 'Cerrar la lista de módulos');
  close.addEventListener('click', () => { openInserter = -1; render(); });
  const options = Object.entries(TYPES).map(([tipo, t]) => {
    const b = el('button', { type: 'button', className: 'bm-palette__item' }, [
      el('span', { className: 'bm-palette__icon', textContent: t.icon }),
      el('strong', { textContent: t.name }),
      el('small', { textContent: t.desc })
    ]);
    b.addEventListener('click', () => insertAt(index, tipo));
    return b;
  });
  return el('div', { className: 'bm-palette' }, [
    el('div', { className: 'bm-palette__head' }, [el('span', { textContent: blocks.length ? '¿Qué módulo añades aquí?' : 'Empieza el artículo eligiendo un módulo' }), ...(blocks.length ? [close] : [])]),
    el('div', { className: 'bm-palette__grid' }, options)
  ]);
}

function inserter(index) {
  if (openInserter === index) return palette(index);
  const last = index === blocks.length;
  const b = el('button', { type: 'button', className: `bm-insert${last ? ' bm-insert--last' : ''}` }, [
    el('span', { textContent: '+' }), el('small', { textContent: last ? 'Añadir módulo al final' : 'Añadir módulo aquí' })
  ]);
  b.addEventListener('click', () => { openInserter = index; render(); });
  return b;
}

function tool(text, label, onClick, disabled = false) {
  const b = el('button', { type: 'button', className: 'bm-tool', textContent: text, title: label, disabled });
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

/** Arrastrar una tarjeta: solo desde el asa, para poder seleccionar texto dentro de ella. */
function enableDrag(node, handle, id) {
  handle.addEventListener('mousedown', () => { node.draggable = true; });
  node.addEventListener('dragstart', (e) => {
    if (!node.draggable) return;
    dragId = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    requestAnimationFrame(() => node.classList.add('is-dragging'));
  });
  node.addEventListener('dragend', () => {
    node.draggable = false;
    dragId = null;
    node.classList.remove('is-dragging');
    root().querySelectorAll('.is-drop-before, .is-drop-after').forEach((n) => n.classList.remove('is-drop-before', 'is-drop-after'));
  });
  node.addEventListener('dragover', (e) => {
    if (!dragId || dragId === id) return;
    e.preventDefault();
    const after = e.clientY > node.getBoundingClientRect().top + node.offsetHeight / 2;
    node.classList.toggle('is-drop-after', after);
    node.classList.toggle('is-drop-before', !after);
  });
  node.addEventListener('dragleave', () => node.classList.remove('is-drop-before', 'is-drop-after'));
  node.addEventListener('drop', (e) => {
    if (!dragId || dragId === id) return;
    e.preventDefault();
    const after = node.classList.contains('is-drop-after');
    const target = blocks.filter((b) => b.id !== dragId).findIndex((b) => b.id === id) + (after ? 1 : 0);
    moveTo(dragId, target);
  });
}

function card(block, index) {
  const t = TYPES[block.tipo] || TYPES.html;
  const handle = el('span', { className: 'bm-handle', textContent: '⠿', title: 'Arrastra para mover el módulo' });
  const head = el('header', { className: 'bm-card__head' }, [
    handle,
    el('span', { className: 'bm-card__icon', textContent: t.icon }),
    el('strong', { textContent: t.name }),
    el('span', { className: 'bm-card__num', textContent: `${index + 1} de ${blocks.length}` }),
    el('span', { className: 'bm-card__tools' }, [
      tool('↑', 'Subir el módulo', () => move(block.id, -1), index === 0),
      tool('↓', 'Bajar el módulo', () => move(block.id, 1), index === blocks.length - 1),
      tool('⧉', 'Duplicar el módulo', () => duplicate(block.id)),
      tool('🗑', 'Borrar el módulo', () => remove(block.id))
    ])
  ]);
  const body = el('div', { className: 'bm-card__body' });
  const node = el('section', { className: `bm-card bm-card--${block.tipo}` }, [head, body]);
  node.dataset.id = block.id;

  // El módulo es el objeto del estado: los formularios lo actualizan y avisan del cambio.
  const patch = (changes) => { Object.assign(block, changes); changed(); };
  const refresh = () => { body.replaceChildren(...blockEditor(block, patch, refresh)); changed(); };
  body.replaceChildren(...blockEditor(block, patch, refresh));

  enableDrag(node, handle, block.id);
  node.addEventListener('focusin', () => {
    root().querySelectorAll('.bm-card.is-active').forEach((c) => c.classList.remove('is-active'));
    node.classList.add('is-active');
    hooks.onFocus(block.id);
  });
  return node;
}

function undoBar() {
  if (!trash) return null;
  const t = TYPES[trash.block.tipo] || TYPES.html;
  const b = el('button', { type: 'button', className: 'adm-link', textContent: 'Deshacer' });
  b.addEventListener('click', undo);
  return el('div', { className: 'bm-undo', role: 'status' }, [el('span', { textContent: `Has borrado un módulo de ${t.name.toLowerCase()}.` }), b]);
}

function render() {
  const nodes = [undoBar()];
  blocks.forEach((b, i) => { nodes.push(inserter(i), card(b, i)); });
  nodes.push(inserter(blocks.length));
  root().replaceChildren(...nodes.filter(Boolean));
}

/**
 * @param {{onChange:()=>void, onFocus:(id:string)=>void, notify:(msg:string)=>void}} options
 */
export function initBuilder(options) {
  hooks = { ...hooks, ...options };
  setNotifier(hooks.notify);
}
