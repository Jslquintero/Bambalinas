# Estándar de UX de Bambalinas

Guía obligatoria para módulos nuevos y referencia para refactorizar los existentes. Toma como base el editor de **Chat flotante** (`/chat`) y la activación de `/likes`.

## Principios

1. **Un módulo = cabecera + ajustes + vista previa/salida.**
   - Cabecera con `ModuleHeader` (`web/src/components/module-header.jsx`), compatibilidad de plataforma, botón de recorrido y enlaces de salida.
   - Ajustes en una tarjeta a la izquierda y vista previa/salida en una tarjeta a la derecha (sticky cuando el layout lo permita).
2. **Los ajustes se agrupan por tarea**, normalmente en pestañas (`EditorTabs`), y dentro de cada pestaña en bloques con título y separador.
3. **Jerarquía vertical por defecto.** Dentro de cada bloque los controles se apilan en una sola columna, en orden de arriba abajo: primero lo general o el método de activación, después las opciones que dependen de él y al final los límites o ajustes avanzados. Lo que depende de un interruptor aparece inmediatamente debajo y solo cuando está activo.
4. **Cada control responde a una necesidad concreta.** Si un control no encaja en un caso de uso del catálogo, no se inventa: se adapta el caso o se justifica.
5. **Etiquetas limpias.** No se muestran unidades técnicas en la etiqueta (`Tamaño`, no `Tamaño · px`). El contexto y la ayuda explican la unidad cuando hace falta.
6. **La ayuda va debajo del control** y solo cuando aporta información real (qué hace, límites, valores especiales).
7. **El estado general del módulo va fuera de las pestañas**, en la cabecera o en una sección introductoria.
8. **Reutilizar los componentes compartidos** de `web/src/components/fields.jsx` y `web/src/components/ui/`. No duplicar estilos ni controles locales.

## Catálogo de casos de uso

### 1. Activar u ocultar el módulo en el directo

- **Patrón:** sección introductoria fuera de las pestañas, en la parte superior de la tarjeta de ajustes.
- **Estructura:** título del módulo, descripción breve y switch a la derecha.
- **Componente:** `ModuleIntro` + `Toggle` (`fields.jsx`).
- **Referencias:** `RankingEditor` (`/likes`) y `/chat`.
- **No hacer:** meter el interruptor general dentro de una pestaña o de una lista de opciones.

```jsx
<ModuleIntro title="Chat flotante" description="Elige qué comentarios aparecen y cómo se ven en tu directo.">
  <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
</ModuleIntro>
```

### 2. Organizar los ajustes y su jerarquía

- **Pestañas (`EditorTabs`)** cuando hay varios grupos de tarea claramente distintos (por ejemplo: Chat, Filtros, Estilo).
- **Bloques (`SettingsSection`)** dentro de una pestaña cuando se separan subconjuntos de la misma tarea (`Origen y filtro`, `Disposición en pantalla`, `Color`).
- Cada bloque lleva un título corto y un separador superior; no se usan títulos decorativos ni subtítulos vacíos.
- **Orden jerárquico dentro de la pestaña y del bloque:**
  1. Lo general o el método de activación (`Leer todos`, `Leer por puntos`, `Motor de voz`).
  2. Las opciones que dependen de lo anterior, justo debajo del control que las activa (`Puntos por mensaje` debajo de `Leer por puntos`).
  3. Los límites, tiempos y ajustes avanzados (`Espera por usuario`, `Máximo de caracteres`, `Límite de mensajes en cola`).
  4. La gestión o copia de la configuración al final (`Biblioteca`).
- **Disposición vertical por defecto:** un control por fila y a ancho completo, en el mismo orden en que se lee y se configura. La etiqueta, el control y su ayuda forman una unidad que no se comparte con otros campos.
- **No usar rejillas `auto-fit`/`minmax` para mezclar campos de distinta naturaleza o altura** (por ejemplo, un `Select` con ayuda y otro sin ella, o inputs numéricos con sliders). Provoca que los controles queden en filas distintas, desalineados y con aspecto de estar mal colocados.
- **Rejillas solo para grupos homogéneos:** tarjetas de color (`ColorField`), sliders de la misma familia (`Tamaño`, `Contorno`, `Opacidad`) o `NumberSettings` con campos equivalentes. Todos los elementos de la fila deben tener la misma estructura y altura; si unos llevan ayuda y otros no, usar columna vertical.
- **Relación entre controles:** agrupar en el mismo bloque solo lo que se configura junto (motor y voz; velocidad y volumen; filtros de texto y usuarios). Lo que se configura en otro bloque no se intercala.
- **Referencias:** `/chat` para pestañas y bloques; `/tts` para jerarquía vertical y campos dependientes.

