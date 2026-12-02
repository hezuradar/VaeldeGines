/* Blog · módulos del artículo (modelo y conversión a HTML).
   Un artículo es una lista de módulos [{ id, tipo, ...campos }]. Al guardar, blocksToHtml() genera
   el HTML del cuerpo (content), que es lo que publica la web; los módulos se guardan también
   (bloques) para poder seguir editándolos. Los artículos antiguos, que solo tienen HTML, se
   convierten en módulos con htmlToBlocks(). Aquí no hay nada de la interfaz: ver blog-builder.js. */

/** Catálogo de módulos: orden de la paleta, icono, nombre, descripción y valores iniciales. */
export const TYPES = {
  titulo: { icon: 'H', name: 'Título', desc: 'Encabezado de sección (aparece en el índice)', init: () => ({ texto: '', nivel: 2 }) },
  texto: { icon: '¶', name: 'Texto', desc: 'Párrafos con negrita, cursiva, listas y enlaces', init: () => ({ html: '' }) },
  imagen: { icon: '▣', name: 'Imagen', desc: 'Una foto con pie y tamaño a elegir', init: () => ({ src: '', alt: '', pie: '', ancho: 'completa' }) },
  galeria: { icon: '▦', name: 'Galería', desc: 'Varias fotos en cuadrícula', init: () => ({ imagenes: [], pie: '' }) },
  cita: { icon: '❝', name: 'Cita', desc: 'Una frase destacada y su autor', init: () => ({ texto: '', autor: '' }) },
  boton: { icon: '➜', name: 'Botón', desc: 'Botón que lleva a una página', init: () => ({ texto: '', url: '', estilo: 'relleno' }) },
  enlaces: { icon: '🔗', name: 'Enlaces', desc: 'Lista de enlaces: lecturas, productos…', init: () => ({ titulo: 'Te puede interesar', items: [{ texto: '', url: '' }] }) },
  video: { icon: '▶', name: 'Vídeo', desc: 'Vídeo de YouTube', init: () => ({ url: '', titulo: '' }) },
  destacado: { icon: '✦', name: 'Destacado', desc: 'Recuadro para un consejo o una nota', init: () => ({ titulo: 'Consejo del taller', texto: '' }) },
  separador: { icon: '—', name: 'Separador', desc: 'Línea para separar partes', init: () => ({}) },
  html: { icon: '</>', name: 'HTML', desc: 'Código libre (avanzado)', init: () => ({ codigo: '' }) }
};

export const IMAGE_SIZES = [
  ['completa', 'Ancho completo'], ['media', 'Mediana'], ['izquierda', 'A la izquierda'], ['derecha', 'A la derecha']
];

let seq = 0;
const newId = () => `b${Date.now().toString(36)}${(seq += 1).toString(36)}`;

/** Crea un módulo nuevo del tipo indicado. */
export function createBlock(tipo, data = {}) {
  return { id: newId(), tipo, ...TYPES[tipo].init(), ...data };
}

/** Copia de un módulo con id nuevo (para «Duplicar»). */
export function cloneBlock(block) {
  return { ...JSON.parse(JSON.stringify(block)), id: newId() };
}

