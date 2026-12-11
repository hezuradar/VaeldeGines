'use strict';
/* Portada · «Compromiso con el medio ambiente»: foto en arco y dos cifras animadas
   (árboles: una rama que crece; CO₂: una ráfaga de viento) con sus pictogramas.
   El HTML sale ya en su estado final: sin JavaScript o con «reducir movimiento»
   se ve completo. assets/js/main.js lo «arma» y anima al entrar en pantalla.     */

const MAX_ICONS = 30;
const UNIT_STEPS = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

/** Unidad «redonda» por icono para que el pictograma no pase de MAX_ICONS iconos. */
const unitFor = (value) => UNIT_STEPS.find((s) => value / s <= MAX_ICONS) || UNIT_STEPS[UNIT_STEPS.length - 1];

const fmt = (n, decimals) => Number(n).toFixed(decimals).replace('.', ',');

/** Iconos llenos y, si hace falta, uno parcial con la fracción que falta. */
function pictogram(value, symbol) {
  const unit = unitFor(value);
  const exact = value / unit;
  const full = Math.floor(exact + 1e-9);
  const rest = Math.round((exact - full) * 100) / 100;
  const icon = (i, fill) => `<span class="eco-icon" style="--i:${i};--fill:${fill}"><svg viewBox="0 0 24 24"><use href="#${symbol}"></use></svg><svg class="eco-icon__on" viewBox="0 0 24 24"><use href="#${symbol}"></use></svg></span>`;
  const icons = Array.from({ length: full }, (_, i) => icon(i, 1));
  if (rest > 0) icons.push(icon(full, rest));
  return { unit, html: icons.join('') };
}

// Rama que crece: tallo, ramas laterales y hojas (data-at = momento de la animación en que brota).
const LEAVES = [
  [22, 92, 196, 0.5], [34, 94, 160, 0.44], [46, 97, 215, 0.4],
  [101, 61, -16, 0.66], [88, 63, 24, 0.6], [76, 68, -40, 0.55],
  [33, 31, 200, 0.78], [45, 35, 230, 0.72],
  [61, 8, -90, 0.84], [62, 22, -30, 0.76], [60, 22, 210, 0.8]
];
const BRANCH = `
      <svg class="eco-branch" viewBox="0 0 120 150" aria-hidden="true">
        <path class="eco-branch__stem" pathLength="1" data-from="0" data-to=".55" d="M62 148 C60 120 57 96 61 70 C64 48 59 30 61 8"/>
        <path class="eco-branch__twig" pathLength="1" data-from=".22" data-to=".55" d="M60 104 C48 96 37 93 22 92"/>
        <path class="eco-branch__twig" pathLength="1" data-from=".36" data-to=".7" d="M61 76 C73 66 86 62 101 61"/>
        <path class="eco-branch__twig" pathLength="1" data-from=".5" data-to=".8" d="M61 44 C52 37 44 33 33 31"/>
        ${LEAVES.map(([x, y, r, at]) => `<g transform="translate(${x} ${y}) rotate(${r})"><g class="eco-sway"><path class="eco-leaf" data-at="${at}" d="M0 0 C5 -6 13 -7 19 0 C13 7 5 6 0 0Z"/></g></g>`).join('\n        ')}
      </svg>`;

// Ráfaga de viento: trazos curvos que cruzan la tarjeta y hojitas arrastradas.
const WIND = `
      <svg class="eco-wind" viewBox="0 0 260 110" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="1" style="--d:0" d="M-10 34 C40 24 78 44 128 32 S196 16 226 28 c10 4 12 16 2 18 s-12 -8 -4 -12"/>
        <path pathLength="1" style="--d:.12" d="M-10 58 C52 50 96 66 150 56 S220 44 270 54"/>
        <path pathLength="1" style="--d:.24" d="M-10 80 C44 74 88 90 138 80 S192 66 212 76 c8 4 8 14 0 15 s-10 -6 -3 -10"/>
        <path pathLength="1" style="--d:.34" d="M20 98 C70 92 120 104 180 96 S240 88 270 94"/>
        <g class="eco-wind__leaves">
          <path style="--d:.1;--y:30px" d="M0 0 C3 -4 8 -4 11 0 C8 4 3 4 0 0Z"/>
          <path style="--d:.3;--y:62px" d="M0 0 C3 -4 8 -4 11 0 C8 4 3 4 0 0Z"/>
          <path style="--d:.45;--y:84px" d="M0 0 C3 -4 8 -4 11 0 C8 4 3 4 0 0Z"/>
        </g>
      </svg>`;

