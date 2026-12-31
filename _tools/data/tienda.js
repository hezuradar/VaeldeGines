'use strict';
/* Ajustes de la tienda (tienda.json, lo edita el panel /admin en «Catálogo»).
   ordenDisponibilidad: qué disponibilidad sale primero; sin él, manda solo el orden de cada pieza. */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'tienda.json');
const DISPONIBILIDADES = ['inmediata', 'encargo', 'vendido'];

/** Copia ordenada: primero por disponibilidad y, dentro de cada grupo, por el orden que ya traía la lista. */
function ordenar(products, orden) {
  if (!Array.isArray(orden)) return products;
  const validos = [...new Set(orden.filter((d) => DISPONIBILIDADES.includes(d)))];
  const completo = [...validos, ...DISPONIBILIDADES.filter((d) => !validos.includes(d))];
  return [...products].sort((a, b) => completo.indexOf(a.disponibilidad) - completo.indexOf(b.disponibilidad));
}

const ajustes = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};

module.exports = { ordenar, ordenarTienda: (products) => ordenar(products, ajustes.ordenDisponibilidad) };
