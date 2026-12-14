/* Newsletter · enlaces de forma visual.
   En lugar de escribir direcciones, se elige la página de la web en un buscador con todas sus
   páginas, productos, artículos del blog y redes. La lista la genera _tools/build.js en
   admin/paginas.json con cada publicación, así que las páginas nuevas aparecen solas.
   Sigue siendo posible escribir cualquier otra dirección a mano. */
import { absolute } from './nl-email.js';
import { $, el } from './nl-ui.js';

let pagesPromise = null;
let pending = null; // { resolve } del selector abierto

/** Páginas de la web a las que se puede enlazar: [{ grupo, titulo, url }]. */
export function loadPages() {
  if (!pagesPromise) {
    pagesPromise = fetch('paginas.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => (Array.isArray(list) ? list : []))
      .catch(() => []);
  }
  return pagesPromise;
}

const clean = (url) => String(url || '').trim().replace(/^\.?\/+/, '');

const noSlash = (url) => url.replace(/\/+$/, '');

/** Busca la página que corresponde a una dirección (relativa o completa; la raíz de la web es Inicio). */
function findPage(list, url) {
  const v = noSlash(clean(url));
  if (!v) return null;
  return list.find((p) => p.url === v || noSlash(absolute(p.url)) === v
    || (p.url === 'index.html' && v === noSlash(absolute('./')))) || null;
}

/* ---------- Selector (diálogo) ---------- */

function renderList(list, current, term) {
  const q = term.trim().toLowerCase();
  const visible = list.filter((p) => !q || `${p.titulo} ${p.url} ${p.grupo}`.toLowerCase().includes(q));
  const groups = [...new Set(visible.map((p) => p.grupo))];
  const selected = findPage(list, current);
  $('nlLinkList').replaceChildren(...(groups.length ? groups.map((g) => el('section', {}, [
    el('h3', { textContent: g }),
    el('div', { className: 'nl-links__grid' }, visible.filter((p) => p.grupo === g).map((p) => {
      const b = el('button', { type: 'button', className: p === selected ? 'is-current' : '' }, [
        el('strong', { textContent: p.titulo }),
        el('small', { textContent: p.url })
      ]);
      b.addEventListener('click', () => finish(p.url));
      return b;
    }))
  ])) : [el('p', { className: 'adm-muted', textContent: list.length ? 'Ninguna página coincide con la búsqueda.' : 'No se ha podido cargar la lista de páginas. Escribe la dirección abajo.' })]));
}

function finish(url) {
  const p = pending;
  pending = null;
  if ($('nlLinks').open) $('nlLinks').close();
  if (p) p.resolve(url);
}

/**
 * Abre el selector de páginas.
 * @param {string} current dirección actual (se marca en la lista)
 * @returns {Promise<string|null>} la dirección elegida o null si se cierra sin elegir
 */
export async function pickLink(current = '') {
  if (pending) finish(null);
  const list = await loadPages();
  $('nlLinkSearch').value = '';
  $('nlLinkCustom').value = findPage(list, current) ? '' : clean(current);
  renderList(list, current, '');
  $('nlLinkSearch').oninput = () => renderList(list, current, $('nlLinkSearch').value);
  return new Promise((resolve) => {
    pending = { resolve };
    $('nlLinks').showModal();
    $('nlLinkSearch').focus();
  });
}

export function initLinks() {
  $('nlLinks').addEventListener('close', () => { if (pending) finish(null); });
  document.querySelectorAll('[data-nl-links-close]').forEach((b) => b.addEventListener('click', () => finish(null)));
  const useCustom = () => {
    const v = $('nlLinkCustom').value.trim();
    if (v) finish(v);
  };
  $('nlLinkCustomUse').addEventListener('click', useCustom);
  $('nlLinkCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useCustom(); } });
}

/* ---------- Campo de enlace del formulario ---------- */

/**
 * Campo visual para el enlace de un botón: muestra la página elegida con «Elegir página»,
 * «Ver» y, si se permite, «Quitar». La dirección queda en un desplegable para escribirla a mano.
 * @param {{key?:string, label:string}} p
 * @param {string} value
 * @param {{id?:string, allowEmpty?:boolean, emptyText?:string}} [opts]
 * @returns {HTMLElement}
 */
export function linkField(p, value, opts = {}) {
  const input = el('input', { type: 'text', value, maxLength: 400, placeholder: 'guitarras.html o https://…' });
  if (opts.id) input.id = opts.id;
  if (p.key) input.dataset.key = p.key;
  const title = el('strong');
  const url = el('small');
  const btn = (text, cls) => el('button', { type: 'button', className: `adm-btn adm-btn--sm ${cls}`, textContent: text });
  const choose = btn('Elegir página', '');
  const remove = btn('Quitar enlace', 'adm-btn--danger-ghost');
  remove.hidden = !opts.allowEmpty;
  const open = el('a', { className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: 'Ver ↗', target: '_blank', rel: 'noopener' });

  const refresh = async () => {
    const v = input.value.trim();
    open.hidden = !v || v.startsWith('#') || v.startsWith('{{');
    if (!open.hidden) open.href = absolute(v);
    remove.disabled = !v;
    if (!v) {
      title.textContent = opts.emptyText || 'Sin enlace';
      url.textContent = '';
      return;
    }
    const page = findPage(await loadPages(), v);
    if (input.value.trim() !== v) return; // ha cambiado mientras se cargaba la lista
    title.textContent = page ? page.titulo : (/^https?:/i.test(v) ? 'Enlace externo' : 'Otra dirección');
    url.textContent = v;
  };
  const set = (v) => {
    input.value = v;
    refresh();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  choose.addEventListener('click', async () => {
    const picked = await pickLink(input.value);
    if (picked !== null) set(picked);
  });
  remove.addEventListener('click', () => set(''));
  input.addEventListener('input', refresh);
  input.addEventListener('nl:refresh', refresh);
  refresh();

  return el('div', { className: 'nl-link-card' }, [
    el('span', { className: 'nl-label', textContent: p.label }),
    el('div', { className: 'nl-link-card__body' }, [
      el('div', { className: 'nl-link-card__page' }, [title, url]),
      el('div', { className: 'nl-img-card__buttons' }, [choose, open, remove])
    ]),
    el('details', { className: 'nl-img-card__url' }, [el('summary', { textContent: 'Escribir la dirección' }), input])
  ]);
}
