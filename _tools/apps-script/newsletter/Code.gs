/**
 * Vael de Ginés — envío de la newsletter desde Gmail (mismo sistema que la web de HezurAdar).
 *
 * Se publica como aplicación web de Apps Script ("Ejecutar como: yo",
 * "Acceso: cualquier usuario") con la cuenta de Google del taller. El panel /admin
 * le manda el correo ya preparado y la lista de destinatarios junto con el ID token de
 * Firebase del administrador; el script comprueba ese token con Google antes de enviar
 * nada, así que nadie más puede usar la cuenta para mandar correos.
 *
 * Cada destinatario recibe un correo individual (MailApp), con {{nombre}}, {{email}} y
 * {{baja}} sustituidos por los suyos. Gmail personal permite unos 100 destinatarios al
 * día: el script lo comprueba con MailApp.getRemainingDailyQuota() y devuelve los que no
 * ha podido enviar para que el panel los deje como pendientes.
 *
 * Instalación: CLAUDE.md, sección «Newsletter», o el aviso de la sección Newsletter del panel.
 */

const FIREBASE_API_KEY = "AIzaSyDai1qceO7zNnVp92XSwzIByZe70YaPoZ0"; // clave pública (la de _tools/data/firebase-config.json)
const ADMIN_UIDS = ["Q0l5WiAENjdQ9WN3evhPx5Sf1Vq2"]; // los mismos UID que isAdmin() de firestore.rules
const SENDER_NAME = "Vael de Ginés";
const REPLY_TO = "luthier@vaeldegines.com";
const MAX_PER_CALL = 25; // el panel manda la lista por tandas: cada llamada termina en segundos
const MAX_HTML = 100000;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const ID_RE = /^[A-Za-z0-9]{1,40}$/;

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    // Primero la sesión: sin un administrador válido no se hace nada más.
    verifyAdmin_(String(body.idToken || ""));
    if (body.action === "estado") return json_({ ok: true, ...estado_() });
    if (body.action === "enviar") {
      const lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try {
        return json_({ ok: true, ...enviar_(body) });
      } finally {
        lock.releaseLock();
      }
    }
    throw publicErr_("Acción no válida.");
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: publicError_(err) });
  }
}

function doGet() {
  return json_({ ok: true, service: "vael-newsletter" });
}

/** Correos que aún se pueden enviar hoy y cuenta desde la que salen. */
function estado_() {
  return { cuota: MailApp.getRemainingDailyQuota(), remitente: Session.getEffectiveUser().getEmail() };
}

function enviar_(body) {
  const asunto = plain_(body.asunto, 200);
  const html = String(body.html || "");
  const web = String(body.web || "").replace(/\/+$/, "") + "/";
  const lista = Array.isArray(body.destinatarios) ? body.destinatarios : [];
  if (!asunto) throw publicErr_("Falta el asunto.");
  if (!html || html.length > MAX_HTML) throw publicErr_("El correo está vacío o es demasiado largo.");
  if (!/^https:\/\//.test(web)) throw publicErr_("La dirección de la web no es válida.");
  if (lista.length > MAX_PER_CALL) throw publicErr_(`Como mucho ${MAX_PER_CALL} destinatarios por tanda.`);

  const vistos = {};
  const destinatarios = [];
  lista.forEach((d) => {
    const email = String((d && d.e) || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 200 || vistos[email]) return;
    vistos[email] = true;
    const id = String(d.i || "");
    destinatarios.push({ e: email, i: ID_RE.test(id) ? id : "", n: plain_(d.n, 80) });
  });

  let enviados = 0;
  const fallidos = [];
  const pendientes = [];
  destinatarios.forEach((d) => {
    if (MailApp.getRemainingDailyQuota() < 1) { pendientes.push(d); return; }
    const baja = web + "baja.html?id=" + encodeURIComponent(d.i || "sin-id");
    try {
      MailApp.sendEmail({
        to: d.e,
        subject: rellenar_(asunto, d, baja, false),
        htmlBody: rellenar_(html, d, baja, true),
        name: SENDER_NAME,
        replyTo: REPLY_TO,
      });
      enviados += 1;
    } catch (err) {
      const msg = String((err && err.message) || err);
      // Cuota agotada a mitad: lo que queda pasa a pendiente en vez de contar como fallo.
      if (/too many times|cuota|quota|limit/i.test(msg)) pendientes.push(d);
      else fallidos.push({ e: d.e, error: msg.slice(0, 160) });
    }
  });
  return { enviados, fallidos, pendientes, cuota: MailApp.getRemainingDailyQuota() };
}

function rellenar_(texto, d, baja, escapar) {
  const valores = { nombre: d.n || "amigo/a del taller", email: d.e, baja: baja };
  return Object.keys(valores).reduce(
    (out, k) => out.split("{{" + k + "}}").join(escapar ? escapeHtml_(valores[k]) : valores[k]),
    texto
  );
}

// Comprueba el ID token de Firebase con Identity Toolkit y que el UID sea de un administrador.
function verifyAdmin_(idToken) {
  if (!idToken) throw publicErr_("Falta la sesión de administrador.");
  const res = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ idToken: idToken }),
    // Por si la clave API se restringe por sitio web en Google Cloud → Credenciales.
    headers: { Referer: "https://hezuradar.github.io/" },
    muteHttpExceptions: true,
  });
  const user = ((JSON.parse(res.getContentText() || "{}").users) || [])[0];
  const ok = res.getResponseCode() === 200 && user && ADMIN_UIDS.indexOf(String(user.localId || "")) !== -1;
  if (!ok) throw publicErr_("Sesión de administrador no válida. Vuelve a entrar en el panel.");
}

// Los errores internos se quedan en el registro del script; al navegador solo le llega un
// mensaje genérico (o el texto pensado para el usuario).
function publicError_(err) {
  const msg = String((err && err.message) || err);
  return err && err.isPublic ? msg : "No se ha podido completar el envío. Inténtalo más tarde.";
}

function publicErr_(msg) {
  const e = new Error(msg);
  e.isPublic = true;
  return e;
}

function plain_(str, max) {
  return String(str || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Para probar desde el editor de Apps Script (botón Ejecutar): muestra la cuota de hoy. */
function probarCuota() {
  console.log(estado_());
}
