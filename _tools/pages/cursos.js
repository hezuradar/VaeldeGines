'use strict';
/* Página «Cursos y mentoría» (cursos.html): primero los cursos y después la mentoría (pages/mentoria.js). Los datos salen de _tools/data/cursos.json (panel «Cursos»).
   El botón de cada curso abre una ventana con los datos del comprador, que llegan por correo al taller;
   si el curso tiene enlace de pago (Stripe, PayPal…), después se ofrece el pago. El acceso al aula lo activa el taller desde el panel. */
const fs = require('fs');
const path = require('path');
const { contactUrl, icons, pageHero, assetVersion } = require('../layout');
const cursos = require('../data/cursos');
const mentoria = require('./mentoria');

const num = (i) => String(i + 1).padStart(2, '0');

function meta(c) {
  const items = [
    c.duracion && `${icons.clock}<span>${c.duracion}</span>`,
    c.lecciones && `${icons.play}<span>${c.lecciones} ${c.lecciones === 1 ? 'lección' : 'lecciones'} en vídeo</span>`,
    c.nivel && `${icons.diamond}<span>${c.nivel}</span>`
  ].filter(Boolean);
  return items.length ? `<ul class="course__meta">${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '';
}

function actions(c) {
  const ask = contactUrl('Cursos', `Curso «${c.tituloPlano}»`);
  // Sin JavaScript el botón lleva al formulario de contacto; con JavaScript abre la ventana de compra.
  const data = `data-curso-compra data-curso="${c.id}" data-titulo="${c.titulo}" data-precio="${c.precioTexto}"${c.enlacePago ? ` data-pago="${c.enlacePago}"` : ''}`;
  if (c.enlacePago) {
    return `<a class="btn" href="${ask}" ${data}>Comprar el curso ${icons.arrow}</a>
        <a class="link-arrow" href="${ask}">Tengo una duda ${icons.arrow}</a>`;
  }
  return `<a class="btn" href="${ask}" ${data}>Solicitar el curso ${icons.arrow}</a>`;
}

/* Ventana de compra: recoge los datos del comprador y los manda al Apps Script de Gmail del taller
   (acción «solicitudCurso», el mismo script que la newsletter y la baja), que los envía por correo.
   Al terminar solo se muestra si el envío ha ido bien o no. */
const mailer = fs.readFileSync(path.join(__dirname, '..', '..', 'admin', 'nl-mailer.js'), 'utf8')
  .match(/MAILER_URL\s*=\s*'(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)'/);
const MAILER_URL = mailer ? mailer[1] : '';
const closeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const buyModal = `
<dialog class="buy-modal" id="cursoCompra" aria-labelledby="cursoCompraTitulo">
  <div class="buy-modal__inner">
    <button type="button" class="buy-modal__close" data-buy-close aria-label="Cerrar">${closeIcon}</button>
    <p class="eyebrow"><span data-buy-accion>Solicitar</span> el curso</p>
    <h2 class="buy-modal__title" id="cursoCompraTitulo" data-buy-curso></h2>
    <p class="buy-modal__price">Precio: <strong data-buy-precio></strong></p>
    <form class="form buy-modal__form" data-buy-form novalidate data-endpoint="${MAILER_URL}">
      <p class="buy-modal__intro field--full">Déjame tus datos para preparar tu acceso al aula. Con ellos crearé tu usuario y te enviaré la contraseña por correo.</p>
      <input type="hidden" name="curso" value="">
      <input type="hidden" name="cursoId" value="">
      <input type="hidden" name="precio" value="">
      <input class="form__hp" type="text" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="field">
        <label for="compra-nombre">Nombre *</label>
        <input id="compra-nombre" name="nombre" type="text" autocomplete="given-name" maxlength="60" required>
      </div>
      <div class="field">
        <label for="compra-apellidos">Apellidos *</label>
        <input id="compra-apellidos" name="apellidos" type="text" autocomplete="family-name" maxlength="80" required>
      </div>
      <div class="field">
        <label for="compra-email">Correo electrónico *</label>
        <input id="compra-email" name="email" type="email" autocomplete="email" maxlength="120" placeholder="tu@correo.com" required>
      </div>
      <div class="field">
        <label for="compra-telefono">Teléfono *</label>
        <input id="compra-telefono" name="telefono" type="tel" autocomplete="tel" maxlength="20" pattern="[0-9 +\\(\\)\\.\\-]{6,20}" title="Solo números, espacios y los signos + ( ) . -" required>
      </div>
      <div class="field field--full">
        <label class="checkbox" for="compra-privacidad">
          <input id="compra-privacidad" name="privacidad" type="checkbox" required>
          <span>He leído y acepto la <a href="legal.html#privacidad">política de privacidad</a> y el tratamiento de mis datos para gestionar el curso. *</span>
        </label>
      </div>
      <div class="field--full buy-modal__actions">
        <button class="btn" type="submit">Enviar mis datos ${icons.arrow}</button>
        <button class="link-arrow" type="button" data-buy-close>Cancelar</button>
      </div>
      <div class="form__success" role="status" tabindex="-1"></div>
    </form>
    <div class="buy-modal__done" data-buy-done hidden>
      <p class="buy-modal__ok" data-buy-done-text tabindex="-1">Tu solicitud se ha enviado correctamente.</p>
    </div>
  </div>
</dialog>`;

// Bajo cada ficha, las reseñas de los alumnos: las pinta assets/js/cursos-resenas.js si el panel las tiene activadas.
function course(c, i) {
  return `
    <div class="course-block">
    <article class="course reveal${i % 2 ? ' course--flip' : ''}" id="curso-${c.id}">
      <div class="course__media">
        <img src="${c.imagen}" alt="" width="720" height="540" loading="lazy">
        <span class="course__num" aria-hidden="true">Curso ${num(i)}</span>
      </div>
      <div class="course__body">
        ${c.nivel ? `<p class="eyebrow">${c.nivel}</p>` : '<p class="eyebrow">Curso en vídeo</p>'}
        <h2 class="course__title">${c.titulo}</h2>
        ${c.subtitulo ? `<p class="course__subtitle">${c.subtitulo}</p>` : ''}
        ${meta(c)}
        ${c.descripcion.map((p) => `<p class="text-muted">${p}</p>`).join('\n        ')}
        ${c.incluye.length ? `<ul class="course__includes">${c.incluye.map((t) => `<li>${icons.check}<span>${t}</span></li>`).join('')}</ul>` : ''}
        <div class="course__buy">
          <div class="course__price"><span>Precio</span><strong>${c.precioTexto}</strong></div>
          <div class="course__actions">${actions(c)}</div>
        </div>
      </div>
    </article>
    <section class="course-reviews" data-course-reviews="${c.id}" data-course-title="${c.titulo}" aria-label="Valoraciones del curso ${c.titulo}" hidden></section>
    </div>`;
}

const steps = [
  ['Elige tu curso', 'Cada curso es un conjunto de lecciones en vídeo grabadas en el taller, a tu ritmo y sin horarios.'],
  ['Déjame tus datos', 'Rellena el formulario del curso y, si tiene pago en línea, págalo con el enlace seguro. Si no, te escribo con los pasos.'],
  ['Entra en tu aula', 'Recibirás tu usuario y contraseña para ver los vídeos de tus cursos cuando quieras.']
];

const list = cursos.length
  ? `<div class="courses">${cursos.map(course).join('')}</div>`
  : `<div class="courses-empty reveal">
      <p class="eyebrow eyebrow--center">Próximamente</p>
      <h2 class="h2">Los primeros cursos <em>están en el banco de trabajo.</em></h2>
      <p class="text-muted mx-auto measure">Suscríbete a la newsletter del taller (al pie de la página) y te aviso en cuanto estén listos.</p>
      <a class="btn btn--outline" href="${contactUrl('Cursos', 'Aviso de nuevos cursos')}">Quiero que me avises ${icons.arrow}</a>
    </div>`;

module.exports = `
${pageHero({
  eyebrow: 'Cursos y mentoría',
  title: 'El oficio del luthier,<br><em>lección a lección.</em>',
  text: '<p>Cursos grabados en el taller de Los Alcázares: técnicas de construcción, maderas, acabados y todo lo que he aprendido en más de diez años de oficio. Míralos a tu ritmo, tantas veces como quieras. Y si prefieres resolver tus dudas en directo, tienes la mentoría 1:1 por videoconferencia.</p>',
  actions: `<a class="btn" href="#cursos">Ver los cursos ${icons.arrow}</a><a class="link-arrow" href="#mentoria">Ver la mentoría ${icons.arrow}</a>`,
  image: 'assets/img/cursos-hero.jpg',
  alt: 'Pared de herramientas del taller de Vael de Ginés: martillos, cepillos de luthier y la placa de madera con el logotipo',
  caption: 'Formación · Con Ginés Martínez'
})}

<nav class="subnav" data-subnav aria-label="Secciones de cursos y mentoría">
  <div class="container subnav__inner">
    <a href="#cursos">Cursos</a>
    <a href="#como-funciona">Cómo funciona</a>
    <a href="#mentoria">Mentoría</a>
    <a href="#sesiones">Las sesiones</a>
    <a href="#reserva">Precios y reserva</a>
    <a href="#preguntas">Preguntas</a>
  </div>
</nav>

<section class="section" id="cursos">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">Catálogo de cursos</p>
        <h2 class="h2">Aprende <em>desde el banco de trabajo.</em></h2>
      </div>
    </div>
    ${list}
  </div>
</section>

<section class="section section--cream" id="como-funciona">
  <div class="container">
    <div class="section-head section-head--center">
      <div class="section-head__body">
        <p class="eyebrow eyebrow--center">Cómo funciona</p>
        <h2 class="h2">Tres pasos <em>y al taller.</em></h2>
      </div>
    </div>
    <ol class="course-steps">
      ${steps.map(([t, d], i) => `<li class="course-steps__item reveal" data-delay="${i}"><span class="course-steps__num" aria-hidden="true">${num(i)}</span><h3>${t}</h3><p class="text-muted">${d}</p></li>`).join('\n      ')}
    </ol>
  </div>
</section>

${mentoria}
${cursos.length ? buyModal : ''}
${cursos.length ? `<script src="assets/js/cursos-resenas.js?v=${assetVersion('assets/js/cursos-resenas.js')}" defer></script>` : ''}
`;
