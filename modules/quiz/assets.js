import path from 'node:path';
import { createImageAssets } from '../banners/assets.js';

export function quizAssets(dataDir) {
  return createImageAssets(path.join(dataDir, 'quiz-assets'), '/quiz-assets');
}
