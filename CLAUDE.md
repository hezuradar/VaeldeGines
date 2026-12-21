# Pautas de trabajo — Vael de Ginés

> **Idioma: habla siempre en castellano con el usuario**, en todos los mensajes, resúmenes, preguntas y cierres, sin excepción (petición expresa y repetida del usuario).

Este documento describe **cómo está construida la web ahora**. Cualquier cambio futuro debe respetar esta arquitectura, el diseño actual y el flujo de publicación. (Los cambios de Claude del 27–28/11/2026 son la base de estas pautas.)

---

## 1. Arquitectura: HTML generado, no editado a mano

- Todo el HTML se **genera** con `node _tools/build.js` desde:
  - `_tools/layout.js` → cabecera, pie, barra inferior, `page()`, componentes (`pageHero`, `ctaBand`, `guitarCard`, `postCard`, `waLink`, `contactUrl`).
  - `_tools/pages/*.js` → cuerpo de cada página.
  - `_tools/data/*` → datos (blog, catálogo, imágenes, Firebase).
- **Nunca editar directamente** `index.html`, `tienda.html`, los `blog-*.html`, los `producto-*.html`, `404.html`, `sitemap.xml`, `robots.txt`, `.htaccess` ni `admin/firebase-config.js`: el build los sobrescribe.
- Tras cualquier cambio en plantillas o datos: `node _tools/build.js`.
- Tras añadir/cambiar imágenes: `python _tools/optimize-images.py` y después el build.
- El build en local elimina `articulo.html` y `producto.html` (duplicados redirigidos). No recrearlos.

## 2. Fuente de datos del catálogo (importante)

- La **fuente de verdad del catálogo es `_tools/data/catalogo.json`**, editada por el panel `/admin`.
- `_tools/data/catalog.js` normaliza ese JSON (o usa `products.js` como fallback si no existe), escapa todos los textos con `escapeHtml`, valida rutas de imagen y aplica defaults.
- Los productos pueden tener: `publicado`, `portada` (mostrar en la colección de la portada), `novedad` (círculo rojo «Novedad» en la ficha), `orden`, `disponibilidad` (`encargo`, `inmediata` o `vendido`: insignia «Vendido» en nogal sin latido —tiene prioridad sobre «Novedad»—, filtro «Vendidas» en la tienda si hay alguna, ficha con «Encargar una pieza similar» y `SoldOut` en los datos estructurados), `lema`, `resumen`, `specs` (`{nombre,valor}`), `gallery`, `image` y, **en todas las categorías** (desde el 15/12/2026; antes solo en `guitarras`), `video` (enlace de YouTube), `videoTitle` (título/pie del vídeo) y `descripcion` (texto de la pestaña «Descripción» de la ficha; párrafos separados por una línea en blanco; si está vacío se usa la descripción corta `desc`). El build calcula `videoId` y `_tools/pages/producto.js` inserta el reproductor solo en la ficha del producto si hay vídeo (nunca en la portada ni en el listado); su titular habla del sonido en `guitarras`/`folclore` y de «la pieza» en el resto. Solo `lema`, `resumen` y `portada` (colección de autor) siguen siendo exclusivos de `guitarras` en el editor.
- Las fotos subidas desde el panel se referencian como `foto:<id>` y viven en `assets/img/catalogo/`; `safeImage()` resuelve la ruta.
- **Firestore NO guarda productos**: solo el documento `adminConfig/github` con el token de GitHub del panel. No migrar el catálogo a Firestore.
- Estado actual del repositorio: `catalogo.json` tiene 12 entradas (incluye una pieza de prueba `prueba` creada desde el panel y `libro-guitarra-lutheria` despublicada); el build publica 10 y la colección de portada cuenta 6 guitarras.
- Los **mecenas y patrocinadores del podcast** viven en `_tools/data/patrocinadores.json` (sección «Patrocinadores» del panel, `admin/patrocinadores.js`): `{id, nombre, icono, tipo: 'mecenas'|'patrocinador', enlace, activo}`. `_tools/data/patrocinadores.js` los normaliza y escapa (solo enlaces http(s); sin icono se muestran las iniciales). `_tools/pages/podcast.js` los pinta bajo «Patrocina el podcast» (`.sponsors`); si no hay ninguno activo, la cinta no aparece. `main.js` la convierte siempre en carrusel continuo (`.is-marquee`, repite la lista con `aria-hidden` hasta cubrir el ancho visible, se recalcula al redimensionar, se para al pasar el ratón, con el foco o con el botón «Pausar»), salvo con `prefers-reduced-motion`. Los iconos subidos desde el panel van a `assets/img/patrocinadores/` y se borran al sustituirlos o al borrar el patrocinador.
- Las opiniones de la portada viven en `_tools/data/testimonios.json` (también editables desde `/admin`, sección «Opiniones»): `{id, texto, autor, cargo, activo}`. `_tools/data/testimonios.js` las normaliza y escapa; la portada muestra las activas en un carrusel.
- Los datos del bosque de Tree Nation de la sección «Compromiso» viven en `_tools/data/impacto.json` (`arboles`, `co2`, `actualizado`). `.github/workflows/impacto.yml` consulta cada 10 minutos la API pública `https://api.tree-nation.com/profiles/vael-de-gines` (cabecera `X-API-VERSION: 1`) mediante `_tools/update-impact.js` y hace commit solo si los valores cambian; ese push dispara `publicar.yml`. La API no envía cabeceras CORS, por eso no se llama desde el navegador.
- Las **fichas de instrumentos de folclore** viven en `_tools/data/instrumentos.json` (sección «Instrumentos» del panel): `slug`, `name`, `subtitle`, `intro`, `body`, `features`, `specs`, `image`, `gallery`, `video` (YouTube), `order` y `published`. Cada ficha publicada genera `instrumento-<slug>.html` desde `_tools/pages/instrumento.js`; las fotos subidas desde el panel van a `assets/img/instrumentos/`. `instrumentos.html` lista las fichas publicadas y enlaza a cada una.

