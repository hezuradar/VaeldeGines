/* Newsletter · plantillas de código HTML con campos editables.
   Una plantilla HTML es un correo completo cuyo contenido se parametriza con:
   - Bloques: comentarios <!-- VAEL:BLOCK:START id="…" type="…" --> … <!-- VAEL:BLOCK:END id="…" -->.
     Cada bloque se puede incluir o quitar en cada correo.
   - Campos: cualquier elemento con data-field="nombre". Texto → campo de texto; <a> → enlace
     (y su texto si es solo texto); mailto: → correo. La clave es «bloque.nombre», así que el mismo
     campo repetido dentro de un bloque (p. ej. dos enlaces al episodio) se edita una sola vez.
   - Imágenes: cada <img> es un campo (dirección y texto alternativo).
   - <title> = asunto; el primer <div> oculto del <body> = texto de vista previa.
   - data-field="unsubscribeUrl" (o href="#unsubscribe") siempre apunta al enlace de baja {{baja}}.
   El HTML se trata siempre con DOMParser (no ejecuta nada) y se limpian scripts y atributos on*. */

const GENERAL = 'general';
const SAFE_URL = /^(https?:|mailto:|tel:|#|\{\{|[\w./-])/i;

const FIELD_LABELS = {
  eyebrow: 'Antetítulo', brandName: 'Nombre / marca', tagline: 'Lema', edition: 'Edición',
  episodeNumber: 'Número de episodio', link: 'Enlace', date: 'Fecha', duration: 'Duración y lugar',
  title: 'Título', summary: 'Resumen', ctaLabel: 'Texto del botón', secondaryText: 'Texto secundario',
  body: 'Texto', address: 'Dirección', email: 'Correo de contacto', phone: 'Teléfono',
  webUrl: 'Enlace a la web', youtubeUrl: 'Enlace a YouTube', instagramUrl: 'Enlace a Instagram',
  unsubscribeLabel: 'Texto del enlace de baja'
};
const BLOCK_LABELS = {
  'header-brand': 'Cabecera', 'podcast-episode': 'Episodio del podcast', 'process-steps': 'Puntos del episodio',
  'support-band': 'Banda de apoyo', 'footer-workshop': 'Pie del taller'
};

const humanize = (s) => String(s).replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/[-_]/g, ' ')
  .replace(/^./, (c) => c.toUpperCase());

function fieldLabel(name) {
  const step = /^step(\d+)(Title|Desc)$/.exec(name);
  if (step) return `Punto ${step[1]} · ${step[2] === 'Title' ? 'título' : 'descripción'}`;
  return FIELD_LABELS[name] || humanize(name);
}

const parse = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html');
const isUnsubscribe = (el) => el.dataset.field === 'unsubscribeUrl' || (el.getAttribute('href') || '') === '#unsubscribe';
const hasElementChildren = (el) => el.children.length > 0;
const isMailto = (el) => {
  const href = el.getAttribute('href') || '';
  return href.startsWith('mailto:') && !hasElementChildren(el) && el.textContent.trim() === href.slice(7);
};
const hiddenPreheader = (doc) => [...(doc.body ? doc.body.children : [])]
  .find((n) => n.tagName === 'DIV' && /display\s*:\s*none/i.test(n.getAttribute('style') || ''));

/**
 * Recorre el documento en orden y llama a visit(elemento, bloque, nombre) para cada elemento con
 * data-field y cada <img>. Es el mismo recorrido para extraer los campos y para pintarlos.
 */
function walk(doc, visit) {
  const walker = doc.createTreeWalker(doc.body || doc, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT);
  const stack = [{ id: GENERAL, type: '' }];
  const images = {};
  const found = [];
  // Primero se recogen todos y después se visitan: así visit() puede quitar elementos (p. ej. una
  // imagen) sin cortar el recorrido.
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.COMMENT_NODE) {
      const start = /VAEL:BLOCK:START\s+id="([^"]+)"(?:\s+type="([^"]*)")?/.exec(node.data);
      if (start) stack.push({ id: start[1], type: start[2] || '' });
      else if (/VAEL:BLOCK:END/.test(node.data) && stack.length > 1) stack.pop();
    } else {
      const block = stack[stack.length - 1];
      if (node.tagName === 'IMG') {
        images[block.id] = (images[block.id] || 0) + 1;
        found.push([node, block, `imagen${images[block.id]}`]);
      } else if (node.dataset && node.dataset.field) {
        found.push([node, block, node.dataset.field]);
      }
    }
  }
  found.forEach(([node, block, name]) => visit(node, block, name));
}

/** Bloques de la plantilla, en orden: [{ id, label }] */
export function extractBlocks(html) {
  const blocks = [];
  const source = String(html || '');
  const re = /<!--\s*VAEL:BLOCK:START\s+id="([^"]+)"(?:\s+type="([^"]*)")?/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    blocks.push({ id: m[1], label: BLOCK_LABELS[m[2]] || humanize(m[2] || m[1]) });
  }
  return blocks;
}

/**
 * Campos editables de la plantilla, en orden y sin repetir:
 * [{ key, block, label, kind: 'text'|'textarea'|'url'|'email'|'image'|'alt', def }]
 */
