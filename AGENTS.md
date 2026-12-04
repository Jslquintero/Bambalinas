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