- **Cursos en vídeo** (21/12/2026): menú «Cursos» (`cursos.html`) y aula privada `aula.html` (fuera del menú y del sitemap, `noindex`, `Disallow` en robots; solo se llega por enlace).
  - Ficha pública de cada curso en `_tools/data/cursos.json` (sección «Cursos» del panel, `admin/cursos.js`): `{id, titulo, subtitulo, descripcion, nivel, duracion, lecciones, precio, precioTexto, enlacePago, incluye[], imagen, orden, publicado, actualizado}`. `_tools/data/cursos.js` la normaliza y escapa (`enlacePago` solo https; `module.exports` = publicados, `.all` = todos). Fotos en `assets/img/cursos/`. El `id` no cambia nunca (es la clave de los accesos).
  - Compra: el botón «Comprar el curso» (con `enlacePago`) o «Solicitar el curso» (sin él) abre la ventana `#cursoCompra` (`<dialog>` en `_tools/pages/cursos.js`, lógica en `main.js`, estilos `.buy-modal*`). Pide nombre, apellidos, correo, teléfono y privacidad y lo envía con FormSubmit (`formsubmit.co/ajax/vaeldeginesweb@gmail.com`, la misma dirección ya activada del formulario de contacto) con el curso, su id y el precio; después, si hay `enlacePago`, muestra «Ir al pago seguro». Sin JS el botón lleva a `contacto.html?interes=Cursos`. El acceso lo activa el taller a mano en el panel (no hay webhooks: el plan es gratuito).
  - Vídeos **solo en Firestore** `cursosContenido/{id}` → `{videos:[{titulo, url, descripcion}], actualizado}`; nunca en el repositorio (es público). `assets/js/video-embed.js` (`parseVideo`, compartido por aula y panel) admite YouTube no listado, Vimeo y archivos .mp4/.webm por https (Google Drive no: su visor no se puede controlar y enlaza a Drive). En el aula se ven con el reproductor propio `assets/js/aula-player.js` (`createPlayer`): controles básicos (reproducir/pausa, avance, tiempo, volumen, pantalla completa; teclado espacio/K, flechas, F, M), sin controles del proveedor; una capa (`.vp__shield`) tapa el iframe para que no se pueda pulsar nada de YouTube/Vimeo, el iframe se alarga 72 px por arriba y por abajo para ocultar su título y logotipo, y una portada opaca tapa la miniatura antes de empezar y al terminar. Sin menú contextual ni descarga. Ojo: no es DRM; quien sepa usar las herramientas del navegador puede ver el identificador del vídeo.
  - Alumnos en Firestore `alumnos/{uid}` → `{nombre, email, telefono, notas, activo, accesos:{cursoId:{desde, hasta|null}}, creado, actualizado}` (pestaña «Alumnos y accesos», `admin/alumnos.js`). La cuenta de Auth se crea desde el panel con una segunda instancia de Firebase en memoria (no cierra la sesión del admin); **requiere «Enable create (sign-up)» activado** en Firebase → Authentication → Settings. Borrar la ficha no borra la cuenta de Auth (se hace en la consola).
  - Reglas: cada alumno solo lee su ficha; `cursosContenido` solo lo leen admins o alumnos con `activo == true` y acceso sin `hasta` o con `hasta` futuro (`tieneAcceso`). Escribir, solo el panel.
  - `aula.html` (`_tools/pages/aula.js` + `assets/js/aula.js`, módulo ES): login, perfil con cursos activos/caducados, reproductor con lista de lecciones; progreso «visto» solo en `localStorage` (`vdg-aula-visto`). La configuración pública de Firebase la genera el build en `assets/js/firebase-config.js`.

