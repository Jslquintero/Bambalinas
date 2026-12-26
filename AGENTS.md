# AGENTS.md

Instrucciones para agentes de IA que trabajen en este repositorio.

## REGLAS OBLIGATORIAS (leer antes de ejecutar cualquier comando)

### 1. Prohibido correr toda la suite de tests

- **Nunca** ejecutar todos los tests. Está terminantemente prohibido usar:
  - `npm test`
  - `npm run check`
  - `node --test tests/*.test.js` (o cualquier glob/comodín que abarque varios archivos)
  - `node --test` sin un archivo concreto
  - Cualquier script o pipeline que termine ejecutando la suite completa.
- **Solo** se permite ejecutar los tests del módulo que se está editando, indicando el archivo exacto:
  - `node --test tests/<modulo>.test.js`
  - Si el módulo tiene UI, también su test de UI: `node --test tests/<modulo>-ui.test.js`
- Si no está claro cuál es el test del módulo que se edita, **preguntar al usuario** en lugar de adivinar o correr otros tests.
- No ejecutar tests de módulos no relacionados "para verificar que nada se rompió".

### 2. Prohibido compilar sin permiso explícito

- **Nunca** compilar, empaquetar ni iniciar el proyecto sin autorización explícita del usuario. Está prohibido sin permiso:
  - `npm run build`
  - `npm run desktop:prepare`
  - `npm run desktop:build`
  - `npm start` (su `prestart` ejecuta un build)
  - `npx vite build`
  - `cargo build` / `cargo tauri build` / cualquier build de Tauri
  - Cualquier otro comando que genere `dist/`, binarios o artefactos de compilación.
- Antes de compilar, **pedir permiso** y esperar confirmación.
- Nota: `npm test` también compila (hace `npm run build` primero), por lo que queda cubierto por ambas reglas y está prohibido.

### 3. Reportar lo ejecutado

- Al terminar, indicar explícitamente qué comandos se ejecutaron y sobre qué archivo de test, para que el usuario pueda auditarlo.

### 4. Creación de módulos: header obligatorio

Todo módulo nuevo debe reutilizar los componentes existentes de `web/src/components/`. **No** se crean headers, badges de compatibilidad, recorridos ni botones de copiar propios.

- **Header:** usar siempre `ModuleHeader` de `./module-header` con `module="<modulo>"`, `guide="<modulo>-header"`, `title`/`subtitle`, `connections` y `statusText` cuando aplique. No escribir un `<header>` a mano.
- **Identidad:** registrar el módulo en `moduleMeta` de `web/src/components/module-header.jsx` (icono de `lucide-react`, `tone` y título) para que el header tenga su icono y color.
- **Badge de compatibilidad de plataforma:** `ModuleHeader` ya pinta `ModulePlatformCompatibility` automáticamente (`compatibility` es `true` por defecto). Solo usar `compatibility={false}` si la pantalla no es un widget o el layout necesita el badge dentro de `actions`; en ese caso renderizar `<ModulePlatformCompatibility module="<modulo>"/>` explícitamente. Si el módulo no funciona en todas las plataformas, declararlo en `modulePlatforms` de `web/src/lib/platform-scope.js`.
- **Recorrido:** incluir siempre `<ModuleTourButton module="<modulo>"/>` en `actions` y añadir su guía en `web/src/lib/module-guides.js` (`root` + pasos con selector `[data-guide="<modulo>-..."]`), colocando el `data-guide` correspondiente en la UI. Sin guía, el botón no hace nada.
- **Copiar enlace:** usar `CopyLinkButton` u `OutputLinks` de `./output-controls`; nunca `navigator.clipboard` inline. La etiqueta por defecto es «Copiar enlace» (o «Copiar salida» si el módulo ya usa ese término).
- **Abrir salida (si lo amerita):** si el módulo tiene una salida que se puede abrir, usar `OutputLinks`, que añade «Abrir salida» además de copiar. Si no hay salida abrible, usar solo `CopyLinkButton` y no añadir el botón de abrir.
- **Orden de `actions`:** estado/guardado (si aplica), `ModulePlatformCompatibility` solo si se desactivó el badge automático, `ModuleTourButton` y, al final, copiar/abrir salida.
- Registrar el módulo en el menú/listado que corresponda y, cuando aplique, en `module-guides.js` y `platform-scope.js`.
- Tests: solo los del módulo (`node --test tests/<modulo>.test.js` y, si tiene UI, `node --test tests/<modulo>-ui.test.js`), según la regla 1.

### 5. Estándar de UX

