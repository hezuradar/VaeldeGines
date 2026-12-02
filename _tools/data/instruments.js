'use strict';
/* Fichas de los instrumentos de folclore que usa el build.
   La fuente de verdad es instrumentos.json, editado desde el panel (/admin).
   Cada instrumento genera una página propia: instrumento-<slug>.html.
   Todos los textos se escapan aquí porque la plantilla los inserta en HTML. */

const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, 'instrumentos.json');
const IMAGE_PATH = /^assets\/img\/[\w\-/]+\.(?:jpe?g|png|webp)$/i;
const SLUG = /^[a-z0-9-]{1,60}$/;
const ICONS = new Set(['instrument', 'lute', 'bandurria']);

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ruta pública válida; si no lo es, se usa la imagen por defecto del sitio. */
function safeImage(src, fallback = '') {
  const value = String(src || '');
  return IMAGE_PATH.test(value) ? value : fallback;
}

/** Id de YouTube a partir de las formas habituales de enlace. */
function youtubeId(url) {
  const m = String(url || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : '';
}

function normalize(raw, index) {
  const gallery = [...new Set((raw.gallery || []).map((src) => safeImage(src)).filter(Boolean))];
  const image = safeImage(raw.image, gallery[0] || '');
  const allPhotos = image ? [image, ...gallery.filter((src) => src !== image)] : gallery;
  const body = String(raw.body || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const specs = (raw.specs || [])
    .map((s) => (Array.isArray(s) ? s : [s.nombre, s.valor]))
    .filter(([k, v]) => String(k || '').trim() && String(v || '').trim())
    .map(([k, v]) => [escapeHtml(String(k).trim()), escapeHtml(String(v).trim())]);
  const videoId = youtubeId(raw.video);

  return {
    slug: String(raw.slug),
    name: escapeHtml(raw.name),
    subtitle: escapeHtml(raw.subtitle),
    intro: escapeHtml(raw.intro),
    body: body.map(escapeHtml),
    imageCaption: escapeHtml(raw.imageCaption),
    icon: ICONS.has(raw.icon) ? raw.icon : 'instrument',
    features: (raw.features || []).map((f) => String(f || '').trim()).filter(Boolean).map(escapeHtml),
    specs,
    image,
    gallery: allPhotos,
    video: videoId ? String(raw.video) : '',
    videoId,
    videoTitle: escapeHtml(raw.videoTitle),
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : index,
    published: raw.published !== false,
    updated: raw.updated || ''
  };
}

function load() {
  if (!fs.existsSync(DATA)) return [];
  try {
    const source = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    return Array.isArray(source)
      ? source.filter((i) => i && SLUG.test(i.slug)).map(normalize)
        .filter((i) => i.published)
        .sort((a, b) => a.order - b.order)
      : [];
  } catch (error) {
    console.warn(`Aviso: no se ha podido leer ${DATA}: ${error.message}`);
    return [];
  }
}

const instruments = load();
const fileOf = (instrument) => `instrumento-${instrument.slug}.html`;

module.exports = instruments;
module.exports.fileOf = fileOf;
module.exports.youtubeId = youtubeId;