## 3. Panel de administración y publicación

- `/admin` son módulos ES: `admin.js`, `editor.js`, `github.js`, `fotos.js`, `publicar.js`, `admin.css`, `firebase-config.js` (generado).
- Sección «Instrumentos» (`admin/instrumentos.js`): alta, edición, fotos, vídeo, orden, visibilidad, borrado y vista previa de las fichas de folclore, con el mismo flujo de commits que el catálogo. La foto de cabecera (`image`) se elige pulsando su miniatura (grupo de opciones `#inst-hero`, también con flechas); si no se elige, es la primera foto.
- Login con Firebase Authentication (CDN 10.12.2). Solo entran los UID permitidos en `firestore.rules` (`isAdmin()`).
- El token de GitHub se lee/escribe en Firestore; **nunca se guarda en el código ni en el repositorio**.
- `github.js`: repo `hezuradar/VaeldeGines`, rama `main`, catálogo `_tools/data/catalogo.json`, fotos `assets/img/catalogo/`. Cada guardado es un commit.
- `publicar.js` sigue el estado del workflow «Publicar web» (GitHub Actions). La web se actualiza sola en 2–3 minutos.
- **Newsletter** (rehecha el 30/11/2026):
  - Alta pública: el pie (`layout.js`) escribe en Firestore `newsletter/{idAleatorio}` solo `{email, fecha}` desde `main.js` (con campo trampa `web` antispam). Baja pública: `baja.html?id=<id>` (`_tools/pages/baja.js` + bloque «baja» de `main.js`) pone `estado: 'baja'` y `fechaBaja`; las reglas solo permiten eso sin sesión. El id es aleatorio y solo lo conoce quien recibe el correo.
  - Campos que añade el panel: `nombre`, `notas`, `estado` (`activo`/`baja`; sin campo = activo), `origen` (`web`/`panel`/`importado`), `fechaBaja`. Puede haber documentos repetidos de un mismo correo: manda el más reciente.
  - Panel, sección «Newsletter»: `newsletter.js` (suscriptores: estadísticas, filtros, búsqueda, alta/edición, baja/reactivar, borrar, selección múltiple, importar pegando o CSV, exportar CSV, limpiar duplicados), `nl-compose.js` (redactar con editor saneado y vista previa ordenador/móvil, plantillas), `nl-send.js` (prueba a uno mismo, envío a todos los activos o a la selección, pendientes e historial), `nl-mailer.js` (conexión con el Apps Script), `nl-email.js` (diseño HTML del correo, 4 plantillas del taller y saneado del HTML), `nl-ui.js` (utilidades y diálogo de confirmación).
  - Plantillas (`nl-templates.js`): se crean («+ Nueva plantilla»), editan, duplican y borran desde la pestaña Plantillas. Se editan en el mismo redactor en «modo plantilla» (barra con nombre/descripción; los controles de envío, marcados `.nl-send-only`, se ocultan y `nl-send.js` bloquea el envío); al guardar o cancelar se recupera el correo que se estaba redactando, y el borrador de localStorage no se toca mientras tanto. Las 4 del taller viven en `nl-email.js`: si se modifican se guarda en Firestore un documento con su mismo id (`base-…`) que las sustituye («Original» lo borra); si se borran se guarda `{ borrada: true }` y «Recuperar plantillas del taller» lo deshace.
  - Plantillas de código HTML (`nl-html.js`, `tipo: 'html'`): un correo completo cuyos campos salen del propio código. Cada `<!-- VAEL:BLOCK:START id="…" type="…" -->…<!-- VAEL:BLOCK:END id="…" -->` es un bloque que se puede quitar en cada correo; cada elemento con `data-field` es un campo (clave `bloque.campo`; `<a>` da dirección y, si es solo texto, texto; `mailto:` da un correo); cada `<img>` da dirección y texto alternativo; `<title>` = asunto y el primer `<div>` oculto = vista previa; `data-field="unsubscribeUrl"`/`href="#unsubscribe"` siempre es `{{baja}}`. Se guardan como `{tipo:'html', asunto, preheader, html, valores:{clave:valor}, ocultos:[bloques]}`. En el redactor se ve un formulario por bloques; el código solo se edita en modo plantilla («Código HTML de la plantilla»). «+ Desde código HTML» crea una nueva pegando el código. Se limpian scripts y atributos `on*`; los valores se pintan siempre como texto. La plantilla del taller «Nuevo episodio del podcast» (`nl-tpl-podcast.js`) es de este tipo; su emblema SVG se pasó a `assets/email/emblema.png` (Gmail/Outlook no muestran SVG) y su portada a `assets/email/podcast-portada.jpg`.
  - Imágenes de las plantillas HTML (`nl-images.js`): cada imagen es una tarjeta con miniatura y «Subir imagen», «Galería», «Quitar» y «Por defecto» (la dirección queda en un desplegable). Las subidas se reducen en el navegador a JPG (PNG si tienen transparencia; Outlook no muestra WebP), máx. 1200 px, y se guardan con la API de GitHub en `assets/email/subidas/` (cada subida es un commit y la web se republica). Mientras no está publicada, la vista previa usa la copia de `raw.githubusercontent`, y `nl-send.js` comprueba con `HEAD` que todas las imágenes propias del correo ya existen en la web antes de enviar. La galería lista `assets/email/subidas/`, `assets/email/` y las fotos JPG/PNG de `_tools/data/images.json` (leído del repositorio: `_tools` no se publica). «Quitar» deja el valor vacío y el correo sale sin la imagen (y sin el enlace que la envolvía si iba sola).
  - La misma tarjeta de imagen se usa en la «Imagen de cabecera» de las plantillas normales (`imageField(..., { id: 'nlImagen' })`; «Por defecto» = imagen de la plantilla, en `data-def`). La galería tiene «Subir imagen nueva» y el botón «Imagen» del editor de texto la abre (`pickImage()`).
  - Enlaces de forma visual (`nl-links.js`): el enlace del botón de las plantillas normales, cada enlace de las plantillas HTML y el botón «Enlace» del editor abren un buscador de páginas (`pickLink()`) con todas las páginas, productos, artículos y redes, o «Otra dirección» a mano. La lista la genera `build.js` en `admin/paginas.json` (`[{grupo, titulo, url}]`) con cada publicación; no editarla a mano.
  - Firestore: `newsletterPlantillas` (plantillas propias y cambios/borrados de las del taller) y `newsletterEnvios` (historial: `asunto, campos, html, destinatarios, enviados, fallidos[{e,error}], pendientes[{e,i,n}], estado`), solo administradores. **Cualquier cambio en `firestore.rules` hay que publicarlo en la consola de Firebase.**
  - Envío: **mismo sistema que la web de HezurAdar**: una aplicación web de Google Apps Script (`_tools/apps-script/newsletter/Code.gs` + `appsscript.json`) que manda los correos desde Gmail con `MailApp`. El panel la llama por `POST` `text/plain` (sin preflight CORS) con el ID token de Firebase; el script lo comprueba con Identity Toolkit contra `ADMIN_UIDS` (los mismos UID de `firestore.rules`). Acciones: `estado` (cuota de Gmail que queda hoy y remitente) y `enviar` (máx. 25 destinatarios por llamada; sustituye `{{nombre}}`, `{{email}}` y `{{baja}}`; devuelve `enviados`, `fallidos` y `pendientes`). Gmail personal permite unos 100 correos/día: lo que no cabe queda pendiente en el historial y se lanza al día siguiente con «Enviar pendientes».
  - Baja con el correo (desde 01/12/2026): `baja.html` muestra siempre un formulario de correo (y, si se llega desde el enlace del correo, también «Confirmar la baja», que marca `estado: 'baja'`). El formulario llama al Apps Script con `{action:'bajaEmail', email, web}` (sin sesión; `web` es el campo trampa) y el script busca con la API REST de Firestore (`runQuery`) todas las suscripciones con ese correo y las **borra**. Usa el token OAuth del propio script (permiso `datastore` en `appsscript.json`, autorizado por la cuenta del taller); responde siempre igual esté o no el correo, y tiene topes diarios (60 en total, 3 por correo). La dirección del script la toma `_tools/pages/baja.js` de `MAILER_URL` en `admin/nl-mailer.js`. Si Google pide reautorizar con varias cuentas abiertas en Chrome falla («Página no encontrada»): hacerlo desde una ventana de incógnito solo con la cuenta del taller, ejecutando en el editor una función que llame a `ScriptApp.requireScopes(...)`.
  - Instalación del script (una vez): script.google.com con la cuenta del taller → nuevo proyecto → pegar `Code.gs` y `appsscript.json` (mostrar el manifiesto en Configuración) → Implementar → Aplicación web, «Ejecutar como: yo», «Acceso: cualquier usuario» → autorizar → copiar la URL `/exec` en `MAILER_URL` de `admin/nl-mailer.js` y publicar. Si se cambia `Code.gs`: Gestionar implementaciones → Editar → Versión nueva (conserva la URL).
  - Ya NO se usa GitHub Actions ni Resend para la newsletter (el workflow `newsletter.yml` se retiró el 30/11/2026).
  - Imágenes del correo en `assets/email/` (PNG/JPG, fuera del optimizador: Outlook no lee WebP). Las rutas relativas del correo se convierten en absolutas con la dirección desde la que se abre el panel.
