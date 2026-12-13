import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { baseVersion, greatestTag, nextVersion } from './version.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const latest = greatestTag(git('tag', '--list', 'v*').split(/\s+/));
const inputs = ['src', 'static', 'tools', 'package.json', 'package-lock.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];

// Compare with the last published tree, not just the preceding commit. This
// also handles batches of pushes, reruns and a failed build followed by a fix.
function changed() {
  if (!latest) return true;
  if (git('rev-parse', latest + '^{commit}') === git('rev-parse', 'HEAD')) return false;
  const ancestor = spawnSync('git', ['merge-base', '--is-ancestor', latest, 'HEAD']);
  if (ancestor.status === 1) return false; // stale run
  if (ancestor.status !== 0) throw new Error('Cannot determine release ancestry');
  return Boolean(git('diff', '--name-only', latest, 'HEAD', '--', ...inputs));
}

const version = changed() ? nextVersion(baseVersion, latest) : '';
console.log(version ? 'Release v' + version : 'No new extension version needed');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + version + '\n');
