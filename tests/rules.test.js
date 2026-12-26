// Rule tests: node tests/rules.test.js
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Board = require("../js/board.js");
const LEVELS = require("../js/levels.js");
const Game = require("../js/game.js");
const SOLUTIONS = require("./solutions.js");

let passed = 0;
function test(name, body) {
  body();
  passed += 1;
  console.log("ok  " + name);
}

// Build a circuit on a level (numbered from 1) and return the game
function build(levelNumber, list) {
  const state = Game.newGame(LEVELS[levelNumber - 1]);
  list.forEach(([type, from, to, value]) => {
    const item = state.level.tray.find((entry) => entry.type === type && entry.value === value);
    assert.ok(item, "level " + levelNumber + " has no " + type + " " + (value || ""));
    const problem = Game.place(state, item, from, to);
    assert.strictEqual(problem, "", type + " " + from + "-" + to + ": " + problem);
  });
  return state;
}
const isSolved = (state) => Game.judge(state).solved;
const ledAmps = (state) => {
  const led = state.parts.find((part) => part.type === "led");
  return Game.solveNow(state).amps[led.id] * 1000;
};
const near = (actual, wanted) => assert.ok(Math.abs(actual - wanted) < 0.1, actual + " is not near " + wanted);

test("strips: five holes in a column, split by the gap; rails run the whole way", () => {
  assert.strictEqual(Board.stripOf("a3"), Board.stripOf("e3"));
  assert.notStrictEqual(Board.stripOf("e3"), Board.stripOf("f3"));
  assert.notStrictEqual(Board.stripOf("a3"), Board.stripOf("a4"));
  assert.strictEqual(Board.stripOf("+1"), Board.stripOf("+12"));
});

test("there are ten levels, using five kinds of part", () => {
  assert.strictEqual(LEVELS.length, 10);
  const kinds = new Set(LEVELS.flatMap((level) => level.tray.map((item) => item.type)));
  assert.strictEqual(kinds.size, 5);
});

LEVELS.forEach((level, index) => {
  test("level " + (index + 1) + " (" + level.name + "): not solved empty, solved by the answer", () => {
    const empty = build(index + 1, []);
    assert.ok(!isSolved(empty));
    assert.ok(Game.judge(empty).met.every((isMet) => !isMet), "a goal is ticked on an empty board");
    assert.ok(isSolved(build(index + 1, SOLUTIONS[index])));
  });
  test("level " + (index + 1) + ": taking any part out of the answer breaks it", () => {
    SOLUTIONS[index].forEach((_, skipped) => {
      const list = SOLUTIONS[index].filter((__, i) => i !== skipped);
      assert.ok(!isSolved(build(index + 1, list)), "still solved without part " + skipped);
    });
  });
});

test("Ohm's law: 9V, 680 ohms and an LED (2V, 50 ohms) give 9.6 mA", () => {
  near(ledAmps(build(4, SOLUTIONS[3])), 7 / 730.5 * 1000);
});

test("a backwards LED passes nothing and says so", () => {
  const state = build(1, [["wire", "+4", "a4"], ["led", "c7", "c4"], ["wire", "e7", "-7"]]);
  assert.ok(!isSolved(state));
  near(ledAmps(state), 0);
  assert.match(Game.describe(state).text, /backwards/);
  Game.turnRound(state, "part2");
  assert.ok(isSolved(state));
});

test("9V straight into an LED burns it", () => {
  const state = build(3, [["wire", "+4", "a4"], ["led", "c4", "c7"], ["wire", "e7", "-7"]]);
  assert.ok(!isSolved(state));
  assert.match(Game.describe(state).text, /burnt/);
});

test("rail to rail is a short circuit, and spoils a right answer", () => {
  const state = build(1, SOLUTIONS[0].concat([["wire", "+1", "-1"]]));
  assert.ok(!isSolved(state));
  assert.match(Game.describe(state).text, /Short circuit/);
});

test("level 4: the other two resistors are wrong", () => {
  [100, 4700].forEach((ohms) => {
    const list = SOLUTIONS[3].map((part) => (part[0] === "resistor" ? ["resistor", part[1], part[2], ohms] : part));
    assert.ok(!isSolved(build(4, list)));
  });
});