export function extractParams(html) {
  const params = [];
  const seen = new Set();
  const add = (p) => { if (!seen.has(p.key)) { seen.add(p.key); params.push(p); } };
  walk(parse(html), (el, block, name) => {
    const key = `${block.id}.${name}`;
    if (el.tagName === 'IMG') {
      const n = name.replace('imagen', '');
      const alt = (el.getAttribute('alt') || '').trim();
      const title = alt ? `Imagen: ${alt.length > 48 ? `${alt.slice(0, 46)}…` : alt}` : `Imagen ${n}`;
      add({ key, block: block.id, label: title, kind: 'image', def: el.getAttribute('src') || '' });
      add({ key: `${key}.alt`, block: block.id, label: `${title} · texto alternativo`, kind: 'alt', def: alt });
    } else if (el.tagName === 'A') {
      if (isUnsubscribe(el)) return; // siempre {{baja}}
      const text = el.textContent.trim();
      if (isMailto(el)) { add({ key, block: block.id, label: fieldLabel(name), kind: 'email', def: text }); return; }
      add({ key, block: block.id, label: `${fieldLabel(name)} · a dónde lleva`, kind: 'url', def: el.getAttribute('href') || '' });
      if (!hasElementChildren(el) && text) add({ key: `${key}.texto`, block: block.id, label: `${fieldLabel(name)} · texto`, kind: 'text', def: text });
    } else {
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      add({ key, block: block.id, label: fieldLabel(name), kind: text.length > 70 ? 'textarea' : 'text', def: text });
    }
  });
  return params;
}

/** Asunto y vista previa que trae el propio código (para rellenarlos al crear la plantilla). */
export function sourceDefaults(html) {
  const doc = parse(html);
  const pre = hiddenPreheader(doc);
  return { asunto: ((doc.querySelector('title') || {}).textContent || '').trim(), preheader: pre ? pre.textContent.trim() : '' };
}

/* ---------- Pintado del correo final ---------- */

function clean(doc) {
  doc.querySelectorAll('script, iframe, object, embed, form, base, meta[http-equiv]').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    [...n.attributes].forEach((a) => {
      const name = a.name.toLowerCase();
      if (name.startsWith('on')) n.removeAttribute(a.name);
      else if ((name === 'href' || name === 'src') && /^\s*(javascript|vbscript|data:text)/i.test(a.value)) n.removeAttribute(a.name);
    });
  });
}

function removeBlocks(doc, hidden) {
  if (!hidden.length) return;
  const comments = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  for (let c = walker.nextNode(); c; c = walker.nextNode()) comments.push(c);
  hidden.forEach((id) => {
    const start = comments.find((c) => c.data.includes('VAEL:BLOCK:START') && c.data.includes(`id="${id}"`));
    const end = comments.find((c) => c.data.includes('VAEL:BLOCK:END') && c.data.includes(`id="${id}"`));
    if (!start || !end || !start.isConnected) return;
    const range = doc.createRange();
    range.setStartBefore(start);
    range.setEndAfter(end);
    range.deleteContents();
  });
}

/** «Quitar imagen»: fuera la imagen y, si iba sola dentro de un enlace, también el enlace. */
function removeImage(img) {
  const link = img.parentElement && img.parentElement.tagName === 'A' ? img.parentElement : null;
  img.remove();
  if (link && !link.textContent.trim() && !link.querySelector('img')) link.remove();
}

function setText(el, value) {
  el.textContent = '';
  String(value).split('\n').forEach((line, i) => {
    if (i) el.append(el.ownerDocument.createElement('br'));
    el.append(line);
  });
}

const safeUrl = (url) => {
  const v = String(url || '').trim();
  return v && SAFE_URL.test(v) && !/^(javascript|vbscript|data):/i.test(v) ? v : '#';
};

function absolutize(doc, base) {
  doc.querySelectorAll('[src], [href]').forEach((n) => {
    if (n.tagName === 'LINK') return;
    ['src', 'href'].forEach((attr) => {
      const v = n.getAttribute(attr);
      if (v === null || /^(https?:|mailto:|tel:|#|\{\{|data:)/i.test(v.trim())) return;
      try { n.setAttribute(attr, new URL(v.trim().replace(/^\/+/, ''), base).href); } catch { /* se deja tal cual */ }
    });
  });
}

/**
 * Genera el correo final a partir de la plantilla HTML y sus valores.
 * @param {{html:string, asunto?:string, preheader?:string, valores?:object, ocultos?:string[]}} f
 * @param {string} base dirección pública de la web (para las rutas relativas)
 * @returns {string}
 */
export function renderHtmlEmail(f, base) {
  const doc = parse(f.html);
  const valores = f.valores || {};
  const has = (k) => Object.prototype.hasOwnProperty.call(valores, k);
  clean(doc);
  removeBlocks(doc, Array.isArray(f.ocultos) ? f.ocultos : []);

  walk(doc, (el, block, name) => {
    const key = `${block.id}.${name}`;
    if (el.tagName === 'IMG') {
      if (has(key) && !String(valores[key]).trim()) { removeImage(el); return; }
      if (has(key)) el.setAttribute('src', safeUrl(valores[key]));
      if (has(`${key}.alt`)) el.setAttribute('alt', String(valores[`${key}.alt`]));
    } else if (el.tagName === 'A') {
      if (isUnsubscribe(el)) { el.setAttribute('href', '{{baja}}'); return; }
      if (isMailto(el)) {
        if (has(key)) { const mail = String(valores[key]).trim(); el.setAttribute('href', `mailto:${mail}`); el.textContent = mail; }
        return;
      }
      if (has(key)) el.setAttribute('href', safeUrl(valores[key]));
      if (has(`${key}.texto`) && !hasElementChildren(el)) setText(el, valores[`${key}.texto`]);
    } else if (has(key)) {
      setText(el, valores[key]);
    }
  });
  doc.querySelectorAll('a[href="#unsubscribe"]').forEach((a) => a.setAttribute('href', '{{baja}}'));

  if (f.asunto) {
    const title = doc.querySelector('title') || doc.head.appendChild(doc.createElement('title'));
    title.textContent = f.asunto;
  }
  const pre = hiddenPreheader(doc);
  if (pre && typeof f.preheader === 'string') pre.textContent = f.preheader;

  absolutize(doc, base);
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}
