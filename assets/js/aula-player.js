/* Reproductor del aula: un único reproductor con controles propios y básicos (reproducir/pausa,
   barra de avance, tiempo, volumen y pantalla completa) para YouTube, Vimeo y archivos .mp4/.webm.
   - Una capa transparente tapa siempre el vídeo incrustado: no se puede pulsar el logotipo, el título
     ni «Ver en YouTube/Vimeo», y no hay menú contextual ni enlace al vídeo original.
   - Antes de empezar y al terminar, una portada opaca oculta la miniatura y el título del proveedor.
   Lo usa assets/js/aula.js. */

const YT_API = 'https://www.youtube.com/iframe_api';
const VIMEO_API = 'https://player.vimeo.com/api/player.js';
const SEEK_STEP = 5;          // segundos con las flechas
const HIDE_AFTER = 2600;      // ms sin mover el ratón para ocultar los controles
const TICK = 250;             // ms entre actualizaciones de la barra de avance

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  exitFull: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>'
};

const scripts = new Map();
function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = src;
      tag.async = true;
      tag.onload = resolve;
      tag.onerror = () => { scripts.delete(src); reject(new Error('No se ha podido cargar el reproductor.')); };
      document.head.append(tag);
    }));
  }
  return scripts.get(src);
}

let ytReady = null;
function youtubeApi() {
  if (!ytReady) {
    ytReady = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) { resolve(window.YT); return; }
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (typeof previous === 'function') previous(); resolve(window.YT); };
      loadScript(YT_API).catch((e) => { ytReady = null; reject(e); });
    });
  }
  return ytReady;
}

