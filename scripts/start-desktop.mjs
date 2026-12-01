import { join } from 'node:path';
import { run } from '@tauri-apps/cli';

if (process.platform === 'win32' && process.env.LOCALAPPDATA && !process.env.CARGO_TARGET_DIR) {
  process.env.CARGO_TARGET_DIR = join(process.env.LOCALAPPDATA, 'KireiBuild', 'target');
}

await run(['dev', ...process.argv.slice(2)], 'npm start');
