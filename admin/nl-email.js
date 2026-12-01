/* Newsletter: diseño del correo y plantillas base.
   El panel genera aquí el HTML final (lo que se previsualiza es exactamente lo que se envía).
   El workflow solo sustituye {{nombre}}, {{email}} y {{baja}} para cada destinatario. */

import { renderHtmlEmail, sourceDefaults } from './nl-html.js';
import { PODCAST_HTML } from './nl-tpl-podcast.js';

export const VARIABLES = [
  ['{{nombre}}', 'Nombre del suscriptor (o «amigo/a del taller» si no lo tiene)'],
  ['{{email}}', 'Correo del suscriptor'],
  ['{{baja}}', 'Enlace de baja (ya va en el pie del correo)']
];

/** Campos que guarda una plantilla del diseño básico. */
export const FIELDS = ['asunto', 'preheader', 'titulo', 'imagen', 'cuerpo', 'boton', 'botonUrl'];

/** Campos de una plantilla de código HTML (ver nl-html.js). */
export const HTML_FIELDS = ['tipo', 'asunto', 'preheader', 'html', 'valores', 'ocultos'];

export const isHtmlTemplate = (f) => Boolean(f && f.tipo === 'html');

/** Copia limpia de los campos de un correo o plantilla, sea del diseño básico o de código HTML. */
export function pickFields(f) {
  if (isHtmlTemplate(f)) {
    return {
      tipo: 'html',
      asunto: String(f.asunto || ''),
      preheader: String(f.preheader || ''),
      html: String(f.html || ''),
      valores: { ...(f.valores || {}) },
      ocultos: Array.isArray(f.ocultos) ? [...f.ocultos] : []
    };
  }
  return Object.fromEntries(FIELDS.map((k) => [k, String((f && f[k]) || '')]));
}

/** Plantillas del taller. Se pueden modificar y borrar desde el panel (ver nl-templates.js). */
export const BUILTIN_TEMPLATES = [
  {
    id: 'base-novedades',
    nombre: 'Novedades del taller',
    descripcion: 'Correo general: qué está pasando en el taller.',
    asunto: 'Novedades del taller · Vael de Ginés',
    preheader: 'Lo que está saliendo del banco de trabajo este mes.',
    titulo: 'Novedades del taller',
    imagen: 'assets/email/cabecera-taller.jpg',
    cuerpo: '<p>Hola, {{nombre}}:</p><p>Te escribo desde el taller para contarte en qué estamos trabajando estas semanas.</p><h2>En el banco de trabajo</h2><p>Cuenta aquí la pieza que estás construyendo, las maderas elegidas y cómo va el proceso.</p><h2>Próximamente</h2><p>Anuncia ferias, visitas, encargos disponibles o nuevas piezas.</p><p>Un abrazo,<br>Ginés</p>',
    boton: 'Visitar el taller',
    botonUrl: 'index.html'
  },
  {
    id: 'base-pieza',
    nombre: 'Nueva pieza',
    descripcion: 'Presenta una guitarra o instrumento recién terminado.',
    asunto: 'Nueva pieza: {nombre de la guitarra}',
    preheader: 'Acaba de salir del taller y ya puedes verla.',
    titulo: 'Acaba de salir del taller',
    imagen: '',
    cuerpo: '<p>Hola, {{nombre}}:</p><p>Te presento la última pieza del taller. Describe su carácter, el sonido y para qué músico está pensada.</p><ul><li><strong>Tapa:</strong> abeto alemán</li><li><strong>Aros y fondo:</strong> palo santo</li><li><strong>Acabado:</strong> goma laca a muñequilla</li></ul><p>Si quieres verla en persona o tocarla, responde a este correo y buscamos un día.</p><p>Ginés</p>',
    boton: 'Ver la pieza',
    botonUrl: 'guitarras.html'
  },
  {
    id: 'base-blog',
    nombre: 'Nuevo artículo del blog',
    descripcion: 'Avisa de un artículo nuevo del cuaderno del taller.',
    asunto: 'Nuevo en el cuaderno del taller: {título}',
    preheader: 'Un artículo nuevo sobre maderas y oficio.',
    titulo: 'Del cuaderno del taller',
    imagen: '',
    cuerpo: '<p>Hola, {{nombre}}:</p><p>He publicado un artículo nuevo en el blog. Resume aquí en dos o tres frases de qué trata y por qué merece la pena leerlo.</p><blockquote>Puedes destacar una cita breve del artículo.</blockquote>',
    boton: 'Leer el artículo',
    botonUrl: 'blog.html'
  },
  {
    id: 'base-aviso',
    nombre: 'Aviso breve',
    descripcion: 'Texto corto sin imagen: fechas, vacaciones, una feria…',
    asunto: 'Un aviso del taller',
    preheader: '',
    titulo: 'Un aviso rápido',
    imagen: '',
    cuerpo: '<p>Hola, {{nombre}}:</p><p>Escribe aquí el aviso.</p><p>Ginés</p>',
    boton: '',
    botonUrl: ''
  },
  {
    id: 'base-podcast',
    nombre: 'Nuevo episodio del podcast',
    descripcion: 'Diseño HTML de «La cabaña del luthier»: todos los textos, enlaces, imágenes y bloques son editables.',
    tipo: 'html',
    ...sourceDefaults(PODCAST_HTML),
    html: PODCAST_HTML,
    valores: {},
    ocultos: []
  }
];

