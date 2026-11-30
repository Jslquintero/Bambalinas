import { isDesktopApp, saveDownloadFile } from './desktop.js';

export async function downloadFile(filename, content, type) {
  if (isDesktopApp()) {
    const path = await saveDownloadFile(filename, content);
    return { saved: Boolean(path), path: path || null };
  }
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { saved: true, path: null };
}