test("level 5: a switch across the LED (on makes it dark) is wrong", () => {
  const list = [["wire", "+2", "a2"], ["resistor", "c2", "c5", 330], ["led", "d5", "d8"], ["switch", "b5", "b8"], ["wire", "e8", "-8"]];
  assert.ok(!isSolved(build(5, list)));
});

test("level 6: side by side lights both but takes too much", () => {
  const list = [["wire", "+2", "a2"], ["resistor", "b2", "b5", 330], ["led", "c5", "c8"], ["led", "d5", "d8"], ["wire", "e8", "-8"]];
  assert.deepStrictEqual(Game.judge(build(6, list)).met, [true, false]);
});

test("level 7: in a line, 3V can't light two LEDs", () => {
  const list = [["wire", "+2", "a2"], ["led", "c2", "c5"], ["led", "d5", "d8"], ["wire", "e8", "-8"]];
  assert.ok(!isSolved(build(7, list)));
});

test("level 8: one resistor, or two in a line, is too little current", () => {
  const one = SOLUTIONS[7].filter((_, i) => i !== 2);
  const line = [["wire", "+2", "a2"], ["resistor", "b2", "b5", 1000], ["resistor", "c5", "c8", 1000], ["led", "d8", "d11"], ["wire", "e11", "-11"]];
  assert.ok(!isSolved(build(8, one)));
  assert.ok(!isSolved(build(8, line)));
});

test("level 9: the spare battery the wrong way round cancels out", () => {
  const state = build(9, [["wire", "+3", "a3"], ["battery", "b3", "b6", 3], ["wire", "e10", "-10"]]);
  assert.ok(!isSolved(state));
});

test("level 10: two separate lights, with no master, is wrong", () => {
  const list = [
    ["wire", "+1", "a1"], ["switch", "b1", "b4"], ["resistor", "c4", "c7", 470], ["led", "d7", "d10"], ["wire", "e10", "-10"],
    ["wire", "+2", "f1"], ["switch", "g1", "g4"], ["resistor", "h4", "h7", 470], ["led", "i7", "i10"], ["wire", "j10", "-9"]
  ];
  assert.deepStrictEqual(Game.judge(build(10, list)).met, [true, false, true]);
});

test("placing: taken holes, rails, reach and the tray's count are checked", () => {
  const state = build(1, [["wire", "+4", "a4"]]);
  const [wire, led] = state.level.tray;
  assert.match(Game.place(state, wire, "a4", "a6"), /taken/);
  assert.match(Game.place(state, led, "+6", "a6"), /Only wires/);
  assert.match(Game.place(state, led, "b1", "b2"), /Too close/);
  assert.match(Game.place(state, led, "b1", "b12"), /Too far/);
  assert.strictEqual(Game.place(state, led, "b1", "b4"), "");
  assert.match(Game.place(state, led, "c1", "c4"), /none of those left/);
});

test("glued parts can't be removed or turned; loose ones go back in the tray", () => {
  const state = build(2, [["wire", "+8", "a8"]]);
  Game.remove(state, "part1");
  Game.turnRound(state, "part1");
  assert.strictEqual(Game.findPart(state, "part1").from, "c8");
  Game.remove(state, "part2");
  assert.strictEqual(Game.remaining(state, state.level.tray[0]), 4);
});

test("a battery with both legs in one strip is shorted", () => {
  const state = build(9, [["battery", "a3", "c3", 3]]);
  assert.match(Game.describe(state).text, /Short circuit/);
});

// Read one of the repo's own files
const readFile = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("the page links to the privacy policy, and the app opens that same address", () => {
  const link = readFile("index.html").match(/id="privacy" href="([^"]+)"/);
  const allowed = readFile("android/GameFiles.cs").match(/PrivacyPolicy = "([^"]+)"/);
  assert.ok(link, "no privacy link on the page");
  assert.ok(allowed, "no privacy address in the app");
  assert.strictEqual(link[1], allowed[1]);
});

test("every file link carries the game's version", () => {
  const version = readFile("js/main.js").match(/VERSION = (\d+)/)[1];
  const links = [...readFile("index.html").matchAll(/\?v=(\d+)"/g)];
  assert.ok(links.length > 0);
  links.forEach((link) => assert.strictEqual(link[1], version));
});

console.log("\n" + passed + " tests passed");
