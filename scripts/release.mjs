#!/usr/bin/env node
// Build, zip and submit the extension to the Chrome Web Store.
//
//   npm run release            on an up-to-date master: patch bump (1.2.0 → 1.2.1), build, zip,
//                              submit for review, commit + tag, push to master
//   npm run release -- minor   minor bump (1.2.0 → 1.3.0)
//   npm run release:dry        no bump, build + zip, only checks Web Store auth
//
// Credentials live in .env.submit (git-ignored), read by publish-browser-extension:
// CHROME_EXTENSION_ID, CHROME_PUBLISHER_ID, CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL,
// CHROME_SERVICE_ACCOUNT_PRIVATE_KEY, CHROME_API_VERSION=v2.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const bump = args.find((a) => ['patch', 'minor', 'major'].includes(a)) || 'patch';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
const fail = (msg) => {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};

if (!existsSync('.env.submit')) fail('.env.submit not found (see the header of scripts/release.mjs)');

const git = (cmd) => execSync(`git ${cmd}`, { encoding: 'utf8' }).trim();

if (!dryRun) {
  // releases are cut from an up-to-date master only, so the version commit lands there
  const branch = git('rev-parse --abbrev-ref HEAD');
  if (branch !== 'master') fail(`release from master only (you are on ${branch}): git checkout master && git pull`);
  if (git('status --porcelain')) fail('working tree is not clean — commit or stash first');
  git('fetch -q origin master');
  if (git('rev-parse HEAD') !== git('rev-parse origin/master'))
    fail('master differs from origin/master — git pull (or push) first');
}

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
let version = readJson('manifest.json').version;

if (!dryRun) {
  const [maj, min, pat] = version.split('.').map(Number);
  version =
    bump === 'major' ? `${maj + 1}.0.0` : bump === 'minor' ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`;
  // the tag must be free before anything is uploaded, or the Store gets a version git can't record
  git('fetch -q --tags origin');
  if (git(`tag -l v${version}`))
    fail(`tag v${version} already exists — that version was released already (is a version-bump PR unmerged?)`);
  // replace only the version line, so the files keep their hand formatting
  for (const f of ['manifest.json', 'package.json']) {
    const src = readFileSync(f, 'utf8');
    const out = src.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`);
    if (out === src) fail(`no version field in ${f}`);
    writeFileSync(f, out);
  }
  run('npm install --package-lock-only --silent');
  console.log(`→ version ${version}`);
}

run('npm run package');
const zip = `dist/adstoart-${version}.zip`;
if (!existsSync(zip)) fail(`${zip} was not created`);

try {
  run(`npx publish-extension --chrome-zip ${zip}${dryRun ? ' --dry-run' : ''}`);
} catch {
  // nothing was published: undo the version bump
  if (!dryRun) git('checkout -- manifest.json package.json package-lock.json');
  fail('Web Store submission failed, version left unchanged');
}

if (!dryRun) {
  run('git add manifest.json package.json package-lock.json');
  run(`git commit -m "chore(release): v${version}"`);
  run(`git tag -a v${version} -m "v${version}"`);
  run('git push --follow-tags origin master');
  console.log(`\n✔ v${version} submitted for review, commit and tag pushed to master`);
} else {
  console.log(`\n✔ dry run ok: ${zip} built, Web Store credentials accepted`);
}
