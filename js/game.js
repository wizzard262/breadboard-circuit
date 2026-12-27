// The rules of play: placing parts, flipping switches, and judging a level. No drawing here.
(function (root) {
  "use strict";

  const Board = root.Board || require("./board.js");
  const Circuit = root.Circuit || require("./circuit.js");

  // How far a part's legs reach, in holes
  const SHORTEST = 2;
  const LONGEST = 6;
  // Time steps for capacitors, in seconds: working out the charge, and showing the current
  const CHARGE_STEP = 0.01;
  const SHOW_STEP = 0.2;
  const FADE_STEP = 0.05;
  const LONGEST_FADE = 30;
  // Parts that work one way round only
  const DIRECTED = ["led", "diode", "battery"];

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
    // Capacitors start empty
    part.charge = 0;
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

  // The part with a leg in this hole, if any
  function partAt(state, hole) {
    return state.parts.find((part) => part.from === hole || part.to === hole);
  }

  function isFree(state, hole) {
    return !partAt(state, hole);
  }

  function hasDirection(item) {
    return DIRECTED.includes(item.type);
  }

  // Are these two holes too close for this part's legs? A wire reaches any hole.
  function isTooClose(item, from, to) {
    const holesApart = Board.distanceBetween(from, to) / Board.PITCH;
    return item.type !== "wire" && holesApart < SHORTEST;
  }

  // Every hole the second leg can't use because it is too near the first
  function holesTooClose(item, firstHole) {
    return Board.allHoles().filter((hole) => hole !== firstHole && isTooClose(item, firstHole, hole));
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
    if (isTooClose(item, from, to)) {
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
  function solveWithSupply(state, parts, seconds) {
    const supply = { id: "supply", type: "battery", value: state.level.volts, from: "+1", to: "-1" };
    return Circuit.solve(parts.concat([supply]), seconds);
  }

  function hasCapacitor(state) {
    return state.parts.some((part) => part.type === "capacitor");
  }

  // The circuit as it stands now
  function solveNow(state) {
    const seconds = hasCapacitor(state) ? SHOW_STEP : undefined;
    return solveWithSupply(state, state.parts, seconds);
  }

  // Fill or empty these parts' capacitors for one step of time, and return the solved circuit
  function stepCharge(state, parts, seconds) {
    const result = solveWithSupply(state, parts, seconds);
    parts.filter((part) => part.type === "capacitor").forEach((part) => {
      part.charge = result.across[part.id];
    });
    return result;
  }

  // Let time pass. Only capacitors change with time.
  function tick(state, seconds) {
    if (!hasCapacitor(state)) {
      return;
    }
    const steps = Math.round(seconds / CHARGE_STEP);
    for (let step = 0; step < steps; step += 1) {
      stepCharge(state, state.parts, CHARGE_STEP);
    }
  }

  // How long an LED stays lit after every switch goes from on to off, in seconds.
  // Works on copies, so the real circuit isn't touched.
  function fadeSeconds(state) {
    if (!hasCapacitor(state)) {
      return 0;
    }
    // Switches on for a long time, so the capacitors are full
    const parts = state.parts.map((part) => Object.assign({}, part, { closed: true }));
    const full = solveWithSupply(state, parts);
    parts.forEach((part) => {
      part.charge = full.across[part.id];
      part.closed = false;
    });
    // Now off: count until it is dark
    let seconds = 0;
    while (seconds < LONGEST_FADE) {
      const result = stepCharge(state, parts, FADE_STEP);
      if (result.lit.length === 0) {
        break;
      }
      seconds += FADE_STEP;
    }
    return seconds;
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
    const fade = fadeSeconds(state);
    const met = state.level.goals.map((goal) => goal.check(runs, fade));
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
    newGame, remaining, whyNotHole, holesTooClose, hasDirection, place, findPart, partAt, remove, turnRound, flip,
    tick, solveNow, judge, describe
  };
  root.Game = Game;
  if (typeof module !== "undefined") {
    module.exports = Game;
  }
})(typeof window !== "undefined" ? window : globalThis);
