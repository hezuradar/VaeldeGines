'use strict';
/* Mecenas y patrocinadores del podcast «La cabaña del luthier».
   La fuente es patrocinadores.json (editado desde el panel /admin, sección «Patrocinadores»).
   Los textos se escapan aquí porque la plantilla los inserta en HTML. */

const fs = require('fs');
const path = require('path');

const SOURCE = path.join(__dirname, 'patrocinadores.json');
const IMAGE_PATH = /^assets\/img\/[\w\-/]+\.(?:jpe?g|png|webp)$/i;
const TIPOS = { mecenas: 'Mecenas', patrocinador: 'Patrocinador' };
const MAX_NOMBRE = 60;

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Solo enlaces http(s); cualquier otra cosa (javascript:, data:…) se descarta. */
function safeUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

/** Iniciales para el círculo que sustituye al icono cuando no hay foto. */
function initials(name) {
  const words = name.split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
}

function readSource() {
  if (!fs.existsSync(SOURCE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('Aviso: patrocinadores.json no es válido; no se muestran patrocinadores.');
    return [];
  }
}

function normalize(raw) {
  const nombre = String(raw.nombre || '').trim().slice(0, MAX_NOMBRE);
  const icono = String(raw.icono || '');
  return {
    id: escapeHtml(raw.id || nombre),
    nombre: escapeHtml(nombre),
    iniciales: escapeHtml(initials(nombre)),
    icono: IMAGE_PATH.test(icono) ? icono : '',
    tipo: TIPOS[raw.tipo] || TIPOS.patrocinador,
    enlace: escapeHtml(safeUrl(raw.enlace))
  };
}

module.exports = readSource()
  .filter((p) => p && String(p.nombre || '').trim() && p.activo !== false)
  .map(normalize);
