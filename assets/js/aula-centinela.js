/* Aula: avisa cuando se abren o se cierran las herramientas del navegador.
   Cada poco pide una vuelta al worker (aula-centinela-worker.js): si contesta «antes» pero no «después»,
   está detenido en «debugger» y las herramientas están abiertas. No mide la ventana, así que el zoom o
   las barras laterales no dan falsos avisos. Si el worker no se puede usar, se da por cerrado: un alumno
   nunca se queda sin vídeo por eso. Es disuasorio: desactivando los puntos de interrupción se evita. */

const CADA = 800;       // ms entre comprobaciones
const LIMITE = 1000;    // ms detenido para darlas por abiertas
const MARGEN = 250;     // ms extra para atender mensajes atrasados (equipo suspendido o muy cargado)
const PRIMERA = 5000;   // ms como mucho para el primer resultado (con las herramientas abiertas el worker tarda en arrancar)

/**
 * @param {(abiertas: boolean) => void} alCambiar
 * @returns {{ abiertas: () => boolean, lista: Promise<void> }} lista: ya hay un primer resultado.
 */
export function crearCentinela(alCambiar) {
  let abiertas = false;
  let id = 0;
  let inicio = 0;
  let espera = 0;
  let worker = null;
  let resolver;
  const lista = new Promise((r) => { resolver = r; });
  setTimeout(resolver, PRIMERA);

  const dictar = (valor) => {
    const cambia = valor !== abiertas;
    abiertas = valor;
    resolver();
    if (cambia) alCambiar(valor);
  };
  const preguntar = () => {
    if (document.hidden) { setTimeout(preguntar, CADA); return; }
    id += 1;
    worker.postMessage(id);
  };

  try {
    worker = new Worker(new URL('./aula-centinela-worker.js', import.meta.url));
  } catch {
    resolver();
    return { abiertas: () => false, lista };
  }
  worker.onerror = () => { clearTimeout(espera); dictar(false); };
  worker.onmessage = ({ data }) => {
    if (data.id !== id) return;
    if (data.fase === 'antes') {
      inicio = performance.now();
      espera = setTimeout(() => { espera = setTimeout(() => dictar(true), MARGEN); }, LIMITE);
      return;
    }
    clearTimeout(espera);
    // Una respuesta tardía no basta para darlas por cerradas (puede ser «Reanudar»): se vuelve a preguntar.
    if (abiertas && performance.now() - inicio >= LIMITE) { preguntar(); return; }
    dictar(false);
    setTimeout(preguntar, CADA);
  };
  preguntar();
  return { abiertas: () => abiertas, lista };
}
