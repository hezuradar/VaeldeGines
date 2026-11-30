'use strict';
/* Baja de la newsletter: se llega desde el enlace de cada correo (baja.html?id=<id>).
   main.js marca la suscripción como «baja» en Firestore; sin JS se ofrece el correo del taller. */
const { SITE, icons } = require('../layout');

module.exports = `
<section class="page-header-simple unsubscribe" data-baja>
  <div class="container">
    <p class="eyebrow eyebrow--center">Newsletter del taller</p>
    <h1 class="h2" data-baja-title>Darte de baja<br><em>de la newsletter.</em></h1>
    <p data-baja-text>Pulsa el botón para dejar de recibir la newsletter del taller.</p>
    <p class="unsubscribe__confirm"><button type="button" class="btn" data-baja-confirm hidden>Confirmar la baja</button></p>
    <noscript><p>Para darte de baja escribe a <a href="${SITE.emailHref}">${SITE.email}</a>.</p></noscript>
    <div class="unsubscribe__actions">
      <a class="btn btn--outline" href="index.html">Volver al inicio ${icons.arrow}</a>
      <a class="btn btn--outline" href="blog.html">Leer el blog</a>
    </div>
  </div>
</section>`;
