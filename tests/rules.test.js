// Rule tests: node tests/rules.test.js
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Board = require("../js/board.js");
const LEVELS = require("../js/levels.js");
const Game = require("../js/game.js");
const Pick = require("../js/pick.js");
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
// Read one of the repo's own files
const readFile = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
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

test("there are ten levels, using seven kinds of part", () => {
  assert.strictEqual(LEVELS.length, 10);
  const kinds = new Set(LEVELS.flatMap((level) => level.tray.map((item) => item.type)));
  assert.strictEqual(kinds.size, 7);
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
  near(ledAmps(build(3, SOLUTIONS[2])), 7 / 730.5 * 1000);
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
  const state = build(2, [["wire", "+4", "a4"], ["led", "c4", "c7"], ["wire", "e7", "-7"]]);
  assert.ok(!isSolved(state));
  assert.match(Game.describe(state).text, /burnt/);
});

test("rail to rail is a short circuit, and spoils a right answer", () => {
  const state = build(1, SOLUTIONS[0].concat([["wire", "+1", "-1"]]));
  assert.ok(!isSolved(state));
  assert.match(Game.describe(state).text, /Short circuit/);
});

test("level 3: the other two resistors are wrong", () => {
  [100, 4700].forEach((ohms) => {
    const list = SOLUTIONS[2].map((part) => (part[0] === "resistor" ? ["resistor", part[1], part[2], ohms] : part));
    assert.ok(!isSolved(build(3, list)));
  });
});

test("level 4: a switch across the LED (on makes it dark) is wrong", () => {
  const list = [["wire", "+2", "a2"], ["resistor", "c2", "c5", 330], ["led", "d5", "d8"], ["switch", "b5", "b8"], ["wire", "e8", "-8"]];
  assert.ok(!isSolved(build(4, list)));
});

test("level 5: side by side lights both but takes too much", () => {
  const list = [["wire", "+2", "a2"], ["resistor", "b2", "b5", 330], ["led", "c5", "c8"], ["led", "d5", "d8"], ["wire", "e8", "-8"]];
  assert.deepStrictEqual(Game.judge(build(5, list)).met, [true, false]);
});

test("level 6: in a line, 3V can't light two LEDs", () => {
  const list = [["wire", "+2", "a2"], ["led", "c2", "c5"], ["led", "d5", "d8"], ["wire", "e8", "-8"]];
  assert.ok(!isSolved(build(6, list)));
});

test("level 7: the spare battery the wrong way round cancels out", () => {
  const state = build(7, [["wire", "+3", "a3"], ["battery", "b3", "b6", 3], ["wire", "e10", "-10"]]);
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
  const state = build(7, [["wire", "+3", "a3"]]);
  Game.remove(state, "part1");
  Game.turnRound(state, "part1");
  assert.strictEqual(Game.findPart(state, "part1").from, "c6");
  Game.remove(state, "part3");
  assert.strictEqual(Game.remaining(state, state.level.tray[0]), 4);
});

test("a battery with both legs in one strip is shorted", () => {
  const state = build(7, [["battery", "a3", "c3", 3]]);
  assert.match(Game.describe(state).text, /Short circuit/);
});

test("level 8: the diode works either way round (the switches swap jobs), but a wire in its place is wrong", () => {
  const swap = (part) => SOLUTIONS[7].map((old) => (old[0] === "diode" ? part : old));
  const backwards = build(8, swap(["diode", "d9", "d4"]));
  assert.ok(isSolved(backwards));
  assert.ok(!isSolved(build(8, swap(["wire", "d4", "d9"]))));
});

test("level 8: one light always on is not a way round the diode", () => {
  const list = [["wire", "+1", "a1"], ["switch", "b1", "b4"], ["led", "c4", "c7"], ["wire", "e7", "-7"], ["wire", "+9", "a9"], ["led", "c9", "c11"], ["wire", "e11", "-11"], ["switch", "h1", "h4"]];
  assert.ok(!isSolved(build(8, list)));
});

// Level 9 with the answer built; its switch is part 2 and its capacitor part 6
const buildFade = () => build(9, SOLUTIONS[8]);