// Iconos de los pictogramas (se definen una vez y se reutilizan con <use>).
const SYMBOLS = `
  <svg class="eco-symbols" width="0" height="0" aria-hidden="true" focusable="false">
    <symbol id="eco-tree" viewBox="0 0 24 24"><path d="M12 2c3.6 0 6.4 2.9 6.4 6.3 0 1-.2 1.9-.6 2.7 1.3.9 2.2 2.4 2.2 4.1 0 2.8-2.3 5-5.1 5H13v2.4h-2V20H9.1C6.3 20 4 17.8 4 15c0-1.7.9-3.2 2.2-4.1-.4-.8-.6-1.7-.6-2.7C5.6 4.9 8.4 2 12 2z"/></symbol>
    <symbol id="eco-cloud" viewBox="0 0 24 24"><path d="M7.4 19.5C4.4 19.5 2 17.2 2 14.3c0-2.6 1.9-4.7 4.4-5.1C7.3 6.2 9.9 4 13 4c3.6 0 6.5 2.8 6.7 6.3 1.4.7 2.3 2.2 2.3 3.8 0 2.9-2.4 5.4-5.3 5.4z"/></symbol>
  </svg>`;

/**
 * Bloque visual de la sección: foto en arco y las dos tarjetas de datos.
 * @param {{arboles: number, co2: number}} impacto datos de _tools/data/impacto.json
 * @returns {string} HTML
 */
module.exports = function compromisoVisual(impacto) {
  const arboles = Math.max(0, Math.round(Number(impacto.arboles) || 0));
  const co2 = Math.max(0, Number(impacto.co2) || 0);
  const trees = pictogram(arboles, 'eco-tree');
  const clouds = pictogram(co2, 'eco-cloud');
  const unitText = (unit, singular, plural) => `${fmt(unit, Number.isInteger(unit) ? 0 : 1)} ${unit === 1 ? singular : plural}`;

  return `
    <div class="compromiso__visual eco reveal" data-delay="1" data-eco>${SYMBOLS}
      <figure class="eco-photo">
        <div class="eco-photo__frame">
          <img src="assets/img/compromiso.webp" alt="Manos sosteniendo tierra con una planta joven" loading="lazy">
        </div>
        <figcaption class="eco-photo__tag">Bosque Vael de Ginés</figcaption>
      </figure>

      <div class="eco-stats">
        <article class="eco-stat eco-stat--trees">
          ${BRANCH}
          <p class="eco-stat__value"><strong data-eco-count data-value="${arboles}" data-decimals="0">${arboles}</strong><span>árboles plantados</span></p>
          <div class="eco-chart" role="img" aria-label="${arboles} árboles plantados; cada icono equivale a ${unitText(trees.unit, 'árbol', 'árboles')}">${trees.html}</div>
          <p class="eco-chart__legend">Cada <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#eco-tree"></use></svg> = ${unitText(trees.unit, 'árbol', 'árboles')}</p>
        </article>

        <article class="eco-stat eco-stat--co2">
          ${WIND}
          <p class="eco-stat__value"><strong data-eco-count data-value="${co2}" data-decimals="2">${fmt(co2, 2)}</strong><span>t de CO₂ capturadas</span></p>
          <div class="eco-chart" role="img" aria-label="${fmt(co2, 2)} toneladas de CO₂ capturadas; cada icono equivale a ${unitText(clouds.unit, 'tonelada', 'toneladas')}">${clouds.html}</div>
          <p class="eco-chart__legend">Cada <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#eco-cloud"></use></svg> = ${unitText(clouds.unit, 'tonelada', 'toneladas')}</p>
        </article>
      </div>
    </div>`;
};
