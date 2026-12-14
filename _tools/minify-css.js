'use strict';
/* Minifica en el sitio las hojas de estilo públicas (comentarios y espacios
   sobrantes). Solo lo ejecuta la publicación (.github/workflows/publicar.yml)
   sobre su copia del repositorio: el fuente sigue legible en git.
   Es prudente a propósito: no toca cadenas ("…", '…') ni url(), y mantiene
   los espacios que tienen significado (descendientes, calc(), etc.).

   Uso (desde web-nueva):  node _tools/minify-css.js [archivo.css …]          */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_FILES = ['assets/css/styles.css'];
// Alrededor de estos signos el espacio nunca cambia el significado.
const TIGHT = new Set(['{', '}', ';', ',', '>', '~']);

/**
 * @param {string} css
 * @returns {string} CSS sin comentarios ni espacios sobrantes
 */
function minifyCss(css) {
  let out = '';
  let pendingSpace = false;
  let i = 0;
  const push = (text) => {
    const prev = out[out.length - 1];
    if (pendingSpace && out && !TIGHT.has(prev) && !TIGHT.has(text[0])) out += ' ';
    pendingSpace = false;
    out += text;
  };

  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {               // comentario
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      pendingSpace = true;
    } else if (ch === '"' || ch === "'") {                // cadena: tal cual
      let j = i + 1;
      while (j < css.length && css[j] !== ch) j += css[j] === '\\' ? 2 : 1;
      push(css.slice(i, j + 1));
      i = j + 1;
    } else if (/\s/.test(ch)) {
      while (i < css.length && /\s/.test(css[i])) i += 1;
      pendingSpace = true;
    } else {
      push(ch);
      i += 1;
    }
  }
  return out.replace(/;}/g, '}').trim();
}

function main(files) {
  for (const rel of files) {
    const file = path.join(ROOT, rel);
    const before = fs.readFileSync(file, 'utf8');
    const after = minifyCss(before);
    fs.writeFileSync(file, after);
    console.log(`${rel}: ${(before.length / 1024).toFixed(1)} KB -> ${(after.length / 1024).toFixed(1)} KB`);
  }
}

if (require.main === module) main(process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_FILES);

module.exports = { minifyCss };
