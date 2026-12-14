'use strict';
const { contactUrl, icons, pageHero, ctaBand } = require('../layout');

module.exports = `
${pageHero({
  eyebrow: 'Sobre mí',
  title: 'Una historia que nace de la curiosidad, la madera y la música',
  text: `<p class="lead">Me llamo Ginés Martínez, aunque muchos me conocen como Vael de Ginés. Soy luthier, artesano y, sobre todo, una persona que siempre ha sentido curiosidad por descubrir cómo se hacen las cosas.</p>
<p>Nací en un pequeño pueblo del Campo de Cartagena. Desde muy joven sentí fascinación por los instrumentos musicales. Lo que comenzó como curiosidad por reparar, modificar y experimentar con mis propias guitarras terminó convirtiéndose, poco a poco, en una vocación que cambiaría mi vida.</p>
<p>Mi camino en la luthería me llevó a conocer talleres, maestros y diferentes formas de entender el oficio. Durante años me formé, viajé, aprendí y descubrí que detrás de cada instrumento existe mucho más que madera, herramientas y técnica. Existe historia, sensibilidad, paciencia y una manera particular de mirar el mundo.</p>
<p>Con el tiempo, aquella inquietud de adolescente se convirtió en mi profesión y en mi forma de vida. Mi taller es el lugar donde conviven la tradición, la experimentación y la búsqueda constante de algo nuevo. Un espacio donde sigo aprendiendo cada día, porque creo que este oficio nunca deja de enseñarte.</p>
<h2>El nacimiento de Vael</h2>
<p>Encontrar un nombre que representara mi identidad y mi manera de entender el oficio fue una búsqueda larga. Quería algo que fuera más allá de un nombre comercial; algo que tuviera una historia, un significado y una esencia propia.</p>
<p>Fue entonces cuando descubrí a Vaelico, una divinidad de origen vetón vinculada a los bosques, la naturaleza y el mundo espiritual. Su simbolismo, unido a la posible relación etimológica con el lobo, nos inspiró para dar forma al nombre Vael.</p>
<p>En aquella historia encontré algo que sentíamos muy cercano: la conexión con la naturaleza, el respeto por aquello que nos rodea y la idea de que no podemos crear sin ser conscientes de lo que tomamos del mundo.</p>
<p>Así nació Vael. Una identidad que representa mi manera de entender la artesanía y mi relación con la naturaleza. El respeto por los materiales, el aprovechamiento responsable de la madera y la convicción de que nuestras manos deben crear, pero también cuidar.</p>
<h2>El camino continúa</h2>
<p>Desde entonces, han pasado muchos años, muchas horas de taller, aprendizajes, dificultades y momentos que han marcado mi camino. También llegaron reconocimientos que agradezco profundamente, pero que nunca han cambiado lo esencial: sigo siendo aquel joven que quería descubrir cómo se construían los instrumentos.</p>
<p>Hoy, la luthería es mucho más que mi profesión. Es mi forma de expresarme, de conectar con la música, con la historia y con la naturaleza. Es una manera de dejar algo de mí en cada trabajo y de seguir aprendiendo de un oficio que nunca deja de sorprenderme.</p>
<p>Y, al final, todo sigue teniendo el mismo origen: la curiosidad, las ganas de crear y el respeto por aquello que nos inspira.</p>
<p><strong>Soy Ginés. Soy Vael de Ginés. Y esta es mi historia.</strong></p>`,
  actions: `<a class="btn" href="${contactUrl('Visita al taller')}">Visitar el taller ${icons.arrow}</a><a class="link-arrow" href="#proceso">Conocer el proceso ${icons.arrow}</a>`,
  image: 'assets/img/taller-cabecera.jpg',
  alt: 'Ginés Martínez revisando el filete de una guitarra en construcción en el taller',
  caption: 'Ginés Martínez · Luthier',
  portrait: true,
  focus: '50% 8%',
  className: 'page-hero--long'
})}

<section class="section section--warm">
  <div class="container quote-block reveal">
    <span class="quote-block__mark">“</span>
    <blockquote>La artesanía está en cada decisión, en el silencio del taller y en el respeto absoluto al alma de la madera.</blockquote>
    <cite>Ginés Martínez · Luthier</cite>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">Cómo trabajo</p>
        <h2 class="h2">Tres cosas que no<br><em>negocio nunca.</em></h2>
      </div>
    </div>
    <div class="feature-list feature-list--3">
      <div class="feature reveal">
        <span class="feature__num">01 / Conocimiento</span>
        <h3>El oficio, primero</h3>
        <p>Conocer la madera, la acústica y el comportamiento de cada material permite tomar decisiones con criterio. La técnica está al servicio del instrumento, no al revés.</p>
      </div>
      <div class="feature reveal" data-delay="1">
        <span class="feature__num">02 / Materiales</span>
        <h3>Maderas con historia</h3>
        <p>Selecciono y estaciono las maderas durante años. Su densidad, veta y elasticidad determinan cómo se aprovecha cada pieza y qué voz puede llegar a tener.</p>
      </div>
      <div class="feature reveal" data-delay="2">
        <span class="feature__num">03 / Personas</span>
        <h3>Cada músico, un proyecto</h3>
        <p>Escucho antes de construir. La conversación con quien va a tocar el instrumento es tan importante como el diseño o la elección de la madera.</p>
      </div>
    </div>
  </div>
</section>

<section class="section section--cream" id="proceso">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">El proceso artesanal</p>
        <h2 class="h2">Del primer boceto<br><em>a la primera nota.</em></h2>
        <p class="text-muted measure">Un camino sin atajos, en el que cada fase tiene un propósito y cada decisión deja huella en el resultado final.</p>
      </div>
    </div>
    <div class="process">
      <div class="process__media reveal">
        <img src="assets/img/workshop-1.jpg" alt="Cepillando una pieza de madera en el taller" loading="lazy">
      </div>
      <div class="process__list reveal" data-delay="1">
        <div class="process__step"><span class="process__num">01</span><div><h3>Conversación</h3><p>Conozco tu forma de tocar, tu repertorio, tus preferencias estéticas y lo que necesitas sentir con el instrumento.</p></div></div>
        <div class="process__step"><span class="process__num">02</span><div><h3>Diseño</h3><p>Definimos proporciones, maderas, ergonomía y detalles ornamentales. Trazamos el proyecto antes de tocar la madera.</p></div></div>
        <div class="process__step"><span class="process__num">03</span><div><h3>Selección</h3><p>Elegimos las piezas de madera que mejor responden al proyecto, valorando veta, densidad y estabilidad.</p></div></div>
        <div class="process__step"><span class="process__num">04</span><div><h3>Construcción</h3><p>Ensamblado a mano, ajuste de la arquitectura interna, barnizado y curado. El tiempo del taller no se acelera.</p></div></div>
        <div class="process__step"><span class="process__num">05</span><div><h3>Entrega</h3><p>Puesta a punto, comprobación de acción y entonación, y entrega con las recomendaciones de cuidado del instrumento.</p></div></div>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head">
      <div class="section-head__body">
        <p class="eyebrow">Dentro del taller</p>
        <h2 class="h2">Donde nace<br><em>cada instrumento.</em></h2>
      </div>
    </div>
    <div class="gallery-strip">
      <figure class="reveal">
        <img src="assets/img/taller-banco.jpg" alt="Ginés Martínez cepillando una pieza de madera en el banco de trabajo" loading="lazy" style="object-position:72% 50%">
        <figcaption>El banco de trabajo</figcaption>
      </figure>
      <figure class="reveal" data-delay="1">
        <img src="assets/img/taller-precision.jpg" alt="Mano del luthier con el anillo de Vael de Ginés trabajando la madera con un formón" loading="lazy" style="object-position:60% 50%">
        <figcaption>Precisión y paciencia</figcaption>
      </figure>
      <figure class="reveal" data-delay="2">
        <img src="assets/img/taller-herramientas.jpg" alt="Manos del luthier lijando a mano una pequeña pieza de madera" loading="lazy">
        <figcaption>Herramientas tradicionales</figcaption>
      </figure>
    </div>
  </div>
</section>

<section class="section section--cream" id="reconocimientos">
  <div class="container split">
    <div class="split__media reveal">
      <div class="split__frame">
        <div class="seals">
          <img class="seals__hf" src="assets/img/homofaber.webp" alt="Sello Recommended by Homo Faber Guide" width="240" height="240" sizes="(max-width: 780px) 40vw, 240px" loading="lazy">
          <img class="seals__murcia" src="assets/img/sello-artesania-murcia.png" alt="Logotipo de Artesanía Región de Murcia" width="180" height="247" sizes="(max-width: 780px) 34vw, 180px" loading="lazy">
          <img class="seals__ea" src="assets/img/sello-espana-artesana.png" alt="Logotipo de España Artesana" width="360" height="119" sizes="(max-width: 780px) 75vw, 360px" loading="lazy">
        </div>
      </div>
    </div>
    <div class="split__body reveal" data-delay="1">
      <p class="eyebrow">Reconocimientos</p>
      <h2 class="h2">La confianza se construye<br><em>con hechos.</em></h2>
      <p class="lead">Formar parte de Homo Faber, recibir el Premio Emprendimiento y los reconocimientos de España Artesana y Artesanía Región de Murcia son hitos que comparten un mismo origen: el trabajo bien hecho.</p>
      <div class="credentials credentials--stack">
        <div class="credential">
          <img src="assets/img/homofaber.webp" alt="" width="48" height="48" sizes="96px" loading="lazy">
          <div><strong>Homo Faber · Member</strong><span>Fundación Michelangelo · España</span></div>
        </div>
        <div class="credential">
          <img src="assets/img/sello-espana-artesana-icono.png" alt="" width="48" height="48" sizes="96px" loading="lazy">
          <div><strong>España Artesana</strong><span>Artesanía de autor</span></div>
        </div>
        <div class="credential">
          <img src="assets/img/sello-artesania-murcia-icono.png" alt="" width="48" height="48" sizes="96px" loading="lazy">
          <div><strong>Artesanía Región de Murcia</strong><span>Sello de artesanía regional</span></div>
        </div>
        <div class="credential">
          ${icons.diamond}
          <div><strong>Premio Emprendimiento</strong><span>Reconocimiento al oficio artesano</span></div>
        </div>
      </div>
      <p style="margin-top:30px"><a class="link-arrow" href="https://www.homofaber.com/es/discover/gines-martinez-102ray" target="_blank" rel="noopener">Ver perfil en Homo Faber ${icons.arrow}</a></p>
    </div>
  </div>
</section>

${ctaBand({
  title: 'Ven al taller,<br><em>hablemos sin prisa.</em>',
  text: 'Puedes visitarme con cita previa en Los Alcázares (Murcia). Verás las maderas, conocerás el proceso y podremos hablar de tu próximo instrumento con calma.',
  primary: `<a class="btn btn--light" href="${contactUrl('Visita al taller')}">Pedir cita ${icons.arrow}</a>`,
  secondary: `<a class="btn btn--ghost-light" href="podcast.html">Escuchar el podcast</a>`,
  image: 'assets/img/workshop-1.jpg'
})}
`;
