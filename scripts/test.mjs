// Runs the tests on every core. `npm run test:quick` leaves out the many-season checks.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const quick = process.argv.includes('--quick');
const named = process.argv.slice(2).filter(a => a !== '--quick');
// These play years of games, and are most of the running time. They go first so the cores finish together.
const SLOW = ['longrun-nba', 'longrun-europe', 'career', 'season', 'calendar', 'domestic', 'leagues', 'days'].map(n => `${n}.test.ts`);
const order = f => { const i = SLOW.indexOf(f); return i < 0 ? SLOW.length : i; };
const files = named.length ? named : readdirSync('tests').filter(f => f.endsWith('.test.ts') && !(quick && SLOW.includes(f)))
  .sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map(f => `tests/${f}`);

const run = spawnSync(process.execPath, ['--import', 'tsx', '--test', `--test-concurrency=${Math.max(2, availableParallelism() - 1)}`, ...files], { stdio: 'inherit' });
process.exit(run.status ?? 1);
