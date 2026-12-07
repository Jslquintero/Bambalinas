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

## Contexto del proyecto

- Aplicación Node.js + Vite + React, con backend en `backend/` y server en `server.js`.
- Módulos de funcionalidad en `modules/<modulo>/` (activity, auction, banners, commands, gifters, likes, notifications, points, riot, social, spotify, tiktok, tts, wheel, etc.).
- Tests en `tests/`, un archivo por módulo (`<modulo>.test.js`) y, cuando aplica, test de UI (`<modulo>-ui.test.js`).
- Frontend/estilos en `web/` y `src-tauri/` para la app de escritorio.
- Requiere Node.js `>=22.12`.

## Convenciones de trabajo

- Mantener el estilo, nombres y patrones del código existente.
- Hacer cambios mínimos y localizados; no reformatear archivos ajenos a la tarea.
- No borrar ni sobrescribir trabajo del usuario sin investigarlo antes.
- No modificar `node_modules/`, `dist/` ni artefactos generados.