test("level 9: the LED fades for a few seconds after the switch goes off, then goes dark", () => {
  const state = buildFade();
  Game.flip(state, "part2");
  Game.tick(state, 1);
  assert.ok(Game.findPart(state, "part6").charge > 8.5, "not full after a second");
  assert.ok(!Game.solveNow(state).shorted, "filling must not look like a short");
  Game.flip(state, "part2");
  Game.tick(state, 2);
  assert.strictEqual(Game.solveNow(state).lit.length, 1, "dark too soon");
  Game.tick(state, 3);
  assert.strictEqual(Game.solveNow(state).lit.length, 0, "still lit");
});

test("level 9: judging leaves the capacitor as it was", () => {
  const state = buildFade();
  Game.judge(state);
  assert.strictEqual(Game.findPart(state, "part6").charge, 0);
});

test("level 9: a capacitor across the LED alone empties too fast; across the switch it works too, by filling", () => {
  const withCapacitor = (from, to) => SOLUTIONS[8].slice(0, 5).concat([["capacitor", from, to, 4700]]);
  assert.deepStrictEqual(Game.judge(build(9, withCapacitor("a8", "a11"))).met, [true, false]);
  assert.deepStrictEqual(Game.judge(build(9, withCapacitor("c2", "e5"))).met, [true, true]);
});

test("holes too close: the ones all round the first leg, but none for a wire", () => {
  const led = { type: "led" };
  const crossed = Game.holesTooClose(led, "c4").sort();
  assert.deepStrictEqual(crossed, ["b3", "b4", "b5", "c3", "c5", "d3", "d4", "d5"]);
  assert.deepStrictEqual(Game.holesTooClose({ type: "wire" }, "c4"), []);
  // Every crossed hole is refused, for that reason
  const state = build(1, []);
  crossed.forEach((hole) => assert.match(Game.place(state, state.level.tray[1], "c4", hole), /Too close/));
});

test("picking: near a wire or on its end finds it; the same place again finds the part beneath", () => {
  const state = build(1, [["led", "c4", "c7"], ["wire", "a5", "e5"]]);
  const [led, wire] = state.parts;
  const crossing = Board.positionOf("c5");
  const both = Pick.partsNear(state.parts, crossing);
  assert.strictEqual(both.length, 2);
  const first = Pick.choose(both, null);
  const second = Pick.choose(both, first.id);
  assert.notStrictEqual(first, second);
  assert.strictEqual(Pick.choose(both, second.id), first);
  assert.strictEqual(Pick.partsNear(state.parts, Board.positionOf("e5"))[0], wire);
  assert.strictEqual(Pick.partsNear(state.parts, Board.positionOf("c7"))[0], led);
  assert.deepStrictEqual(Pick.partsNear(state.parts, Board.positionOf("h10")), []);
});

test("picking: a switch stays picked, so tapping it again flips it", () => {
  const parts = [{ id: "s", type: "switch" }, { id: "w", type: "wire" }];
  assert.strictEqual(Pick.choose(parts, "s").id, "s");
});

test("the words match the parts: every ohm value is in the tray, every battery is the right one", () => {
  // Sums and answers the words may give, that aren't parts
  const allowed = { ohms: ["700 ohms", "700 Ω"] };
  LEVELS.forEach((level) => {
    const words = [level.idea, level.task, level.hint, level.why].join(" ");
    const resistors = level.tray.filter((item) => item.type === "resistor").map((item) => item.value);
    const ohms = words.match(/\d+ (ohms|Ω)/g) || [];
    ohms.forEach((text) => {
      assert.ok(allowed.ohms.includes(text) || resistors.includes(parseInt(text, 10)), level.name + ": no " + text);
    });
    const batteries = words.match(/battery is \d+ volts|\d+ volt battery/g) || [];
    batteries.forEach((text) => assert.strictEqual(Number(text.match(/\d+/)[0]), level.volts, level.name + ": " + text));
  });
});

test("every level has its own id, and the old ticks point at real levels", () => {
  const ids = LEVELS.map((level) => level.id);
  assert.strictEqual(new Set(ids).size, 10);
  const old = JSON.parse(readFile("js/main.js").match(/OLD_LEVELS = (\[.*\])/)[1]);
  assert.strictEqual(old.length, 10);
  assert.ok(old.filter(Boolean).every((id) => ids.includes(id)));
});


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
