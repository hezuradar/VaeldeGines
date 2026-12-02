'use strict';
const { contactUrl, icons, ctaBand } = require('../layout');
const instruments = require('../data/instruments');

const { fileOf } = instruments;

const iconOf = (instrument) => icons[instrument.icon] || icons.instrument;

const paragraphs = (list) => list.map((text) => `<p>${text}</p>`).join('\n');

const relatedOf = (instrument) => instruments.filter((x) => x.slug !== instrument.slug).slice(0, 4);

module.exports = function instrumentPage(instrument) {
  const photos = instrument.gallery.filter((src) => src !== instrument.image);
  const related = relatedOf(instrument);
  const consult = contactUrl('Instrumento de folclore', instrument.name.replace(/&amp;/g, '&'));
  const heroMedia = instrument.image
    ? `<img src="${instrument.image}" alt="" width="720" height="900" fetchpriority="high">`
    : `<div class="instrument-ghost" role="img" aria-label="Ilustración de ${instrument.name}">${iconOf(instrument)}<span>${instrument.name}</span></div>`;

  return `
<div class="container">
  <nav class="breadcrumbs" aria-label="Ruta de navegación">
    <a href="index.html">Inicio</a><span>/</span>
    <a href="instrumentos.html">Instrumentos</a><span>/</span>
    <span aria-current="page">${instrument.name}</span>
  </nav>
</div>

<section class="page-hero${instrument.image ? ' page-hero--photo' : ''}">
  ${instrument.image
    ? `<div class="container">
    <div class="page-hero__body">
      <p class="eyebrow">Instrumentos de folclore</p>
      <h1 class="page-hero__title">${instrument.name}</h1>
      <p class="instrument-hero__subtitle">${instrument.subtitle}</p>
      <div class="page-hero__text">
        <p class="lead">${instrument.intro}</p>
      </div>
      <div class="page-hero__actions">
        <a class="btn" href="${consult}">Consultar este instrumento ${icons.arrow}</a>
        <a class="link-arrow" href="instrumentos.html">Ver todos los instrumentos ${icons.arrow}</a>
      </div>
    </div>
  </div>
  <div class="page-hero__media">
    ${heroMedia}
    ${instrument.imageCaption ? `<span class="page-hero__caption">${instrument.imageCaption}</span>` : ''}
  </div>`
    : `<div class="container page-hero__grid">
    <div>
      <p class="eyebrow">Instrumentos de folclore</p>
      <h1 class="page-hero__title">${instrument.name}</h1>
      <p class="instrument-hero__subtitle">${instrument.subtitle}</p>
      <div class="page-hero__text">
        <p class="lead">${instrument.intro}</p>
      </div>
      <div class="page-hero__actions">
        <a class="btn" href="${consult}">Consultar este instrumento ${icons.arrow}</a>
        <a class="link-arrow" href="instrumentos.html">Ver todos los instrumentos ${icons.arrow}</a>
      </div>
    </div>
    <div class="page-hero__media">
      ${heroMedia}
      ${instrument.imageCaption ? `<span class="page-hero__caption">${instrument.imageCaption}</span>` : ''}
    </div>
  </div>`}
</section>

<section class="section">
  <div class="container instrument-detail">
    <div class="instrument-detail__body reveal">
      <p class="eyebrow">El oficio detrás del instrumento</p>
      <h2 class="h2">Un instrumento<br><em>con carácter.</em></h2>
      ${paragraphs(instrument.body)}
      ${instrument.features.length ? `
      <h3 class="instrument-detail__subtitle">Lo que cuidamos en cada pieza</h3>
      <ul class="instrument-features">
        ${instrument.features.map((feature) => `<li><span aria-hidden="true">${icons.check}</span>${feature}</li>`).join('')}
      </ul>` : ''}
    </div>

    <aside class="instrument-facts reveal" data-delay="1" aria-label="Ficha del instrumento">
      <p class="eyebrow">Ficha del instrumento</p>
      <h2>${instrument.name}</h2>
      ${instrument.specs.length ? `
      <dl class="product__specs">
        ${instrument.specs.map(([name, value]) => `<div class="product__spec"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}
      </dl>` : ''}
      <a class="btn btn--block" href="${consult}">Consultar ${instrument.name} ${icons.arrow}</a>
      <p class="product__note">${icons.clock}<span>Construcción artesanal por encargo. Te confirmaré configuración, plazo y condiciones antes de iniciar el proyecto.</span></p>
    </aside>
  </div>
</section>

${photos.length ? `
<section class="section section--cream">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">El instrumento, en detalle</p>
        <h2 class="h2">Oficio, madera<br><em>y acabado.</em></h2>
        <p class="text-muted measure">Una mirada al trabajo del taller y a los detalles que acompañan cada pieza.</p>
      </div>
      <a class="link-arrow" href="${consult}">Consultar disponibilidad ${icons.arrow}</a>
    </div>
    <div class="instrument-gallery">
      ${photos.map((src, index) => `
      <figure class="reveal"${index ? ` data-delay="${Math.min(index, 2)}"` : ''}>
        <img src="${src}" alt="${instrument.imageCaption ? `${instrument.imageCaption} — detalle ${index + 1}` : `${instrument.name} — detalle ${index + 1}`}" loading="lazy">
      </figure>`).join('')}
    </div>
  </div>
</section>` : ''}

${instrument.videoId ? `
<section class="section">
  <div class="container">
    <div class="section-head section-head--center">
      <div class="section-head__body">
        <p class="eyebrow eyebrow--center">El instrumento en movimiento</p>
        <h2 class="h2">Su sonido, <em>en primera persona.</em></h2>
        <p class="text-muted mx-auto measure">${instrument.videoTitle || 'Así suena este instrumento construido en el taller.'}</p>
      </div>
    </div>
    <figure class="post-video">
      <div class="post-video__frame">
        <iframe src="https://www.youtube-nocookie.com/embed/${instrument.videoId}" title="${instrument.videoTitle || `Vídeo de ${instrument.name}`}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
      </div>
      ${instrument.videoTitle ? `<figcaption>${instrument.videoTitle}</figcaption>` : ''}
    </figure>
  </div>
</section>` : ''}

${related.length ? `
<section class="section section--cream">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">La familia del folclore</p>
        <h2 class="h2">Otros instrumentos<br><em>del taller.</em></h2>
      </div>
      <a class="link-arrow" href="instrumentos.html">Ver el catálogo completo ${icons.arrow}</a>
    </div>
    <div class="instrument-grid">
      ${related.map((item) => `
      <a class="instrument-row reveal" href="${fileOf(item)}">
        <span class="instrument-row__icon">${iconOf(item)}</span>
        <div>
          <h3>${item.name}</h3>
          <p>${item.intro}</p>
        </div>
        <span class="instrument-row__link" aria-hidden="true">${icons.arrow}</span>
      </a>`).join('')}
    </div>
  </div>
</section>` : ''}

${ctaBand({
  title: '¿Buscas este <em>sonido?</em>',
  text: 'Cuéntame qué necesitas de este instrumento: el repertorio, la configuración, el tacto o el acabado que tienes en mente. Estudiaremos las posibilidades y te facilitaré la información necesaria para dar el siguiente paso.',
  primary: `<a class="btn btn--light" href="${consult}">Consultar mi instrumento ${icons.arrow}</a>`,
  secondary: '<a class="btn btn--ghost-light" href="instrumentos.html">Seguir explorando</a>',
  image: instrument.image || 'assets/img/hero-luthier.jpg'
})}
`;
};
