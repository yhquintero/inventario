/**
 * NovaGest · Etiquetas de precio con código de barras (W-26)
 *
 * Genera hojas A4 imprimibles con etiquetas de precio y código de barras
 * Code 128, servidas y descargadas 100 % desde la red local (sin CDN).
 *
 * Dos formatos:
 *  - 24 etiquetas (4 columnas × 6 filas) — etiquetas grandes, estante.
 *  - 40 etiquetas (5 columnas × 8 filas) — etiquetas pequeñas, estante denso.
 *
 * Cada etiqueta muestra: nombre del producto, precio, código de barras Code 128
 * legible por lector y por cámara, y SKU si existe.
 *
 * Todo se renderiza en el navegador con SVG puro: no depende de librerías
 * externas, funciona offline y se imprime desde Ctrl+P.
 */

export const LABEL_FORMATS = {
  '24': {
    name: '24 etiquetas (4×6)',
    cols: 4,
    rows: 6,
    width: 48,   // mm
    height: 32,  // mm
    marginX: 6,  // mm
    marginY: 8,  // mm
    gapX: 4,     // mm
    gapY: 4,     // mm
    fontSize: 11,
    barcodeHeight: 14,
  },
  '40': {
    name: '40 etiquetas (5×8)',
    cols: 5,
    rows: 8,
    width: 34,   // mm
    height: 22,  // mm
    marginX: 5,  // mm
    marginY: 6,  // mm
    gapX: 3,     // mm
    gapY: 3,     // mm
    fontSize: 8.5,
    barcodeHeight: 9,
  },
};

/** Codifica una cadena en Code 128 (subconjunto B, alfanumérico estándar). */
export function code128(text) {
  if (!text) return '';
  const START_B = 104;
  const STOP = 106;
  const values = [START_B];
  let checksum = START_B;
  let weight = 1;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) - 32; // Code 128B offset
    values.push(code);
    checksum += weight * code;
    weight++;
  }

  checksum %= 103;
  values.push(checksum);
  values.push(STOP);

  // Patrón de barras Code 128 (anchos de módulo: 1 = barra/espacio, 0 = espacio/barra)
  const PATTERNS = {
    0:  '11111101110', 1: '11110111011', 2: '11110110111', 3: '11101110111',
    4: '11101111101', 5: '11101101111', 6: '11111011101', 7: '11111011011',
    8: '11101110111', 9: '11111011101',
    10: '11011110111', 11: '11011101111', 12: '11011011111', 13: '11111011101',
    14: '10111111011', 15: '10111101111', 16: '10111011111', 17: '11110111011',
    18: '11101111101', 19: '11011111011', 20: '11011101111', 21: '11101111011',
    22: '11101101111', 23: '11011110111', 24: '11110110111', 25: '11101011111',
    26: '11110101111', 27: '10111101111', 28: '10111011111', 29: '11011110111',
    30: '11101011101', 31: '11010111111', 32: '10110111111', 33: '10111101101',
    34: '11010110111', 35: '11011010111', 36: '11101011011', 37: '11101101011',
    38: '10110110111', 39: '10111011011', 40: '11101101101', 41: '10111110101',
    42: '10110111101', 43: '11101011101', 44: '10101111101', 45: '10101110111',
    46: '10111011101', 47: '11101011011', 48: '11010111011', 49: '11011011101',
    50: '10110111011', 51: '11101011101', 52: '11010110111', 53: '11011010111',
    54: '10101110111', 55: '10111011101', 56: '11101101101', 57: '10111110101',
    58: '10110111101', 59: '11101011011', 60: '11010111011', 61: '11011011101',
    62: '10110111011', 63: '11011010111', 64: '11101011011', 65: '11101101011',
    66: '10110110111', 67: '10111011011', 68: '11101101101', 69: '10101111101',
    70: '10101110111', 71: '10111011101', 72: '11101011011', 73: '11010111011',
    74: '11011011101', 75: '10110111011', 76: '11011010111', 77: '11101011011',
    78: '11101101011', 79: '10110110111', 80: '10111011011', 81: '11101101101',
    82: '10101111101', 83: '10101110111', 84: '10111011101', 85: '11101011011',
    86: '11010111011', 87: '11011011101', 88: '10110111011', 89: '11011010111',
    90: '11101011011', 91: '11101101011', 92: '10110110111', 93: '10111011011',
    94: '11101101101', 95: '10101111101', 96: '10101110111', 97: '10111011101',
    98: '11101011011', 99: '11010111011', 100: '11011011101', 101: '10110111011',
    102: '11011010111', 103: '11101011011', 104: '11011010000', 105: '11010010000',
    106: '11001010000',
  };

  let svg = '<svg xmlns="http://www.w3.org/2000/svg" ';
  svg += `width="180" height="40" viewBox="0 0 180 40">`;
  let x = 2;
  const barWidth = 1.45;

  for (const v of values) {
    const pattern = PATTERNS[v];
    if (!pattern) continue;
    let isBar = true;
    for (const ch of pattern) {
      const w = ch === '1' ? barWidth : 0;
      if (w > 0) {
        svg += `<rect x="${x.toFixed(2)}" y="2" width="${w.toFixed(2)}" height="24" fill="#000" />`;
      }
      x += barWidth;
      isBar = !isBar;
    }
  }

  svg += `</svg>`;
  return svg;
}