### 3. Activar o desactivar una opción

- **Patrón:** lista vertical de switches a ancho completo. Cada fila lleva título y descripción a la izquierda y el switch a la derecha; separación con línea entre filas.
- **Componentes:** `SwitchList` + `Toggle` / `ToggleRow` (`fields.jsx`).
- **No hacer:** rejillas de dos columnas de switches, switches sin etiqueta o sin descripción cuando la opción no sea obvia.
- **Semántica:** la etiqueta describe el estado activado en positivo (`Mostrar comandos (!)`, no `Ocultar comandos (!)`). Si la configuración guarda el valor invertido, se invierte al leer y al escribir.

```jsx
<SwitchList>
  <ToggleRow label="Mostrar comandos (!)" description="Mensajes que empiezan por !, como !precio o !redes."
    checked={!config.hideCommands} onCheckedChange={checked => update('hideCommands', !checked)}/>
  <Toggle name="showName" label="Mostrar nombre" description="Añade el usuario delante de cada comentario."
    settings={config} update={update}/>
</SwitchList>
```

### 4. Ajustar un valor numérico acotado

- **Slider + valor visible (`RangeField`)** cuando el rango es pequeño, el usuario ajusta "a ojo" y los saltos son enteros o pasos claros: tamaño, opacidad, borde, posición, límites, velocidad, separación, etc.
- La etiqueta no incluye unidades. El valor numérico actual se muestra a la derecha en un `<output>`.
- Si existe un valor especial, se muestra con texto en el propio valor (`0` → `Automático`) y se explica en la ayuda.
- **Referencia:** pestaña Chat y pestaña Estilo de `/chat`.

```jsx
<RangeField label="Filas" hint="0 = automático (1 a 20)." min={0} max={20}
  value={config.lanes} display={value => value === 0 ? 'Automático' : value}
  onChange={value => update('lanes', value)}/>
```

### 5. Introducir un valor numérico exacto o de rango amplio

- **`Input` numérico (`NumberSettings` o `Field` + `Input`)** cuando el valor es una cifra que el usuario conoce o necesita precisión: puntos, costes, cooldowns, tiempos largos, conversiones, cantidades configurables.
- Mantener `min`, `max` y `step` en el input y validar en el backend.
- **No usar slider** para rangos muy amplios (por ejemplo 0–1 000 000) ni para valores decimales de precisión.
- **Regla rápida:** si el usuario diría "un poco más" → slider; si diría "exactamente 250" → número.

### 6. Elegir entre opciones cerradas

- **`Select`** para listas de opciones (plataforma, dirección, tipografía, grosor…), especialmente si son más de tres.
- Cuando la elección es visual o hay pocas opciones fijas (estilos, formatos), se pueden usar tarjetas o botones segmentados, con estado seleccionado visible (`aria-pressed` o equivalente).
- No usar radios sueltos sin agrupar ni selects para dos opciones que encajan mejor como switch (activar/desactivar).

### 7. Elegir un color

- **Tarjetas de color (`ColorField`)** en rejilla de dos columnas: muestra de color a la izquierda, nombre de la zona y valor hexadecimal en mayúsculas debajo.
- Toda la tarjeta abre el selector nativo; el foco debe ser visible.
- La sección se titula `Color` y agrupa todos los colores del mismo bloque.
- **Referencia:** pestaña Estilo de `/chat`.

```jsx
<SettingsSection title="Color" className="chat-color-section">
  <div className="color-field-grid">
    <ColorField label="Texto" value={config.color} onChange={value => update('color', value)}/>
    <ColorField label="Borde" value={config.outline} onChange={value => update('outline', value)}/>
  </div>
</SettingsSection>
```

### 8. Escribir texto libre o listas

- **`Textarea`** con ayuda debajo: una por línea, formato esperado, límite o a qué otros módulos afecta.
- Para listas compartidas entre módulos, indicar en la ayuda que se comparten y qué botón las guarda.
- Los textos de una sola línea usan `Input` de texto con `maxLength` cuando aplique.

### 9. Probar, limpiar o lanzar acciones

- Las acciones de prueba y limpieza van **debajo de la vista previa**, dentro de su tarjeta, no encima de los ajustes.
- Botón principal para la acción de prueba (`Probar comentario`) y botón secundario para limpiar (`Vaciar pantalla`).
- Las acciones destructivas o de reinicio deben ser visualmente secundarias y pedir confirmación cuando no sean reversibles.

### 10. Mostrar la salida del módulo