Todo módulo nuevo y toda modificación de UI debe seguir `docs/estandar-ux.md`, que desglosa los casos de uso (activación general, agrupación de ajustes, switches, sliders, números exactos, selección, colores, textos, acciones, salida, estados y recorrido) y los componentes compartidos correspondientes.

- Reutilizar los componentes de `web/src/components/fields.jsx` (`ModuleIntro`, `SettingsSection`, `SwitchList`, `RangeField`, `ColorField`, `Toggle`, `ToggleRow`, `NumberSettings`, etc.) antes de crear controles o estilos locales.
- El interruptor general va fuera de las pestañas con `ModuleIntro`; los ajustes se agrupan por tarea con `EditorTabs` y `SettingsSection`.
- Los módulos existentes se migrarán de forma gradual siguiendo el checklist del estándar, un módulo por commit y ejecutando solo sus tests.

## Contexto del proyecto

- Aplicación Node.js + Vite + React, con backend en `backend/` y server en `server.js`.
- Módulos de funcionalidad en `modules/<modulo>/` (activity, auction, banners, commands, gifters, likes, notifications, points, riot, social, spotify, tiktok, tts, wheel, etc.).
- Tests en `tests/`, un archivo por módulo (`<modulo>.test.js`) y, cuando aplica, test de UI (`<modulo>-ui.test.js`).
- Frontend/estilos en `web/` y `src-tauri/` para la app de escritorio.
- Requiere Node.js `>=22.12`.

## Novedades por versión (obligatorio antes de publicar)

Las novedades que muestra la app **no se generan desde los commits**: se escriben a mano en `shared/release-notes.json`.

Antes de lanzar el flujo de publicación de una versión nueva:

1. Calcula la versión que se va a publicar. El flujo la calcula con `scripts/next-release.py`: si `package.json` ya supera la última etiqueta estable, usa esa versión; si no, incrementa el último número de la última etiqueta `vX.Y.Z` (por ejemplo, `0.3.23` → `0.3.24`).
2. Añade en `shared/release-notes.json` la entrada de esa versión exacta, ordenada de más reciente a más antigua. No dejes solo una entrada de ejemplo o de una versión anterior: el flujo falla si falta la versión que va a publicar.
3. La entrada debe tener esta forma:
   ```json
   {
     "version": "0.3.24",
     "date": "2026-12-17",
     "groups": [
       { "kind": "new", "items": ["Novedad visible para el usuario."] },
       { "kind": "improved", "items": ["Mejora concreta."] },
       { "kind": "fixed", "items": ["Corrección concreta."] }
     ]
   }
   ```
   - `version` debe ser `X.Y.Z` (sin `v`) y coincidir exactamente con la versión a publicar.
   - `date` es opcional, formato `YYYY-MM-DD`.
   - `kind` solo admite `new` (Novedades), `improved` (Mejoras) y `fixed` (Correcciones).
   - Cada grupo debe incluir al menos un texto no vacío en `items`; escribe frases para usuarios finales, sin nombres internos de archivos ni detalles técnicos.
   - Puedes omitir grupos que no apliquen, pero la entrada debe tener al menos un grupo.
4. Valida el archivo antes de publicar:
   - `node scripts/release-notes.mjs check <version>`
   - `node --test tests/release-notes.test.js` (solo ese archivo; no ejecutar la suite completa).
5. Sube el cambio a la rama principal como un commit normal (por ejemplo, `docs(release): añadir novedades de 0.3.24`).

Qué hace el flujo de publicación con ese archivo:

- `scripts/next-release.py` valida la entrada **antes** de modificar versiones o crear la etiqueta. Si falta o es inválida, aborta sin publicar.
- El workflow `.github/workflows/windows-release.yml` incluye las notas en `latest.json` (campo `notes`) y en la release de GitHub (`latest.json` lo lee el actualizador de Tauri para mostrar las novedades antes de instalar).
- La app empaqueta `shared/release-notes.json`: en Tauri muestra la ventana de novedades una vez al arrancar con una versión nueva y el botón de versión del footer del sidebar la reabre.
- No hay que editar `latest.json`, la release de GitHub ni el diálogo de actualización a mano.

## Convenciones de trabajo

- **Commits:** usar `tipo(ámbito): resumen` en imperativo siempre que sea posible (`feat(quiz): añadir módulo...`, `fix(chat): corregir...`, `test(spotify): ...`). Tipos habituales: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `chore`, `build` y `ci`. Evitar commits de merge con `pull --rebase` o squash.
- Mantener el estilo, nombres y patrones del código existente.
- Hacer cambios mínimos y localizados; no reformatear archivos ajenos a la tarea.
- No borrar ni sobrescribir trabajo del usuario sin investigarlo antes.
- No modificar `node_modules/`, `dist/` ni artefactos generados.
