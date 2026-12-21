/* Alumnos de los cursos: cuentas del aula y acceso a cada curso.
   - La cuenta (correo + contraseña) se crea en Firebase Authentication desde el propio panel con
     una segunda instancia de Firebase en memoria, para no cerrar la sesión del administrador.
     Requiere tener activado en Firebase → Authentication → Settings → «Enable create (sign-up)».
   - La ficha vive en Firestore alumnos/{uid}:
     { nombre, email, telefono, notas, activo, accesos: { cursoId: { desde, hasta|null } }, creado, actualizado }
     Las reglas solo dejan escribirla al panel; el alumno solo puede leer la suya. */
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  initializeAuth, inMemoryPersistence, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  collection, getDocs, doc, setDoc, deleteDoc, serverTimestamp, Timestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { getCursos } from './cursos.js';

const $ = (id) => document.getElementById(id);
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const MIN_PASSWORD = 8;
const fecha = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

let ctx = null;
let alumnos = [];      // [{ uid, ...datos }]
let current = null;    // alumno abierto en el editor (null = nuevo)
let saving = false;
let altaAuth = null;   // Auth secundaria, solo para crear cuentas

const el = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
};

const aulaUrl = () => new URL('../aula.html', window.location.href).href;
const toDate = (ts) => (ts && typeof ts.toDate === 'function' ? ts.toDate() : null);
/** Fecha local AAAA-MM-DD para un <input type="date"> (sin pasar por UTC, que puede cambiar el día). */
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tituloCurso = (id) => (getCursos().find((c) => c.id === id) || { titulo: `${id} (borrado)` }).titulo;

function vigente(alumno, acceso) {
  const hasta = toDate(acceso && acceso.hasta);
  return alumno.activo !== false && (!hasta || hasta.getTime() > Date.now());
}

function authError(error) {
  const code = String((error && error.code) || '');
  if (code.includes('email-already-in-use')) return 'Ese correo ya tiene una cuenta en Firebase. Si es un alumno de la lista, ábrelo y añádele el curso. Si no está en la lista (ficha borrada, un alta que falló a medias o una cuenta creada por otra persona), bórrala en la consola de Firebase (Authentication → Users) y vuelve a crearlo aquí: así nadie más conoce su contraseña.';
  if (code.includes('admin-restricted-operation') || code.includes('operation-not-allowed')) return 'Firebase no deja crear cuentas desde el panel. En la consola de Firebase: Authentication → Settings → User actions → activa «Enable create (sign-up)» (y que esté activado el acceso con correo y contraseña).';
  if (code.includes('weak-password')) return `La contraseña es demasiado débil: usa al menos ${MIN_PASSWORD} caracteres.`;
  if (code.includes('invalid-email')) return 'El correo no es válido.';
  return ctx.friendlyError(error);
}

/* ---------- Listado ---------- */

function chips(alumno) {
  const entries = Object.entries(alumno.accesos || {});
  if (!entries.length) return [el('span', { className: 'adm-muted', textContent: 'Sin cursos' })];
  return entries.map(([id, a]) => {
    const hasta = toDate(a.hasta);
    const on = vigente(alumno, a);
    return el('span', {
      className: `nl-tag${on ? '' : ' nl-tag--warn'}`,
      textContent: `${tituloCurso(id)}${hasta ? ` · ${on ? 'hasta' : 'caducó'} ${fecha.format(hasta)}` : ''}`
    });
  });
}

function render() {
  const term = $('alSearch').value.trim().toLowerCase();
  const visibles = alumnos.filter((a) => !term || `${a.nombre} ${a.email} ${a.telefono || ''}`.toLowerCase().includes(term));
  $('alCount').textContent = String(alumnos.length);
  $('alEmpty').hidden = alumnos.length > 0;
  $('alTableWrap').hidden = alumnos.length === 0;
  $('alBody').replaceChildren(...visibles.map((a) => {
    const edit = el('button', { type: 'button', className: 'adm-btn adm-btn--sm adm-btn--ghost', textContent: 'Editar' });
    edit.addEventListener('click', () => open(a));
    const alta = toDate(a.creado);
    return el('tr', {}, [
      el('td', {}, [el('strong', { textContent: a.nombre || '—' }), el('br'), el('span', { className: 'adm-muted', textContent: a.email })]),
      el('td', {}, [el('div', { className: 'al-chips' }, chips(a))]),
      el('td', {}, [el('span', { className: `nl-badge nl-badge--${a.activo === false ? 'baja' : 'activo'}`, textContent: a.activo === false ? 'Desactivado' : 'Activo' })]),
      el('td', { textContent: alta ? fecha.format(alta) : '—' }),
      el('td', {}, [edit])
    ]);
  }));
}

