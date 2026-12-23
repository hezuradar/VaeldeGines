/* Aula de alumnos (aula.html). Módulo ES independiente de main.js.
   - Inicio de sesión con Firebase Authentication (las cuentas las crea el taller desde /admin).
   - Ficha del alumno: Firestore alumnos/{uid} → { nombre, email, activo, accesos: { cursoId: { desde, hasta|null } } }.
   - Vídeos: Firestore cursosContenido/{cursoId} → { videos: [{ titulo, url, descripcion }], documentos: […] }.
   - Documentación: se descarga por partes de cursosArchivos/{cursoId}/partes (curso-docs.js).
     Las reglas solo dejan leerlos con acceso vigente; si no, Firestore responde «permission-denied».
   - Las lecciones vistas se recuerdan solo en este navegador (localStorage), sin datos personales. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { parseVideo } from './video-embed.js';
import { createPlayer } from './aula-player.js';
import { leerDocumentos, descargarDocumento, formatoTamano, extension } from './curso-docs.js';
import { initResena } from './aula-resena.js';
import { initBloqueo } from './aula-bloqueo.js';
import { crearCentinela } from './aula-centinela.js';

initBloqueo();

const $ = (sel, root = document) => root.querySelector(sel);
const auth = getAuth(initializeApp(firebaseConfig));
const db = getFirestore();
const CURSOS = new Map(JSON.parse($('#aula-cursos').textContent || '[]').map((c) => [c.id, c]));
const VISTO_KEY = 'vdg-aula-visto';
const fecha = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

let alumno = null;   // ficha de Firestore del usuario con sesión
let accesos = [];    // [{ id, curso, hasta: Date|null, vigente }]

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

function show(view) {
  document.querySelectorAll('[data-aula-view]').forEach((v) => { v.hidden = v.dataset.aulaView !== view; });
  window.scrollTo({ top: 0 });
}

function status(message, type = 'info') {
  const node = $('[data-aula-status]');
  node.textContent = message;
  node.dataset.type = type;
}

function friendlyError(error) {
  const code = String((error && error.code) || '');
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'Correo o contraseña incorrectos.';
  if (code.includes('user-disabled')) return 'Esta cuenta está desactivada. Escribe al taller para reactivarla.';
  if (code.includes('too-many-requests')) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if (code.includes('permission-denied')) return 'No tienes acceso a este contenido.';
  if (code.includes('not-found')) return 'Este documento no está disponible ahora mismo. Avisa al taller, por favor.';
  if (/unavailable|network/.test(code)) return 'Sin conexión. Comprueba tu red e inténtalo de nuevo.';
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
}

const resena = initResena({ db, auth, friendlyError });

/* ---------- Progreso (solo en este navegador) ---------- */

function leerVistos() {
  try { return JSON.parse(localStorage.getItem(VISTO_KEY) || '{}') || {}; } catch { return {}; }
}

function vistos(cursoId) {
  const todos = leerVistos();
  const mios = todos[auth.currentUser ? auth.currentUser.uid : ''] || {};
  return new Set(mios[cursoId] || []);
}

function marcarVisto(cursoId, index) {
  if (!auth.currentUser) return;
  const uid = auth.currentUser.uid;
  const todos = leerVistos();
  const mios = todos[uid] || {};
  const lista = new Set(mios[cursoId] || []);
  lista.add(index);
  const next = { ...todos, [uid]: { ...mios, [cursoId]: [...lista] } };
  try { localStorage.setItem(VISTO_KEY, JSON.stringify(next)); } catch { /* almacenamiento lleno o bloqueado */ }
}

/* ---------- Perfil ---------- */

function leerAccesos(data) {
  const ahora = Date.now();
  return Object.entries((data && data.accesos) || {}).map(([id, a]) => {
    const hasta = a && a.hasta && typeof a.hasta.toDate === 'function' ? a.hasta.toDate() : null;
    return { id, curso: CURSOS.get(id) || { id, titulo: id, subtitulo: '', imagen: 'assets/img/craft-plane.jpg', lecciones: 0 }, hasta, vigente: data.activo === true && (!hasta || hasta.getTime() > ahora) };
  }).sort((a, b) => Number(b.vigente) - Number(a.vigente) || a.curso.titulo.localeCompare(b.curso.titulo, 'es'));
}

