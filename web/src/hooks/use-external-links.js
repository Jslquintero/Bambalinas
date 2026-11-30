import { useEffect } from 'react';
import { isDesktopApp, openExternal } from '../lib/desktop';

// En la app de Windows, WebView2 no entrega los enlaces externos al manejador
// nativo de Tauri. Los abrimos desde aquí con el navegador predeterminado.
export function useExternalLinks(notice) {
  useEffect(() => {
    if (!isDesktopApp()) return;
    const click = event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.composedPath().find(node => node instanceof HTMLAnchorElement);
      if (!anchor) return;
      let target;
      try { target = new URL(anchor.href, window.location.href); } catch { return; }
      if (!/^https?:$/.test(target.protocol) || target.origin === window.location.origin) return;
      event.preventDefault();
      openExternal(target.href).catch(error => notice?.(error?.message || 'No se pudo abrir el enlace en el navegador.', { type: 'error' }));
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, [notice]);
}