export async function refreshAlumnos() {
  const snap = await getDocs(collection(ctx.db, 'alumnos'));
  alumnos = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
    .sort((a, b) => String(a.nombre || a.email).localeCompare(String(b.nombre || b.email), 'es'));
  render();
}

/* ---------- Editor ---------- */

/** Una fila por curso (los dados de alta y los que el alumno tenga aunque ya no existan). */
function renderAccesos(accesos) {
  const ids = [...new Set([...getCursos().map((c) => c.id), ...Object.keys(accesos)])];
  if (!ids.length) {
    $('al-accesos').replaceChildren(el('p', { className: 'adm-muted', textContent: 'Todavía no hay cursos. Da de alta uno en la pestaña «Cursos».' }));
    return;
  }
  $('al-accesos').replaceChildren(...ids.map((id) => {
    const acceso = accesos[id];
    const hasta = toDate(acceso && acceso.hasta);
    const check = el('input', { type: 'checkbox', checked: Boolean(acceso), value: id });
    check.dataset.curso = id;
    const date = el('input', { type: 'date', value: hasta ? isoLocal(hasta) : '', disabled: !acceso });
    date.dataset.hasta = id;
    date.setAttribute('aria-label', `Fecha de fin del acceso a ${tituloCurso(id)}`);
    check.addEventListener('change', () => { date.disabled = !check.checked; });
    return el('div', { className: 'al-acceso' }, [
      el('label', { className: 'al-acceso__curso' }, [check, el('span', { textContent: tituloCurso(id) })]),
      el('label', { className: 'al-acceso__fecha' }, [el('span', { textContent: 'Hasta' }), date])
    ]);
  }));
}

function open(alumno) {
  current = alumno;
  const nuevo = !alumno;
  $('alumnoEditorEyebrow').textContent = nuevo ? 'Nuevo alumno' : 'Editar alumno';
  $('alumnoEditorTitle').textContent = nuevo ? 'Alumno' : (alumno.nombre || alumno.email);
  $('al-nombre').value = nuevo ? '' : (alumno.nombre || '');
  $('al-email').value = nuevo ? '' : alumno.email;
  $('al-email').readOnly = !nuevo;
  $('al-telefono').value = nuevo ? '' : (alumno.telefono || '');
  $('al-notas').value = nuevo ? '' : (alumno.notas || '');
  $('al-password').value = '';
  $('al-password-field').hidden = !nuevo;
  $('al-reset-wrap').hidden = !nuevo;
  $('al-reset').checked = false;
  $('al-tools').hidden = nuevo;
  $('al-activo').checked = nuevo ? true : alumno.activo !== false;
  $('al-delete').hidden = nuevo;
  $('alumnoError').textContent = '';
  renderAccesos(nuevo ? {} : (alumno.accesos || {}));
  $('alumnoEditor').showModal();
  $('al-nombre').focus();
}

/** Accesos marcados en el formulario, conservando la fecha de alta de los que ya existían. */
function readAccesos() {
  const previos = (current && current.accesos) || {};
  return Object.fromEntries([...$('al-accesos').querySelectorAll('input[data-curso]')]
    .filter((c) => c.checked)
    .map((c) => {
      const id = c.dataset.curso;
      const value = $('al-accesos').querySelector(`input[data-hasta="${CSS.escape(id)}"]`).value;
      const hasta = value ? Timestamp.fromDate(new Date(`${value}T23:59:59`)) : null;
      return [id, { desde: (previos[id] && previos[id].desde) || Timestamp.now(), hasta }];
    }));
}

function generarClave() {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(bytes, (n) => letras[n % letras.length]).join('');
}

/** Crea la cuenta con una instancia aparte (en memoria) para no tocar la sesión del panel. */
async function crearCuenta(email, password) {
  if (!altaAuth) {
    const app = getApps().find((a) => a.name === 'altaAlumnos') || initializeApp(firebaseConfig, 'altaAlumnos');
    altaAuth = initializeAuth(app, { persistence: inMemoryPersistence });
  }
  const cred = await createUserWithEmailAndPassword(altaAuth, email, password);
  await signOut(altaAuth);
  return cred.user.uid;
}