/** Dirección pública de la web, deducida de la del panel (…/admin/ → …/). */
export function siteBase() {
  return new URL('../', window.location.href).href;
}

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Convierte rutas de la web (assets/…, blog.html) en direcciones completas: el correo se abre fuera de la web. */
export function absolute(url, base = siteBase()) {
  const value = String(url || '').trim();
  if (!value || /^(https?:|mailto:|tel:|\{\{)/i.test(value)) return value;
  try { return new URL(value.replace(/^\/+/, ''), base).href; } catch { return value; }
}

/* Lista blanca del cuerpo del correo: el editor vive en el panel (con la sesión y el token),
   así que nunca se le asigna HTML sin limpiar (nada de on*, scripts ni javascript:). */
const ALLOWED = {
  P: [], BR: [], STRONG: [], B: [], EM: [], I: [], U: [], H2: [], H3: [], UL: [], OL: [], LI: [],
  BLOCKQUOTE: [], SPAN: [], DIV: [], HR: [], A: ['href', 'title'], IMG: ['src', 'alt', 'width', 'height']
};
const SAFE_URL = /^(https?:|mailto:|tel:|#|\{\{|[\w./-])/i;

/**
 * Limpia el HTML del mensaje con una lista blanca de etiquetas y atributos.
 * @param {string} htmlText
 * @returns {string}
 */
export function sanitizeHtml(htmlText) {
  const doc = new DOMParser().parseFromString(`<body>${String(htmlText || '')}</body>`, 'text/html');
  const clean = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.COMMENT_NODE) { child.remove(); return; }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const allowed = ALLOWED[child.tagName];
      if (!allowed) {
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'svg', 'math'].includes(child.tagName)) child.remove();
        else { clean(child); child.replaceWith(...child.childNodes); }
        return;
      }
      [...child.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = attr.value.trim();
        const isUrl = name === 'href' || name === 'src';
        if (!allowed.includes(name) || (isUrl && (!SAFE_URL.test(value) || /^\s*(javascript|data|vbscript):/i.test(value)))) {
          child.removeAttribute(attr.name);
        }
      });
      clean(child);
    });
  };
  clean(doc.body);
  return doc.body.innerHTML;
}

function absolutizeBody(htmlText, base) {
  return String(htmlText || '').replace(/\s(src|href)="([^"]*)"/gi, (m, attr, url) => ` ${attr}="${esc(absolute(url.replace(/&amp;/g, '&'), base))}"`);
}

const C = { paper: '#f8f4ec', cream: '#fffdf8', ink: '#241a13', ink2: '#4a3d31', muted: '#6f655a', line: '#e3d9c8', walnut: '#3a2a1e', brass: '#b08a4a' };
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "'Jost', 'Helvetica Neue', Arial, sans-serif";

/**
 * Genera el correo completo.
 * @param {{asunto?:string, preheader?:string, titulo?:string, imagen?:string, cuerpo?:string, boton?:string, botonUrl?:string}} f
 * @param {string} [base]
 * @returns {string}
 */
