// Convierte cifras a palabras en español para que los motores de voz no
// tengan que interpretar dígitos (Pocket TTS los pronuncia mal).

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince'];
const TEENS = ['dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
const TWENTIES = ['veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function belowHundred(n, apocope) {
  if (n < 16) return n === 1 && apocope ? 'un' : UNITS[n];
  if (n < 20) return TEENS[n - 16];
  if (n < 30) return n === 21 && apocope ? 'veintiún' : TWENTIES[n - 20];
  const unit = n % 10;
  if (!unit) return TENS[Math.floor(n / 10)];
  return `${TENS[Math.floor(n / 10)]} y ${unit === 1 && apocope ? 'un' : UNITS[unit]}`;
}

function belowThousand(n, apocope) {
  if (n === 100) return 'cien';
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  if (!rest) return HUNDREDS[hundred];
  return `${hundred === 1 ? 'ciento' : HUNDREDS[hundred]} ${belowHundred(rest, apocope)}`;
}

function belowMillion(n, apocope) {
  if (n < 1000) return belowThousand(n, apocope);
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const head = thousands === 1 ? 'mil' : `${belowThousand(thousands, true)} mil`;
  return rest ? `${head} ${belowThousand(rest, apocope)}` : head;
}

export function numberToSpanishWords(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) return '';
  if (n === 0) return 'cero';
  if (n < 1e6) return belowMillion(n, false);
  if (n < 1e12) {
    const millions = Math.floor(n / 1e6);
    const rest = n % 1e6;
    const head = millions === 1 ? 'un millón' : `${numberToSpanishWords(millions)} millones`;
    return rest ? `${head} ${belowMillion(rest, false)}` : head;
  }
  const billions = Math.floor(n / 1e12);
  const rest = n % 1e12;
  const head = billions === 1 ? 'un billón' : `${numberToSpanishWords(billions)} billones`;
  return rest ? `${head} ${numberToSpanishWords(rest)}` : head;
}

export function digitsToSpanishWords(digits) {
  return [...String(digits)].map(digit => UNITS[Number(digit)] ?? '').filter(Boolean).join(' ');
}

function readInteger(digits) {
  // Los ceros a la izquierda (códigos, dorsales) se leen dígito a dígito.
  if (digits.length > 1 && digits.startsWith('0')) return digitsToSpanishWords(digits);
  if (digits.length > 12) return digitsToSpanishWords(digits);
  return numberToSpanishWords(Number(digits)) || digitsToSpanishWords(digits);
}

function numberPhrase(integer, decimals) {
  const words = readInteger(integer);
  return decimals === undefined ? words : `${words} coma ${digitsToSpanishWords(decimals)}`;
}

function readNumberToken(token) {
  // Miles al estilo español (1.234.567) con decimales opcionales tras coma.
  const grouped = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/.exec(token);
  if (grouped) return numberPhrase(grouped[1].replace(/\./g, ''), grouped[2]);
  const single = /^(\d+)[.,](\d+)$/.exec(token);
  if (single) {
    const separator = token[single[1].length];
    // En español "1.500" son miles; "3.5" y "3,5" se leen como decimales.
    if (separator === '.' && single[2].length === 3 && single[1] !== '0') return numberPhrase(single[1] + single[2]);
    return numberPhrase(single[1], single[2]);
  }
  return numberPhrase(token.replace(/[.,]/g, ''));
}

export function numbersToSpanishWords(text) {
  return String(text).replace(/(?<![\p{L}\p{N}])\d+(?:[.,]\d+)*(?![\p{L}\p{N}])/gu, token => readNumberToken(token));
}
