# Temas CSS de los widgets

Bambalinas permite compartir el diseño de los widgets que tienen CSS personalizado mediante un archivo estándar. El mismo archivo sirve para cualquier widget compatible; Bambalinas comprueba el destino antes de aplicar nada.

## Qué incluye un tema

Un tema incluye:

- El CSS personalizado.
- El estilo base para el que fue creado.
- La apariencia visual: colores, medidas, posición, opacidad, bordes y efectos.
- El nombre del tema y la fecha de creación.

No incluye textos, títulos, cuentas, URLs, anuncios, imágenes, redes sociales ni datos del directo.

## Formato

Cuando exportas un tema se descarga un archivo `.bmtheme.json`:

```json
{
  "format": "bambalinas-widget-theme",
  "version": 1,
  "widget": "likes",
  "name": "Neón rosa",
  "style": "classic",
  "appearance": {
    "style": "classic",
    "width": 420,
    "fontSize": 32,
    "background": "#171b24",
    "color": "#ffffff",
    "accent": "#ff668e",
    "opacity": 90,
    "borderOpacity": 50,
    "radius": 20,
    "position": "top-right"
  },
  "css": ".likes-board { border-radius: 24px; }",
  "createdAt": "2026-11-30T20:00:00.000Z"
}
```

| Campo | Descripción |
| --- | --- |
| `format` | Siempre `bambalinas-widget-theme`. Los temas antiguos con `stream-buddy-widget-theme` se siguen aceptando. |
| `version` | Versión del formato. Actualmente `1`. |
| `widget` | Widget de destino: `likes`, `gifters`, `points`, `auction`, `banners`, `social`, `spotify` o `riot`. |
| `name` | Nombre visible del tema, hasta 60 caracteres. |
| `style` | Estilo base del widget. Se aplica al importar. |
| `appearance` | Ajustes visuales. Solo se aceptan las claves permitidas por el widget. |
| `css` | CSS personalizado. |
| `createdAt` | Fecha de creación en formato ISO. |

También se puede importar un archivo `.css` suelto. En ese caso se aplica al estilo actual y no se modifica la apariencia.

## Widgets compatibles

| Widget | CSS máximo | Ajustes de apariencia principales |
| --- | --- | --- |
| Top likes | 20 000 | Estilo, ancho, tipografía, colores, opacidad, bordes, posición y efectos. |
| Top gifters | 20 000 | Estilo, ancho, tipografía, colores, opacidad, bordes, posición y efectos. |
| Puntos del canal | 20 000 | Estilo, ancho, tipografía, colores, opacidad, bordes, posición, avisos y efectos. |
| Subasta | 20 000 | Estilo, ancho, tipografía, colores, opacidad, bordes, posición y bloques visibles. |
| Anuncios rotativos | 4 000 | Formato, estilo, encuadre, tamaño, colores, bordes, posición y animaciones. |
| Redes sociales | 12 000 | Diseño, estilo, tipografía, colores, bordes, QR, imagen y animaciones de la tarjeta. |
| Canción actual | 12 000 | Reproductor, carátula, tema, colores, animaciones y tamaño del lienzo. |
| Tarjeta de rango | 48 000 | Tema, formato, fuente, estadísticas visibles, historial e iconos de campeón. |

El CSS se guarda por estilo en Redes sociales y Canción actual. Al importar, solo se reemplaza el estilo del tema y se conservan los demás.

## Cómo compartir un tema

1. Abre el widget y entra en su pestaña **CSS**.
2. Ajusta el diseño o escribe tu CSS.
3. Escribe un **Nombre del tema**.
4. Pulsa **Exportar tema**.
5. Comparte el archivo `.bmtheme.json` con quien quieras. Los archivos antiguos `.sbtheme.json` siguen siendo compatibles.

Para que el tema conserve también los colores y medidas del panel, puedes pulsar **Insertar CSS actual** antes de exportar. Ese botón escribe en el CSS los valores visuales actuales.

## Cómo importar un tema

1. Abre el widget y entra en su pestaña **CSS**.
2. Pulsa **Importar tema** y elige un `.bmtheme.json`, un `.sbtheme.json` antiguo o un `.css`.
3. Si el tema es de otro estilo o ya tienes CSS, Bambalinas pedirá confirmación.
4. El CSS personalizado se activa automáticamente.

Si el archivo pertenece a otro widget, tiene una versión desconocida, un estilo inválido, CSS roto o ajustes de apariencia no permitidos, no se aplica ningún cambio.

## Selectores recomendados

Los selectores disponibles aparecen dentro de cada editor, en **Selectores y variables disponibles**. Algunos de los más útiles son:

| Widget | Selectores |
| --- | --- |
| Top likes | `.likes-board`, `.likes-name`, `.likes-score`, `.likes-avatar`, `.likes-rank`, `.likes-board > header`, `.likes-board > ol > li`, `.likes-board > footer` |
| Top gifters | `.gifters-board`, `.gifters-name`, `.gifters-score`, `.gifters-avatar`, `.gifters-rank`, `.gifters-board > header`, `.gifters-board > ol > li`, `.gifters-board > footer` |
| Puntos del canal | `.points-board`, `.points-name`, `.points-score`, `.points-avatar`, `.points-rank`, `.points-banner`, `.points-board > header`, `.points-board > ol > li`, `.points-board > footer` |
| Subasta | `.auction-board`, `.auction-title`, `.auction-winner`, `.auction-value`, `.auction-clock`, `.auction-rank`, `.auction-avatar`, `.auction-name`, `.auction-bid`, `.auction-total` |
| Anuncios rotativos | `.bn-card`, `.bn-media`, `.bn-image`, `.bn-tag`, `.bn-caption`, `.bn-progress` |
| Redes sociales | `.social-stage`, `.social-card`, `.social-icon`, `.social-heading`, `.social-label`, `.social-handle`, `.social-media`, `.social-qr`, `.social-progress` |
| Canción actual | `.music-widget`, `.music-now`, `.music-art`, `.music-cover`, `.music-track`, `.music-title`, `.music-artist`, `.music-progress`, `.music-equalizer` |
| Tarjeta de rango | `.rank-card`, y las reglas de formato o tema mediante `[data-format]` y `[data-theme]` |

Usa `!important` cuando quieras reemplazar una variable que el panel aplica directamente en el elemento.

## Compatibilidad

- El formato está pensado para crecer sin romper temas antiguos.
- Si una versión futura cambia el formato, Bambalinas rechazará los archivos que no pueda interpretar con seguridad.
- Los temas de las escenas completas usan otro sistema independiente y no se mezclan con los temas de widget.
