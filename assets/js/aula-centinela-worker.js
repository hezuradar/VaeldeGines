/* Worker de aula-centinela.js. «debugger» solo detiene la ejecución si las herramientas del navegador
   están abiertas; al estar en un worker, la página del alumno nunca se congela. No quitar esa línea. */
self.onmessage = (e) => {
  self.postMessage({ id: e.data, fase: 'antes' });
  debugger; // eslint-disable-line no-debugger
  self.postMessage({ id: e.data, fase: 'despues' });
};
