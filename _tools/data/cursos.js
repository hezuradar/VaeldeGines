'use strict';
/* Cursos que usa el build. La fuente es cursos.json (editado por el panel /admin, sección «Cursos»).
   Aquí solo está la parte pública de cada curso (ficha, precio, enlace de compra).
   Los vídeos NO están en el repositorio: viven en Firestore (cursosContenido/{id}) y solo los
   leen los alumnos con acceso activo (ver firestore.rules).
   Todos los textos se escapan aquí porque las plantillas los insertan en HTML. */

const fs = require('fs');
const path = require('path');

const SOURCE = path.join(__dirname, 'cursos.json');
const IMAGE_PATH = /^assets\/img\/[\w\-/]+\.(?:jpe?g|png|webp)$/i;
const DEFAULT_IMAGE = 'assets/img/craft-plane.jpg';
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX = { titulo: 90, subtitulo: 140, descripcion: 2000, nivel: 40, duracion: 40, precioTexto: 40, incluye: 120 };

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const clip = (value, max) => String(value ?? '').trim().slice(0, max);

/** Solo enlaces https para el botón de compra (Stripe, PayPal, etc.). */
const safeLink = (value) => (/^https:\/\/[^\s"<>]+$/i.test(String(value || '').trim()) ? String(value).trim() : '');

const paragraphs = (value) => clip(value, MAX.descripcion)
  .split(/\r?\n\s*\r?\n/)
  .map((p) => p.replace(/\s*\r?\n\s*/g, ' ').trim())
  .filter(Boolean)
  .map(escapeHtml);

/** Precio en euros con formato español: 120 → «120 €», 89.5 → «89,50 €». */
function formatPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  const fixed = Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',');
  return `${fixed.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} €`;
}

function normalize(raw, index) {
  const id = String(raw.id || '');
  if (!ID.test(id) || !raw.titulo) return null;
  const precioTexto = clip(raw.precioTexto, MAX.precioTexto) || formatPrice(raw.precio);
  return {
    id,
    titulo: escapeHtml(clip(raw.titulo, MAX.titulo)),
    // Texto plano (sin escapar) para los datos que lee aula.js con textContent.
    tituloPlano: clip(raw.titulo, MAX.titulo),
    subtitulo: escapeHtml(clip(raw.subtitulo, MAX.subtitulo)),
    subtituloPlano: clip(raw.subtitulo, MAX.subtitulo),
    descripcion: paragraphs(raw.descripcion),
    nivel: escapeHtml(clip(raw.nivel, MAX.nivel)),
    duracion: escapeHtml(clip(raw.duracion, MAX.duracion)),
    lecciones: Math.max(0, Math.min(999, parseInt(raw.lecciones, 10) || 0)),
    precio: Number(raw.precio) > 0 ? Number(raw.precio) : null,
    precioTexto: escapeHtml(precioTexto || 'Precio a consultar'),
    enlacePago: safeLink(raw.enlacePago),
    incluye: (Array.isArray(raw.incluye) ? raw.incluye : [])
      .map((t) => escapeHtml(clip(t, MAX.incluye))).filter(Boolean).slice(0, 12),
    imagen: IMAGE_PATH.test(String(raw.imagen || '')) ? raw.imagen : DEFAULT_IMAGE,
    orden: Number.isFinite(Number(raw.orden)) ? Number(raw.orden) : index,
    publicado: raw.publicado !== false
  };
}

function load() {
  if (!fs.existsSync(SOURCE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalize).filter(Boolean).sort((a, b) => a.orden - b.orden);
  } catch (error) {
    console.warn('Aviso: cursos.json no es válido; no se publican cursos.');
    return [];
  }
}

const all = load();

/** Cursos visibles en cursos.html. El aula recibe todos (también los ocultos que un alumno ya tenga). */
module.exports = all.filter((c) => c.publicado);
module.exports.all = all;
module.exports.formatPrice = formatPrice;
