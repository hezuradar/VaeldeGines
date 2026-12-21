'use strict';
/* Página pública de cursos (cursos.html). Los datos salen de _tools/data/cursos.json (panel «Cursos»).
   La compra se hace con el enlace de pago de cada curso (Stripe, PayPal…) o, si no lo tiene,
   solicitándolo por el formulario de contacto. El acceso al aula lo activa el taller desde el panel. */
const { contactUrl, icons, pageHero, ctaBand } = require('../layout');
const cursos = require('../data/cursos');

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
  if (c.enlacePago) {
    return `<a class="btn" href="${c.enlacePago}" target="_blank" rel="noopener">Comprar el curso ${icons.arrow}<span class="sr-only"> (pago seguro en una pestaña nueva)</span></a>
        <a class="link-arrow" href="${ask}">Tengo una duda ${icons.arrow}</a>`;
  }
  return `<a class="btn" href="${ask}">Solicitar el curso ${icons.arrow}</a>`;
}

function course(c, i) {
  return `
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
    </article>`;
}

const steps = [
  ['Elige tu curso', 'Cada curso es un conjunto de lecciones en vídeo grabadas en el taller, a tu ritmo y sin horarios.'],
  ['Compra o solicítalo', 'Paga con el enlace seguro del curso o escríbeme y te explico cómo hacerlo.'],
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
  eyebrow: 'Cursos en vídeo',
  title: 'El oficio del luthier,<br><em>lección a lección.</em>',
  text: '<p>Cursos grabados en el taller de Los Alcázares: técnicas de construcción, maderas, acabados y todo lo que he aprendido en más de diez años de oficio. Míralos a tu ritmo, tantas veces como quieras.</p>',
  actions: `<a class="btn" href="#cursos">Ver los cursos ${icons.arrow}</a><a class="link-arrow" href="#como-funciona">Cómo funciona ${icons.arrow}</a>`,
  image: 'assets/img/craft-hands.jpg',
  alt: 'Manos del luthier trabajando la madera de una guitarra en el taller',
  caption: 'Formación · Con Ginés Martínez'
})}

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

${ctaBand({
  title: '¿Buscas algo más personal?',
  text: 'Si prefieres resolver dudas en directo, la mentoría 1:1 por videoconferencia es tu sitio.',
  primary: `<a class="btn btn--light" href="mentoria.html">Ver la mentoría ${icons.arrow}</a>`,
  secondary: `<a class="btn btn--ghost-light" href="${contactUrl('Cursos')}">Escríbeme</a>`
})}
`;
