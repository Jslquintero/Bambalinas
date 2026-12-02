import { useLayoutEffect, useRef, useState } from 'react';
import { fitFontSize } from '../lib/board-fit';

const STAGE_SELECTOR = '.likes-stage,.gifters-stage,.points-stage,.auction-stage';

function findStage(node) {
  if (!node) return null;
  const root = node.getRootNode?.();
  const host = root && root.host ? root.host : node;
  return host.closest?.(STAGE_SELECTOR) || null;
}

function contentBox(stage) {
  const style = getComputedStyle(stage);
  return {
    width: stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    height: stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  };
}

/**
 * Keeps the configured board width and reduces the font size just enough for
 * every configured row to fit the output stage. This avoids cropping the last
 * row without shrinking the whole widget horizontally.
 */
export function useOutputBoard(config, { previewWidth, signature = '', active = true } = {}) {
  const ref = useRef(null);
  const [stageWidth, setStageWidth] = useState(null);
  const [fontSize, setFontSize] = useState(config.fontSize);

  useLayoutEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const stage = findStage(node);
    if (!stage) {
      setStageWidth(null);
      return;
    }
    const measure = () => {
      const { width } = contentBox(stage);
      setStageWidth(Number.isFinite(width) ? width : null);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(stage);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [active]);

  const baseWidth = stageWidth ?? previewWidth ?? (typeof window === 'undefined' ? 960 : window.innerWidth - 64);
  const percent = config.widthMode === 'percent';
  const width = Math.max(120, Math.min(
    Math.max(120, baseWidth),
    percent
      ? baseWidth * Math.max(1, Math.min(100, Number(config.widthPercent) || 50)) / 100
      : Number(config.width) || 420,
  ));

  useLayoutEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const stage = findStage(node);
    if (!stage) {
      setFontSize(config.fontSize);
      return;
    }
    const fit = () => {
      const available = contentBox(stage);
      let next = config.fontSize;
      node.style.fontSize = `${next}px`;
      node.style.maxHeight = 'none';
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const natural = node.offsetHeight;
        if (natural <= available.height) break;
        next = fitFontSize(next, natural, available.height);
        node.style.fontSize = `${next}px`;
      }
      node.style.maxHeight = '';
      node.style.fontSize = '';
      setFontSize(current => (Math.abs(current - next) < 0.1 ? current : next));
    };
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(stage);
    window.addEventListener('resize', fit);
    let cancelled = false;
    if (document.fonts?.ready?.then) document.fonts.ready.then(() => { if (!cancelled) fit(); }).catch(() => {});
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [active, width, config.fontSize, config.limit, config.style, config.showTitle, config.showTotal, config.position, signature]);

  return { ref, width, fontSize };
}
