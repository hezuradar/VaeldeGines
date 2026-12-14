'use strict';
const { contactUrl, icons, ctaBand } = require('../layout');
const patrocinadores = require('../data/patrocinadores');

/** Icono del patrocinador (foto o, si no hay, círculo con sus iniciales). */
const sponsorIcon = (p) => (p.icono
  ? `<img src="${p.icono}" alt="" width="96" height="96" sizes="64px" loading="eager">`
  : `<span class="sponsor__initials" aria-hidden="true">${p.iniciales}</span>`);

const sponsorItem = (p) => {
  const body = `${sponsorIcon(p)}<span class="sponsor__text"><span class="sponsor__name">${p.nombre}</span><span class="sponsor__type">${p.tipo}</span></span>`;
  return `<li class="sponsor">${p.enlace
    ? `<a href="${p.enlace}" target="_blank" rel="noopener sponsored">${body}</a>`
    : `<div>${body}</div>`}</li>`;
};

/** Cinta de mecenas y patrocinadores. main.js la convierte en carrusel continuo si no cabe en pantalla. */
function sponsorsCarousel(list) {
  if (!list.length) return '';
  return `
  <div class="container sponsors reveal" data-delay="1">
    <p class="sponsors__title">Mecenas y patrocinadores del canal</p>
    <div class="sponsors__viewport">
      <ul class="sponsors__track" aria-label="Mecenas y patrocinadores">
        ${list.map(sponsorItem).join('\n        ')}
      </ul>
    </div>
  </div>`;
}

module.exports = `
<section class="podcast-hero">
  <div class="container podcast-hero__grid">
    <div class="reveal">
      <p class="eyebrow">Podcast · Vael de Ginés</p>
      <h1>La cabaña<br><em style="font-style:italic;color:var(--brass-light)">del luthier.</em></h1>
      <p>Conversaciones sobre luthería, artesanía y música. Un espacio para escuchar a quienes construyen, reparan y piensan los instrumentos desde dentro del taller.</p>
      <div class="podcast-platforms">
        <a class="btn btn--light btn--sm" href="https://www.youtube.com/playlist?list=PLQ-vsegxn_5WBKskaEPoBPHoUU3QhfDbS" target="_blank" rel="noopener">Ver en YouTube ${icons.arrow}</a>
      </div>
      <p class="podcast-note">También disponible en todas las plataformas de audio</p>

      <div class="podcast-support">
        <p class="podcast-support__title">💚 Apoya el proyecto</p>
        <p>Si disfrutas del contenido y quieres ayudarme a mantener vivo este proyecto, puedes apoyarlo en Ko-fi:</p>
        <a href="https://ko-fi.com/lacabanadelluthier" target="_blank" rel="noopener">☕ https://ko-fi.com/lacabanadelluthier</a>
      </div>
    </div>
    <div class="podcast-cover reveal" data-delay="1">
      <img src="assets/img/podcast-cabana.jpg" alt="Ilustración de La cabaña del luthier: el luthier canta con un guitarro en las manos junto a una estufa de leña, en una cabaña de madera de noche" width="1600" height="1131">
    </div>
  </div>
</section>

<section class="section section--cream">
  <div class="container sponsor-block">
    <div class="reveal">
      <p class="eyebrow">Patrocina el podcast</p>
      <h2 class="h2">Ayúdame a que la conversación <em>llegue más lejos.</em></h2>
      <p class="text-muted measure">Si tu marca comparte los valores de la artesanía, la cultura musical o el cuidado del oficio, podemos colaborar para seguir produciendo «La cabaña del luthier». Busco patrocinadores que quieran formar parte de un proyecto honesto, cercano y con una comunidad que escucha con atención.</p>
    </div>
    <a class="btn" href="${contactUrl('Podcast', 'Patrocinio del podcast')}">Hablemos de patrocinio ${icons.arrow}</a>
  </div>
  ${sponsorsCarousel(patrocinadores)}
</section>

<section class="section">
  <div class="container split">
    <div class="split__body reveal">
      <p class="eyebrow">Sobre el podcast</p>
      <h2 class="h2">El oficio también<br><em>se escucha.</em></h2>
      <p class="lead">La cabaña del luthier nace con la idea de abrir el taller y compartir conversaciones con luthiers, músicos y artesanos.</p>
      <p class="text-muted">En cada episodio hablamos de maderas, técnicas, herramientas, historia del instrumento y de la vida alrededor de un oficio que se transmite de persona a persona. Sin prisa y sin guion cerrado.</p>
      <p class="text-muted">Puedes escucharlo mientras trabajas en el taller, vas en coche o preparas la siguiente pieza. Si tienes una propuesta o te gustaría participar, escríbeme.</p>
      <p style="margin-top:28px"><a class="link-arrow" href="${contactUrl('Podcast', 'Propuesta de episodio')}">Proponer un episodio ${icons.arrow}</a></p>
    </div>
    <div class="split__media reveal" data-delay="1">
      <div class="split__frame">
        <img src="assets/img/podcast-barniz.jpg" alt="Mano del luthier mojando un pincel en un bote de barniz, con una guitarra al fondo" loading="lazy">
      </div>
      <p class="split__caption">Grabado en el taller · Los Alcázares</p>
    </div>
  </div>
</section>

${ctaBand({
  title: '¿Tienes una historia<br><em>que contar?</em>',
  text: 'Si eres luthier, músico o artesano y crees que tu trabajo merece una conversación, escríbeme. El podcast también se construye con las propuestas de quien escucha.',
  primary: `<a class="btn btn--light" href="${contactUrl('Podcast', 'Propuesta de episodio')}">Proponer un episodio ${icons.arrow}</a>`,
  secondary: `<a class="btn btn--ghost-light" href="mentoria.html">Conocer la mentoría</a>`,
  image: 'assets/img/workshop-3.jpg'
})}
`;
