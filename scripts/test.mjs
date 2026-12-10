// Some Windows terminals report the drive as "c:" instead of "C:", which makes Vitest load itself twice and fail.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const cwd = realpathSync.native('.');
const { status } = spawnSync(process.execPath, [join(cwd, 'node_modules/vitest/vitest.mjs'), ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(status ?? 1);