- Enlace de salida en las acciones del `ModuleHeader` con `OutputLinks` (copiar y abrir).
- La vista previa y los datos de estado viven en la tarjeta derecha; si la página tiene scroll, la tarjeta queda sticky.
- Los datos de la vista previa (plataforma, conectado, elementos recientes, visible/oculto) se resumen en una línea inferior.

### 11. Estados de guardado y errores

- Badge de estado en las acciones de la cabecera: `Guardado` / `Cambios pendientes` / `Guardando…`.
- Error de guardado debajo de las pestañas de ajustes, con estilo de error.
- No duplicar badges de estado dentro de las pestañas.

### 12. Ayuda, recorrido y accesibilidad

- `ModuleTourButton` en las acciones del header y guía registrada en `web/src/lib/module-guides.js` con selectores `data-guide="<modulo>-..."` en los bloques principales.
- Cada control debe tener etiqueta asociada (`Field` genera `htmlFor`/`id`), foco visible y contraste suficiente.
- Los valores mostrados se actualizan en vivo sin perder el foco del control.

### 13. Botones de acción e iconos

- **Icono + texto visible por defecto.** Las acciones de una fila, tarjeta, barra de herramientas o listado deben mostrar el icono acompañado de una etiqueta corta e imperativa (`Editar`, `Duplicar`, `Eliminar`, `Cuadrícula`, `Lista`). No depender solo de un icono para que la acción se entienda.
- **Icono solo como excepción.** Solo se permite un botón sin texto visible cuando el espacio es realmente reducido o la acción es universal y secundaria (por ejemplo, cerrar un diálogo o limpiar una búsqueda). En ese caso debe llevar `aria-label` y `title` descriptivos, foco visible y un tamaño cómodo de pulsación.
- **Contexto completo en accesibilidad.** Aunque el texto visible sea corto, `aria-label` y `title` deben indicar la acción y el elemento afectado (`Editar !esparta`, `Eliminar !esparta`, `Cerrar editor`). Evitar etiquetas genéricas como «Editar» o «Eliminar» cuando conviven varias acciones iguales en una lista.
- **La fila selecciona, el botón edita.** En listados y tablas, pulsar una fila o tarjeta solo la selecciona para la vista previa; no debe abrir un editor ni ejecutar acciones destructivas. Editar, duplicar o eliminar se hacen siempre desde un botón explícito. La selección actual debe verse resaltada (`data-selected`, `aria-pressed` o equivalente).
- **Acción explícita para lo destructivo.** Eliminar, reiniciar o vaciar no se dispara desde la fila ni desde un icono sin contexto. Usar `variant="destructive"` o una acción secundaria claramente diferenciada y pedir confirmación cuando no sea reversible.
- **Jerarquía visual clara:**
  - Acción principal de la tarea: `Button` por defecto (`Guardar comandos`, `Probar comentario`).
  - Acción secundaria: `variant="outline"` (`Probar en salida`, `Vaciar pantalla`).
  - Acción terciaria o de ajuste: `variant="ghost"` (`Editar`, `Descartar`).
  - Acción destructiva: `variant="destructive"` o `ghost` solo si es reversible y está confirmada.
- **Estados visibles.** Los botones que alternan entre opciones (vistas, filtros, pestañas visuales) usan `aria-pressed` o el estado seleccionado correspondiente. Los botones deshabilitados deben explicar el motivo en la ayuda o en el contexto de la sección, no quedar mudos.
- **Orden y ubicación.** Las acciones principales del módulo van en la cabecera (`estado`, `ModuleTourButton`, `OutputLinks`); las de probar y limpiar, debajo de la vista previa; las de guardar/descartar, al final de los ajustes. No mezclar acciones de prueba encima de los ajustes.
- **Reutilizar `Button` de `ui/button.jsx`.** No crear botones ni estilos locales duplicados; usar sus variantes y tamaños para mantener consistencia.

## Componentes compartidos

Todos en `web/src/components/fields.jsx` (estilos en `fields.css`) salvo los indicados:

| Componente | Uso |
| --- | --- |
| `Field` | Etiqueta + control + ayuda. Base de todos los campos. |
| `ToggleRow` / `Toggle` | Fila con etiqueta, descripción opcional y switch. |
| `SwitchList` | Lista vertical de switches con separadores. |
| `SettingsSection` | Bloque de ajustes con título y línea superior. |
| `ModuleIntro` | Cabecera introductoria con switch general a la derecha. |
| `RangeField` | Slider con valor visible y valor especial opcional. |
| `ColorField` | Tarjeta de color con muestra, etiqueta y hex. |
| `NumberSettings` | Grupo de inputs numéricos exactos. |
| `Select` / `Input` / `Textarea` | Controles base de `ui/`. |
| `Button` | Botón base de `ui/button.jsx`; variantes `default`, `outline`, `ghost`, `destructive` y tamaños `sm`/`icon`. |
| `ModuleHeader` / `ModuleTourButton` / `OutputLinks` | Cabecera, recorrido y salida del módulo. |

