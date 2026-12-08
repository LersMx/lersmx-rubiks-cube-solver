// Automated checks: node tests/run-tests.js [count] [nodeLimit]
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../solver.js');
const count = Number(process.argv[2] || 60);
const budget = Number(process.argv[3] || 3000000);

let fails = 0;
const check = (name, cond) => { if (!cond) { fails++; console.log('FAIL: ' + name); } };

// 1. the cubie model and the facelet model agree on every move
{
  let st = S.SOLVED.slice(), cub = S.decode(st), ok = true;
  for (let i = 0; i < 5000 && ok; i++) {
    const m = Math.floor(Math.random() * 18);
    st = S.applyFaceletMove(st, m); cub = S.applyCubieMove(cub, m);
    ok = S.encode(cub).join('') === st.join('');
  }
  check('cubie/facelet consistency', ok);
}
// 2. unreachable states are rejected (twisted corner, flipped edge)
{
  const a = S.SOLVED.slice(); let t = a[8]; a[8] = a[20]; a[20] = t;
  let threw = false;
  try { threw = !!S.validate(S.decode(a)); } catch (e) { threw = true; }
  check('twisted corner rejected', threw);
  const b = S.SOLVED.slice(); t = b[7]; b[7] = b[19]; b[19] = t;
  threw = false;
  try { threw = !!S.validate(S.decode(b)); } catch (e) { threw = true; }
  check('flipped edge rejected', threw);
}
// 3. the inverse state and inverted move lists round-trip
{
  let ok = true;
  for (let n = 0; n < 100 && ok; n++) {
    const moves = []; for (let i = 0; i < 25; i++) moves.push(Math.floor(Math.random() * 18));
    let st = S.SOLVED.slice(); for (const m of moves) st = S.applyFaceletMove(st, m);
    // st = moves applied to the solved cube, so the inverse cube takes `moves` back to solved
    let back = S.encode(S.inverseCubie(S.decode(st)));
    for (const m of moves) back = S.applyFaceletMove(back, m);
    ok = back.join('') === S.SOLVED.join('');
    // and the inverted move list takes the solved cube to the inverse cube
    let fwd = S.SOLVED.slice();
    for (const m of S.invertMoves(moves)) fwd = S.applyFaceletMove(fwd, m);
    ok = ok && fwd.join('') === S.encode(S.inverseCubie(S.decode(st))).join('');
  }
  check('inverse state / inverted moves', ok);
}
// 4. random scrambles of 1-25 moves are solved, forward and inverse direction
let sum = 0, max = 0, n = 0;
const t0 = Date.now();
for (let i = 0; i < count; i++) {
  const len = 1 + Math.floor(Math.random() * 25);
  let st = S.SOLVED.slice();
  for (let k = 0; k < len; k++) st = S.applyFaceletMove(st, Math.floor(Math.random() * 18));
  const state = S.decode(st);
  let best = S.simplify(S.solve(state, { nodeLimit: budget, maxLen: 24 }).moves || []);
  const back = S.solve(S.inverseCubie(state), { nodeLimit: budget, maxLen: 24 }).moves;
  if (back) { const alt = S.invertMoves(S.simplify(back)); if (!best.length || alt.length < best.length) best = alt; }
  let chk = st.slice();
  for (const m of best) chk = S.applyFaceletMove(chk, m);
  check('scramble ' + i + ' solved (' + len + ' moves)', chk.join('') === S.SOLVED.join(''));
  sum += best.length; max = Math.max(max, best.length); n++;
}
console.log('solved ' + n + '/' + count + ', avg ' + (sum / Math.max(1, n)).toFixed(2) +
  ' moves, max ' + max + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');

// 5. the entry itself: two runs on one instance answer byte for byte the same
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cube-'));
  const inp = path.join(dir, 'input', 'i001'), out = path.join(dir, 'out');
  fs.mkdirSync(inp, { recursive: true });
  let st = S.SOLVED.slice();
  for (let k = 0; k < 18; k++) st = S.applyFaceletMove(st, Math.floor(Math.random() * 18));
  fs.writeFileSync(path.join(inp, 'cube.txt'), st.join('') + '\n');
  const env = { ...process.env, MAKEFUN_INPUT_DIR: path.join(dir, 'input'), MAKEFUN_OUTPUT_DIR: out };
  execFileSync(process.execPath, [path.join(__dirname, '..', 'main.ts')], { env });
  const first = fs.readFileSync(path.join(out, 'i001', 'solution.txt'), 'utf8');
  execFileSync(process.execPath, [path.join(__dirname, '..', 'main.ts')], { env });
  const second = fs.readFileSync(path.join(out, 'i001', 'solution.txt'), 'utf8');
  check('entry answers the same twice', first === second);
  let chk = st.slice();
  for (const m of S.parseMoves(first)) chk = S.applyFaceletMove(chk, m);
  check('entry solution solves the instance', chk.join('') === S.SOLVED.join(''));
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fails ? 'FAILED (' + fails + ')' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