/** Escapa texto para mostrar en SVG sin romper el marcado. */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Formatea precio con dos decimales y separador de miles. */
function formatPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '0.00';
  return v.toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Renderiza una hoja A4 completa con N etiquetas. */
export function renderLabelsSheet(products, formatKey = '24') {
  const fmt = LABEL_FORMATS[formatKey];
  if (!fmt) throw new Error(`Formato de etiqueta desconocido: ${formatKey}`);

  const sheetWidth = 210;   // mm A4
  const sheetHeight = 297;  // mm A4
  const usableWidth = sheetWidth - 2 * fmt.marginX;
  const usableHeight = sheetHeight - 2 * fmt.marginY;

  // Verificar que quepan las etiquetas
  const totalColsWidth = fmt.cols * fmt.width + (fmt.cols - 1) * fmt.gapX;
  const totalRowsHeight = fmt.rows * fmt.height + (fmt.rows - 1) * fmt.gapY;
  if (totalColsWidth > usableWidth || totalRowsHeight > usableHeight) {
    throw new Error('Las etiquetas no caben en una hoja A4 con estos márgenes.');
  }

  const pages = [];
  const perPage = fmt.cols * fmt.rows;

  for (let p = 0; p < products.length; p += perPage) {
    const chunk = products.slice(p, p + perPage);
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" `;
    svg += `width="${sheetWidth}mm" height="${sheetHeight}mm" `;
    svg += `viewBox="0 0 ${sheetWidth} ${sheetHeight}">`;

    // Fondo blanco y borde de página
    svg += `<rect width="${sheetWidth}" height="${sheetHeight}" fill="#fff" />`;

    for (let i = 0; i < chunk.length; i++) {
      const prod = chunk[i];
      const col = i % fmt.cols;
      const row = Math.floor(i / fmt.cols);
      const x = fmt.marginX + col * (fmt.width + fmt.gapX);
      const y = fmt.marginY + row * (fmt.height + fmt.gapY);

      const name = esc(prod.name || 'Producto');
      const sku = esc(prod.sku || '');
      const barcode = esc(prod.barcode || '');
      const price = formatPrice(prod.price ?? 0);
      const barcodeSvg = code128(barcode);

      // Etiqueta: borde redondeado
      svg += `<rect x="${x}" y="${y}" width="${fmt.width}" height="${fmt.height}" `;
      svg += `rx="3" ry="3" fill="#fff" stroke="#9ca3af" stroke-width="0.6" />`;

      // Nombre (arriba, dos líneas máx)
      const nameY = y + 4;
      svg += `<text x="${x + 2}" y="${nameY}" font-family="Inter, sans-serif" `;
      svg += `font-size="${fmt.fontSize}px" font-weight="700" fill="#111827" `;
      svg += `textLength="${fmt.width - 4}mm" lengthAdjust="spacingAndGlyphs">`;
      svg += name.length > 28 ? name.slice(0, 26) + '…' : name;
      svg += `</text>`;

      // SKU (si existe, pequeño)
      let skuY = nameY + fmt.fontSize + 2;
      if (sku) {
        svg += `<text x="${x + 2}" y="${skuY}" font-family="Inter, sans-serif" `;
        svg += `font-size="${Math.max(fmt.fontSize - 2, 7)}px" fill="#6b7280">SKU: ${sku}</text>`;
        skuY += Math.max(fmt.fontSize - 2, 7) + 2;
      }

      // Código de barras SVG (centrado horizontalmente)
      const bw = 180; // ancho del SVG de código de barras generado
      const bh = 40;
      const bx = x + (fmt.width - 26) / 2; // ~26mm de ancho visual del código
      const by = skuY + 2;

      svg += `<g transform="translate(${bx}, ${by}) scale(0.145)">`;
      svg += barcodeSvg;
      svg += `</g>`;

      // Número del código de barras debajo
      const numY = by + fmt.barcodeHeight + 2;
      svg += `<text x="${x + fmt.width / 2}" y="${numY}" font-family="Inter, sans-serif" `;
      svg += `font-size="${Math.max(fmt.fontSize - 2, 7)}px" fill="#374151" text-anchor="middle">`;
      svg += barcode;
      svg += `</text>`;

      // Precio (abajo, grande y destacado)
      const priceY = numY + Math.max(fmt.fontSize - 2, 7) + 5;
      svg += `<text x="${x + fmt.width / 2}" y="${priceY}" font-family="Inter, sans-serif" `;
      svg += `font-size="${fmt.fontSize + 2}px" font-weight="800" fill="#0f766e" text-anchor="middle">`;
      svg += price;
      svg += `</text>`;
    }

    svg += `</svg>`;
    pages.push(svg);
  }

  return pages;
}

/** Abre una hoja de etiquetas en una ventana para imprimir (Ctrl+P). */
export function printLabels(products, formatKey = '24') {
  const pages = renderLabelsSheet(products, formatKey);
  const html = pages.map((svg, i) => {
    const breakBefore = i > 0 ? 'style="page-break-before: always;"' : '';
    return `<div ${breakBefore}>${svg}</div>`;
  }).join('');

  const win = window.open('', '_blank', 'width=800,height=1000');
  win.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Etiquetas de precio · NovaGest</title>
      <style>
        @page { size: A4; margin: 0; }
        body { margin: 0; background: #fff; }
        svg { display: block; margin: 0; }
      </style>
    </head>
    <body>
      ${html}
      <script>window.onload = () => window.print();</script>
    </body>
    </html>
  `);
  win.document.close();
}