## Reglas de copy

- Español, frases cortas e imperativas en botones (`Probar comentario`, `Guardar palabras`).
- Títulos de bloque: sustantivo o frase nominal (`Origen y filtro`, `Disposición en pantalla`).
- Descripciones de switches: una frase que explique el efecto real, sin repetir la etiqueta.
- Las unidades se explican en la ayuda o en el contexto, no en la etiqueta.
- Valores especiales con texto legible (`Automático`), no con signos ni códigos.

## Checklist: módulo nuevo

- [ ] `ModuleHeader` con icono/tono registrados, compatibilidad y `ModuleTourButton`.
- [ ] `OutputLinks` con la salida del módulo.
- [ ] Interruptor general fuera de las pestañas con `ModuleIntro`.
- [ ] Ajustes agrupados en pestañas y bloques `SettingsSection`.
- [ ] Jerarquía vertical: general → dependientes → límites/avanzado; cada dependiente debajo de su interruptor.
- [ ] Campos apilados en una columna; rejillas solo para grupos homogéneos de la misma estructura.
- [ ] Cada control usa el componente compartido que corresponde a su caso de uso.
- [ ] Etiquetas sin unidades; ayudas solo cuando aportan información.
- [ ] Booleans en `SwitchList`, con etiqueta en positivo.
- [ ] Colores con `ColorField`.
- [ ] Acciones de prueba/limpieza debajo de la vista previa.
- [ ] Botones de acción con icono + texto visible y contexto (`aria-label`/`title`); iconos solos solo como excepción justificada.
- [ ] Pulsar una fila selecciona; editar, duplicar y eliminar tienen botón explícito.
- [ ] Estado de guardado en la cabecera y errores bajo las pestañas.
- [ ] Recorrido actualizado en `module-guides.js` y `data-guide` en los bloques.
- [ ] Tests del módulo (`tests/<modulo>.test.js` y `tests/<modulo>-ui.test.js` si aplica).

## Checklist: módulo existente

- [ ] ¿El interruptor general está fuera de las pestañas? Si no, moverlo a `ModuleIntro`.
- [ ] ¿Hay inputs numéricos que deberían ser `RangeField` según la regla slider/número?
- [ ] ¿Las etiquetas incluyen unidades innecesarias (`· px`, `· %`, `· s`)? Eliminarlas.
- [ ] ¿Los switches están en rejilla de dos columnas o sin descripción? Pasarlos a `SwitchList`.
- [ ] ¿Los colores usan inputs `type="color"` sueltos? Pasarlos a `ColorField`.
- [ ] ¿Los ajustes están mezclados sin bloques? Reagrupar con `EditorTabs` y `SettingsSection`.
- [ ] ¿Los campos están apilados en vertical y en orden jerárquico? Si no, pasarlos a una columna y colocar cada opción dependiente debajo de su interruptor.
- [ ] ¿Hay rejillas `auto-fit` que mezclan selects, sliders o campos con y sin ayuda? Sustituirlas por una columna vertical.
- [ ] ¿Las acciones de prueba/limpieza están encima de los ajustes? Moverlas bajo la vista previa.
- [ ] ¿Hay botones de acción solo con icono? Añadir texto visible o, si es una excepción justificada, `aria-label` y `title` con contexto.
- [ ] ¿Al pulsar una fila se abre un editor o se ejecuta una acción? Cambiarlo para que solo seleccione y usar botones explícitos para editar/duplicar/eliminar.
- [ ] ¿Hay estilos o componentes locales duplicados que ya existen en `fields.jsx`? Reutilizarlos.
- [ ] Actualizar los tests de UI del módulo si cambian selectores o tipos de input.
- [ ] Ejecutar solo los tests del módulo editado.

## Estado de adopción

El estándar es obligatorio para módulos nuevos. La migración de módulos existentes se hará de forma gradual, un módulo por commit, empezando por los que más inputs numéricos y switches acumulan (`points`, `commands`, `banners`, `auction`, `social`, `activity`, `notifications`, `wheel`, `giveaway`…). Los módulos ya alineados son `chat` (referencia de pestañas y vista previa), `likes` (activación general) y `tts` (jerarquía vertical y filtros).
