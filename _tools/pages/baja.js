'use strict';
/* Baja de la newsletter (baja.html).
   - Desde el enlace de cada correo (baja.html?id=<id>): botón «Confirmar la baja»; main.js marca la
     suscripción como «baja» en Firestore.
   - Con el correo: el visitante escribe su dirección y main.js la manda al Apps Script de la
     newsletter, que borra de Firestore todas las suscripciones con ese correo. La dirección del
     script se toma de admin/nl-mailer.js (una sola fuente). */
const fs = require('fs');
const path = require('path');
const { SITE, icons } = require('../layout');

const mailer = fs.readFileSync(path.join(__dirname, '..', '..', 'admin', 'nl-mailer.js'), 'utf8')
  .match(/MAILER_URL\s*=\s*'(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)'/);
const MAILER_URL = mailer ? mailer[1] : '';

module.exports = `
<section class="page-header-simple unsubscribe" data-baja>
  <div class="container">
    <p class="eyebrow eyebrow--center">Newsletter del taller</p>
    <h1 class="h2" data-baja-title>Darte de baja<br><em>de la newsletter.</em></h1>
    <div class="unsubscribe__link" data-baja-link hidden>
      <p data-baja-text>Pulsa el botón para dejar de recibir la newsletter del taller.</p>
      <p class="unsubscribe__confirm"><button type="button" class="btn" data-baja-confirm>Confirmar la baja</button></p>
    </div>

    <form class="unsubscribe__form" data-baja-form data-endpoint="${MAILER_URL}" novalidate>
      <p class="unsubscribe__intro" data-baja-form-intro>Escribe el correo con el que te suscribiste y lo borraremos de la lista de la newsletter.</p>
      <label class="sr-only" for="baja-email">Tu correo electrónico</label>
      <div class="unsubscribe__row">
        <input id="baja-email" type="email" name="email" placeholder="Tu correo electrónico" autocomplete="email" maxlength="120" required>
        <button type="submit" class="btn">Darme de baja</button>
      </div>
      <input class="form__hp" type="text" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="unsubscribe__msg" data-baja-msg role="status" aria-live="polite"></p>
    </form>
    <noscript><p>Para darte de baja escribe a <a href="${SITE.emailHref}">${SITE.email}</a>.</p></noscript>

    <div class="unsubscribe__actions">
      <a class="btn btn--outline" href="index.html">Volver al inicio ${icons.arrow}</a>
      <a class="btn btn--outline" href="blog.html">Leer el blog</a>
    </div>
  </div>
</section>`;
