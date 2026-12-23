/* Aula: bloquea los accesos habituales a las herramientas del navegador (F12, inspeccionar, consola,
   ver código fuente, guardar la página) y el menú contextual.
   Es solo disuasorio: el menú del propio navegador no se puede bloquear desde una página, así que
   quien sepa abrirlo por ahí sigue pudiendo ver el identificador del vídeo.
   En los campos de texto se permite el menú contextual (pegar la contraseña, corrector…). */

const CON_MAYUS = new Set(['KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE']);   // Ctrl+Mayús (Windows/Linux)
const CON_OPCION = new Set(['KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyU']); // Cmd+Opción (Mac)
const SOLO_CTRL = new Set(['KeyU', 'KeyS']);                            // código fuente y guardar

/** ¿Es un atajo que abre las herramientas, el código fuente o guarda la página? */
export function esAtajoBloqueado(e) {
  if (e.key === 'F12' || e.code === 'F12') return true;
  if (e.ctrlKey && e.altKey) return false;   // AltGr: escribe caracteres como € o @
  if (e.ctrlKey && e.shiftKey) return CON_MAYUS.has(e.code);
  if (e.metaKey && e.altKey) return CON_OPCION.has(e.code);
  return (e.ctrlKey || e.metaKey) && !e.shiftKey && SOLO_CTRL.has(e.code);
}

const esCampo = (nodo) => nodo instanceof Element && Boolean(nodo.closest('input, textarea'));

export function initBloqueo() {
  window.addEventListener('keydown', (e) => {
    if (!esAtajoBloqueado(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  window.addEventListener('contextmenu', (e) => { if (!esCampo(e.target)) e.preventDefault(); }, true);
}
