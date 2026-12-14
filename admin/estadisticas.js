/* Estadísticas de tráfico del panel.
   Lee los contadores agregados de Firestore (`analyticsVisitas`) que escribe
   `assets/js/analytics.js` en cada visita. No hay cookies ni datos personales:
   cada documento guarda solo «fecha + página = número de visitas». */
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = (id) => document.getElementById(id);
const DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
});

const state = {
  rows: [],
  days: 30,
  filter: 'all',
  search: '',
  pages: new Map(),
  pagesLoaded: false,
  loaded: false,
  loading: false,
  error: ''
};

let database = null;
let bound = false;

/* ---------- Fechas y utilidades ---------- */

/** Clave AAAA-MM-DD en horario de Madrid, igual que el medidor público. */
export function dayKey(offset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return DAY_FMT.format(d);
}

const fmt = (n) => Number(n || 0).toLocaleString('es-ES');
const esc = (text) => String(text == null ? '' : text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function shortDate(iso) {
  const parts = String(iso || '').split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : '';
}

function longDate(iso) {
  const parts = String(iso || '').split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : '—';
}

function pageKey(url) {
  return String(url || '').replace(/^\.?\//, '').replace(/\.html?$/i, '') || 'index';
}

function readable(key) {
  if (key === 'index') return 'Inicio';
  if (key === '404') return 'Página no encontrada (404)';
  return key
    .replace(/^producto-/, '').replace(/^instrumento-/, '').replace(/^blog-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function kindOf(key) {
  const info = state.pages.get(key);
  const group = info ? info.grupo : '';
  if (group === 'Guitarras y productos' || group === 'Instrumentos de folclore') return 'ficha';
  if (group === 'Blog') return 'blog';
  if (!info) {
    if (/^(producto|instrumento)-/.test(key)) return 'ficha';
    if (/^blog-/.test(key)) return 'blog';
  }
  return 'pagina';
}

const KIND_LABEL = { pagina: 'Página', ficha: 'Ficha', blog: 'Blog' };

function meta(key) {
  const info = state.pages.get(key);
  return {
    key,
    titulo: info ? info.titulo : readable(key),
    path: info ? info.url : (key === 'index' ? 'index.html' : `${key}.html`),
    grupo: info ? info.grupo : '',
    tipo: kindOf(key)
  };
}

async function loadPages() {
  if (state.pagesLoaded) return;
  try {
    const response = await fetch('paginas.json', { cache: 'no-store' });
    if (response.ok) {
      const list = await response.json();
      list.forEach((item) => {
        if (!item || !/\.html$/i.test(item.url || '')) return;
        state.pages.set(pageKey(item.url), item);
      });
      state.pagesLoaded = true;
    }
  } catch (error) {
    /* si no se puede leer la lista, se usan los nombres de las rutas */
  }
  if (!state.pages.has('404')) {
    state.pages.set('404', { grupo: 'Páginas de la web', titulo: 'Página no encontrada (404)', url: '404.html' });
  }
}

/* ---------- Agregación ---------- */

function aggregate(days) {
  const end = dayKey(0);
  const yesterdayKey = dayKey(-1);
  const start = dayKey(-(days - 1));
  const byDate = new Map();
  const byPage = new Map();
  let total = 0;
  let today = 0;
  let yesterday = 0;
  let period = 0;

  state.rows.forEach((row) => {
    total += row.visitas;
    byDate.set(row.fecha, (byDate.get(row.fecha) || 0) + row.visitas);
    if (row.fecha === end) today += row.visitas;
    if (row.fecha === yesterdayKey) yesterday += row.visitas;
    if (row.fecha >= start && row.fecha <= end) {
      period += row.visitas;
      const current = byPage.get(row.key) || { key: row.key, visitas: 0, ultima: '' };
      current.visitas += row.visitas;
      if (row.fecha > current.ultima) current.ultima = row.fecha;
      byPage.set(row.key, current);
    }
  });

  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const fecha = dayKey(-i);
    series.push({ fecha, visitas: byDate.get(fecha) || 0 });
  }

  const pages = [...byPage.values()]
    .map((page) => ({ ...page, ...meta(page.key) }))
    .sort((a, b) => b.visitas - a.visitas || a.titulo.localeCompare(b.titulo, 'es'));

  const fichas = pages.filter((page) => page.tipo === 'ficha');
  const best = series.reduce((max, day) => (day.visitas > max.visitas ? day : max), series[0] || { fecha: '', visitas: 0 });

  return {
    start, end, series, pages, total, today, yesterday, period,
    distinct: pages.length,
    fichas: fichas.length,
    fichasVisitas: fichas.reduce((sum, page) => sum + page.visitas, 0),
    best,
    average: days ? period / days : 0
  };
}

/* ---------- Gráfica SVG ---------- */

function niceCeil(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const factor = value / power;
  const nice = factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10;
  return nice * power;
}

function chartSvg(series) {
  const width = 760;
  const height = 250;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = niceCeil(Math.max(1, ...series.map((day) => day.visitas)));
  const stepX = series.length > 1 ? innerW / (series.length - 1) : 0;
  const x = (index) => padL + (series.length > 1 ? index * stepX : innerW / 2);
  const y = (value) => padT + innerH - (value / max) * innerH;

  const points = series.map((day, index) => `${x(index).toFixed(1)},${y(day.visitas).toFixed(1)}`).join(' ');
  const area = `${padL},${(padT + innerH).toFixed(1)} ${points} ${(padL + innerW).toFixed(1)},${(padT + innerH).toFixed(1)}`;

  const grid = [0, 1, 2, 3, 4].map((step) => {
    const value = (max / 4) * step;
    const cy = y(value);
    return `<line x1="${padL}" y1="${cy.toFixed(1)}" x2="${padL + innerW}" y2="${cy.toFixed(1)}" class="st-chart__grid"/>`
      + `<text x="${padL - 8}" y="${(cy + 4).toFixed(1)}" class="st-chart__ylabel">${fmt(Math.round(value))}</text>`;
  }).join('');

  const tickCount = Math.min(6, series.length);
  const indexes = [...new Set(Array.from({ length: tickCount }, (_, k) => Math.round((k * (series.length - 1)) / Math.max(1, tickCount - 1))))];
  const labels = indexes.map((index) => {
    const day = series[index];
    if (!day) return '';
    return `<text x="${x(index).toFixed(1)}" y="${height - 10}" class="st-chart__xlabel">${shortDate(day.fecha)}</text>`;
  }).join('');

  const columnWidth = Math.max(3, innerW / Math.max(1, series.length));
  const columns = series.map((day, index) => `<rect class="st-chart__col" x="${(x(index) - columnWidth / 2).toFixed(1)}" y="${padT}" width="${columnWidth.toFixed(1)}" height="${innerH}"><title>${shortDate(day.fecha)}: ${fmt(day.visitas)} visitas</title></rect>`).join('');

  const dots = series.length <= 31
    ? series.map((day, index) => `<circle cx="${x(index).toFixed(1)}" cy="${y(day.visitas).toFixed(1)}" r="3" class="st-chart__dot"><title>${shortDate(day.fecha)}: ${fmt(day.visitas)} visitas</title></circle>`).join('')
    : '';

  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Visitas diarias del periodo seleccionado">
    <defs>
      <linearGradient id="stArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b08a4a" stop-opacity=".30"/>
        <stop offset="1" stop-color="#b08a4a" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${grid}
    <path d="M${area} Z" fill="url(#stArea)"/>
    <polyline points="${points}" class="st-chart__line"/>
    ${dots}
    ${columns}
    ${labels}
  </svg>`;
}

/* ---------- Render ---------- */

function kpi(label, value, hint = '') {
  return `<div><dt>${label}</dt><dd>${value}</dd>${hint ? `<small>${hint}</small>` : ''}</div>`;
}

function rankList(items, emptyText) {
  if (!items.length) return `<p class="st-rank-empty">${emptyText}</p>`;
  const max = items[0].visitas || 1;
  return `<ol class="st-rank">${items.map((item, index) => `
    <li>
      <div class="st-rank__head">
        <span class="st-rank__num">${String(index + 1).padStart(2, '0')}</span>
        <a href="../${esc(item.path)}" target="_blank" rel="noopener">${esc(item.titulo)}</a>
        <strong>${fmt(item.visitas)}</strong>
      </div>
      <div class="st-rank__bar"><span style="width:${Math.max(2, Math.round((item.visitas / max) * 100))}%"></span></div>
      <p class="st-rank__path">/${esc(item.path)}</p>
    </li>`).join('')}</ol>`;
}

function renderTable(data) {
  const search = state.search.trim().toLowerCase();
  const rows = data.pages
    .filter((page) => state.filter === 'all' || page.tipo === state.filter)
    .filter((page) => !search || page.titulo.toLowerCase().includes(search) || page.path.toLowerCase().includes(search));
  const shown = rows.slice(0, 200);

  if ($('stTableCount')) {
    $('stTableCount').textContent = `${rows.length} ${rows.length === 1 ? 'página' : 'páginas'}`;
  }

  if ($('stTableWrap')) {
    $('stTableWrap').innerHTML = shown.length ? `
      <table class="st-table">
        <thead>
          <tr>
            <th scope="col">Página</th>
            <th scope="col">Tipo</th>
            <th scope="col" class="st-num">Visitas</th>
            <th scope="col" class="st-num">% del periodo</th>
            <th scope="col">Último día</th>
          </tr>
        </thead>
        <tbody>
          ${shown.map((page) => {
            const percent = data.period ? (page.visitas / data.period) * 100 : 0;
            return `<tr>
              <td>
                <a href="../${esc(page.path)}" target="_blank" rel="noopener">${esc(page.titulo)}</a>
                <small>/${esc(page.path)}</small>
              </td>
              <td><span class="st-pill st-pill--${page.tipo}">${KIND_LABEL[page.tipo]}</span></td>
              <td class="st-num"><strong>${fmt(page.visitas)}</strong></td>
              <td class="st-num">
                <span class="st-percent">${percent.toFixed(percent >= 10 ? 0 : 1)}%</span>
                <span class="st-percent__bar"><span style="width:${Math.max(1, percent).toFixed(1)}%"></span></span>
              </td>
              <td>${longDate(page.ultima)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      ${rows.length > shown.length ? `<p class="st-table-note">Se muestran las 200 páginas con más visitas de ${rows.length}.</p>` : ''}` : '';
  }

  if ($('stEmpty')) {
    $('stEmpty').hidden = shown.length > 0;
    if (!shown.length) {
      $('stEmpty').textContent = state.loaded && !state.rows.length
        ? 'Todavía no hay visitas registradas. La medición empieza en cuanto se publique esta versión y alguien entre en la web.'
        : 'No hay páginas que coincidan con el filtro o la búsqueda.';
    }
  }
}

function render() {
  const data = aggregate(state.days);

  if ($('stKpis')) {
    $('stKpis').innerHTML = [
      kpi('Hoy', fmt(data.today)),
      kpi('Ayer', fmt(data.yesterday)),
      kpi(`Últimos ${state.days} días`, fmt(data.period)),
      kpi('Total histórico', fmt(data.total)),
      kpi('Media diaria', data.average ? data.average.toFixed(1).replace('.', ',') : '0', `en ${state.days} días`),
      kpi('Fichas vistas', fmt(data.fichasVisitas), `${fmt(data.fichas)} ${data.fichas === 1 ? 'ficha distinta' : 'fichas distintas'}`)
    ].join('');
  }

  if ($('stChart')) {
    $('stChart').innerHTML = chartSvg(data.series);
    $('stChart').setAttribute('aria-label', `Visitas de los últimos ${state.days} días: ${fmt(data.period)} en total`);
  }
  if ($('stChartTotal')) {
    $('stChartTotal').textContent = `${fmt(data.period)} visitas · ${fmt(data.distinct)} páginas distintas`;
  }
  if ($('stChartBest')) {
    $('stChartBest').textContent = data.best && data.best.visitas
      ? `Mejor día: ${longDate(data.best.fecha)} con ${fmt(data.best.visitas)} visitas`
      : 'Sin visitas en el periodo';
  }

  const topPages = data.pages.filter((page) => page.tipo === 'pagina').slice(0, 6);
  const topFichas = data.pages.filter((page) => page.tipo === 'ficha').slice(0, 6);
  if ($('stTopPages')) $('stTopPages').innerHTML = rankList(topPages, 'Todavía no hay visitas a páginas en este periodo.');
  if ($('stTopFichas')) $('stTopFichas').innerHTML = rankList(topFichas, 'Todavía no hay visitas a fichas en este periodo.');

  renderTable(data);

  document.querySelectorAll('[data-st-filter]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.stFilter === state.filter);
  });
  document.querySelectorAll('[data-st-days]').forEach((button) => {
    button.classList.toggle('is-active', Number(button.dataset.stDays) === state.days);
  });
}

/* ---------- Carga ---------- */

function setStatus(message, type = 'info') {
  const node = $('stStatus');
  if (!node) return;
  node.textContent = message;
  node.dataset.type = type;
}

function friendlyError(error) {
  const code = String((error && error.code) || '');
  if (code.includes('permission-denied')) {
    return 'Firestore no permite leer las estadísticas. Publica las reglas nuevas de firestore.rules en la consola de Firebase y vuelve a intentarlo.';
  }
  if (code.includes('unavailable') || code.includes('network')) {
    return 'Sin conexión con Firestore. Revisa la red e inténtalo de nuevo.';
  }
  return (error && error.message) || 'No se han podido cargar las estadísticas.';
}

export async function refreshEstadisticas() {
  if (!database || state.loading) return;
  state.loading = true;
  state.error = '';
  setStatus('Cargando estadísticas…');

  try {
    await loadPages();
    const snapshot = await getDocs(collection(database, 'analyticsVisitas'));
    const rows = [];
    snapshot.forEach((doc) => {
      const id = doc.id;
      const cut = id.indexOf('__');
      if (cut !== 10) return;
      const fecha = id.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
      const key = id.slice(cut + 2);
      const visitas = Number(doc.data().visitas);
      if (!key || !Number.isFinite(visitas) || visitas <= 0) return;
      rows.push({ fecha, key, visitas });
    });
    state.rows = rows;
    state.loaded = true;
    setStatus(rows.length
      ? `Datos actualizados. ${fmt(rows.reduce((sum, row) => sum + row.visitas, 0))} visitas registradas en total.`
      : 'Todavía no hay visitas registradas. La medición empieza en cuanto se publique esta versión y alguien entre en la web.', 'ok');
  } catch (error) {
    state.loaded = true;
    state.error = friendlyError(error);
    setStatus(state.error, 'error');
  } finally {
    state.loading = false;
    render();
  }
}

export function initEstadisticas(db) {
  database = db;
  if (bound) return;
  bound = true;

  document.querySelectorAll('[data-st-days]').forEach((button) => {
    button.addEventListener('click', () => {
      state.days = Number(button.dataset.stDays) || 30;
      render();
    });
  });

  document.querySelectorAll('[data-st-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.stFilter || 'all';
      render();
    });
  });

  if ($('stSearch')) {
    $('stSearch').addEventListener('input', () => {
      state.search = $('stSearch').value;
      render();
    });
  }

  if ($('stRefresh')) {
    $('stRefresh').addEventListener('click', () => {
      refreshEstadisticas().catch((error) => setStatus(friendlyError(error), 'error'));
    });
  }

  render();
}
