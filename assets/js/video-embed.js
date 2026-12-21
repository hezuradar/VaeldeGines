/* Vídeos de los cursos: reconoce el enlace que pega el taller.
   Lo usan el aula de alumnos (assets/js/aula-player.js vía aula.js) y el panel (admin/cursos.js) para validar.
   Admite YouTube (vídeos «no listados»), Vimeo (también privados con enlace) y archivos de vídeo directos
   (https .mp4/.webm). Google Drive no se admite: su visor no se puede controlar desde la web y muestra
   un botón para abrir el vídeo en Drive. */

const YOUTUBE = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d{6,12})(?:\/([\da-f]{6,20}))?(?:[?&]h=([\da-f]{6,20}))?/i;
const FILE = /^https:\/\/[^\s"'<>]+\.(?:mp4|webm|m4v|mov)(?:[?#][^\s"'<>]*)?$/i;

/**
 * Describe un enlace de vídeo.
 * @param {string} url
 * @returns {{tipo: 'youtube', id: string} | {tipo: 'vimeo', id: string, hash: string} | {tipo: 'archivo', src: string} | null}
 */
export function parseVideo(url) {
  const value = String(url || '').trim();
  if (!/^https:\/\//i.test(value)) return null;
  const yt = value.match(YOUTUBE);
  if (yt) return { tipo: 'youtube', id: yt[1] };
  const vimeo = value.match(VIMEO);
  if (vimeo) return { tipo: 'vimeo', id: vimeo[1], hash: vimeo[2] || vimeo[3] || '' };
  if (FILE.test(value)) return { tipo: 'archivo', src: value };
  return null;
}
