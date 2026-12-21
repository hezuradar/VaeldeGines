/* Vídeos de los cursos: convierte el enlace que pega el taller en el reproductor adecuado.
   Lo usan el aula de alumnos (assets/js/aula.js) y el panel (admin/cursos.js) para validar.
   Admite YouTube (vídeos «no listados»), Vimeo (también privados con enlace), Google Drive
   (archivo compartido «cualquiera con el enlace») y archivos de vídeo directos (https .mp4/.webm). */

const YOUTUBE = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d{6,12})(?:\/([\da-f]{6,20}))?(?:[?&]h=([\da-f]{6,20}))?/i;
const DRIVE = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/i;
const FILE = /^https:\/\/[^\s"'<>]+\.(?:mp4|webm|m4v|mov)(?:[?#][^\s"'<>]*)?$/i;

/**
 * Describe un enlace de vídeo.
 * @param {string} url
 * @returns {{tipo: 'youtube'|'vimeo'|'drive'|'archivo', src: string} | null}
 */
export function parseVideo(url) {
  const value = String(url || '').trim();
  if (!/^https:\/\//i.test(value)) return null;
  const yt = value.match(YOUTUBE);
  if (yt) return { tipo: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1` };
  const vimeo = value.match(VIMEO);
  if (vimeo) {
    const hash = vimeo[2] || vimeo[3];
    return { tipo: 'vimeo', src: `https://player.vimeo.com/video/${vimeo[1]}?dnt=1${hash ? `&h=${hash}` : ''}` };
  }
  const drive = value.match(DRIVE);
  if (drive) return { tipo: 'drive', src: `https://drive.google.com/file/d/${drive[1]}/preview` };
  if (FILE.test(value)) return { tipo: 'archivo', src: value };
  return null;
}

/**
 * Crea el reproductor (iframe o <video>) para un vídeo ya validado.
 * @param {{tipo: string, src: string}} video
 * @param {string} title Título accesible del reproductor.
 * @returns {HTMLElement}
 */
export function videoElement(video, title) {
  if (video.tipo === 'archivo') {
    const node = document.createElement('video');
    Object.assign(node, { src: video.src, controls: true, preload: 'metadata', playsInline: true });
    node.setAttribute('controlsList', 'nodownload');
    node.setAttribute('aria-label', title);
    node.addEventListener('contextmenu', (e) => e.preventDefault());
    return node;
  }
  const frame = document.createElement('iframe');
  Object.assign(frame, { src: video.src, title, allowFullscreen: true, loading: 'lazy' });
  frame.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
  frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  return frame;
}