export function buildEmail(f, base = siteBase()) {
  if (isHtmlTemplate(f)) return renderHtmlEmail(f, base);
  const logo = absolute('assets/email/logo.png', base);
  const imagen = absolute(f.imagen, base);
  const botonUrl = absolute(f.botonUrl, base);
  const cuerpo = absolutizeBody(sanitizeHtml(f.cuerpo), base);
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(f.asunto)}</title>
<style>
  body { margin:0; padding:0; background:${C.paper}; }
  .nl-body p { margin:0 0 16px; }
  .nl-body h2 { margin:28px 0 10px; font-family:${SERIF}; font-weight:500; font-size:26px; line-height:1.2; color:${C.ink}; }
  .nl-body h3 { margin:22px 0 8px; font-family:${SERIF}; font-weight:500; font-size:21px; color:${C.ink}; }
  .nl-body a { color:${C.walnut}; text-decoration:underline; }
  .nl-body ul, .nl-body ol { margin:0 0 16px; padding-left:22px; }
  .nl-body li { margin-bottom:6px; }
  .nl-body blockquote { margin:20px 0; padding:4px 0 4px 18px; border-left:2px solid ${C.brass}; font-family:${SERIF}; font-style:italic; font-size:21px; line-height:1.4; color:${C.ink}; }
  .nl-body img { max-width:100%; height:auto; border:0; }
  @media (max-width:620px) { .nl-pad { padding-left:22px !important; padding-right:22px !important; } .nl-title { font-size:32px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(f.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.cream};border:1px solid ${C.line};">
      <tr><td align="center" style="background:${C.walnut};padding:26px 20px;">
        <a href="${esc(base)}" style="text-decoration:none;"><img src="${esc(logo)}" width="120" alt="Vael de Ginés" style="display:block;width:120px;height:auto;border:0;"></a>
        <p style="margin:12px 0 0;font-family:${SANS};font-size:10px;letter-spacing:3px;text-transform:uppercase;color:${C.brass};">Newsletter del taller</p>
      </td></tr>
      ${imagen ? `<tr><td><img src="${esc(imagen)}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : ''}
      <tr><td class="nl-pad" style="padding:40px 48px 8px;">
        ${f.titulo ? `<h1 class="nl-title" style="margin:0 0 24px;font-family:${SERIF};font-weight:500;font-size:38px;line-height:1.1;color:${C.ink};">${esc(f.titulo)}</h1>` : ''}
        <div class="nl-body" style="font-family:${SANS};font-size:16px;line-height:1.7;color:${C.ink2};">${cuerpo}</div>
      </td></tr>
      ${f.boton && botonUrl ? `<tr><td class="nl-pad" style="padding:12px 48px 40px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${C.ink};">
          <a href="${esc(botonUrl)}" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-size:13px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${C.cream};text-decoration:none;">${esc(f.boton)} &rarr;</a>
        </td></tr></table>
      </td></tr>` : '<tr><td style="padding:0 0 24px;"></td></tr>'}
      <tr><td class="nl-pad" style="padding:26px 48px;border-top:1px solid ${C.line};background:${C.paper};font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};">
        <p style="margin:0 0 6px;font-family:${SERIF};font-size:18px;color:${C.ink};">Vael de Ginés · Luthería artesanal</p>
        <p style="margin:0 0 14px;">Los Alcázares, Murcia · <a href="mailto:luthier@vaeldegines.com" style="color:${C.walnut};">luthier@vaeldegines.com</a> · +34 609 302 713</p>
        <p style="margin:0;">Recibes este correo en {{email}} porque te suscribiste a la newsletter del taller. <a href="{{baja}}" style="color:${C.walnut};">Darme de baja</a></p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Sustituye las variables para la vista previa o el envío de prueba. */
export function fillPreview(htmlText, { nombre = 'Ginés', email = 'tu@correo.com', baja = '#' } = {}) {
  return htmlText.replaceAll('{{nombre}}', esc(nombre)).replaceAll('{{email}}', esc(email)).replaceAll('{{baja}}', esc(baja));
}