function tarjeta(a) {
  const total = a.curso.lecciones;
  const hechas = vistos(a.id).size;
  const estado = a.vigente
    ? (a.hasta ? `Acceso hasta el ${fecha.format(a.hasta)}` : 'Acceso sin caducidad')
    : (alumno.activo !== true ? 'Cuenta en pausa' : `Acceso caducado el ${fecha.format(a.hasta)}`);
  const body = el('div', { className: 'aula-card__body' }, [
    el('span', { className: `aula-card__estado${a.vigente ? '' : ' is-off'}`, textContent: estado }),
    el('h3', { textContent: a.curso.titulo }),
    ...(a.curso.subtitulo ? [el('p', { className: 'text-muted', textContent: a.curso.subtitulo })] : []),
    ...(a.vigente && total ? [el('p', { className: 'aula-card__progreso', textContent: `${Math.min(hechas, total)} de ${total} lecciones vistas` })] : [])
  ]);
  const media = el('div', { className: 'aula-card__media' }, [el('img', { src: a.curso.imagen, alt: '', loading: 'lazy', width: 480, height: 360 })]);
  if (!a.vigente) return el('article', { className: 'aula-card is-off' }, [media, body]);
  const link = el('a', { className: 'aula-card__link', href: `#curso/${encodeURIComponent(a.id)}`, textContent: 'Ver el curso' });
  link.setAttribute('aria-label', `Ver el curso ${a.curso.titulo}`);
  body.append(link);
  return el('article', { className: 'aula-card' }, [media, body]);
}

function renderPerfil() {
  $('[data-aula-nombre]').textContent = (alumno && alumno.nombre) || 'alumno';
  $('[data-aula-email]').textContent = auth.currentUser.email;
  $('[data-aula-vacio]').hidden = accesos.length > 0;
  $('[data-aula-cursos]').replaceChildren(...accesos.map(tarjeta));
  show('perfil');
}

/* ---------- Curso ---------- */

function parrafos(texto) {
  return String(texto || '').split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => el('p', { textContent: p }));
}

// Reproductor activo: se destruye al cambiar de lección o salir del curso (para el vídeo y sus temporizadores).
let player = null;
function vaciarReproductor(...contenido) {
  if (player) { player.destroy(); player = null; }
  $('[data-curso-player]').replaceChildren(...contenido);
}

// Con las herramientas del navegador abiertas no hay vídeo en la página: al cerrarlas vuelve por donde iba.
const AVISO_HERRAMIENTAS = 'Cierra las herramientas del navegador para seguir viendo la lección.';
let leccion = null;           // { cursoId, videos, index, desde } de la lección abierta
let cursoEnEspera = false;    // se intentó abrir un curso con las herramientas abiertas
const centinela = crearCentinela((abiertas) => {
  if (abiertas) {
    if (!leccion) return;
    if (player) leccion = { ...leccion, desde: player.time() };
    mostrarAvisoHerramientas();
  } else if (cursoEnEspera) route();
  else if (leccion) reproducir(leccion.cursoId, leccion.videos, leccion.index, leccion.desde);
});

function mostrarAvisoHerramientas() {
  vaciarReproductor(el('p', { className: 'aula-player__error', textContent: AVISO_HERRAMIENTAS }));
}

function reproducir(cursoId, videos, index, desde = 0) {
  leccion = { cursoId, videos, index, desde };
  const v = videos[index];
  const video = parseVideo(v.url);
  const titulo = v.titulo || `Lección ${index + 1}`;
  if (centinela.abiertas()) {
    mostrarAvisoHerramientas();
  } else if (video) {
    vaciarReproductor();
    player = createPlayer(video, titulo, desde);
    $('[data-curso-player]').append(player.element);
  } else {
    vaciarReproductor(el('p', { className: 'aula-player__error', textContent: 'Este vídeo no está disponible ahora mismo. Avisa al taller, por favor.' }));
  }
  $('[data-curso-leccion]').textContent = `${index + 1}. ${titulo}`;
  $('[data-curso-texto]').replaceChildren(...parrafos(v.descripcion));
  marcarVisto(cursoId, index);
  pintarLecciones(cursoId, videos, index);
}

