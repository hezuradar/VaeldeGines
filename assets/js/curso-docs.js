/* Documentación de los cursos (PDF, planos, hojas de cálculo…), compartido por el panel y el aula.
   Firebase Storage exige el plan de pago, así que los archivos se guardan en Firestore troceados:
   - Lista en cursosContenido/{cursoId}.documentos → [{ id, titulo, nombre, tamano, partes }].
   - Bytes en cursosArchivos/{cursoId}/partes/{docId}-{n} → { datos: Bytes } (≤ 900 KB por parte,
     por debajo del máximo de 1 MiB por documento).
   Las reglas dejan leer las partes solo a los administradores y a los alumnos con acceso vigente
   al curso, igual que los vídeos. Nada de esto está en el repositorio, que es público. */
import { doc, getDoc, setDoc, deleteDoc, Bytes } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const PARTE = 900 * 1024;
export const MAX_TAMANO = 20 * 1024 * 1024;
export const MAX_DOCS = 40;

// Ejecutables y páginas web: no se admiten (podrían ejecutarse al abrirlos tras descargarlos).
const BLOQUEADAS = /\.(exe|msi|msix|bat|cmd|com|scr|pif|cpl|js|jse|mjs|vbs|vbe|wsf|wsh|ps1|psm1|jar|hta|lnk|reg|html?|xhtml|svg|apk|dmg|pkg|app|sh|bash)$/i;
const TIPOS = {
  pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', csv: 'text/csv',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  mp3: 'audio/mpeg'
};

/** Extensión en minúsculas (sin punto) o ''. */
export const extension = (nombre) => {
  const m = String(nombre || '').match(/\.([a-z0-9]{1,8})$/i);
  return m ? m[1].toLowerCase() : '';
};

/** Nombre de archivo seguro para guardar y descargar. */
export const nombreSeguro = (nombre) => String(nombre || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(-120) || 'documento';

export function formatoTamano(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`;
}

/** Motivo por el que no se admite el archivo, o '' si vale. */
export function motivoRechazo(file) {
  if (BLOQUEADAS.test(file.name)) return `«${file.name}»: los programas y páginas web no se pueden subir.`;
  if (!file.size) return `«${file.name}» está vacío.`;
  if (file.size > MAX_TAMANO) return `«${file.name}» ocupa ${formatoTamano(file.size)}; el máximo es ${formatoTamano(MAX_TAMANO)}.`;
  return '';
}

export function nuevoId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join('');
}

/** Normaliza la lista guardada en Firestore (descarta entradas mal formadas). */
export function leerDocumentos(data) {
  const lista = data && Array.isArray(data.documentos) ? data.documentos : [];
  return lista.filter((d) => d && /^[a-z0-9]{6,24}$/.test(d.id) && Number(d.partes) > 0)
    .map((d) => ({ id: d.id, titulo: String(d.titulo || d.nombre || 'Documento').slice(0, 120), nombre: nombreSeguro(d.nombre), tamano: Number(d.tamano) || 0, partes: Number(d.partes) }));
}

const parteRef = (db, cursoId, docId, n) => doc(db, 'cursosArchivos', cursoId, 'partes', `${docId}-${n}`);

/** Sube el archivo por partes. Devuelve el número de partes. onProgress(subidas, total). */
export async function subirDocumento(db, cursoId, docId, file, onProgress = () => {}) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const partes = Math.max(1, Math.ceil(bytes.length / PARTE));
  for (let n = 0; n < partes; n += 1) {
    const trozo = bytes.subarray(n * PARTE, (n + 1) * PARTE);
    await setDoc(parteRef(db, cursoId, docId, n), { datos: Bytes.fromUint8Array(trozo) });
    onProgress(n + 1, partes);
  }
  return partes;
}

/** Borra todas las partes de un documento. */
export async function borrarDocumento(db, cursoId, d) {
  for (let n = 0; n < d.partes; n += 1) await deleteDoc(parteRef(db, cursoId, d.id, n));
}

/** Descarga las partes, las une y lanza la descarga del archivo con su nombre. */
export async function descargarDocumento(db, cursoId, d, onProgress = () => {}) {
  const trozos = [];
  for (let n = 0; n < d.partes; n += 1) {
    const snap = await getDoc(parteRef(db, cursoId, d.id, n));
    if (!snap.exists()) throw Object.assign(new Error('Falta una parte del documento.'), { code: 'not-found' });
    trozos.push(snap.data().datos.toUint8Array());
    onProgress(n + 1, d.partes);
  }
  const blob = new Blob(trozos, { type: TIPOS[extension(d.nombre)] || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: d.nombre, rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
