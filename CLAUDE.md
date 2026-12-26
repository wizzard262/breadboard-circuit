# Breadboard Circuit

- Steve's browser game: a very simple breadboard, ten levels, five parts, one physics idea a level
- After every prompt about the game, add a short summary of it to [PROMPTS.md](PROMPTS.md), with any assumptions made
- The version (`VERSION` in `js/main.js`, and `?v=` on every link in `index.html`) goes up by 1 with each change
- Tests: `node tests/rules.test.js` with every change; add to them. `tests/solutions.js` holds a right answer for each level
- Browser check and numbered screenshots: `node tools/check-page.js <number>` (visible windows; borrows Playwright from `..\harrier-carrier-playwright-tests`)
- Plain JavaScript, classic scripts loaded in order, no libraries, so it runs straight from the file
  - `js/board.js`: the holes, and which are joined (strips)
  - `js/circuit.js`: the electricity, and its numbers (LED 2 V and 50 Ω; lit from 3 mA, burnt over 30 mA; short over 0.5 A)
  - `js/levels.js`: the ten levels: words, tray, glued parts, goals
  - `js/game.js`: placing, flipping, judging (no drawing; tested in Node)
  - `js/draw.js`: the SVG drawing
  - `js/main.js`: taps, buttons, levels, saved ticks (`localStorage` key `breadboardCircuit.solved`)
- Rules (first version, chosen by Claude):
  - Only wires reach the rails; other parts reach 2 to 6 holes
  - A level is judged with every switch setting, and nothing may burn or short in any of them
  - Any circuit that meets the goals wins; all levels are open from the start
- Repo `wizzard262/breadboard-circuit` (public); live on GitHub Pages from `main`
