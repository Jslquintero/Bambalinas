import path from 'node:path';
import { createImageAssets } from '../banners/assets.js';

export function censorAssets(dataDir) {
  return createImageAssets(path.join(dataDir, 'censor-assets'), '/censor-assets');
}
