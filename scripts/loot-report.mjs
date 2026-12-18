// Plays the loot bot many times and writes reports/loot-report.md. Usage: npm run loot-report [-- runs]
import { spawnSync } from 'node:child_process';

const runs = process.argv[2] ?? '200';
const { status } = spawnSync(process.execPath, ['scripts/test.mjs', 'run', 'tests/bots/botrunner.test.ts', '-t', 'loot report'], {
  stdio: 'inherit', env: { ...process.env, LOOT_RUNS: runs },
});
process.exit(status ?? 1);