- **Estadísticas de tráfico** (sección «Estadísticas» del panel, 03/12/2026):
  - Medición propia, agregada y sin cookies: `assets/js/analytics.js` (inyectado por `layout.js` en todas las páginas) suma 1 en Firestore con la API REST (`documents:commit` + `increment`) al contador del día y la página. Usa la dirección canónica para que la misma página cuente igual desde el dominio propio o desde `hezuradar.github.io/VaeldeGines`. No se ejecuta en `admin`, `localhost`, `127.0.0.1` ni con `Do Not Track`.
  - Documento `analyticsVisitas/{AAAA-MM-DD}__{pagina}` con un único campo `visitas`. Las reglas permiten a cualquiera **crear con 1** y **sumar exactamente 1**, y solo a los administradores leer o borrar. Los datos empiezan a acumularse el día en que se publica la versión; no hay histórico anterior.
  - Panel: `admin/estadisticas.js` lee la colección (solo administradores), cruza las claves con `admin/paginas.json` para poner títulos y agrupa por periodo (7/30/90 días), tipo (página, ficha, blog) y búsqueda. Muestra KPIs, gráfica diaria en SVG, páginas y fichas más vistas y una tabla de detalle. Estilos en `admin/admin.css` (`.st-*`).
  - La configuración pública la genera el build en `assets/js/analytics-config.js` (`projectId` y `apiKey`, que no son secretos). Privacidad y cookies actualizadas en `_tools/pages/legal.js`.
