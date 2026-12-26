import { useEffect, useRef, useState } from 'react';

// Valores de ejemplo por plataforma, como los `likesSample`/`giftersSample`
// que usan los demás módulos para «Ver ejemplo» y la vista previa del editor.
export const viewerSample = {
  tiktok: 1284,
  twitch: 3421,
};

// Plataformas activas del contador en el orden fijo del módulo.
function selectedPlatforms(platforms) {
  const list = Array.isArray(platforms) ? platforms.filter(id => Object.prototype.hasOwnProperty.call(viewerSample, id)) : [];
  return list.length ? list : ['tiktok'];
}

// Datos de ejemplo para una configuración del contador: una entrada por
// plataforma activa con su número de muestra.
export function viewerCounterSample(platforms, config) {
  const list = selectedPlatforms(platforms ?? config?.platforms);
  return list.map(id => ({ id, count: viewerSample[id] || 0 }));
}

// Ejemplo animado del contador (mismo patrón que useLikesDemo/useGiftersDemo):
// con «Ver ejemplo» activo los números suben y bajas alrededor del valor de
// muestra; al desactivarlo se vuelven a los valores iniciales.
export function useViewerDemo(active, initial) {
  const [rows, setRows] = useState(initial);
  const key = initial.map(row => row.id + ':' + row.count).join(',');
  useEffect(() => {
    setRows(initial);
    if (!active) return;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      setRows(previous => previous.map((row, index) => {
        const base = initial[index]?.count || 0;
        if (!base) return row;
        // Sube y baja con un ritmo más marcado para que se note el cambio.
        const wave = Math.sin((step + index * 2) / 1.6) * 0.14;
        const jitter = ((step * 37 + index * 53) % 11 - 5) / 100;
        const next = Math.max(0, Math.round(base * (1 + wave + jitter)));
        return next === row.count ? row : { ...row, count: next };
      }));
    }, 1300);
    return () => clearInterval(timer);
  }, [active, key]);
  return rows;
}

const reducedMotion = () => {
  try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
};

// Vista de odómetro: cada dígito es una tira vertical 0-9 que rueda hasta su
// posición, como el cuentakilómetros de un coche. Los separadores (puntos de
// miles) se muestran fijos.
function OdometerNumber({ value, className, style, title }) {
  const text = value.toLocaleString('es');
  return <span className={className} style={style} title={title} aria-label={String(value)}>
    {Array.from(text).map((char, index) => {
      if (!/[0-9]/.test(char)) return <span className="viewer-counter-reel-sep" key={'sep-' + index}>{char}</span>;
      const digit = Number(char);
      return <span className="viewer-counter-reel" key={'reel-' + index} aria-hidden="true">
        <span className="viewer-counter-reel-track" style={{ transform: `translateY(-${digit}em)` }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(number => <span className="sb-text-fx" key={number}>{number}</span>)}
        </span>
      </span>;
    })}
  </span>;
}

// Número animado del contador. `animation` elige el efecto al cambiar:
// - none: cambio directo
// - count: cuenta desde el valor anterior hasta el nuevo
// - pop: cuenta + pequeño salto con brillo
// - odometer: dígitos rodando como un cuentakilómetros
// - flip: cuenta + giro vertical
// - slide: cuenta + entrada deslizándose desde abajo
export function ViewerCount({ value, animation = 'pop', className = '', style, title }) {
  const target = Number(value) || 0;
  const mode = animation || 'none';
  const tween = mode === 'count' || mode === 'pop' || mode === 'flip' || mode === 'slide';
  const [shown, setShown] = useState(target);
  const [bumpKey, setBumpKey] = useState(0);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (!tween || reducedMotion()) {
      current.current = target;
      setShown(target);
      return;
    }
    let frame, start;
    const duration = 480;
    const tick = time => {
      start ??= time;
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(from + (target - from) * eased);
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    if (mode !== 'count') setBumpKey(key => key + 1);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, mode, tween]);
  if (mode === 'odometer') {
    return <OdometerNumber value={target} className={(className + ' has-odometer').trim()} style={style} title={title}/>;
  }
  const bump = tween && mode !== 'count' && bumpKey > 0;
  const classes = [className, bump ? 'is-bumping is-' + mode : ''].filter(Boolean).join(' ');
  return <span key={mode === 'count' ? 0 : bumpKey} className={classes} style={style} title={title}>
    {shown.toLocaleString('es')}
  </span>;
}
