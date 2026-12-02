/* Comprobación común de direcciones de enlaces e imágenes (blog y newsletter).
   El navegador ignora tabuladores, saltos de línea y caracteres de control dentro de una URL
   («java\tscript:» funciona como «javascript:»), así que se quitan antes de mirar el esquema.
   Solo se admiten http(s), mailto y tel, y las direcciones relativas (#ancla, página.html, /ruta, {{variable}}). */

const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,/i;

/**
 * @param {unknown} url
 * @param {{ allowDataImage?: boolean }} [options] permitir imágenes en data: (solo para src de <img>)
 * @returns {boolean}
 */
export function isSafeUrl(url, { allowDataImage = false } = {}) {
  const v = String(url ?? '').replace(/[\u0000- \u007f-\u009f]/g, '');
  if (!v) return false;
  if (allowDataImage && DATA_IMAGE.test(v)) return true;
  const scheme = v.match(SCHEME);
  return scheme ? ALLOWED_SCHEMES.has(scheme[1].toLowerCase()) : true;
}