function pintarLecciones(cursoId, videos, actual) {
  const hechas = vistos(cursoId);
  $('[data-curso-progreso]').textContent = `· ${Math.min(hechas.size, videos.length)}/${videos.length}`;
  $('[data-curso-lecciones]').replaceChildren(...videos.map((v, i) => {
    const boton = el('button', { type: 'button', className: `aula-leccion${i === actual ? ' is-current' : ''}${hechas.has(i) ? ' is-done' : ''}` }, [
      el('span', { className: 'aula-leccion__num', textContent: String(i + 1).padStart(2, '0') }),
      el('span', { className: 'aula-leccion__title', textContent: v.titulo || `Lección ${i + 1}` }),
      el('span', { className: 'sr-only', textContent: hechas.has(i) ? ' (vista)' : '' })
    ]);
    if (i === actual) boton.setAttribute('aria-current', 'true');
    boton.addEventListener('click', () => { reproducir(cursoId, videos, i); $('[data-curso-player]').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    return el('li', {}, [boton]);
  }));
}

async function descargar(cursoId, d, boton) {
  const texto = boton.querySelector('.aula-doc__accion');
  boton.disabled = true;
  status(`Preparando «${d.titulo}»…`);
  try {
    await descargarDocumento(db, cursoId, d, (n, total) => { if (total > 1) texto.textContent = `${Math.round((n / total) * 100)} %`; });
    status('');
  } catch (error) {
    status(friendlyError(error), 'error');
  } finally {
    boton.disabled = false;
    texto.textContent = 'Descargar';
  }
}

function pintarDocumentos(cursoId, documentos) {
  $('[data-curso-docs-wrap]').hidden = !documentos.length;
  $('[data-curso-docs]').replaceChildren(...documentos.map((d) => {
    const boton = el('button', { type: 'button', className: 'aula-doc' }, [
      el('span', { className: 'aula-doc__ext', textContent: (extension(d.nombre) || 'doc').slice(0, 4), ariaHidden: 'true' }),
      el('span', { className: 'aula-doc__info' }, [
        el('span', { className: 'aula-doc__titulo', textContent: d.titulo }),
        el('span', { className: 'aula-doc__meta', textContent: `${d.nombre} · ${formatoTamano(d.tamano)}` })
      ]),
      el('span', { className: 'aula-doc__accion', textContent: 'Descargar' })
    ]);
    boton.setAttribute('aria-label', `Descargar ${d.titulo} (${formatoTamano(d.tamano)})`);
    boton.addEventListener('click', () => descargar(cursoId, d, boton));
    return el('li', {}, [boton]);
  }));
}

async function abrirCurso(cursoId) {
  const acceso = accesos.find((a) => a.id === cursoId && a.vigente);
  if (!acceso) { status('No tienes acceso activo a ese curso.', 'error'); location.hash = ''; return; }
  status('Cargando el curso…');
  await centinela.lista;
  if (centinela.abiertas()) {   // ni siquiera se piden los enlaces
    cursoEnEspera = true;
    renderPerfil();
    status(AVISO_HERRAMIENTAS, 'error');
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'cursosContenido', cursoId));
    const videos = (snap.exists() && Array.isArray(snap.data().videos) ? snap.data().videos : []).filter((v) => v && v.url);
    $('[data-curso-titulo]').textContent = acceso.curso.titulo;
    $('[data-curso-subtitulo]').textContent = acceso.curso.subtitulo || '';
    pintarDocumentos(cursoId, leerDocumentos(snap.exists() ? snap.data() : null));
    resena.abrir(cursoId, alumno && alumno.nombre);
    status('');
    show('curso');
    if (!videos.length) {
      leccion = null;
      vaciarReproductor(el('p', { className: 'aula-player__error', textContent: 'Las lecciones de este curso se están preparando. Vuelve pronto.' }));
      $('[data-curso-leccion]').textContent = '';
      $('[data-curso-texto]').replaceChildren();
      $('[data-curso-lecciones]').replaceChildren();
      $('[data-curso-progreso]').textContent = '';
      return;
    }
    const hechas = vistos(cursoId);
    const siguiente = videos.findIndex((_, i) => !hechas.has(i));
    reproducir(cursoId, videos, siguiente >= 0 ? siguiente : 0);
  } catch (error) {
    status(friendlyError(error), 'error');
    location.hash = '';
  }
}

function route() {
  cursoEnEspera = false;
  if (!auth.currentUser) return;
  const match = location.hash.match(/^#curso\/([a-z0-9-]+)$/);
  if (match) { abrirCurso(match[1]); return; }
  leccion = null;
  vaciarReproductor();   // para el vídeo al volver
  renderPerfil();
}

/* ---------- Sesión ---------- */

onAuthStateChanged(auth, async (user) => {
  alumno = null;
  accesos = [];
  leccion = null;
  cursoEnEspera = false;
  vaciarReproductor();
  if (!user) { show('login'); return; }
  show('cargando');
  try {
    const snap = await getDoc(doc(db, 'alumnos', user.uid));
    alumno = snap.exists() ? snap.data() : { activo: true, accesos: {} };
    accesos = leerAccesos(alumno);
    status('');
    route();
  } catch (error) {
    status(friendlyError(error), 'error');
    show('login');
  }
});

$('[data-aula-login]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#aula-email').value.trim();
  const password = $('#aula-password').value;
  if (!email || !password) { status('Escribe tu correo y tu contraseña.', 'error'); return; }
  status('Entrando…');
  try {
    await signInWithEmailAndPassword(auth, email, password);
    $('#aula-password').value = '';
  } catch (error) {
    status(friendlyError(error), 'error');
  }
});

async function enviarClave(email) {
  try {
    await sendPasswordResetEmail(auth, email);
    status(`Te hemos enviado un correo a ${email} para poner una contraseña nueva. Revisa también la carpeta de spam.`, 'ok');
  } catch (error) {
    status(friendlyError(error), 'error');
  }
}

$('[data-aula-olvido]').addEventListener('click', () => {
  const email = $('#aula-email').value.trim();
  if (!email) { status('Escribe primero tu correo y vuelve a pulsar.', 'error'); $('#aula-email').focus(); return; }
  enviarClave(email);
});
$('[data-aula-clave]').addEventListener('click', () => enviarClave(auth.currentUser.email));
$('[data-aula-salir]').addEventListener('click', () => { location.hash = ''; status(''); signOut(auth); });
$('[data-aula-volver]').addEventListener('click', () => { location.hash = ''; });
window.addEventListener('hashchange', route);
