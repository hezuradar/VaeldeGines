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
 * Baja por correo (action "bajaEmail", sin sesión): la página baja.html manda el correo que
 * escribe el visitante y el script borra de Firestore todas las suscripciones con esa
 * dirección. Lee y borra con la cuenta del taller (dueña del proyecto Firebase), así que la
 * lista nunca se expone a la web. Responde siempre lo mismo, esté o no el correo en la lista,
 * para que nadie pueda averiguar quién está suscrito, y tiene topes diarios contra abusos.
 *
 * Solicitud de curso (action "solicitudCurso", sin sesión): la ventana de compra de cursos.html
 * manda los datos del comprador (nombre, apellidos, correo, teléfono y curso) y el script los
 * envía por correo al taller (COURSE_TO), con el comprador como «responder a». Campo trampa y
 * topes diarios contra abusos.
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
const FIREBASE_PROJECT_ID = "vael-de-gines";
// Topes diarios de las acciones sin sesión: en total y por dirección.
const DAILY_LIMITS = { baja: 60, bajaPorCorreo: 3, curso: 40, cursoPorCorreo: 3 };
const COURSE_TO = "vaeldeginesweb@gmail.com"; // adonde llegan las solicitudes de curso
const LIMIT_MSG = {
  baja: "Hoy no se pueden procesar más bajas. Escribe a luthier@vaeldegines.com y te daré de baja a mano.",
  curso: "Hoy no se pueden enviar más solicitudes. Inténtalo mañana, por favor."
};

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    // Lo único que se puede hacer sin sesión: darse de baja con el propio correo.
    if (body.action === "bajaEmail") return json_({ ok: true, ...bajaEmail_(body) });
    if (body.action === "solicitudCurso") return json_({ ok: true, ...solicitudCurso_(body) });
    // Todo lo demás exige un administrador válido.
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

/* ---------- Baja por correo (página baja.html) ---------- */

function bajaEmail_(body) {
  // Campo trampa: solo lo rellenan los robots. Se responde igual sin hacer nada.
  if (String(body.web || "").trim()) return {};
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) throw publicErr_("Escribe un correo electrónico válido.");
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    takeDailyQuota_("baja", DAILY_LIMITS.baja, LIMIT_MSG.baja);
    takeDailyQuota_("baja_" + Utilities.base64EncodeWebSafe(email).slice(0, 60), DAILY_LIMITS.bajaPorCorreo, LIMIT_MSG.baja);
    const docs = findSubscriptions_(email);
    docs.forEach((name) => firestore_("https://firestore.googleapis.com/v1/" + name, "delete"));
    console.log("Baja por correo: " + docs.length + " suscripción(es) borrada(s).");
  } finally {
    lock.releaseLock();
  }
  return {};
}

/* ---------- Solicitud de curso (ventana de compra de cursos.html) ---------- */

function solicitudCurso_(body) {
  // Campo trampa: solo lo rellenan los robots. Se responde igual sin enviar nada.
  if (String(body.web || "").trim()) return {};
  const datos = {
    nombre: plain_(body.nombre, 60),
    apellidos: plain_(body.apellidos, 80),
    email: String(body.email || "").trim().toLowerCase(),
    telefono: plain_(body.telefono, 20),
    curso: plain_(body.curso, 120),
    cursoId: plain_(body.cursoId, 60),
    precio: plain_(body.precio, 40)
  };
  if (!datos.nombre || !datos.apellidos) throw publicErr_("Escribe tu nombre y tus apellidos.");
  if (!EMAIL_RE.test(datos.email) || datos.email.length > 120) throw publicErr_("Escribe un correo electrónico válido.");
  if (!/^[0-9 +().\-]{6,20}$/.test(datos.telefono)) throw publicErr_("Escribe un teléfono válido.");
  if (!datos.curso) throw publicErr_("Falta el curso.");
  if (body.privacidad !== true) throw publicErr_("Tienes que aceptar la política de privacidad.");
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    takeDailyQuota_("curso", DAILY_LIMITS.curso, LIMIT_MSG.curso);
    takeDailyQuota_("curso_" + Utilities.base64EncodeWebSafe(datos.email).slice(0, 60), DAILY_LIMITS.cursoPorCorreo, LIMIT_MSG.curso);
  } finally {
    lock.releaseLock();
  }
  const filas = [
    ["Curso", datos.curso + (datos.cursoId ? " (" + datos.cursoId + ")" : "")],
    ["Precio", datos.precio || "—"],
    ["Nombre", datos.nombre],
    ["Apellidos", datos.apellidos],
    ["Correo", datos.email],
    ["Teléfono", datos.telefono],
    ["Fecha", Utilities.formatDate(new Date(), "Europe/Madrid", "dd/MM/yyyy HH:mm")]
  ];
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1e1a16">'
    + "<p>Nueva solicitud de curso desde la web:</p>"
    + '<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;border:1px solid #ded3c3">'
    + filas.map((f) => '<tr><th align="left" style="background:#f1e9db;border:1px solid #ded3c3">' + escapeHtml_(f[0])
      + '</th><td style="border:1px solid #ded3c3">' + escapeHtml_(f[1]) + "</td></tr>").join("")
    + "</table><p>Responde a este correo para escribir directamente al comprador.</p></div>";
  MailApp.sendEmail({
    to: COURSE_TO,
    subject: "Solicitud del curso «" + datos.curso + "» · Vael de Ginés",
    body: filas.map((f) => f[0] + ": " + f[1]).join("\n"),
    htmlBody: html,
    name: SENDER_NAME,
    replyTo: datos.email
  });
  return {};
}

/** Nombres completos de los documentos de «newsletter» con ese correo. */
function findSubscriptions_(email) {
  const url = "https://firestore.googleapis.com/v1/projects/" + FIREBASE_PROJECT_ID + "/databases/(default)/documents:runQuery";
  const rows = firestore_(url, "post", {
    structuredQuery: {
      from: [{ collectionId: "newsletter" }],
      where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } },
      limit: 50
    }
  });
  return (rows || []).map((r) => r.document && r.document.name).filter(Boolean);
}

/** Llamada a la API REST de Firestore con la cuenta del script (dueña del proyecto). */
function firestore_(url, method, payload) {
  const res = UrlFetchApp.fetch(url, {
    method: method,
    contentType: "application/json",
    payload: payload ? JSON.stringify(payload) : undefined,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code >= 300 && !(method === "delete" && code === 404)) {
    throw new Error("Firestore " + code + ": " + res.getContentText().slice(0, 300));
  }
  const text = res.getContentText();
  return text ? JSON.parse(text) : null;
}

// Contador por día (hora de Madrid) en las propiedades del script; se llama con el bloqueo cogido.
function takeDailyQuota_(kind, max, message) {
  const props = PropertiesService.getScriptProperties();
  const day = Utilities.formatDate(new Date(), "Europe/Madrid", "yyyy-MM-dd");
  const key = "quota_" + kind + "_" + day;
  const used = Number(props.getProperty(key) || 0);
  if (used >= max) throw publicErr_(message);
  props.setProperty(key, String(used + 1));
  props.getKeys().forEach((k) => {
    if (k.indexOf("quota_") === 0 && k.slice(-10) < day) props.deleteProperty(k);
  });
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
