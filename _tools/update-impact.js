'use strict';
/** Actualiza _tools/data/impacto.json con los datos públicos del bosque de Tree Nation. */
const fs = require('fs');
const path = require('path');

const API = 'https://api.tree-nation.com/profiles/vael-de-gines';
const OUT = path.join(__dirname, 'data', 'impacto.json');

(async () => {
  const response = await fetch(API, {
    headers: {
      'X-API-VERSION': '1',
      'Accept': 'application/json',
      'User-Agent': 'VaeldeGines/1.0 (+https://github.com/hezuradar/VaeldeGines)'
    }
  });
  if (!response.ok) throw new Error('Tree Nation respondió HTTP ' + response.status);

  const data = await response.json();
  const arboles = Number(data.trees_all);
  const co2 = Math.round(Number(data.co2_compensated_tons) * 100) / 100;
  if (!Number.isFinite(arboles) || arboles < 1 || !Number.isFinite(co2) || co2 < 0) {
    throw new Error('Datos de impacto no válidos');
  }

  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (prev.arboles === arboles && prev.co2 === co2) {
    console.log('Sin cambios: ' + arboles + ' árboles, ' + co2 + ' t CO2');
    return;
  }

  const next = { arboles, co2, actualizado: new Date().toISOString() };
  fs.writeFileSync(OUT, JSON.stringify(next, null, 2) + '\n');
  console.log('Actualizado: ' + arboles + ' árboles, ' + co2 + ' t CO2');
})().catch((error) => {
  console.error('No se pudo actualizar el impacto:', error.message);
  process.exit(1);
});
