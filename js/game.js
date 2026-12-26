// The rules of play: placing parts, flipping switches, and judging a level. No drawing here.
(function (root) {
  "use strict";

  const Board = root.Board || require("./board.js");
  const Circuit = root.Circuit || require("./circuit.js");

  // How far a part's legs reach, in holes
  const SHORTEST = 2;
  const LONGEST = 6;

  function newGame(level) {
    const state = { level: level, parts: [], nextId: 1 };
    level.fixed.forEach((part) => {
      addPart(state, { type: part.type, value: part.value, from: part.from, to: part.to, fixed: true });
    });
    return state;
  }

  function addPart(state, part) {
    part.id = "part" + state.nextId;
    // Switches start off
    part.closed = false;
    state.nextId += 1;
    state.parts.push(part);
    return part;
  }

  // How many of a tray item are still in the tray
  function remaining(state, item) {
    const used = state.parts.filter((part) => {
      return !part.fixed && part.type === item.type && part.value === item.value;
    });
    return item.count - used.length;
  }

  function isFree(state, hole) {
    return !state.parts.some((part) => part.from === hole || part.to === hole);
  }

  // Why a leg can't go in this hole; empty when it can
  function whyNotHole(state, item, hole) {
    if (!isFree(state, hole)) {
      return "That hole is taken. Use another in the same strip.";
    }
    if (item.type !== "wire" && Board.isRail(hole)) {
      return "Only wires reach the rails. Put this part in the middle of the board.";
    }
    return "";
  }

  // Why a part can't go here; empty when it can
  function whyNot(state, item, from, to) {
    if (remaining(state, item) < 1) {
      return "There are none of those left in the tray.";
    }
    const holeProblem = whyNotHole(state, item, from) || whyNotHole(state, item, to);
    if (holeProblem) {
      return holeProblem;
    }
    if (from === to) {
      return "The two legs need two different holes.";
    }
    const holesApart = Board.distanceBetween(from, to) / Board.PITCH;
    if (item.type !== "wire" && holesApart < SHORTEST) {
      return "Too close: leave at least one hole between the legs.";
    }
    if (item.type !== "wire" && holesApart > LONGEST) {
      return "Too far: the legs only reach " + LONGEST + " holes. Use a wire for the rest.";
    }
    return "";
  }

  // Put a part on the board. Returns the reason if it can't go there, else nothing.
  function place(state, item, from, to) {
    const problem = whyNot(state, item, from, to);
    if (!problem) {
      addPart(state, { type: item.type, value: item.value, from: from, to: to, fixed: false });
    }
    return problem;
  }

  function findPart(state, id) {
    return state.parts.find((part) => part.id === id);
  }

  function remove(state, id) {
    state.parts = state.parts.filter((part) => part.id !== id || part.fixed);
  }

  function turnRound(state, id) {
    const part = findPart(state, id);
    if (!part || part.fixed) {
      return;
    }
    const oldFrom = part.from;
    part.from = part.to;
    part.to = oldFrom;
  }

  function flip(state, id) {
    const part = findPart(state, id);
    if (part && part.type === "switch") {
      part.closed = !part.closed;
    }
  }

  // Solve these parts together with the main battery on the rails
  function solveWithSupply(state, parts) {
    const supply = { id: "supply", type: "battery", value: state.level.volts, from: "+1", to: "-1" };
    return Circuit.solve(parts.concat([supply]));
  }

  // The circuit as it stands now
  function solveNow(state) {
    return solveWithSupply(state, state.parts);
  }

  // The circuit in every switch setting, from all off to all on
  function solveEverySetting(state) {
    const switches = state.parts.filter((part) => part.type === "switch");
    const runs = [];
    for (let setting = 0; setting < 2 ** switches.length; setting += 1) {
      const parts = state.parts.map((part) => {
        const index = switches.indexOf(part);
        if (index < 0) {
          return part;
        }
        const closed = Math.floor(setting / 2 ** index) % 2 === 1;
        return Object.assign({}, part, { closed: closed });
      });
      runs.push({ parts: parts, result: solveWithSupply(state, parts) });
    }
    return runs;
  }

  // Which goals are met, and is the level solved?
  function judge(state) {
    const runs = solveEverySetting(state);
    const met = state.level.goals.map((goal) => goal.check(runs));
    // Nothing may burn or short in any switch setting
    const safe = runs.every((run) => !run.result.shorted && run.result.burnt.length === 0);
    const solved = safe && met.every((isMet) => isMet);
    return { met: met, safe: safe, solved: solved };
  }

  // One line on what the circuit is doing, to help find the mistake
  function describe(state) {
    const result = solveNow(state);
    const leds = state.parts.filter((part) => part.type === "led");
    if (result.shorted) {
      return { mood: "bad", text: "Short circuit! The current has a way round with nothing to slow it down." };
    }
    if (result.burnt.length > 0) {
      return { mood: "bad", text: "The LED is burnt: too much current. Over 30 mA is too much." };
    }
    const backwards = leds.some((led) => result.across[led.id] < -1);
    if (backwards) {
      return { mood: "bad", text: "An LED is backwards, so it blocks the current." };
    }
    if (result.lit.length > 0) {
      return { mood: "good", text: "Current is flowing." };
    }
    if (!judge(state).safe) {
      return { mood: "bad", text: "Careful: with a switch flipped, something burns or shorts." };
    }
    const flowing = leds.some((led) => result.amps[led.id] > 0.0001);
    if (flowing) {
      return { mood: "flat", text: "A tiny current is flowing: too little to see the light." };
    }
    return { mood: "flat", text: "No current through an LED yet." };
  }

  const Game = {
    newGame, remaining, whyNotHole, place, findPart, remove, turnRound, flip, solveNow, judge, describe
  };
  root.Game = Game;
  if (typeof module !== "undefined") {
    module.exports = Game;
  }
})(typeof window !== "undefined" ? window : globalThis);