/* ---------- Utilidades ---------- */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SAFE_URL = /^(https?:|mailto:|tel:|#|[\w./-])/i;
export const safeUrl = (url) => {
  const v = String(url || '').trim();
  return v && SAFE_URL.test(v) && !/^(javascript|vbscript|data):/i.test(v) ? v : '';
};

/** Id del vídeo de YouTube a partir de cualquier forma de enlace (watch, youtu.be, embed, shorts). */
export function youtubeId(url) {
  const m = String(url || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : '';
}

/* ---------- Saneado del texto enriquecido ---------- */

const TEXT_TAGS = { P: 'p', BR: 'br', STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', A: 'a', UL: 'ul', OL: 'ol', LI: 'li' };
const BLOCK_TAGS = new Set(['p', 'ul', 'ol']);

function cleanNode(node, doc) {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.data);
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const tag = TEXT_TAGS[node.tagName] || (node.tagName === 'DIV' ? 'p' : null);
  const kids = [...node.childNodes].map((c) => cleanNode(c, doc)).filter(Boolean);
  if (!tag) { // etiqueta no permitida: se queda solo su contenido
    const frag = doc.createDocumentFragment();
    kids.forEach((k) => frag.append(k));
    return frag;
  }
  const out = doc.createElement(tag);
  if (tag === 'a') {
    const href = safeUrl(node.getAttribute('href'));
    if (!href) { const frag = doc.createDocumentFragment(); kids.forEach((k) => frag.append(k)); return frag; }
    out.setAttribute('href', href);
    if (/^https?:/i.test(href)) { out.setAttribute('target', '_blank'); out.setAttribute('rel', 'noopener'); }
  }
  kids.forEach((k) => out.append(k));
  return out;
}

/**
 * Deja el HTML del módulo de texto solo con párrafos, listas, negrita, cursiva y enlaces seguros.
 * El texto suelto se mete en párrafos.
 * @param {string} html
 * @returns {string}
 */
export function sanitizeText(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const out = doc.createElement('div');
  let para = null;
  [...doc.body.childNodes].map((n) => cleanNode(n, doc)).filter(Boolean).forEach((n) => {
    const nodes = n.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? [...n.childNodes] : [n];
    nodes.forEach((x) => {
      if (x.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(x.tagName.toLowerCase())) { para = null; out.append(x); return; }
      if (!para) { para = doc.createElement('p'); out.append(para); }
      para.append(x);
    });
  });
  // Fuera párrafos vacíos y <br> sobrantes al final de cada párrafo.
  out.querySelectorAll('p').forEach((p) => {
    while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
    if (!p.textContent.trim() && !p.querySelector('br')) p.remove();
  });
  return out.innerHTML.replace(/<\/(p|ul|ol)>(?!\n)/g, '</$1>\n').trim();
}

/* ---------- Módulos → HTML ---------- */

const figure = (img, src, extra = '') => {
  const url = src(img.src);
  return url ? `<img src="${esc(url)}" alt="${esc(img.alt)}" loading="lazy"${extra}>` : '';
};

/**
 * HTML de un módulo.
 * @param {object} b módulo
 * @param {{src:(ref:string)=>string, headingId:()=>string}} o
 */
function blockHtml(b, o) {
  switch (b.tipo) {
    case 'titulo': {
      if (!String(b.texto || '').trim()) return '';
      const level = [2, 3, 4].includes(Number(b.nivel)) ? Number(b.nivel) : 2;
      return level === 4 ? `<h4>${esc(b.texto.trim())}</h4>` : `<h${level} id="${o.headingId()}">${esc(b.texto.trim())}</h${level}>`;
    }
    case 'texto': return sanitizeText(b.html);
    case 'imagen': {
      const img = figure(b, o.src);
      if (!img) return '';
      const size = IMAGE_SIZES.some(([k]) => k === b.ancho) ? b.ancho : 'completa';
      return `<figure class="post-figure post-figure--${size}">${img}${b.pie ? `<figcaption>${esc(b.pie)}</figcaption>` : ''}</figure>`;
    }
    case 'galeria': {
      const imgs = (b.imagenes || []).map((i) => figure(i, o.src)).filter(Boolean);
      if (!imgs.length) return '';
      const cols = Math.min(imgs.length, 3);
      return `<figure class="post-gallery post-gallery--${cols}">${imgs.join('')}${b.pie ? `<figcaption>${esc(b.pie)}</figcaption>` : ''}</figure>`;
    }
    case 'cita':
      if (!String(b.texto || '').trim()) return '';
      return `<blockquote><p>${esc(b.texto.trim()).replace(/\n/g, '<br>')}</p>${b.autor ? `<cite>${esc(b.autor)}</cite>` : ''}</blockquote>`;
    case 'boton': {
      const url = safeUrl(b.url);
      if (!url || !String(b.texto || '').trim()) return '';
      const ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';
      return `<p class="post-cta"><a class="btn${b.estilo === 'contorno' ? ' btn--outline' : ''}" href="${esc(url)}"${ext}>${esc(b.texto.trim())}</a></p>`;
    }
    case 'enlaces': {
      const items = (b.items || []).filter((i) => safeUrl(i.url) && String(i.texto || '').trim());
      if (!items.length) return '';
      const li = items.map((i) => {
        const url = safeUrl(i.url);
        const ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';
        return `<li><a href="${esc(url)}"${ext}>${esc(i.texto.trim())}</a></li>`;
      }).join('');
      return `<aside class="post-links">${b.titulo ? `<p class="post-links__title">${esc(b.titulo)}</p>` : ''}<ul>${li}</ul></aside>`;
    }
    case 'video': {
      const id = youtubeId(b.url);
      if (!id) return '';
      const title = esc(b.titulo || 'Vídeo de YouTube');
      return `<figure class="post-video"><div class="post-video__frame"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${title}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>${b.titulo ? `<figcaption>${esc(b.titulo)}</figcaption>` : ''}</figure>`;
    }
    case 'destacado':
      if (!String(b.texto || '').trim()) return '';
      return `<aside class="post-note">${b.titulo ? `<p class="post-note__title">${esc(b.titulo)}</p>` : ''}<p>${esc(b.texto.trim()).replace(/\n/g, '<br>')}</p></aside>`;
    case 'separador': return '<hr>';
    case 'html': return String(b.codigo || '').trim();
    default: return '';
  }
}

/**
 * HTML del cuerpo del artículo.
 * @param {object[]} blocks
 * @param {{src?:(ref:string)=>string, wrap?:boolean}} [opts] src: ruta de cada imagen (la vista
 *   previa usa las fotos pendientes); wrap: envuelve cada módulo con data-bm (solo vista previa).
 * @returns {string}
 */
export function blocksToHtml(blocks, opts = {}) {
  let n = 0;
  const o = { src: opts.src || ((s) => s), headingId: () => `sec-${(n += 1)}` };
  return blocks.map((b) => {
    const html = blockHtml(b, o);
    if (!opts.wrap) return html;
    return `<div class="bm-mark" data-bm="${b.id}">${html || `<p class="bm-empty">${esc(TYPES[b.tipo].name)} vacío</p>`}</div>`;
  }).filter(Boolean).join('\n\n');
}

/** ¿Tiene el artículo algo que publicar? */
export function hasContent(blocks) {
  const html = blocksToHtml(blocks);
  return /<(img|iframe)/.test(html) || html.replace(/<[^>]+>/g, '').trim().length > 0;
}

/* ---------- HTML → módulos (artículos antiguos) ---------- */

const imgData = (img) => ({ src: img.getAttribute('src') || '', alt: img.getAttribute('alt') || '' });

/** Módulo reconocido por las clases que genera blocksToHtml (o null). */
function fromOwnMarkup(node, caption) {
  const cls = node.classList;
  if (cls.contains('post-cta')) {
    const a = node.querySelector('a');
    return a ? createBlock('boton', { texto: a.textContent.trim(), url: a.getAttribute('href') || '', estilo: a.classList.contains('btn--outline') ? 'contorno' : 'relleno' }) : null;
  }
  if (cls.contains('post-links')) {
    const title = node.querySelector('.post-links__title');
    return createBlock('enlaces', { titulo: title ? title.textContent.trim() : '', items: [...node.querySelectorAll('a')].map((a) => ({ texto: a.textContent.trim(), url: a.getAttribute('href') || '' })) });
  }
  if (cls.contains('post-note')) {
    const title = node.querySelector('.post-note__title');
    const body = [...node.querySelectorAll('p')].filter((p) => p !== title)
      .map((p) => p.innerHTML.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).join('\n');
    const txt = new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html').body.textContent;
    return createBlock('destacado', { titulo: title ? title.textContent.trim() : '', texto: txt.trim() });
  }
  const frame = node.tagName === 'IFRAME' ? node : (cls.contains('post-video') ? node.querySelector('iframe') : null);
  if (frame && youtubeId(frame.getAttribute('src'))) {
    return createBlock('video', { url: `https://www.youtube.com/watch?v=${youtubeId(frame.getAttribute('src'))}`, titulo: caption.trim() });
  }
  return null;
}

/**
 * Convierte el HTML de un artículo en módulos. Párrafos y listas seguidos forman un solo módulo
 * de texto; lo que no se reconoce queda como módulo HTML para no perder nada.
 * @param {string} html
 * @returns {object[]}
 */
export function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const blocks = [];
  const pushText = (part) => {
    const last = blocks[blocks.length - 1];
    if (last && last.tipo === 'texto') last.html = `${last.html}\n${part}`;
    else blocks.push(createBlock('texto', { html: part }));
  };
  [...doc.body.childNodes].forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) { if (node.data.trim()) pushText(`<p>${esc(node.data.trim())}</p>`); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName;
    const imgs = [...node.querySelectorAll('img')];
    const caption = (node.querySelector('figcaption') || {}).textContent || '';
    const own = fromOwnMarkup(node, caption);
    if (own) { blocks.push(own); return; }
    if (/^H[2-4]$/.test(tag)) { blocks.push(createBlock('titulo', { texto: node.textContent.trim(), nivel: Number(tag[1]) })); return; }
    if (tag === 'HR') { blocks.push(createBlock('separador')); return; }
    if ((tag === 'FIGURE' || tag === 'P') && imgs.length && !node.textContent.replace(caption, '').trim()) {
      if (imgs.length === 1) {
        const size = (IMAGE_SIZES.find(([k]) => node.classList.contains(`post-figure--${k}`)) || ['completa'])[0];
        blocks.push(createBlock('imagen', { ...imgData(imgs[0]), pie: caption.trim(), ancho: size }));
      } else {
        blocks.push(createBlock('galeria', { imagenes: imgs.map(imgData), pie: caption.trim() }));
      }
      return;
    }
    if (tag === 'IMG') { blocks.push(createBlock('imagen', imgData(node))); return; }
    if (tag === 'BLOCKQUOTE') {
      // Una cita con enlaces o formato no cabe en el módulo de cita (texto plano): se conserva tal cual.
      if (node.querySelector('a, img, ul, ol, h2, h3, h4')) { blocks.push(createBlock('html', { codigo: node.outerHTML })); return; }
      const cite = node.querySelector('cite');
      const autor = cite ? cite.textContent.replace(/^[—–-]\s*/, '').trim() : '';
      if (cite) cite.remove();
      const texto = node.innerHTML.replace(/<br\s*\/?>/g, '\n').replace(/<\/p>\s*<p[^>]*>/g, '\n');
      blocks.push(createBlock('cita', { texto: new DOMParser().parseFromString(`<body>${texto}</body>`, 'text/html').body.textContent.trim(), autor }));
      return;
    }
    if (tag === 'P' || tag === 'UL' || tag === 'OL') { pushText(sanitizeText(node.outerHTML)); return; }
    blocks.push(createBlock('html', { codigo: node.outerHTML }));
  });
  return blocks;
}
