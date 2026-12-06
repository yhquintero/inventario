/** Serialización CSV para hojas de cálculo. Un apóstrofo ante texto sospechoso
 * reduce la interpretación como fórmula; el archivo cambia ese texto. No es
 * garantía para todos los programas ni para archivos reimportados/guardados. */
export function csvCell(value, separator = ',') {
  let text = String(value ?? '');
  if (typeof value !== 'number' && (/^[\s\u0000-\u001f\u007f-\u009f\ufeff]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
