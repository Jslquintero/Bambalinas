import { downloadFile } from './download-file.js';
import { maxWidgetThemeFileSize, parseWidgetTheme, widgetThemeFileName } from '../../../shared/widget-themes.js';

function readText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de tema.'));
    reader.readAsText(file, 'UTF-8');
  });
}

export async function readWidgetThemeFile(file, { widget, style, name } = {}) {
  if (!/\.(css|json|bmtheme|sbtheme)$/i.test(file.name)) throw new Error('Selecciona un archivo .bmtheme.json, .sbtheme.json o .css.');
  if (file.size > maxWidgetThemeFileSize) throw new Error('El archivo de tema es demasiado grande. Máximo 200 KB.');
  const text = await readText(file);
  const fallbackName = (name || file.name.replace(/(?:\.(?:bmtheme|sbtheme))?\.(?:css|json)$/i, '') || 'Tema importado').slice(0, 60);
  return parseWidgetTheme(text, { widget, style, name: fallbackName });
}

export function downloadWidgetTheme(theme) {
  return downloadFile(widgetThemeFileName(theme), JSON.stringify(theme, null, 2), 'application/json;charset=utf-8');
}