function mostrarCredenciales(nombre, email, password) {
  $('alumnoCreadoTexto').value = `Hola ${nombre}:\n\nYa tienes acceso a tu aula del taller de Vael de Ginés.\n\nEntra en: ${aulaUrl()}\nUsuario: ${email}\nContraseña: ${password}\n\nDesde el aula puedes cambiar la contraseña cuando quieras.`;
  $('alumnoCreado').showModal();
}

async function save(e) {
  e.preventDefault();
  if (saving) return;
  const nombre = $('al-nombre').value.trim().slice(0, 80);
  const email = $('al-email').value.trim().toLowerCase();
  const password = $('al-password').value;
  $('alumnoError').textContent = '';
  if (!nombre) { $('alumnoError').textContent = 'Escribe el nombre del alumno.'; return; }
  if (!current && !EMAIL.test(email)) { $('alumnoError').textContent = 'Escribe un correo válido.'; return; }
  if (!current && password.length < MIN_PASSWORD) { $('alumnoError').textContent = `La contraseña inicial necesita al menos ${MIN_PASSWORD} caracteres (pulsa «Generar»).`; return; }
  if (!current && alumnos.some((a) => a.email === email)) { $('alumnoError').textContent = 'Ya hay un alumno con ese correo: ábrelo en la lista.'; return; }

  saving = true;
  $('al-save').disabled = true;
  $('al-save').textContent = 'Guardando…';
  try {
    const uid = current ? current.uid : await crearCuenta(email, password);
    const data = {
      nombre,
      email: current ? current.email : email,
      telefono: $('al-telefono').value.trim().slice(0, 30),
      notas: $('al-notas').value.trim().slice(0, 1000),
      activo: $('al-activo').checked,
      accesos: readAccesos(),
      creado: current && current.creado ? current.creado : serverTimestamp(),
      actualizado: serverTimestamp()
    };
    await setDoc(doc(ctx.db, 'alumnos', uid), data);
    if (!current && $('al-reset').checked) await sendPasswordResetEmail(ctx.auth, email).catch(() => {});
    $('alumnoEditor').close();
    await refreshAlumnos();
    ctx.setStatus(`Alumno «${nombre}» guardado.`, 'ok');
    if (!current) mostrarCredenciales(nombre, email, password);
  } catch (error) {
    $('alumnoError').textContent = authError(error);
  } finally {
    saving = false;
    $('al-save').disabled = false;
    $('al-save').textContent = 'Guardar';
  }
}

async function del() {
  if (!current) return;
  const nombre = current.nombre || current.email;
  if (!window.confirm(`¿Borrar la ficha de ${nombre}? Perderá el acceso a todos sus cursos.\n\nSi solo quieres cortarle el acceso un tiempo, mejor desactiva «Cuenta activa».`)) return;
  try {
    await deleteDoc(doc(ctx.db, 'alumnos', current.uid));
    $('alumnoEditor').close();
    await refreshAlumnos();
    ctx.setStatus(`Ficha de «${nombre}» borrada. Su cuenta sigue en Firebase Authentication: si quieres eliminarla del todo, bórrala allí.`, 'ok');
  } catch (error) {
    $('alumnoError').textContent = ctx.friendlyError(error);
  }
}

async function copiar(texto, boton) {
  try {
    await navigator.clipboard.writeText(texto);
    const antes = boton.textContent;
    boton.textContent = 'Copiado';
    setTimeout(() => { boton.textContent = antes; }, 1600);
  } catch {
    window.prompt('Copia el texto:', texto);
  }
}

export function initAlumnos(context) {
  ctx = context;
  $('alSearch').addEventListener('input', render);
  $('alNew').addEventListener('click', () => open(null));
  $('alumnoForm').addEventListener('submit', save);
  $('al-delete').addEventListener('click', del);
  $('al-generar').addEventListener('click', () => { $('al-password').value = generarClave(); });
  $('al-send-reset').addEventListener('click', async () => {
    try {
      await sendPasswordResetEmail(ctx.auth, current.email);
      $('alumnoError').textContent = '';
      ctx.setStatus(`Correo para cambiar la contraseña enviado a ${current.email}.`, 'ok');
    } catch (error) {
      $('alumnoError').textContent = ctx.friendlyError(error);
    }
  });
  $('al-copy-link').addEventListener('click', (e) => copiar(aulaUrl(), e.currentTarget));
  $('alumnoCreadoCopiar').addEventListener('click', (e) => copiar($('alumnoCreadoTexto').value, e.currentTarget));
  $('alumnoEditor').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $('alumnoEditor').close()));
}