function make(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

function formatTime(total) {
  const s = Math.max(0, Math.floor(Number(total) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const hideFrame = (frame) => {
  if (!frame) return;
  frame.setAttribute('tabindex', '-1');
  frame.setAttribute('aria-hidden', 'true');
};

/* ---------- Motores: misma interfaz para los tres tipos ---------- */
// Cada motor recibe el contenedor y avisa con emit('state'|'time'|'ready'|'error', valor).

function fileEngine(host, video, emit) {
  const node = make('video', 'vp__media', {
    playsinline: '', preload: 'metadata', controlslist: 'nodownload noplaybackrate noremoteplayback',
    disablepictureinpicture: '', disableremoteplayback: ''
  });
  node.src = video.src;
  host.append(node);
  node.addEventListener('loadedmetadata', () => emit('ready'));
  node.addEventListener('playing', () => emit('state', 'playing'));
  node.addEventListener('pause', () => { if (!node.ended) emit('state', 'paused'); });
  node.addEventListener('ended', () => emit('state', 'ended'));
  node.addEventListener('waiting', () => emit('state', 'buffering'));
  node.addEventListener('timeupdate', () => emit('time'));
  node.addEventListener('error', () => emit('error'));
  return {
    play: () => node.play().catch(() => emit('state', 'paused')),
    pause: () => node.pause(),
    seek: (s) => { node.currentTime = s; },
    time: () => node.currentTime || 0,
    duration: () => (Number.isFinite(node.duration) ? node.duration : 0),
    setVolume: (v) => { node.volume = v; },
    setMuted: (m) => { node.muted = m; },
    destroy: () => { node.pause(); node.removeAttribute('src'); node.load(); }
  };
}

function youtubeEngine(host, video, emit) {
  const target = make('div', 'vp__media');
  host.append(target);
  let player = null;
  let gone = false;
  youtubeApi().then((YT) => {
    if (gone) return;
    player = new YT.Player(target, {
      host: 'https://www.youtube-nocookie.com',
      videoId: video.id,
      playerVars: {
        controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1,
        modestbranding: 1, cc_load_policy: 0, origin: location.origin
      },
      events: {
        onReady: () => { hideFrame(player.getIframe()); emit('ready'); },
        onStateChange: (e) => {
          const map = { 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering' };
          if (e.data in map) emit('state', map[e.data]);
        },
        onError: () => emit('error')
      }
    });
  }).catch(() => emit('error'));
  const call = (fn, ...args) => (player && typeof player[fn] === 'function' ? player[fn](...args) : undefined);
  return {
    play: () => call('playVideo'),
    pause: () => call('pauseVideo'),
    seek: (s) => call('seekTo', s, true),
    time: () => call('getCurrentTime') || 0,
    duration: () => call('getDuration') || 0,
    setVolume: (v) => call('setVolume', Math.round(v * 100)),
    setMuted: (m) => call(m ? 'mute' : 'unMute'),
    destroy: () => { gone = true; call('destroy'); }
  };
}

function vimeoEngine(host, video, emit) {
  const target = make('div', 'vp__media');
  host.append(target);
  let player = null;
  let gone = false;
  let current = 0;
  let total = 0;
  loadScript(VIMEO_API).then(() => {
    if (gone) return;
    player = new window.Vimeo.Player(target, {
      url: `https://vimeo.com/${video.id}${video.hash ? `/${video.hash}` : ''}`,
      controls: false, title: false, byline: false, portrait: false, dnt: true,
      keyboard: false, pip: false, playsinline: true
    });
    player.ready()
      .then(() => { hideFrame(target.querySelector('iframe')); return player.getDuration(); })
      .then((d) => { total = d; emit('ready'); })
      .catch(() => emit('error'));
    player.on('play', () => emit('state', 'playing'));
    player.on('pause', () => emit('state', 'paused'));
    player.on('ended', () => emit('state', 'ended'));
    player.on('bufferstart', () => emit('state', 'buffering'));
    player.on('bufferend', () => emit('state', 'playing'));
    player.on('timeupdate', (d) => { current = d.seconds; total = d.duration || total; emit('time'); });
    player.on('error', () => emit('error'));
  }).catch(() => emit('error'));
  const call = (fn, ...args) => (player ? player[fn](...args).catch(() => {}) : undefined);
  return {
    play: () => call('play'),
    pause: () => call('pause'),
    seek: (s) => { current = s; call('setCurrentTime', s); },
    time: () => current,
    duration: () => total,
    setVolume: (v) => call('setVolume', v),
    setMuted: (m) => call('setMuted', m),
    destroy: () => { gone = true; if (player) player.destroy().catch(() => {}); }
  };
}

const ENGINES = { archivo: fileEngine, youtube: youtubeEngine, vimeo: vimeoEngine };

/* ---------- Interfaz ---------- */

function buildUi(title) {
  const root = make('div', 'vp is-cover', { role: 'region', 'aria-label': `Reproductor: ${title}`, tabindex: '0' });
  const stage = make('div', 'vp__stage');
  const shield = make('div', 'vp__shield', { 'aria-hidden': 'true' });
  const cover = make('div', 'vp__cover');
  const big = make('button', 'vp__big', { type: 'button', 'aria-label': 'Reproducir' });
  big.innerHTML = ICON.play;
  const coverTitle = make('p', 'vp__title');
  coverTitle.textContent = title;
  cover.append(big, coverTitle);
  const notice = make('p', 'vp__notice', { role: 'status' });
  const bar = make('div', 'vp__bar');
  const playBtn = make('button', 'vp__btn', { type: 'button', 'aria-label': 'Reproducir' });
  playBtn.innerHTML = ICON.play;
  const seek = make('input', 'vp__seek', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Avance del vídeo' });
  const clock = make('span', 'vp__time');
  clock.textContent = '0:00 / 0:00';
  const muteBtn = make('button', 'vp__btn', { type: 'button', 'aria-label': 'Silenciar' });
  muteBtn.innerHTML = ICON.volume;
  const volume = make('input', 'vp__volume', { type: 'range', min: '0', max: '100', step: '5', value: '100', 'aria-label': 'Volumen' });
  const fullBtn = make('button', 'vp__btn', { type: 'button', 'aria-label': 'Pantalla completa' });
  fullBtn.innerHTML = ICON.full;
  bar.append(playBtn, seek, clock, muteBtn, volume, fullBtn);
  root.append(stage, shield, cover, notice, bar);
  return { root, stage, shield, big, notice, playBtn, seek, clock, muteBtn, volume, fullBtn };
}

/**
 * Crea el reproductor del aula para un vídeo ya validado con parseVideo().
 * @param {{tipo: string, id?: string, hash?: string, src?: string}} video
 * @param {string} title Título de la lección (accesible y en la portada).
 * @param {number} [desde] Segundo en el que empieza al pulsar reproducir.
 * @returns {{element: HTMLElement, time: () => number, destroy: () => void}}
 */
export function createPlayer(video, title, desde = 0) {
  const ui = buildUi(title);
  const { root } = ui;
  const canFull = Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  ui.fullBtn.hidden = !canFull;

  let state = 'cover';      // cover | playing | paused | buffering | ended
  let started = false;
  let pendiente = desde;    // salto al punto guardado, en la primera reproducción
  let seeking = false;
  let muted = false;
  let timer = 0;
  let hideTimer = 0;
  let engine = null;

  const paint = () => {
    if (!engine) return;
    const d = engine.duration();
    const t = engine.time();
    if (!seeking && d > 0) ui.seek.value = String(Math.round((t / d) * 1000));
    ui.seek.style.setProperty('--vp-progress', `${Number(ui.seek.value) / 10}%`);
    if (!seeking) ui.clock.textContent = `${formatTime(t)} / ${formatTime(d)}`;
  };

  const showControls = () => {
    root.classList.remove('is-idle');
    clearTimeout(hideTimer);
    if (state === 'playing') hideTimer = setTimeout(() => root.classList.add('is-idle'), HIDE_AFTER);
  };

  const setState = (value) => {
    state = value;
    if (value === 'playing') {
      started = true;
      if (pendiente > 0) { engine.seek(pendiente); pendiente = 0; }
    }
    if (value === 'ended') started = false;
    const playing = value === 'playing' || value === 'buffering';
    root.classList.toggle('is-cover', !started);
    root.classList.toggle('is-paused', value === 'paused');
    root.classList.toggle('is-buffering', value === 'buffering');
    ui.big.setAttribute('aria-label', value === 'ended' ? 'Volver a ver' : 'Reproducir');
    ui.playBtn.innerHTML = playing ? ICON.pause : ICON.play;
    ui.playBtn.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    clearInterval(timer);
    if (value === 'playing') timer = setInterval(paint, TICK);
    if (value === 'ended') { engine.pause(); engine.seek(0); }
    paint();
    showControls();
  };

  const emit = (type, value) => {
    if (type === 'ready') { root.classList.add('is-ready'); paint(); }
    else if (type === 'time') paint();
    else if (type === 'state') setState(value);
    else if (type === 'error') {
      ui.notice.textContent = 'Este vídeo no está disponible ahora mismo. Avisa al taller, por favor.';
      root.classList.add('has-error');
    }
  };

  engine = ENGINES[video.tipo](ui.stage, video, emit);

  const toggle = () => {
    if (state === 'playing' || state === 'buffering') engine.pause();
    else engine.play();
    root.focus({ preventScroll: true });
  };

  const isFull = () => (document.fullscreenElement || document.webkitFullscreenElement) === root;
  const toggleFull = () => {
    if (!canFull) return;
    if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  };
  const onFullChange = () => {
    const full = isFull();
    ui.fullBtn.innerHTML = full ? ICON.exitFull : ICON.full;
    ui.fullBtn.setAttribute('aria-label', full ? 'Salir de pantalla completa' : 'Pantalla completa');
    root.classList.toggle('is-full', full);
  };
  document.addEventListener('fullscreenchange', onFullChange);
  document.addEventListener('webkitfullscreenchange', onFullChange);

  const setMuted = (value) => {
    muted = value;
    engine.setMuted(value);
    ui.muteBtn.innerHTML = value ? ICON.muted : ICON.volume;
    ui.muteBtn.setAttribute('aria-label', value ? 'Activar el sonido' : 'Silenciar');
  };

  const seekBy = (delta) => {
    const d = engine.duration();
    engine.seek(Math.min(Math.max(engine.time() + delta, 0), d || 0));
    setTimeout(paint, 80);
  };

  ui.big.addEventListener('click', toggle);
  // En la portada, pulsar en cualquier punto también reproduce.
  ui.big.parentElement.addEventListener('click', (e) => { if (e.target !== ui.big && !ui.big.contains(e.target)) toggle(); });
  ui.playBtn.addEventListener('click', toggle);
  ui.shield.addEventListener('click', toggle);
  ui.shield.addEventListener('dblclick', toggleFull);
  ui.fullBtn.addEventListener('click', toggleFull);
  ui.muteBtn.addEventListener('click', () => setMuted(!muted));
  ui.volume.addEventListener('input', () => {
    const v = Number(ui.volume.value) / 100;
    engine.setVolume(v);
    if (muted !== (v === 0)) setMuted(v === 0);
  });
  ui.seek.addEventListener('input', () => {
    seeking = true;
    const d = engine.duration();
    ui.seek.style.setProperty('--vp-progress', `${Number(ui.seek.value) / 10}%`);
    ui.clock.textContent = `${formatTime((Number(ui.seek.value) / 1000) * d)} / ${formatTime(d)}`;
  });
  ui.seek.addEventListener('change', () => {
    engine.seek((Number(ui.seek.value) / 1000) * engine.duration());
    seeking = false;
  });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('mousemove', showControls);
  root.addEventListener('focusin', showControls);
  root.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;   // los deslizadores usan sus propias flechas
    const key = e.key.toLowerCase();
    const onButton = e.target instanceof HTMLButtonElement;
    if ((key === ' ' && !onButton) || key === 'k') { e.preventDefault(); toggle(); }
    else if (key === 'arrowright') { e.preventDefault(); seekBy(SEEK_STEP); }
    else if (key === 'arrowleft') { e.preventDefault(); seekBy(-SEEK_STEP); }
    else if (key === 'f') { e.preventDefault(); toggleFull(); }
    else if (key === 'm') { e.preventDefault(); setMuted(!muted); }
    showControls();
  });

  return {
    element: root,
    time: () => pendiente || engine.time(),
    destroy: () => {
      clearInterval(timer);
      clearTimeout(hideTimer);
      document.removeEventListener('fullscreenchange', onFullChange);
      document.removeEventListener('webkitfullscreenchange', onFullChange);
      engine.destroy();
    }
  };
}
