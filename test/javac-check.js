// Compiles every challenge's reference solution and starter code with the real JDK.
// Skips code that needs the arena's `robot` object or Java 25's java.lang.IO.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Arena = require('../src/challenges.js');
let bad = 0, done = 0;
for (const ch of Arena.challenges) {
  for (const [kind, code] of [['ref', ch.ref], ['starter', ch.starter]]) {
    if (ch.kind === 'robot' || /\bIO\s*\./.test(code)) { console.log(`- ${ch.id} ${kind}: skipped`); continue; }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jac-'));
    fs.writeFileSync(path.join(dir, 'Main.java'), code);
    const r = spawnSync('javac', ['--enable-preview', '--release', '21', '-Xlint:-preview', '-d', dir, path.join(dir, 'Main.java')], { encoding: 'utf8' });
    const err = (r.stderr || '').split('\n').filter(l => !/^(Picked up|Note:)/.test(l)).join('\n').trim();
    if (r.status !== 0) { bad++; console.log(`✗ ${ch.id} ${kind}\n${err}`); } else { done++; console.log(`✓ ${ch.id} ${kind}`); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
console.log(bad ? `\n${bad} failed to compile` : `\nall ${done} compiled`);
process.exitCode = bad ? 1 : 0;
