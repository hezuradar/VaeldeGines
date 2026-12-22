/* Cursos (cursos.html): reseñas de los alumnos bajo la ficha de cada curso.
   - Se leen en directo de Firestore con la API REST (sin SDK ni sesión): primero ajustes/cursos
     ({ resenas: bool }, el interruptor del panel) y, si está activado, las reseñas visibles
     (resenas, visible == true). Las reglas solo dejan leer sin sesión las visibles.
   - Cada curso con reseñas muestra la media, el número de valoraciones y un carrusel horizontal.
   - Sin JavaScript, con el interruptor apagado o si algo falla, la sección no aparece.
   La configuración pública (projectId, apiKey) es la de analytics-config.js, que carga después:
   por eso se espera a DOMContentLoaded. */
(function () {
  'use strict';

  const MAX_RESENAS = 1000;
  const fechaCorta = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
  const numero = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const el = (tag, props, children) => {
    const node = Object.assign(document.createElement(tag), props || {});
    (children || []).forEach((c) => node.append(c));
    return node;
  };

  /** Valor simple de un campo de la API REST de Firestore. */
  function valor(campo) {
    if (!campo) return undefined;
    if ('stringValue' in campo) return campo.stringValue;
    if ('integerValue' in campo) return Number(campo.integerValue);
    if ('booleanValue' in campo) return campo.booleanValue;
    if ('timestampValue' in campo) return new Date(campo.timestampValue);
    return undefined;
  }

  async function cargar(cfg) {
    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents`;
    const key = `?key=${encodeURIComponent(cfg.apiKey)}`;
    const ajuste = await fetch(`${base}/ajustes/cursos${key}`);
    if (!ajuste.ok) return [];
    const datos = await ajuste.json();
    if (valor((datos.fields || {}).resenas) !== true) return [];
    const res = await fetch(`${base}:runQuery${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId: 'resenas' }],
        where: { fieldFilter: { field: { fieldPath: 'visible' }, op: 'EQUAL', value: { booleanValue: true } } },
        limit: MAX_RESENAS
      } })
    });
    if (!res.ok) return [];
    return (await res.json())
      .filter((r) => r && r.document)
      .map((r) => {
        const f = r.document.fields || {};
        return { cursoId: valor(f.cursoId), nombre: valor(f.nombre), estrellas: valor(f.estrellas), texto: valor(f.texto), fecha: valor(f.fecha) };
      })
      .filter((r) => typeof r.cursoId === 'string' && Number.isInteger(r.estrellas) && r.estrellas >= 1 && r.estrellas <= 5 && typeof r.texto === 'string' && r.texto.trim());
  }

  function estrellas(nota, etiqueta) {
    const node = el('span', { className: 'stars' });
    node.style.setProperty('--rating', String(nota));
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', etiqueta);
    return node;
  }

  function tarjeta(r) {
    const pie = [el('strong', { textContent: String(r.nombre || 'Alumno del taller').slice(0, 60) })];
    if (r.fecha instanceof Date && !Number.isNaN(r.fecha.getTime())) pie.push(el('span', { textContent: fechaCorta.format(r.fecha) }));
    return el('figure', { className: 'review-card' }, [
      estrellas(r.estrellas, `${r.estrellas} de 5 estrellas`),
      el('blockquote', { className: 'review-card__text', textContent: r.texto.trim().slice(0, 1000) }),
      el('figcaption', { className: 'review-card__by' }, pie)
    ]);
  }

  function flecha(clase, etiqueta, d) {
    const b = el('button', { type: 'button', className: `course-reviews__arrow ${clase}` });
    b.setAttribute('aria-label', etiqueta);
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${d}"/></svg>`;
    return b;
  }

  function pintar(caja, lista, titulo) {
    const media = lista.reduce((s, r) => s + r.estrellas, 0) / lista.length;
    const n = lista.length;
    const track = el('div', { className: 'course-reviews__track', tabIndex: 0 }, lista.map(tarjeta));
    track.setAttribute('role', 'region');
    track.setAttribute('aria-label', `Opiniones de los alumnos sobre ${titulo}`);
    const prev = flecha('course-reviews__arrow--prev', 'Opiniones anteriores', 'M15 5l-7 7 7 7');
    const next = flecha('course-reviews__arrow--next', 'Más opiniones', 'M9 5l7 7-7 7');
    const nav = el('div', { className: 'course-reviews__nav' }, [prev, next]);

    caja.replaceChildren(
      el('div', { className: 'course-reviews__head' }, [
        el('div', { className: 'course-reviews__score' }, [
          el('p', { className: 'eyebrow', textContent: 'Valoración de los alumnos' }),
          el('div', { className: 'course-reviews__summary' }, [
            el('strong', { className: 'course-reviews__avg', textContent: numero.format(media) }),
            estrellas(media, `Media: ${numero.format(media)} de 5 estrellas`),
            el('span', { className: 'course-reviews__count', textContent: `${n} ${n === 1 ? 'valoración' : 'valoraciones'}` })
          ])
        ]),
        nav
      ]),
      track
    );

    const paso = () => Math.max(track.clientWidth * 0.85, 260);
    const actualizar = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      nav.hidden = max <= 0;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    };
    prev.addEventListener('click', () => track.scrollBy({ left: -paso(), behavior: 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: paso(), behavior: 'smooth' }));
    track.addEventListener('scroll', () => requestAnimationFrame(actualizar), { passive: true });
    window.addEventListener('resize', actualizar, { passive: true });
    caja.hidden = false;
    requestAnimationFrame(actualizar);
  }

  async function init() {
    const cajas = Array.from(document.querySelectorAll('[data-course-reviews]'));
    const cfg = window.VAEL_ANALYTICS;
    if (!cajas.length || !cfg || !cfg.projectId || !cfg.apiKey || !window.fetch) return;
    let resenas;
    try { resenas = await cargar(cfg); } catch { return; }
    cajas.forEach((caja) => {
      const lista = resenas.filter((r) => r.cursoId === caja.dataset.courseReviews)
        .sort((a, b) => (b.fecha instanceof Date ? b.fecha.getTime() : 0) - (a.fecha instanceof Date ? a.fecha.getTime() : 0));
      if (lista.length) pintar(caja, lista, caja.dataset.courseTitle || 'el curso');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
