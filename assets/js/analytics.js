/* Medición agregada de visitas · Vael de Ginés
   Suma 1 al contador de la página actual y del día en Firestore.
   No usa cookies ni identificadores: solo se guarda «página + día = número de visitas».
   La configuración pública la genera _tools/build.js en assets/js/analytics-config.js. */
(function () {
  'use strict';

  var cfg = window.VAEL_ANALYTICS;
  if (!cfg || !cfg.projectId || !cfg.apiKey) return;

  // Solo la web publicada y las pruebas locales; nunca el panel ni una vista previa.
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)) return;
  if (/(^|\/)admin(\/|$)/i.test(location.pathname)) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
  if (/[?&](noanalytics|preview)\b/i.test(location.search)) return;

  /** Día en horario de Madrid para que todas las visitas se agrupen igual. */
  function today() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date());
    } catch (error) {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }

  /** «/producto-paloma.html» → «producto-paloma»; la portada, «index».
      Usa la dirección canónica para que la misma página cuente igual
      aunque se abra desde vaeldegines.com o desde hezuradar.github.io/VaeldeGines. */
  function pageKey() {
    var canonical = document.querySelector('link[rel="canonical"]');
    var raw = (canonical && canonical.href) || location.href;
    var path;
    try {
      path = new URL(raw, location.href).pathname;
    } catch (error) {
      path = location.pathname;
    }
    try { path = decodeURIComponent(path); } catch (error) { /* se queda codificada */ }
    path = path.replace(/\/index\.html?$/i, '/');
    path = path.replace(/^\/+|\/+$/g, '').replace(/\.html?$/i, '');
    return (path || 'index').replace(/[^a-z0-9_.-]+/gi, '-').slice(0, 180);
  }

  var documentPath = 'projects/' + cfg.projectId + '/databases/(default)/documents/analyticsVisitas/'
    + today() + '__' + pageKey();

  var body = {
    writes: [{
      transform: {
        document: documentPath,
        fieldTransforms: [{ fieldPath: 'visitas', increment: { integerValue: '1' } }]
      }
    }]
  };

  try {
    fetch('https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId)
      + '/databases/(default)/documents:commit?key=' + encodeURIComponent(cfg.apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      mode: 'cors',
      credentials: 'omit',
      keepalive: true
    }).catch(function () { /* una visita perdida no debe afectar a la web */ });
  } catch (error) {
    /* sin red o sin soporte de fetch: no se hace nada */
  }
})();
