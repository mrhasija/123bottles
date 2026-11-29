// 123bottles — recibe los registros del formulario de la web y los guarda en esta hoja de Google Sheets.
// Cómo instalarlo: ver LEEME.md, apartado «Formulario (Google Sheets)».

function doPost(e) {
  var p = (e && e.parameter) || {};
  if (p['bot-field']) return ok_(); // trampa anti-spam: los humanos no rellenan este campo

  var email = String(p.email || '').trim().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ok_();
  if (/^[=+\-@]/.test(email)) email = "'" + email; // evita fórmulas en la hoja

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) sheet.appendRow(['Fecha', 'Correo', 'Mayor de 18']);
  sheet.appendRow([new Date(), email, p.mayor === 'si' ? 'sí' : 'no']);

  // Aviso por correo al dueño de la hoja con cada registro
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Nuevo registro en 123bottles', email);

  return ok_();
}

function ok_() {
  return ContentService.createTextOutput('ok');
}
