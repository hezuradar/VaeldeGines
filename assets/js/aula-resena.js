/* Aula → «Tu valoración del curso»: el alumno puntúa el curso de 1 a 5 estrellas y deja un texto.
   Firestore resenas/{cursoId}__{uid} → { cursoId, uid, nombre, estrellas, texto, fecha, visible }.
   Las reglas solo dejan escribirla con acceso vigente al curso. Si el taller la oculta desde el panel
   (visible: false), el alumno puede editarla o borrarla, pero no volver a mostrarla.
   Las reseñas visibles se muestran en cursos.html (main.js) si el panel tiene activada esa opción. */
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const MIN_TEXTO = 10;
const MAX_TEXTO = 1000;

const $ = (sel) => document.querySelector(sel);

/** «Ana María López García» → «Ana María L.»: nombre propuesto para mostrar en la web. */
function nombrePublico(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '';
  if (partes.length === 1) return partes[0].slice(0, 60);
  const apellido = partes.length > 2 ? partes[partes.length - 2] : partes[1];
  const nombres = partes.length > 2 ? partes.slice(0, -2) : [partes[0]];
  return `${nombres.join(' ')} ${apellido.charAt(0).toUpperCase()}.`.slice(0, 60);
}

export function initResena({ db, auth, friendlyError }) {
  const form = $('[data-resena-form]');
  const texto = $('#resena-texto');
  const nombre = $('#resena-nombre');
  const borrar = $('[data-resena-borrar]');
  const enviar = $('[data-resena-enviar]');
  const cuenta = $('[data-resena-cuenta]');
  let cursoId = null;
  let guardada = null;   // datos de la reseña guardada o null

  const estado = (mensaje, tipo = 'info') => {
    const node = $('[data-resena-estado]');
    node.textContent = mensaje;
    node.dataset.type = tipo;
  };
  const ref = () => doc(db, 'resenas', `${cursoId}__${auth.currentUser.uid}`);
  const contar = () => { cuenta.textContent = `${texto.value.length}/${MAX_TEXTO}`; };
  const nota = () => { const n = estrellas(); $('[data-resena-nota]').textContent = n ? `${n} de 5` : ''; };
  const estrellas = () => Number((form.querySelector('input[name="estrellas"]:checked') || {}).value || 0);

  function pintar(nombrePorDefecto) {
    form.reset();
    const d = guardada;
    if (d) form.querySelector(`input[name="estrellas"][value="${d.estrellas}"]`).checked = true;
    nombre.value = d ? d.nombre : nombrePublico(nombrePorDefecto);
    texto.value = d ? d.texto : '';
    borrar.hidden = !d;
    enviar.textContent = d ? 'Guardar los cambios' : 'Publicar mi valoración';
    contar();
    nota();
    if (d && d.visible === false) estado('El taller ha ocultado esta valoración en la web. Si tienes dudas, escribe a luthier@vaeldegines.com.', 'info');
  }

  async function abrir(id, nombrePorDefecto) {
    cursoId = id;
    guardada = null;
    estado('');
    pintar(nombrePorDefecto);
    try {
      const snap = await getDoc(ref());
      if (cursoId !== id) return;
      guardada = snap.exists() ? snap.data() : null;
      pintar(nombrePorDefecto);
    } catch (error) {
      estado(friendlyError(error), 'error');
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = {
      cursoId,
      uid: auth.currentUser.uid,
      nombre: nombre.value.trim().slice(0, 60),
      estrellas: estrellas(),
      texto: texto.value.trim().slice(0, MAX_TEXTO),
      fecha: serverTimestamp(),
      visible: guardada ? guardada.visible !== false : true
    };
    if (!datos.estrellas) { estado('Elige de 1 a 5 estrellas.', 'error'); form.querySelector('input[name="estrellas"]').focus(); return; }
    if (!datos.nombre) { estado('Escribe el nombre que se mostrará.', 'error'); nombre.focus(); return; }
    if (datos.texto.length < MIN_TEXTO) { estado(`Cuéntanos un poco más (al menos ${MIN_TEXTO} caracteres).`, 'error'); texto.focus(); return; }
    enviar.disabled = true;
    estado('Guardando…');
    try {
      await setDoc(ref(), datos);
      const nueva = !guardada;
      guardada = { ...datos, fecha: new Date() };
      borrar.hidden = false;
      enviar.textContent = 'Guardar los cambios';
      estado(nueva ? '¡Gracias! Tu valoración se ha publicado.' : 'Tu valoración se ha actualizado.', 'ok');
    } catch (error) {
      estado(friendlyError(error), 'error');
    } finally {
      enviar.disabled = false;
    }
  });

  borrar.addEventListener('click', async () => {
    if (!window.confirm('¿Borrar tu valoración de este curso?')) return;
    try {
      await deleteDoc(ref());
      guardada = null;
      pintar(nombre.value);
      estado('Tu valoración se ha borrado.', 'ok');
    } catch (error) {
      estado(friendlyError(error), 'error');
    }
  });

  texto.addEventListener('input', contar);
  form.addEventListener('change', nota);
  return { abrir };
}
