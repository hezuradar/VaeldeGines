/* Plantilla del taller «Nuevo episodio del podcast» (diseño HTML con bloques VAEL:BLOCK y data-field).
   Cambios respecto al diseño original: el emblema SVG es ahora una imagen PNG (Gmail y Outlook no
   muestran SVG), la portada usa la imagen del podcast de la propia web (la original estaba en un
   servidor privado de desarrollo) y la baja apunta siempre al enlace de cada suscriptor. */

export const PODCAST_HTML = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>Nuevo episodio en La cabaña del luthier: El barnizado a goma laca</title>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Jost:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    body, table, td { margin: 0; padding: 0; }
    img { border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; }
      .stack-col { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 16px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .email-body { background-color: #140e0a !important; }
      .email-surface { background-color: #1f1712 !important; color: #f3ece0 !important; }
      .email-warm { background-color: #291e17 !important; color: #f3ece0 !important; }
      .email-surface h1, .email-surface h2, .email-surface h3, .email-surface p, .email-warm h3, .email-warm p, .email-warm blockquote {
        color: #f3ece0 !important;
      }
    }
  </style>
</head>
<body class="email-body" style="margin:0;padding:0;background-color:#f8f4ec;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Ya puedes escuchar el Episodio 14 con Ginés Martínez desde el taller de Vael de Ginés.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-body" style="background-color:#f8f4ec;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="email-container" style="width:600px;max-width:600px;border:1px solid #ded3c3;background-color:#fffdf8;">
          <tr>
            <td>
<!-- VAEL:BLOCK:START id="blk-header-1" type="header-brand" -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-surface" style="background-color:#fffdf8;border-bottom:1px solid #ded3c3;">
  <tr>
    <td align="center" style="padding:36px 32px 28px 32px;">
      <img src="assets/email/emblema.png?v=2" width="42" height="42" alt="Emblema Vael de Ginés" style="display:block;margin:0 auto;width:42px;height:42px;" />
      <p data-field="eyebrow" style="margin:14px 0 6px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:10px;font-weight:500;letter-spacing:0.24em;text-transform:uppercase;color:#7a5a28;">Podcast · Vael de Ginés</p>
      <h1 data-field="brandName" style="margin:0;font-family:'Cormorant Garamond',Georgia,serif;font-size:32px;font-weight:500;letter-spacing:0.02em;line-height:1.1;color:#1e1a16;">Vael de Ginés</h1>
      <p data-field="tagline" style="margin:8px 0 0 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:13px;font-weight:400;color:#6f655a;">Luthería artesanal · Los Alcázares, Murcia</p>
      <p data-field="edition" style="margin:14px 0 0 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;color:#6f655a;">La cabaña del luthier · Ep. 14</p>
    </td>
  </tr>
</table>
<!-- VAEL:BLOCK:END id="blk-header-1" -->

<!-- VAEL:BLOCK:START id="blk-podcast-main" type="podcast-episode" -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-surface" style="background-color:#fffdf8;">
  <tr>
    <td style="padding:38px 32px 34px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="padding-bottom:16px;">
            <span data-field="eyebrow" style="font-family:'Jost',Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#7a5a28;">Nuevo episodio publicado</span>
            <span style="color:#6f655a;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:12px;"> &nbsp;·&nbsp; </span>
            <span data-field="episodeNumber" style="font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11.5px;font-weight:500;color:#6f655a;">Episodio 14</span>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:22px;">
            <a data-field="link" href="https://www.youtube.com/playlist?list=PLQ-vsegxn_5WBKskaEPoBPHoUU3QhfDbS" target="_blank" rel="noopener" style="display:block;text-decoration:none;">
              <img src="assets/email/podcast-portada.jpg" alt="El barnizado a goma laca y la paciencia de la madera" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:1px solid #ded3c3;border-radius:2px;" />
            </a>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:10px;">
            <p style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:12.5px;font-weight:500;letter-spacing:0.08em;text-transform:uppercase;color:#6f655a;">
              <span data-field="date">30 de noviembre de 2026</span>
              <span> &nbsp;·&nbsp; </span>
              <span data-field="duration">42 min · Grabado en Los Alcázares</span>
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:16px;">
            <h2 data-field="title" style="margin:0;font-family:'Cormorant Garamond',Georgia,serif;font-size:34px;font-weight:500;line-height:1.12;letter-spacing:-0.01em;color:#1e1a16;">El barnizado a goma laca y la paciencia de la madera</h2>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:26px;">
            <p data-field="summary" style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:15.5px;font-weight:400;line-height:1.72;color:#1e1a16;">Abrimos las puertas del taller para conversar sobre el temple acústico de la tapa armónica, las resinas naturales y cómo escuchar cada veta antes de dar la primera mano de muñequilla.</p>
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:16px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="background-color:#241a13;border:1px solid #241a13;border-radius:2px;">
                  <a data-field="link" href="https://www.youtube.com/playlist?list=PLQ-vsegxn_5WBKskaEPoBPHoUU3QhfDbS" target="_blank" rel="noopener" style="display:inline-block;padding:15px 30px;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11.5px;font-weight:500;letter-spacing:0.18em;text-transform:uppercase;color:#fffdf8;text-decoration:none;">
                    <span data-field="ctaLabel">Escuchar el episodio</span> &rarr;
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td>
            <p data-field="secondaryText" style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:12.5px;color:#6f655a;">También disponible en YouTube y todas las plataformas de audio.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
<!-- VAEL:BLOCK:END id="blk-podcast-main" -->

<!-- VAEL:BLOCK:START id="blk-steps-1" type="process-steps" -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-surface" style="background-color:#fffdf8;border-top:1px solid #ded3c3;">
  <tr>
    <td style="padding:32px;">
      <p data-field="eyebrow" style="margin:0 0 18px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:500;letter-spacing:0.24em;text-transform:uppercase;color:#7a5a28;">En este episodio tratamos</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="38" valign="top" style="padding:10px 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:600;color:#7a5a28;border-bottom:1px solid #ded3c3;">01</td>
          <td valign="top" style="padding:10px 0 14px 10px;border-bottom:1px solid #ded3c3;">
            <p data-field="step1Title" style="margin:0 0 3px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:14.5px;font-weight:600;color:#1e1a16;">Escuchar la tapa antes de barnizar</p>
            <p data-field="step1Desc" style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.6;color:#6f655a;">Por qué el grosor final de la pícea cambia la respuesta de los armónicos.</p>
          </td>
        </tr>
        <tr>
          <td width="38" valign="top" style="padding:14px 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:600;color:#7a5a28;border-bottom:1px solid #ded3c3;">02</td>
          <td valign="top" style="padding:14px 0;border-bottom:1px solid #ded3c3;">
            <p data-field="step2Title" style="margin:0 0 3px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:14.5px;font-weight:600;color:#1e1a16;">Preparación de la goma laca</p>
            <p data-field="step2Desc" style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.6;color:#6f655a;">Proporciones tradicionales con alcohol puro y piedra pómez para tapar el poro.</p>
          </td>
        </tr>
        <tr>
          <td width="38" valign="top" style="padding:14px 0 4px 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:600;color:#7a5a28;">03</td>
          <td valign="top" style="padding:14px 0 4px 10px;">
            <p data-field="step3Title" style="margin:0 0 3px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:14.5px;font-weight:600;color:#1e1a16;">Cuidados del instrumento</p>
            <p data-field="step3Desc" style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.6;color:#6f655a;">Humedad ideal y mantenimiento diario de un barniz orgánico vivo.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
<!-- VAEL:BLOCK:END id="blk-steps-1" -->

<!-- VAEL:BLOCK:START id="blk-support-1" type="support-band" -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-warm" style="background-color:#f1e9db;border-top:1px solid #ded3c3;">
  <tr>
    <td style="padding:30px 32px;">
      <p data-field="eyebrow" style="margin:0 0 8px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:10px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#7a5a28;">Comunidad del taller</p>
      <h3 data-field="title" style="margin:0 0 10px 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;font-weight:500;line-height:1.15;color:#1e1a16;">Apoya el proyecto en Ko-fi</h3>
      <p data-field="body" style="margin:0 0 20px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:14.5px;line-height:1.65;color:#1e1a16;">Si disfrutas de estas charlas sobre luthería, artesanía y música, puedes ayudarme a seguir grabando nuevos episodios desde el taller.</p>
      <a data-field="link" href="https://ko-fi.com/lacabanadelluthier" target="_blank" rel="noopener" style="display:inline-block;padding:11px 22px;border:1px solid #1e1a16;color:#1e1a16;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;text-decoration:none;border-radius:2px;">
        <span data-field="ctaLabel">Invitar a un café en Ko-fi</span> &rarr;
      </a>
    </td>
  </tr>
</table>
<!-- VAEL:BLOCK:END id="blk-support-1" -->

<!-- VAEL:BLOCK:START id="blk-footer-1" type="footer-workshop" -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#241a13;color:#f8f4ec;">
  <tr>
    <td align="center" style="padding:36px 32px 32px 32px;">
      <p data-field="brandName" style="margin:0 0 6px 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;font-weight:500;color:#fffdf8;">Vael de Ginés · Luthería artesanal</p>
      <p data-field="address" style="margin:0 0 16px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:12.5px;color:#c9a978;">Los Alcázares, Murcia · Visitas con cita previa</p>
      <p style="margin:0 0 18px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:12.5px;color:#e6d3b0;">
        <a data-field="email" href="mailto:luthier@vaeldegines.com" style="color:#e6d3b0;text-decoration:none;">luthier@vaeldegines.com</a>
        &nbsp;·&nbsp;
        <span data-field="phone">+34 609 302 713</span>
      </p>
      <p style="margin:0 0 22px 0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;">
        <a data-field="webUrl" href="https://hezuradar.github.io/VaeldeGines/" target="_blank" rel="noopener" style="color:#fffdf8;text-decoration:none;margin:0 8px;">Web del taller</a>
        <a data-field="youtubeUrl" href="https://www.youtube.com/playlist?list=PLQ-vsegxn_5WBKskaEPoBPHoUU3QhfDbS" target="_blank" rel="noopener" style="color:#fffdf8;text-decoration:none;margin:0 8px;">YouTube</a>
        <a data-field="instagramUrl" href="https://www.instagram.com/vaeldegines/" target="_blank" rel="noopener" style="color:#fffdf8;text-decoration:none;margin:0 8px;">Instagram</a>
      </p>
      <p style="margin:0;font-family:'Jost',Helvetica,Arial,sans-serif;font-size:11px;color:#a89b89;">
        ¿No deseas recibir más cartas del taller?
        <a data-field="unsubscribeUrl" href="#unsubscribe" style="color:#c9a978;text-decoration:underline;">
          <span data-field="unsubscribeLabel">Darse de baja en un clic</span>
        </a>
      </p>
    </td>
  </tr>
</table>
<!-- VAEL:BLOCK:END id="blk-footer-1" -->
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