- En la publicación se añaden `?v=<hash>` a los módulos del panel para evitar mezclas de caché.
- No cambiar las reglas de Firestore sin publicarlas también en la consola de Firebase.

## 4. Diseño y componentes

- Estilo **editorial de atelier**: papel crema, nogal oscuro, latón dorado, serif (`Cormorant Garamond`) para titulares y sans (`Jost`) para texto.
- Usar siempre los tokens de `:root` (`--paper`, `--ink`, `--brass`, `--serif`, `--sans`, `--container`, `--section`, `--ease`, …). Evitar colores/valores sueltos si existe token.
- **Contraste**: `--brass` (#a8814b) es solo para decoración (bordes, trazos, puntos, gráficas). Para texto sobre papel/crema usar `--brass-ink` (#7a5a28); sobre fondos oscuros (nogal), `--brass-light` (#c9a978). Los fondos latón con texto llevan `--brass-ink` + crema. Mantener texto normal ≥4.5:1 y grande ≥3:1.
- **Áreas táctiles**: botones y enlaces de al menos 24×24 px (WCAG 2.2). En el carrusel de opiniones las flechas miden 48×48 y cada punto tiene 24×24 px de área pulsable con el punto visible centrado.
- Reutilizar componentes y clases existentes: `.container`, `.section` (+ `--tight`, `--cream`, `--warm`, `--dark`, `--line`), `.eyebrow`, `.h2`, `.lead`, `.btn`, `.link-arrow`, `.reveal`, `.section-head`, `.card`s.
- Nuevas secciones: ponerlas en `_tools/pages/*.js`, con `reveal` en los bloques y `data-delay` para escalonar.
- La portada usa `.hero.hero--overlay`: foto de guitarras desenfocada de fondo, texto encima y degradado crema. **No hay etiqueta «Nº 01 Paloma» en el hero**.
- Sello lateral fijo de Homo Faber (`.hf-tab`) y botón flotante de WhatsApp (`.wa-float`) los inyecta `layout.js` en todas las páginas; no duplicarlos en las plantillas.

## 5. Responsive y navegación

- **Una sola web responsive**: NO existe carpeta `m/`, NO hay redirect por dispositivo ni botones de «versión móvil/escritorio». Las URL `m/*` redirigen 301 al mismo HTML.
- Media queries existentes: `1180`, `1024`, `780`, `520`. En móvil (≤780): una columna, botones full-width, fichas de catálogo horizontales compactas.
- Barra inferior móvil (`.mobile-tabbar`) con 5 items: **Inicio, Guitarras, Tienda, Folclore, Contacto**. «Blog» NO está en la barra (sustituido por Folclore). Si cambia la navegación, actualizar `navItems`, `tabItems` en `layout.js` y el `active` en `build.js`.
- El menú principal (`navItems`) incluye «Cursos» tras «Mentoría» (21/12/2026); la barra inferior móvil no cambia. `aula.html` usa `active: 'cursos'`.
- Cabecera fija oscura con menú plano, underline dorado en el activo, botón «Encargos», hamburguesa de 2 líneas y barra de progreso de lectura.

## 6. Imágenes

- Las imágenes fuente (jpg/png/webp) se conservan en `assets/img/`. `optimize-images.py` genera `-lg.webp` (máx. 1600 px), `-sm.webp` (800 px si supera 900 px) y `-xs.webp` (400 px si supera 450 px, para móviles) y escribe `_tools/data/images.json`.
- En las plantillas se pone siempre la **ruta original** (`assets/img/...`); `images.js` sustituye la etiqueta por `src` WebP + `srcset` + `sizes` + `width`/`height` + `loading="lazy"` + `decoding="async"`. No referenciar `-lg`/`-sm`/`-xs` a mano. Si una imagen se muestra pequeña (p. ej. el logo), poner en la plantilla un `sizes` con su ancho real para que el navegador elija la versión ligera.
- Rendimiento (PageSpeed): las fuentes de Google se cargan sin bloquear (`preload` + `media="print"` → `all`, con `noscript`). La publicación minifica `assets/css/styles.css` con `_tools/minify-css.js` (solo en la copia del CI; el fuente sigue legible). En `main.js`, las lecturas de geometría al cargar (`scrollY`, `scrollHeight`) van dentro de `requestAnimationFrame` para no forzar reflow. La caché corta (10 min) la impone GitHub Pages y no se puede cambiar.
- Toda imagen decorativa lleva `alt=""`; el resto, alt descriptivo en español.
- Las fotos del catálogo subidas por el panel van en `assets/img/catalogo/` y se referencian con `foto:<id>` en `catalogo.json`.

## 7. SEO, datos estructurados y conversiones

- `build.js` genera canónica, Open Graph, Twitter Card, `sitemap.xml`, `robots.txt` y JSON-LD (LocalBusiness, WebSite, Product, BlogPosting, BreadcrumbList). Usar `absUrl()` y `SITE.url`.
- Encabezados sin saltos de nivel: el cuerpo de los artículos se nivela en `_tools/pages/article.js` (`normalizeHeadings`, conserva el aspecto con `.prose-hN`); en las plantillas, tras el `<h1>` va un `<h2>`.
- Meta description ≤158 caracteres (`describe()`), título ≤65 (`titleFor()`). Al añadir páginas, completar `title`, `description`, `active`, `body` y, si aplica, `jsonLd`, `image`, `priority`, `lastmod`, `waText`.
- Enlaces al formulario: `contactUrl(interes, asunto)`; `main.js` precarga `?interes=` y `?asunto=`.
- WhatsApp: `waLink(texto)`; el texto por defecto se personaliza por producto con `waText` en `build.js`.
- Idioma español en todo el contenido; datos reales de contacto: `luthier@vaeldegines.com`, `+34 609 302 713`, Los Alcázares (Murcia).

## 8. JavaScript

- Un único `assets/js/main.js` (IIFE, `'use strict'`), helpers `$`/`$$`, `prefersReduced`, `IntersectionObserver`, listeners `passive`. Sin frameworks.
- `assets/js/analytics.js` es independiente de `main.js`: IIFE mínima que solo cuenta la visita (sin cookies ni datos personales) y nunca debe bloquear ni alterar la página. Su configuración pública se genera en `assets/js/analytics-config.js`.
- Funciones existentes: menú móvil, barra de progreso, `reveal`, animación de la sección Compromiso (rama que crece, ráfaga de viento y pictogramas; marcado en `_tools/pages/home-compromiso.js`), testimonios, tabs, galería, filtros de tienda/blog, ordenación, formularios, limpieza de `vdg-view`, prellenado de contacto, año, subnav activo, newsletter.
- Mantener degradación graceful: contenido visible sin JS (`noscript` para `.reveal`), valores finales en las gráficas si no hay JS, y comprobación de features.

## 9. Blog y páginas de producto

- 27 artículos en `_tools/data/blog.js` (importados originalmente de la API REST de WordPress). La fuente editable es **`_tools/data/blog-posts.json`** (sección «Blog» del panel `/admin`); `_tools/data/blog-original.json` es la copia de seguridad importada. `_tools/data/blog.js` normaliza y escapa títulos/extractos y conserva el HTML del cuerpo.
- Cada `blog-<slug>.html` se genera con foto de fondo en el título, un recuadro lateral «Este artículo» con el resumen propio de cada entrada (`resumen` en los datos), índice, artículos relacionados y enlace a la fuente. No editar a mano. El build retira las páginas de artículos borrados desde el panel.
- El panel permite dar de alta, modificar y borrar artículos. Desde el 02/12/2026 el cuerpo se construye **por módulos** (pestañas «Datos del artículo» y «Contenido por módulos», con vista previa en directo ordenador/móvil a la derecha, oculta por debajo de 1100 px):
  - `admin/blog-blocks.js`: tipos de módulo (título, texto, imagen, galería, cita, botón, enlaces, vídeo de YouTube, destacado, separador y HTML libre), `blocksToHtml()` que genera el HTML del artículo (títulos con `id="sec-N"` para el índice) y `htmlToBlocks()` que convierte los artículos antiguos al abrirlos (lo que no encaja, p. ej. una cita con enlaces, queda como módulo HTML para no perder nada).
  - `admin/blog-fields.js`: el formulario de cada módulo (texto enriquecido saneado, imágenes subiendo o desde la galería, enlaces con el buscador de páginas de `nl-links.js`).
  - `admin/blog-builder.js`: las tarjetas, el «+» con la paleta entre módulos, arrastrar por el asa, ↑ ↓, duplicar y borrar con «Deshacer».
  - Al guardar se suben las fotos pendientes a `assets/img/blog/` y se guarda en `blog-posts.json` tanto `content` (HTML generado, el que usa el build) como `bloques` (para volver a editar). Estilos públicos de los módulos: `.post-figure*`, `.post-gallery*`, `.post-cta`, `.post-links`, `.post-video`, `.post-note` en `styles.css`.
  - `publicado: false` («Visible en la web» desactivado) hace que el build no genere el artículo.
  - Seguridad (02/12/2026): las vistas previas del blog son iframes `sandbox="allow-same-origin"` (sin scripts). Los enlaces del blog y de la newsletter se validan con `admin/url-safe.js` (`isSafeUrl`: solo http(s), mailto, tel y relativas, ignorando tabuladores/saltos como el navegador). El build vuelve a sanear el HTML de cada artículo con `_tools/sanitize-html.js` (lista blanca; iframes solo de YouTube). Blog y opiniones guardan aplicando el cambio sobre la última versión del JSON leída de GitHub (como el catálogo). Al borrar un artículo solo se borran las fotos que no usa otro artículo. Si una subida de fotos falla a medias, `fotos.js` recuerda las ya subidas y el reintento las reutiliza.
- Cada producto publicado del catálogo genera `producto-<slug>.html` desde `_tools/pages/producto.js`.
- Excepción actual: **Mentoría** muestra dos opciones (45 € sesión / 400 € pack 10), sin lista de specs ni pestaña «Entrega y garantía».
- Las tarjetas de la colección de autor usan `guitarrasPortada` (flag `portada` del panel); el titular calcula el número con `enLetras()`.

## 10. Redirecciones y publicación

- `_tools/redirects.js` genera las redirecciones 301 de las URL antiguas de WordPress y de `m/` (tanto `.htaccess` como páginas stub para GitHub Pages). GitHub Pages no lee `.htaccess`.
- `SITE_BASE` y `GENERAR_REDIRECCIONES=1` los pone el workflow `publicar.yml`; no hace falta definirlos en local.
- No reintroducir la versión móvil separada ni los antiguos archivos `articulo.html`/`producto.html`.

## 11. Checklist antes de dar por terminado un cambio

1. Editar solo plantillas/datos, nunca HTML generado.
2. Si hay imágenes nuevas: `python _tools/optimize-images.py`.
3. `node _tools/build.js`.
4. Comprobar enlaces e imágenes, consola JS, y vista en escritorio y móvil (mismo HTML).
5. Verificar que no aparece contenido duplicado ni restos de la antigua versión `m/`.
6. Confirmar que el cambio respeta los tokens de diseño, los componentes de `layout.js` y el flujo de publicación por GitHub Actions.
