/* Newsletter · conexión con el Apps Script que envía los correos desde Gmail
   (_tools/apps-script/newsletter/Code.gs), igual que drive-export.js en la web de HezurAdar.
   Cada llamada lleva el ID token de Firebase del administrador; el script lo comprueba con Google. */

// URL de la aplicación web de Apps Script (la que termina en /exec). Vacía = envío sin configurar.
// Proyecto en script.google.com de vaeldeginesweb@gmail.com (implementación «Newsletter v1», 30/11/2026).
export const MAILER_URL = 'https://script.google.com/macros/s/AKfycbznRldCiGzm_f0CoQHd1WLEHFua835MIfFMKmTEnXLRaPAoEifAS-hLbmuInEPS8h2s/exec';

/** Destinatarios por llamada: debe coincidir con MAX_PER_CALL de Code.gs. */
export const PER_CALL = 25;

export const mailerReady = () => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(MAILER_URL);

/**
 * Llama al script. Va como text/plain para que sea una petición «simple» sin preflight CORS,
 * que Apps Script no sabe responder. Si Google devuelve una página en vez de JSON, error legible.
 * @param {object} payload
 * @param {number} [timeoutMs]
 */
async function callScript(payload, timeoutMs = 120000) {
  if (!mailerReady()) throw new Error('Falta conectar el envío de correo (MAILER_URL en admin/nl-mailer.js).');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(MAILER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch {
      throw new Error(`El servicio de Google respondió algo inesperado (HTTP ${res.status}). Inténtalo más tarde.`);
    }
    if (!data.ok) throw new Error(data.error || 'Error desconocido del servicio de correo.');
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('El servicio de Google no responde. Inténtalo más tarde.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** @returns {Promise<{cuota:number, remitente:string}>} */
export const mailerStatus = (idToken) => callScript({ action: 'estado', idToken }, 45000);

/**
 * Envía una tanda (máx. PER_CALL). Devuelve lo enviado, los fallos y lo que quedó sin cuota.
 * @returns {Promise<{enviados:number, fallidos:{e:string,error:string}[], pendientes:object[], cuota:number}>}
 */
export const mailerSend = (idToken, { asunto, html, web, destinatarios }) =>
  callScript({ action: 'enviar', idToken, asunto, html, web, destinatarios });
