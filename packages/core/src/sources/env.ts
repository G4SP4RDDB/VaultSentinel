import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './config.js';

/** Loads REPO_ROOT/.env if present (Node's built-in loader; variables already set win). Never prints values. */
export function loadDotEnv(file = path.join(REPO_ROOT, '.env')): void {
  if (!fs.existsSync(file)) return;
  try {
    process.loadEnvFile(file);
  } catch (e) {
    console.error(`[env] .env not loaded: ${e instanceof Error ? e.name : 'error'}`);
  }
}
