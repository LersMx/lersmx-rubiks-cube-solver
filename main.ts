// Rubik's Cube solver entry: node /bot/main.ts
// Reads every instance's /input/<id>/cube.txt (54 facelet letters, Kociemba order U R F D L B) and
// writes /output/<id>/solution.txt (moves separated by spaces). The search is budgeted by node count,
// never by the clock, so two runs answer byte for byte the same.
async function main() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const mod = await import('./solver.js');
  const S = mod.default || mod;

  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const NODES = 45000000;

  S.buildTables();
  for (const id of fs.readdirSync(I).sort()) {
    const text = fs.readFileSync(path.join(I, id, 'cube.txt'), 'utf8').trim();
    const facelets = text.split('');
    const state = S.decode(facelets);
    let best = [];
    for (const limit of [NODES, NODES * 8]) {       // a second, wider pass only if the first found nothing
      const fwd = S.solve(state, { nodeLimit: limit, maxLen: 24 }).moves;
      if (fwd) best = S.simplify(fwd);
      // the same search on the inverse cube answers a different, often shorter, line of moves
      const back = S.solve(S.inverseCubie(state), { nodeLimit: limit, maxLen: 24 }).moves;
      if (back) {
        const alt = S.invertMoves(S.simplify(back));
        if (!best.length || alt.length < best.length) best = alt;
      }
      // replay before writing: an answer that does not solve the cube scores nothing
      let check = facelets.slice();
      for (const m of best) check = S.applyFaceletMove(check, m);
      if (check.join('') === S.SOLVED.join('')) break;
      best = [];
    }
    fs.mkdirSync(path.join(O, id), { recursive: true });
    fs.writeFileSync(path.join(O, id, 'solution.txt'), S.movesToString(best) + '\n');
  }
}
main();
