import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
export const baseVersion = JSON.parse(readFileSync(new URL('package.json', root))).version;

export function validVersion(version) {
  return /^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(version) &&
    version !== '0.0.0' && version.split('.').every(n => Number(n) <= 65535);
}

export function greatestTag(tags) {
  return tags.filter(tag => tag.startsWith('v') && validVersion(tag.slice(1)))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
}

export function nextVersion(base, previous) {
  if (!validVersion(base)) throw new Error('Invalid package version: ' + base);
  if (!previous || greatestTag(['v' + base, previous]) !== previous) return base;
  const [major, minor, patch] = previous.slice(1).split('.').map(Number);
  const next = [major, minor, patch + 1].join('.');
  if (!validVersion(next)) throw new Error('Increase the minor or major version in package.json.');
  return next;
}

// A local checkout of a release tag should build the same manifest as CI.
// A source archive has no Git metadata and already contains the exact version.
export function buildVersion() {
  const requested = process.env.DC_RELEASE_VERSION;
  if (requested) {
    if (!validVersion(requested)) throw new Error('Invalid release version: ' + requested);
    return requested;
  }
  if (existsSync(new URL('.git', root))) {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    try {
      const tag = greatestTag(git('tag', '--points-at', 'HEAD').split(/\s+/));
      if (tag) return tag.slice(1);
    } catch { /* Git may be unavailable or the repository may have no commits. */ }
  }
  return baseVersion;
}

export function withVersion(bytes, version, lock = false) {
  const data = JSON.parse(bytes);
  if (data.version !== baseVersion || (lock && data.packages[''].version !== baseVersion)) {
    throw new Error('Versions in manifest.json, package.json and package-lock.json must match.');
  }
  if (version === baseVersion) return bytes;
  data.version = version;
  if (lock) data.packages[''].version = version;
  return Buffer.from(JSON.stringify(data, null, 2) + '\n');
}
