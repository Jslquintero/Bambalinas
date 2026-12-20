import parse from 'postcss/lib/parse';

export const maxCustomThemes=20;
export const baseThemeCSS=`/* ============================================================================
   CONTEXTO PARA AGENTES DE IA Y EDITORES DEL TEMA
   ----------------------------------------------------------------------------
   Qué es esto:
   CSS de un tema de escena de Layout. Vive aislado en un shadow DOM: solo
   afecta a esta escena y a su salida, no al panel de la app. No uses body,
   html, #root ni selectores globales.

   Qué se puede tocar:
   Solo la apariencia. La posición, el tamaño, el orden de capas, la fase y la
   transparencia de las ventanas se editan en el lienzo, no aquí.

   Límites:
   - Máximo 20.000 caracteres de CSS (este comentario incluido).
   - Permitido: @media, @supports, @container, @keyframes, @-webkit-keyframes.
   - Prohibido: @import y cualquier otra @regla.
   - Campos del inspector: hex de 6 dígitos (#rrggbb). En CSS, cualquier
     color válido (rgba, hsl, color-mix, degradados...).

   Elementos disponibles (DOM):
   - Texto: .layout-text-item.layout-item > .layout-title.layout-text-title
     + .layout-content.layout-text-body > .sb-text-fx.
   - Ventana: .layout-item.layout-element > .layout-title + .layout-content.
     El interior de .layout-content es transparente: deja ver la cámara o el
     juego que esté debajo de la salida.
   - Barra inferior: .layout-item > .layout-title.taskbar-strip.
   - Iconos: .layout-icon-row > .icon-row-content > .row-shortcut >
     .row-icon-picture + .row-icon-name.
   - Imagen o GIF: .layout-image-item > img.layout-image.
   - Cuenta regresiva: .layout-countdown-item > .layout-countdown o
     .layout-countdown-bar > .layout-countdown-bar-fill.
   - Reloj: .layout-clock-item > .layout-clock > .layout-clock-value.
   - Fecha: .layout-date-item > .layout-date > .layout-date-value.
   - Forma: .layout-fill-item > .layout-fill >
     .layout-shape.layout-shape-rect (rectángulo) o svg.layout-shape-vector
     (elipse, triángulo, línea) con .shape-fill y .shape-stroke.
   - Forma de fondo: svg.layout-background > g > .layout-shape-bg. Se recorta
     en las ventanas y no tapa la cámara.
   - Cámara flotante: .layout-item.messenger-camera > svg.

   Atributos por elemento:
   - data-element-id: identificador único (UUID). Cambia al duplicar el
     elemento; evítalo para estilos reutilizables.
   - data-shape: rect | ellipse | triangle | line (solo formas).
   - data-text-effect: solid | gradient | neon | cartoon | pop | gummy | prism.
   - La «Clase CSS» del inspector se añade al wrapper y se conserva al
     duplicar. Es la forma recomendada de estilizar: .mi-clase { ... }.

   Variables del tema:
   --accent, --text, --title-background.
   Variables del layout integrado: --layout-accent, --layout-surface,
   --layout-title, --layout-text.
   Formas: --shape-fill, --shape-stroke, --shape-stroke-width (px),
   --shape-radius (px), --shape-opacity (0-1).
   Efectos de texto: --sb-fx-1 ... --sb-fx-5.

   Estados:
   .selected (seleccionado en el editor), .editable (solo en el editor),
   .is-background (elemento marcado como fondo).

   Prioridad:
   El inspector aplica estilos y variables inline. Para sobrescribirlos usa
   !important o redefine la variable en el elemento que la consume, por
   ejemplo: .mi-clase .layout-shape { --shape-fill: #a855f7; }.

   Ejemplos:
   .mi-panel .layout-shape {
     background: linear-gradient(160deg, #1e1035, #0d0719);
     border: 2px solid #a855f7;
     border-radius: 24px;
     box-shadow: 0 12px 30px #0008;
   }
   [data-shape="ellipse"].mi-orbita .shape-fill { fill: #7c3aed; }
   .mi-ventana .layout-title {
     background: linear-gradient(90deg, #7c3aed, #db2777);
   }

   Buenas prácticas para un agente:
   1. No inventes posiciones ni tamaños: usa el lienzo o el JSON del layout.
   2. Prefiere clases CSS y variables antes que selectores por UUID.
   3. No dependas de estructura interna que no esté listada aquí.
   4. Mantén el CSS corto y evita filtros o blur grandes en muchos elementos.
   5. Si cambias el contrato de selectores, actualiza este comentario.
   ============================================================================ */
:host {
  --accent: #7dd3fc;
  --title-background: #142b43;
  --text: #f1f5f9;
  font-family: "Segoe UI", sans-serif;
}

.layout-element {
  border: 2px solid var(--accent);
  border-radius: 12px;
  box-shadow: 0 0 16px #7dd3fc33;
}

.layout-title {
  background: var(--title-background);
  color: var(--text);
  font-weight: 700;
  letter-spacing: 0.5px;
}

.layout-content {
  color: var(--text);
  /* El interior permanece transparente. */
  background: transparent;
}

.layout-countdown {
  color: var(--text);
}

.layout-clock,
.layout-date {
  color: var(--text);
}

.row-icon-picture {
  border: 2px solid var(--accent);
  border-radius: 10px;
}

.row-icon-name {
  color: var(--text);
  text-shadow: 0 2px 4px #000;
}

.taskbar .layout-title {
  background: linear-gradient(90deg, #142b43, #21526c);
}
`;

export function validateThemeCSS(css, { maxLength = 20000, allowLayers = false } = {}) {
  if(typeof css!=='string'||css.length>maxLength)throw new Error('El CSS admite hasta '+maxLength.toLocaleString('es')+' caracteres.');
  let root;
  try{root=parse(css,{map:false});}
  catch(error){throw new Error(`CSS: ${error.reason||error.message} (línea ${error.line||1}, columna ${error.column||1}).`);}
  root.walkAtRules(rule=>{
    if(allowLayers && rule.name.toLowerCase()==='layer')return;
    if(!['media','supports','container','keyframes','-webkit-keyframes'].includes(rule.name.toLowerCase()))throw new Error(`@${rule.name} no está disponible. Usa estilos locales, @media, @supports o @keyframes.`);
  });
  return css;
}

export function validateCustomThemes(value) {
  if(!Array.isArray(value)||value.length>maxCustomThemes)throw new Error('La biblioteca admite hasta 20 temas personalizados.');
  const ids=new Set();
  return value.map(theme=>{
    if(!theme||typeof theme.id!=='string'||!/^custom-[a-z0-9-]{1,70}$/.test(theme.id)||ids.has(theme.id)||typeof theme.name!=='string'||!theme.name.trim()||theme.name.length>60)throw new Error('Tema personalizado inválido.');
    ids.add(theme.id);
    const { cssEnabled } = theme;
    if(cssEnabled!==undefined&&typeof cssEnabled!=='boolean')throw new Error('Estado del CSS personalizado inválido.');
    return {id:theme.id,name:theme.name,css:validateThemeCSS(theme.css),...(cssEnabled===undefined?{}:{cssEnabled})};
  });
}
