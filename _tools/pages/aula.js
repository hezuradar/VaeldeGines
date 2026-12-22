'use strict';
/* Aula de alumnos (aula.html): página privada, fuera del menú y del sitemap (noindex).
   Solo se llega por enlace. El alumno entra con el usuario y la contraseña que le da el taller
   (Firebase Authentication); assets/js/aula.js lee su ficha (alumnos/{uid}) y los vídeos de
   los cursos que tiene activos (cursosContenido/{id}), con su documentación descargable. Las reglas de Firestore impiden ver
   los vídeos de un curso sin acceso vigente. Aquí solo va la parte pública de cada curso. */
const { icons, assetVersion } = require('../layout');
const cursos = require('../data/cursos');

// Datos públicos de todos los cursos (también los ocultos que un alumno pueda tener).
const datos = JSON.stringify(cursos.all.map((c) => ({
  id: c.id, titulo: c.tituloPlano, subtitulo: c.subtituloPlano, imagen: c.imagen, lecciones: c.lecciones
}))).replace(/</g, '\\u003c');

module.exports = () => `
<section class="section aula" data-aula>
  <div class="container">
    <noscript><p class="aula__note">Para entrar en el aula necesitas tener JavaScript activado.</p></noscript>

    <p class="aula__loading" data-aula-view="cargando">Abriendo tu aula…</p>

    <div class="aula-login" data-aula-view="login" hidden>
      <p class="eyebrow">Área de alumnos</p>
      <h1 class="h2">Tu aula <em>del taller.</em></h1>
      <p class="text-muted">Entra con el correo y la contraseña que recibiste al adquirir tu curso.</p>
      <form class="aula-login__form" data-aula-login novalidate>
        <div class="field">
          <label for="aula-email">Correo electrónico</label>
          <input id="aula-email" type="email" autocomplete="username" maxlength="120" required>
        </div>
        <div class="field">
          <label for="aula-password">Contraseña</label>
          <input id="aula-password" type="password" autocomplete="current-password" maxlength="100" required>
        </div>
        <button class="btn btn--block" type="submit">Entrar ${icons.arrow}</button>
        <button class="aula__link" type="button" data-aula-olvido>He olvidado mi contraseña</button>
      </form>
    </div>

    <div class="aula-perfil" data-aula-view="perfil" hidden>
      <header class="aula-perfil__head">
        <div>
          <p class="eyebrow">Área de alumnos</p>
          <h1 class="h2">Hola, <em data-aula-nombre></em></h1>
          <p class="text-muted" data-aula-email></p>
        </div>
        <div class="aula-perfil__actions">
          <button class="btn btn--sm btn--outline" type="button" data-aula-clave>Cambiar contraseña</button>
          <button class="btn btn--sm" type="button" data-aula-salir>Cerrar sesión</button>
        </div>
      </header>
      <h2 class="aula__subtitle">Mis cursos</h2>
      <p class="text-muted" data-aula-vacio hidden>Tu cuenta todavía no tiene cursos activos. Si acabas de comprar uno, el taller lo activará en breve. ¿Dudas? Escribe a <a href="mailto:luthier@vaeldegines.com">luthier@vaeldegines.com</a>.</p>
      <div class="aula-cursos" data-aula-cursos></div>
    </div>

    <div class="aula-curso" data-aula-view="curso" hidden>
      <button class="aula__back" type="button" data-aula-volver>${icons.arrowLeft}<span>Mis cursos</span></button>
      <header class="aula-curso__head">
        <p class="eyebrow">Curso</p>
        <h1 class="h2" data-curso-titulo></h1>
        <p class="text-muted" data-curso-subtitulo></p>
      </header>
      <div class="aula-curso__layout">
        <div class="aula-curso__main">
          <div class="aula-player" data-curso-player></div>
          <h2 class="aula-curso__leccion" data-curso-leccion></h2>
          <div class="aula-curso__texto text-muted" data-curso-texto></div>
          <section class="aula-docs" data-curso-docs-wrap aria-labelledby="aula-docs-titulo" hidden>
            <h2 class="aula__subtitle" id="aula-docs-titulo">Documentación del curso</h2>
            <ul class="aula-docs__list" data-curso-docs></ul>
          </section>
          <section class="aula-resena" aria-labelledby="aula-resena-titulo">
            <h2 class="aula__subtitle" id="aula-resena-titulo">Tu valoración del curso</h2>
            <p class="text-muted aula-resena__intro">¿Qué te está pareciendo? Tu opinión puede aparecer en la página de cursos con el nombre que elijas.</p>
            <form class="aula-resena__form" data-resena-form novalidate>
              <fieldset class="stars-input">
                <legend>Puntuación</legend>
                <div class="stars-input__group"><input type="radio" id="resena-e5" name="estrellas" value="5"><label for="resena-e5" title="5 de 5"><span aria-hidden="true">★</span><span class="sr-only">5 estrellas</span></label><input type="radio" id="resena-e4" name="estrellas" value="4"><label for="resena-e4" title="4 de 5"><span aria-hidden="true">★</span><span class="sr-only">4 estrellas</span></label><input type="radio" id="resena-e3" name="estrellas" value="3"><label for="resena-e3" title="3 de 5"><span aria-hidden="true">★</span><span class="sr-only">3 estrellas</span></label><input type="radio" id="resena-e2" name="estrellas" value="2"><label for="resena-e2" title="2 de 5"><span aria-hidden="true">★</span><span class="sr-only">2 estrellas</span></label><input type="radio" id="resena-e1" name="estrellas" value="1"><label for="resena-e1" title="1 de 5"><span aria-hidden="true">★</span><span class="sr-only">1 estrella</span></label></div><span class="stars-input__nota" data-resena-nota></span>
              </fieldset>
              <div class="field">
                <label for="resena-nombre">Nombre que se mostrará</label>
                <input id="resena-nombre" type="text" maxlength="60" autocomplete="off" required>
              </div>
              <div class="field">
                <label for="resena-texto">Tu opinión</label>
                <textarea id="resena-texto" rows="4" maxlength="1000" required></textarea>
                <small class="aula-resena__cuenta" data-resena-cuenta aria-live="off">0/1000</small>
              </div>
              <div class="aula-resena__actions">
                <button class="btn btn--sm" type="submit" data-resena-enviar>Publicar mi valoración</button>
                <button class="aula__link" type="button" data-resena-borrar hidden>Borrar mi valoración</button>
              </div>
              <p class="aula-resena__estado" data-resena-estado role="status" aria-live="polite"></p>
            </form>
          </section>
        </div>
        <aside class="aula-curso__lista" aria-labelledby="aula-lecciones-titulo">
          <h2 class="aula__subtitle" id="aula-lecciones-titulo">Lecciones <span data-curso-progreso></span></h2>
          <ol data-curso-lecciones></ol>
        </aside>
      </div>
    </div>

    <p class="aula__status" data-aula-status role="status" aria-live="polite"></p>
  </div>
</section>
<script type="application/json" id="aula-cursos">${datos}</script>
<script type="module" src="assets/js/aula.js?v=${assetVersion('assets/js/aula.js')}"></script>
`;
