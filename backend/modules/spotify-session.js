import { openJson, protectJson } from '../dpapi.js';

const message = 'Windows no pudo proteger o abrir la sesión de Spotify.';

export const spotifySessionProtection = {
  protect: session => protectJson(session, message),
  open: bytes => openJson(bytes, message),
};
