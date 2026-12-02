'use strict';
/* Saneado del HTML de los artículos del blog antes de publicarlo (segunda barrera: el panel ya limpia,
   pero blog-posts.json se podría modificar por otra vía). Lista blanca de etiquetas y atributos:
   - fuera <script>, <style>, <svg>, formularios… con todo su contenido;
   - fuera atributos on*, style y cualquier dirección que no sea http(s), mailto, tel o relativa;
   - <iframe> solo de youtube-nocookie.com / youtube.com (módulo de vídeo);
   - las etiquetas desconocidas se quitan pero se conserva su texto. */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'small', 'mark', 'code', 'pre', 'span', 'div',
  'a', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'cite', 'q', 'figure', 'figcaption',
  'img', 'picture', 'source', 'hr', 'aside', 'section', 'iframe',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'dl', 'dt', 'dd'
]);
const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'template', 'svg', 'math', 'object', 'embed', 'noscript', 'textarea', 'select',
  'form', 'button', 'title', 'head', 'xmp', 'noembed', 'noframes', 'plaintext'
]);
const VOID_TAGS = new Set(['br', 'img', 'hr', 'source']);
const GLOBAL_ATTRS = new Set(['class', 'id', 'title', 'lang', 'dir']);
const TAG_ATTRS = {
  a: ['href', 'target', 'rel'],
  img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'srcset', 'sizes'],
  source: ['srcset', 'sizes', 'type', 'media'],
  iframe: ['src', 'title', 'loading', 'allow', 'allowfullscreen', 'width', 'height', 'referrerpolicy'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan', 'scope'],
  ol: ['start', 'reversed'],
  blockquote: ['cite'],
  q: ['cite']
};
const URL_ATTRS = new Set(['href', 'src', 'cite']);
const VIDEO_SRC = /^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/[\w-]{11}(?:\?[\w=&;-]*)?$/i;
const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^>]*>|<\?[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
const ATTR = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16) || 0xfffd))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d) || 0xfffd))
    .replace(/&colon;/gi, ':').replace(/&tab;/gi, '\t').replace(/&newline;/gi, '\n')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** ¿Dirección segura? Se ignoran espacios y caracteres de control, igual que hace el navegador. */
function isSafeUrl(value) {
  const v = decodeEntities(value).replace(/[\u0000- \u007f-\u009f]/g, '');
  if (!v) return false;
  const scheme = v.match(/^([a-z][a-z0-9+.-]*):/i);
  return scheme ? ALLOWED_SCHEMES.has(scheme[1].toLowerCase()) : true;
}

/** Atributos permitidos de una etiqueta, ya escapados; null si la etiqueta entera debe descartarse. */
function cleanAttrs(tag, raw) {
  const allowed = TAG_ATTRS[tag] || [];
  const out = [];
  for (const m of raw.matchAll(ATTR)) {
    const name = m[1].toLowerCase();
    const hasValue = m[2] !== undefined || m[3] !== undefined || m[4] !== undefined;
    const value = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
    if (!GLOBAL_ATTRS.has(name) && !allowed.includes(name)) continue;
    if (URL_ATTRS.has(name) && !isSafeUrl(value)) continue;
    if (name === 'srcset' && !value.split(',').every((part) => isSafeUrl(part.trim().split(/\s+/)[0] || ''))) continue;
    if (tag === 'iframe' && name === 'src' && !VIDEO_SRC.test(value)) return null;
    out.push(hasValue ? ` ${name}="${escAttr(value)}"` : ` ${name}`);
  }
  if (tag === 'iframe' && !out.some((a) => a.startsWith(' src='))) return null;
  if (tag === 'a' && out.some((a) => a.startsWith(' target=')) && !out.some((a) => a.startsWith(' rel='))) out.push(' rel="noopener"');
  return out.join('');
}

/**
 * Limpia el HTML de un artículo dejando solo etiquetas y atributos seguros.
 * @param {string} html
 * @returns {string}
 */
function sanitizeHtml(html) {
  const src = String(html ?? '');
  let out = '';
  let last = 0;
  let dropping = null;      // etiqueta cuyo contenido se está descartando
  let depth = 0;

  for (const m of src.matchAll(TOKEN)) {
    const text = src.slice(last, m.index);
    last = m.index + m[0].length;
    if (!dropping) out += text.replace(/</g, '&lt;');
    if (!m[2]) continue;    // comentario, doctype, CDATA…: fuera

    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();

    if (dropping) {
      if (tag === dropping) depth += closing ? -1 : 1;
      if (depth <= 0) dropping = null;
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing && !/\/\s*$/.test(m[3])) { dropping = tag; depth = 1; }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      if (!VOID_TAGS.has(tag)) out += `</${tag}>`;
      continue;
    }
    const attrs = cleanAttrs(tag, m[3] || '');
    if (attrs === null) { dropping = tag; depth = 1; continue; }   // <iframe> que no es de YouTube
    out += `<${tag}${attrs}>`;
  }
  if (!dropping) out += src.slice(last).replace(/</g, '&lt;');
  return out;
}

module.exports = { sanitizeHtml, isSafeUrl };
