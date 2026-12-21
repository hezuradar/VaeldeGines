/* =========================================================
   VAEL DE GINÉS — Interacciones
   ========================================================= */
(function () {
  'use strict';

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Header al hacer scroll ---------- */
  const header = $('.site-header');
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 12);
    requestAnimationFrame(onScroll); // primera lectura tras el pintado: evita un reflow forzado al cargar
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Barra de progreso de lectura ---------- */
  const progress = $('#scrollProgress');
  if (progress) {
    const updateProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      progress.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    };
    requestAnimationFrame(updateProgress);
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
  }

  /* ---------- Menú móvil ---------- */
  const nav = $('.nav');
  const toggle = $('.menu-toggle');

  const closeNav = () => {
    if (!nav || !toggle) return;
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menú');
    document.body.style.overflow = '';
    $$('.nav__item.is-open').forEach((item) => item.classList.remove('is-open'));
  };

  if (nav && toggle) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      document.body.style.overflow = open ? 'hidden' : '';
    });

    // Acordeones del menú (solo móvil)
    $$('.nav__item.has-menu > .nav__link').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (window.matchMedia('(max-width: 1024px)').matches) {
          e.preventDefault();
          const item = btn.parentElement;
          const isOpen = item.classList.contains('is-open');
          $$('.nav__item.is-open').forEach((i) => i.classList.remove('is-open'));
          item.classList.toggle('is-open', !isOpen);
        }
      });
    });

    // Cerrar al pulsar un enlace real
    $$('.nav a').forEach((a) => {
      a.addEventListener('click', () => {
        // El enlace padre de un submenú solo despliega; no cierra el panel.
        if (a.classList.contains('nav__link') && a.parentElement.classList.contains('has-menu')) return;
        if (window.matchMedia('(max-width: 1024px)').matches) closeNav();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeNav();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024) closeNav();
    });
  }

  /* ---------- Animaciones de entrada ---------- */
  const revealEls = $$('.reveal');
  if (revealEls.length) {
    if (!('IntersectionObserver' in window) || prefersReduced) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
      revealEls.forEach((el) => io.observe(el));
    }
  }

  /* ---------- Compromiso: rama que crece, ráfaga de viento y pictogramas ----------
     El HTML llega en su estado final; aquí se «arma» (todo a cero) y se anima al
     entrar en pantalla. Con «reducir movimiento» o sin soporte, no se toca nada. */
  const eco = $('[data-eco]');
  if (eco && !prefersReduced && window.requestAnimationFrame && 'IntersectionObserver' in window) {
    const ECO_TREES_MS = 2400;     // rama y contador de árboles
    const ECO_CO2_DELAY = 500;     // la ráfaga entra un poco después
    const ECO_CO2_MS = 2200;
    const ECO_TOTAL_MS = ECO_CO2_DELAY + ECO_CO2_MS;
    const ECO_CHART_MS = 1600;     // aparición escalonada de los pictogramas

    const clamp = (v) => Math.min(1, Math.max(0, v));
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const backOut = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
    const format = (v, d) => (d ? v.toFixed(d).replace('.', ',') : String(Math.round(v)));

    const counters = $$('[data-eco-count]', eco).map((el) => ({
      el, value: Number(el.dataset.value) || 0, decimals: Number(el.dataset.decimals) || 0
    }));
    const twigs = $$('.eco-branch path[pathLength]', eco).map((el) => ({
      el, from: Number(el.dataset.from) || 0, to: Number(el.dataset.to) || 1
    }));
    const leaves = $$('.eco-leaf', eco).map((el) => ({ el, at: Number(el.dataset.at) || 0 }));
    const [trees, co2] = counters;

    const render = (elapsed) => {
      const tTrees = clamp(elapsed / ECO_TREES_MS);
      const tCo2 = clamp((elapsed - ECO_CO2_DELAY) / ECO_CO2_MS);

      // Árboles: el número sube mientras la rama crece y brotan las hojas.
      if (trees) trees.el.textContent = format(trees.value * easeOut(tTrees), trees.decimals);
      twigs.forEach(({ el, from, to }) => {
        el.style.strokeDashoffset = String(1 - easeOut(clamp((tTrees - from) / (to - from))));
      });
      leaves.forEach(({ el, at }) => {
        const s = tTrees <= at ? 0 : backOut(clamp((tTrees - at) / .16));
        el.setAttribute('transform', `scale(${s.toFixed(3)})`);
      });

      // CO₂: la cifra llega «soplada» por la ráfaga, desenfocada y desplazada.
      if (co2) {
        const e = easeOut(tCo2);
        co2.el.textContent = format(co2.value * e, co2.decimals);
        co2.el.style.opacity = String(clamp(tCo2 * 4));
        co2.el.style.transform = `translateX(${(-30 * (1 - e)).toFixed(1)}px) skewX(${(-14 * (1 - e)).toFixed(1)}deg)`;
        co2.el.style.filter = `blur(${(5 * (1 - e)).toFixed(2)}px)`;
      }

      // La foto recupera color y luz al ritmo de los datos.
      eco.style.setProperty('--grow', easeInOut(clamp(elapsed / ECO_TOTAL_MS)).toFixed(3));
    };

    const finish = () => {
      render(ECO_TOTAL_MS);
      if (co2) ['opacity', 'transform', 'filter'].forEach((p) => co2.el.style.removeProperty(p));
      eco.style.removeProperty('--grow');
      eco.classList.add('is-charted');
      window.setTimeout(() => eco.classList.add('is-done'), ECO_CHART_MS);
    };

    const play = () => {
      eco.classList.add('is-playing');
      const start = performance.now();
      const tick = (now) => {
        const elapsed = now - start;
        if (elapsed >= ECO_TOTAL_MS) { finish(); return; }
        render(elapsed);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    eco.classList.add('is-armed');
    render(0);
    const ecoObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      ecoObserver.disconnect();
      play();
    }, { threshold: .35 });
    ecoObserver.observe(eco);
  }

  /* ---------- Patrocinadores del podcast: carrusel continuo (siempre en movimiento) ---------- */
  const sponsors = $('.sponsors');
  if (sponsors && !prefersReduced) {
    const track = $('.sponsors__track', sponsors);
    const viewport = $('.sponsors__viewport', sponsors);
    const SPEED = 40;          // píxeles por segundo
    const RESIZE_DELAY = 200;  // ms de espera tras redimensionar antes de recalcular
    const originals = $$('.sponsor', track);
    // Copia oculta a lectores de pantalla y al teclado.
    const makeCopy = (item) => {
      const copy = item.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      $$('a', copy).forEach((a) => a.setAttribute('tabindex', '-1'));
      // Las imágenes diferidas no llegan a cargarse si entran moviéndose en una caja recortada.
      $$('img', copy).forEach((img) => { img.loading = 'eager'; });
      return copy;
    };
    let builtFor = 0;
    // La cinta son dos mitades iguales (se desplaza un -50 %) y cada mitad ocupa al menos
    // el ancho visible, para que el bucle no deje huecos aunque haya pocos patrocinadores.
    const build = () => {
      const width = viewport.clientWidth;
      if (!width || width === builtFor) return;
      $$('.sponsor[aria-hidden="true"]', track).forEach((copy) => copy.remove());
      sponsors.classList.add('is-marquee');   // una sola fila: se mide el ancho de la lista
      const listWidth = track.scrollWidth;
      if (!listWidth) return;                 // aún sin maquetar: se reintenta al redimensionar
      builtFor = width;
      const setsPerHalf = Math.max(1, Math.ceil(width / listWidth));
      for (let i = 1; i < setsPerHalf * 2; i += 1) {
        originals.forEach((item) => track.appendChild(makeCopy(item)));
      }
      sponsors.style.setProperty('--sponsors-time', `${Math.round(track.scrollWidth / 2 / SPEED)}s`);
    };
    const start = () => requestAnimationFrame(() => {
      build();
      let resizeTimer;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(build, RESIZE_DELAY);
      });
      // Botón para detener el movimiento (WCAG 2.2.2): en móvil no hay «pasar el ratón».
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'sponsors__toggle';
      const label = () => {
        const paused = sponsors.classList.contains('is-paused');
        toggle.textContent = paused ? '▶ Reanudar' : '❚❚ Pausar';
        toggle.setAttribute('aria-pressed', String(paused));
      };
      toggle.addEventListener('click', () => { sponsors.classList.toggle('is-paused'); label(); });
      label();
      $('.sponsors__title', sponsors).appendChild(toggle);
    });
    // Se mide con las fuentes ya cargadas para no equivocarse con el ancho.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(start, start);
    else start();
  }

  /* ---------- Testimonios ---------- */
  const testimonialTrack = $('.testimonial-track');
  if (testimonialTrack) {
    const slides = $$('.testimonial-slide', testimonialTrack);
    const dotsWrap = $('.testimonial-dots');
    let index = 0;
    let timer;

    slides.forEach((slide, i) => slide.classList.toggle('is-active', i === 0));

    if (dotsWrap) {
      slides.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', `Testimonio ${i + 1}`);
        if (i === 0) {
          dot.classList.add('is-active');
          dot.setAttribute('aria-current', 'true');
        }
        dot.addEventListener('click', () => go(i));
        dotsWrap.appendChild(dot);
      });
    }

    function go(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach((slide, j) => slide.classList.toggle('is-active', j === index));
      $$('.testimonial-dots button').forEach((d, j) => {
        const on = j === index;
        d.classList.toggle('is-active', on);
        if (on) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      restart();
    }
    function restart() {
      clearInterval(timer);
      if (!prefersReduced) timer = setInterval(() => go(index + 1), 6000);
    }

    const prev = $('[data-testimonial="prev"]');
    const next = $('[data-testimonial="next"]');
    if (prev) prev.addEventListener('click', () => go(index - 1));
    if (next) next.addEventListener('click', () => go(index + 1));
    restart();
  }

  /* ---------- Tabs ---------- */
  $$('[data-tabs]').forEach((group) => {
    const buttons = $$('[data-tab]', group);
    const panels = $$('.tabs__panel', group);
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => {
          b.classList.toggle('is-active', b === btn);
          b.setAttribute('aria-selected', String(b === btn));
        });
        panels.forEach((p) => p.classList.toggle('is-active', p.id === btn.dataset.tab));
      });
    });
  });

  /* ---------- Galería de producto ---------- */
  const gallery = $('[data-gallery]');
  if (gallery) {
    const main = $('.gallery__main img', gallery);
    const thumbs = $$('.gallery__thumb', gallery);
    thumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => {
        const img = $('img', thumb);
        if (!img || !main) return;
        main.src = img.dataset.full || img.src;
        if (img.srcset) main.srcset = img.srcset; else main.removeAttribute('srcset');
        main.alt = img.alt;
        thumbs.forEach((t) => t.classList.toggle('is-active', t === thumb));
      });
    });
  }

  /* ---------- Galerías de instrumentos: foto ampliable en modal ---------- */
  $$('.instrument-gallery').forEach((gallery) => {
    $$('figure', gallery).forEach((figure) => {
      const openLightbox = () => {
        const img = $('img', figure);
        if (!img) return;
        let overlay = document.querySelector('.instrument-lightbox');
        const render = () => {
          const lightImg = overlay ? overlay.querySelector('img') : null;
          if (!lightImg) return;
          lightImg.src = img.src;
          lightImg.alt = img.alt;
        };
        if (!overlay) {
          overlay = document.createElement('div');
          overlay.className = 'instrument-lightbox';
          overlay.setAttribute('role', 'dialog');
          overlay.setAttribute('aria-modal', 'true');
          overlay.setAttribute('aria-label', 'Foto ampliada del instrumento');
          const lightImg = document.createElement('img');
          lightImg.alt = img.alt;
          overlay.appendChild(lightImg);
          const close = document.createElement('button');
          close.type = 'button';
          close.className = 'instrument-lightbox__close';
          close.setAttribute('aria-label', 'Cerrar la foto ampliada');
          close.textContent = '×';
          const closeLight = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
          close.addEventListener('click', closeLight);
          overlay.addEventListener('click', (e) => { if (e.target === overlay) closeLight(); });
          document.body.appendChild(overlay);
          const onKey = (e) => { if (e.key === 'Escape') closeLight(); };
          document.addEventListener('keydown', onKey);
        }
        render();
      };
      figure.addEventListener('click', openLightbox);
      figure.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(); } });
      figure.setAttribute('tabindex', '0');
      figure.setAttribute('aria-label', `Ampliar foto: ${$('img', figure)?.alt || 'instrumento'}`);
    });
  });

  /* ---------- Tienda: filtros y orden ---------- */
  const shop = $('[data-shop]');
  if (shop) {
    const cards = $$('.product-card', shop);
    const count = $('[data-count]', shop);
    const empty = $('[data-empty]', shop);
    const sort = $('[data-sort]', shop);
    const grid = $('.product-grid', shop);
    // Dos grupos de filtros que se combinan: categoría y disponibilidad.
    const groups = [
      { buttons: $$('[data-filter]', shop), key: 'filter', field: 'category' },
      { buttons: $$('[data-availability-filter]', shop), key: 'availabilityFilter', field: 'availability' }
    ];
    const selected = { category: 'all', availability: 'all' };

    const applyFilters = () => {
      let visible = 0;
      cards.forEach((card) => {
        const match = Object.entries(selected)
          .every(([field, value]) => value === 'all' || card.dataset[field] === value);
        card.classList.toggle('is-hidden', !match);
        if (match) visible++;
      });
      if (count) count.textContent = visible;
      if (empty) empty.hidden = visible > 0;
    };

    groups.forEach(({ buttons, key, field }) => {
      buttons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.classList.contains('is-active')));
        btn.addEventListener('click', () => {
          buttons.forEach((b) => {
            b.classList.toggle('is-active', b === btn);
            b.setAttribute('aria-pressed', String(b === btn));
          });
          selected[field] = btn.dataset[key];
          applyFilters();
        });
      });
    });

    if (sort && grid) {
      sort.addEventListener('change', () => {
        const mode = sort.value;
        // Las piezas con el precio oculto (data-price vacío) van siempre al final.
        const priceOf = (card, empty) => (card.dataset.price === '' ? empty : Number(card.dataset.price));
        const sorted = [...cards].sort((a, b) => {
          if (mode === 'price-asc') return (priceOf(a, Infinity) - priceOf(b, Infinity)) || 0;
          if (mode === 'price-desc') return (priceOf(b, -Infinity) - priceOf(a, -Infinity)) || 0;
          return a.dataset.name.localeCompare(b.dataset.name, 'es');
        });
        sorted.forEach((card) => grid.appendChild(card));
      });
    }

    applyFilters();
  }

  /* ---------- Blog: filtros ---------- */
  const blogFilter = $('[data-blog-filters]');
  if (blogFilter) {
    const chips = $$('.chip', blogFilter);
    const posts = $$('[data-post]');
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.toggle('is-active', c === chip));
        const value = chip.dataset.blogFilter;
        posts.forEach((post) => {
          post.style.display = (value === 'all' || post.dataset.post === value) ? '' : 'none';
        });
      });
    });
  }

  /* ---------- Formularios: envío real al correo del taller ---------- */
  const formNotice = (form, text, isError) => {
    const notice = form.classList.contains('newsletter')
      ? $('small', form)
      : $('.form__success', form);
    if (!notice) return;
    notice.textContent = text;
    notice.setAttribute('role', 'status');
    notice.setAttribute('tabindex', '-1');
    notice.classList.toggle('is-error', !!isError);
    if (!form.classList.contains('newsletter')) form.classList.add('is-sent');
    notice.focus?.();
  };

  $$('form[data-contact-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const button = $('button[type="submit"]', form);
      if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
      formNotice(form, 'Enviando…', false);

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' }
        });
        const raw = await response.text();
        let data = {};
        try { data = JSON.parse(raw); } catch (e) { /* respuesta no JSON */ }
        if (!response.ok) throw new Error(data.error || data.message || raw.slice(0, 140) || ('HTTP ' + response.status));
        if (data.success === 'false' || data.error) throw new Error(data.error || data.message || 'No se pudo enviar');
        form.reset();
        formNotice(form, form.classList.contains('newsletter')
          ? 'Suscripción registrada. Gracias por seguir el taller.'
          : 'Gracias por escribir. Te responderé personalmente en un plazo de 24–48 h laborables.', false);
      } catch (error) {
        const reason = error && error.message ? String(error.message) : 'desconocido';
        console.error('Error al enviar el formulario:', reason);
        formNotice(form, 'No se ha podido enviar (' + reason + '). Escríbeme a vaeldeginesweb@gmail.com o llama al +34 609 302 713.', true);
      } finally {
        if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
      }
    });
  });

  /* ---------- Cursos: ventana de compra (datos del comprador → correo del taller) ---------- */
  const buyModal = $('#cursoCompra');
  if (buyModal && typeof buyModal.showModal === 'function') {
    const buyForm = $('[data-buy-form]', buyModal);
    const buyNotice = $('.form__success', buyForm);
    const buyDone = $('[data-buy-done]', buyModal);
    const buyDoneText = $('[data-buy-done-text]', buyModal);
    const buyPay = $('[data-buy-pay]', buyModal);
    const buyField = (name) => buyForm.elements.namedItem(name);
    const fillText = (sel, text) => $$(sel, buyModal).forEach((el) => { el.textContent = text; });
    const safePay = (url) => {
      try { return new URL(url).protocol === 'https:' ? url : ''; } catch (e) { return ''; }
    };
    let buyOpener = null;
    let buyPayUrl = '';

    const resetBuy = () => {
      buyForm.reset();
      buyForm.hidden = false;
      buyForm.classList.remove('is-sent');
      buyNotice.textContent = '';
      buyNotice.classList.remove('is-error');
      buyDone.hidden = true;
      buyPay.hidden = true;
    };

    $$('[data-curso-compra]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const { curso = '', titulo = '', precio = '', pago = '' } = link.dataset;
        buyOpener = link;
        buyPayUrl = safePay(pago);
        resetBuy();
        buyField('curso').value = titulo;
        buyField('cursoId').value = curso;
        buyField('precio').value = precio;
        buyField('_subject').value = 'Solicitud del curso «' + titulo + '» · Vael de Ginés';
        fillText('[data-buy-curso]', titulo);
        fillText('[data-buy-precio]', precio);
        fillText('[data-buy-accion]', buyPayUrl ? 'Comprar' : 'Solicitar');
        buyModal.showModal();
        buyField('nombre').focus();
      });
    });

    $$('[data-buy-close]', buyModal).forEach((btn) => btn.addEventListener('click', () => buyModal.close()));
    // Clic fuera de la tarjeta (en el fondo oscuro) = cerrar.
    buyModal.addEventListener('click', (e) => { if (e.target === buyModal) buyModal.close(); });
    buyModal.addEventListener('close', () => { if (buyOpener) buyOpener.focus(); });

    buyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!buyForm.checkValidity()) {
        buyForm.reportValidity();
        return;
      }
      const button = $('button[type="submit"]', buyForm);
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      buyNotice.classList.remove('is-error');
      buyNotice.textContent = 'Enviando…';
      buyForm.classList.add('is-sent');
      try {
        const response = await fetch(buyForm.action, {
          method: 'POST',
          body: new FormData(buyForm),
          headers: { Accept: 'application/json' }
        });
        const raw = await response.text();
        let data = {};
        try { data = JSON.parse(raw); } catch (err) { /* respuesta no JSON */ }
        if (!response.ok) throw new Error(data.error || data.message || ('HTTP ' + response.status));
        if (data.success === 'false' || data.error) throw new Error(data.error || data.message || 'No se pudo enviar');
        const nombre = buyField('nombre').value.trim();
        buyForm.hidden = true;
        buyDone.hidden = false;
        if (buyPayUrl) {
          buyPay.href = buyPayUrl;
          buyPay.hidden = false;
          buyDoneText.textContent = 'Gracias, ' + nombre + '. He recibido tus datos. Completa ahora el pago y, en cuanto lo reciba, te enviaré por correo tu usuario y contraseña del aula.';
        } else {
          buyDoneText.textContent = 'Gracias, ' + nombre + '. He recibido tu solicitud. Te escribiré en 24–48 h laborables con los pasos para el pago y tus datos de acceso al aula.';
        }
        buyDoneText.focus();
      } catch (error) {
        const reason = error && error.message ? String(error.message) : 'desconocido';
        buyNotice.classList.add('is-error');
        buyNotice.textContent = 'No se ha podido enviar (' + reason + '). Escríbeme a vaeldeginesweb@gmail.com o llama al +34 609 302 713.';
        buyNotice.focus();
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }

  /* ---------- Newsletter: alta directa en Firestore ---------- */
  let dbPromise = null;
  const newsletterDb = () => {
    if (!dbPromise) {
      dbPromise = Promise.all([
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'),
        import('../../admin/firebase-config.js')
      ]).then(([appMod, fsMod, cfg]) => {
        const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg.firebaseConfig);
        return { db: fsMod.getFirestore(app), fs: fsMod };
      });
    }
    return dbPromise;
  };

  $$('form[data-newsletter-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('input[type="email"]', form);
      if (!input || !input.checkValidity()) { input?.reportValidity(); return; }
      const small = $('small', form);
      const button = $('button[type="submit"]', form);
      const honeypot = $('input[name="web"]', form);
      // Campo trampa: solo lo rellenan los robots. Se simula el éxito sin guardar nada.
      if (honeypot && honeypot.value) {
        form.reset();
        if (small) small.textContent = 'Suscripción registrada. Gracias por seguir el taller.';
        return;
      }
      if (button) button.disabled = true;
      if (small) small.textContent = 'Registrando…';
      try {
        const { db, fs } = await newsletterDb();
        await fs.addDoc(fs.collection(db, 'newsletter'), {
          email: input.value.trim().toLowerCase(),
          fecha: fs.serverTimestamp()
        });
        form.reset();
        if (small) small.textContent = 'Suscripción registrada. Gracias por seguir el taller.';
      } catch (error) {
        console.error('Error al suscribir:', error);
        if (small) small.textContent = 'No se ha podido registrar. Inténtalo de nuevo más tarde.';
      } finally {
        if (button) button.disabled = false;
      }
    });
  });

  /* ---------- Newsletter: baja (baja.html) ---------- */
  const bajaBox = $('[data-baja]');
  if (bajaBox) {
    const title = $('[data-baja-title]', bajaBox);
    const show = (heading) => { if (title) title.innerHTML = heading; };

    // 1) Desde el enlace del correo (baja.html?id=…): un clic marca la suscripción como baja.
    const linkBox = $('[data-baja-link]', bajaBox);
    const linkText = $('[data-baja-text]', bajaBox);
    const confirmButton = $('[data-baja-confirm]', bajaBox);
    const id = new URLSearchParams(location.search).get('id') || '';
    if (linkBox && confirmButton && /^[A-Za-z0-9]{12,40}$/.test(id)) {
      linkBox.hidden = false;
      const intro = $('[data-baja-form-intro]', bajaBox);
      if (intro) intro.textContent = '¿Prefieres hacerlo con tu correo? Escríbelo y lo borraremos de la lista de la newsletter.';
      // Se pide un clic: los antivirus de correo abren los enlaces y no deben dar de baja a nadie.
      confirmButton.addEventListener('click', () => {
        confirmButton.disabled = true;
        if (linkText) linkText.textContent = 'Procesando tu baja…';
        newsletterDb()
          .then(({ db, fs }) => fs.updateDoc(fs.doc(db, 'newsletter', id), { estado: 'baja', fechaBaja: fs.serverTimestamp() }))
          .then(() => {
            confirmButton.remove();
            show('Te has dado<br><em>de baja.</em>');
            if (linkText) linkText.textContent = 'No volverás a recibir la newsletter del taller. Si ha sido un error, puedes suscribirte de nuevo desde el pie de cualquier página.';
          })
          .catch((error) => {
            const code = String((error && error.code) || '');
            console.error('Error al dar de baja:', code || error);
            if (linkText) {
              linkText.textContent = code.includes('not-found') || code.includes('permission')
                ? 'Este enlace ya no es válido o ya estabas dado de baja. Puedes usar tu correo aquí debajo.'
                : 'Ha fallado la conexión. Vuelve a intentarlo en unos minutos o usa tu correo aquí debajo.';
            }
            confirmButton.disabled = false;
          });
      });
    }

    // 2) Con el correo: el Apps Script de la newsletter borra esa dirección de la lista.
    const form = $('[data-baja-form]', bajaBox);
    if (form) {
      const msg = $('[data-baja-msg]', form);
      const say = (text, isError) => {
        if (!msg) return;
        msg.textContent = text;
        msg.classList.toggle('is-error', Boolean(isError));
      };
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = $('input[type="email"]', form);
        const button = $('button[type="submit"]', form);
        const trap = $('input[name="web"]', form);
        const endpoint = form.dataset.endpoint || '';
        if (!input || !input.checkValidity() || !input.value.trim()) { say('Escribe un correo electrónico válido.', true); input?.focus(); return; }
        if (!endpoint) { say('Ahora mismo no se puede tramitar. Escríbeme a luthier@vaeldegines.com y te daré de baja.', true); return; }
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        say('Procesando…');
        try {
          // text/plain: petición simple, sin preflight CORS (Apps Script no lo responde).
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'bajaEmail', email: input.value.trim(), web: trap ? trap.value : '' })
          });
          const data = await res.json().catch(() => ({}));
          if (!data.ok) throw new Error(data.error || 'No se ha podido completar la baja.');
          form.reset();
          show('Baja<br><em>completada.</em>');
          say('Si ese correo estaba en la lista de la newsletter, ya lo hemos borrado y no volverás a recibirla.');
        } catch (error) {
          console.error('Error en la baja por correo:', error);
          say(`${error && error.message ? error.message : 'Ha fallado la conexión.'} Si el problema sigue, escríbeme a luthier@vaeldegines.com.`, true);
        } finally {
          if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
        }
      });
    }
  }

  /* ---------- Limpieza de la antigua versión móvil separada ---------- */
  try { localStorage.removeItem('vdg-view'); } catch (e) { /* almacenamiento no disponible */ }

  /* ---------- Contacto: rellenar desde el enlace de origen ---------- */
  const interesSelect = $('#interes');
  if (interesSelect) {
    const params = new URLSearchParams(location.search);
    const interes = (params.get('interes') || '').slice(0, 60);
    const asunto = (params.get('asunto') || '').slice(0, 80);
    if (interes && $$('option', interesSelect).some((o) => o.value === interes)) interesSelect.value = interes;
    const message = $('#mensaje');
    if (asunto && message && !message.value) message.value = `Me interesa: ${asunto}.\n\n`;
  }

  /* ---------- Año actual ---------- */
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------- Subnavegación activa ---------- */
  const subnav = $('[data-subnav]');
  if (subnav && 'IntersectionObserver' in window) {
    const links = $$('a[href^="#"]', subnav);
    const sections = links
      .map((a) => document.getElementById(a.getAttribute('href').slice(1)))
      .filter(Boolean);
    if (sections.length) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id));
          }
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      sections.forEach((s) => observer.observe(s));
    }
  }
})();
