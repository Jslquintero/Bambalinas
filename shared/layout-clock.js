export const defaultClockFormat = 'HH:mm:ss';
export const maxClockFormatLength = 40;
export const clockFormatPresets = [
  { id: 'full', label: 'Horas, minutos y segundos', format: 'HH:mm:ss' },
  { id: 'short', label: 'Horas y minutos', format: 'HH:mm' },
  { id: 'twelve', label: '12 horas con AM/PM', format: 'hh:mm A' },
];
export const defaultDateFormat = 'dd.mm.yyyy';
export const maxDateFormatLength = 40;
export const dateFormatPresets = [
  { id: 'dots', label: 'Día.Mes.Año (dd.mm.yyyy)', format: 'dd.mm.yyyy' },
  { id: 'slashes', label: 'Día/Mes/Año (dd/mm/yyyy)', format: 'dd/mm/yyyy' },
  { id: 'iso', label: 'Año-Mes-Día (yyyy-mm-dd)', format: 'yyyy-mm-dd' },
  { id: 'long', label: 'Día de mes de año', format: 'd [de] mmmm [de] yyyy' },
];
const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function pad(value, length = 2) {
  return String(value).padStart(length, '0');
}

function clockParts(date) {
  const hours = date.getHours();
  return {
    H: hours,
    h: hours % 12 || 12,
    m: date.getMinutes(),
    s: date.getSeconds(),
    pm: hours >= 12,
  };
}

export function clockFormatError(value) {
  if (typeof value !== 'string' || value.length > maxClockFormatLength) return 'Formato de reloj inválido';
  return '';
}

export function validateClockFormat(value, fallback = defaultClockFormat) {
  if (clockFormatError(value)) throw new Error('Formato de reloj inválido');
  return value || fallback;
}

export function dateFormatError(value) {
  if (typeof value !== 'string' || value.length > maxDateFormatLength) return 'Formato de fecha inválido';
  return '';
}

export function validateDateFormat(value, fallback = defaultDateFormat) {
  if (dateFormatError(value)) throw new Error('Formato de fecha inválido');
  return value || fallback;
}

export function formatClock(date, format = defaultClockFormat) {
  const source = typeof format === 'string' && format ? format : defaultClockFormat;
  const parts = clockParts(date);
  return source.replace(/\[([^\]]*)\]|HH|H|hh|h|mm|m|ss|s|A|a/g, (token, literal) => {
    if (literal !== undefined) return literal;
    switch (token) {
      case 'HH': return pad(parts.H);
      case 'H': return String(parts.H);
      case 'hh': return pad(parts.h);
      case 'h': return String(parts.h);
      case 'mm': return pad(parts.m);
      case 'm': return String(parts.m);
      case 'ss': return pad(parts.s);
      case 's': return String(parts.s);
      case 'A': return parts.pm ? 'PM' : 'AM';
      case 'a': return parts.pm ? 'pm' : 'am';
      default: return token;
    }
  });
}

export function formatClockDate(date, format = defaultDateFormat) {
  const source = typeof format === 'string' && format ? format : defaultDateFormat;
  const day = date.getDate(), month = date.getMonth();
  return source.replace(/\[([^\]]*)\]|mmmm|mmm|yyyy|dd|mm|yy|d|m/g, (token, literal) => {
    if (literal !== undefined) return literal;
    switch (token) {
      case 'dd': return pad(day);
      case 'd': return String(day);
      case 'mmmm': return monthNames[month];
      case 'mmm': return monthNames[month].slice(0, 3);
      case 'mm': return pad(month + 1);
      case 'm': return String(month + 1);
      case 'yyyy': return String(date.getFullYear());
      case 'yy': return pad(date.getFullYear() % 100);
      default: return token;
    }
  });
}
