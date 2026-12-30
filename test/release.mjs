// Adds files to the GitHub release of this version, making it if needed. The Windows and Android builds of one commit
// both run it, in either order or at once. Installed apps look at the newest release, so this is what sends an update out.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const files = process.argv.slice(2), tag = 'v' + JSON.parse(fs.readFileSync('package.json')).version, sha = process.env.GITHUB_SHA, repo = process.env.GITHUB_REPOSITORY;
const gh = (...a) => { try { return execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { console.log(String(e.stderr).trim()); return null; } };
for (let i = 0; i < 6; i++) {
  const at = gh('api', `repos/${repo}/commits/${tag}`, '--jq', '.sha');
  if (at && at !== sha) { console.log(`::error::${tag} is already out, from another commit. Raise the version in package.json, or nobody gets this update.`); process.exit(1); }
  // GitHub can fail halfway and leave the tag with no release, so a failed upload tries to make the release too
  if ((at && gh('release', 'upload', tag, ...files, '--clobber') !== null) || gh('release', 'create', tag, ...files, '--target', sha, '--title', `Campaign Manager ${tag.slice(1)}`, '--notes', 'Installed copies update themselves. For a first install on Windows, download Campaign-Manager-Setup and run it. On Android, open the .apk on the device.') !== null) { console.log('added to', tag); process.exit(0); }
  await new Promise(r => setTimeout(r, 5000 + Math.random() * 10000));
}
process.exit(1);
