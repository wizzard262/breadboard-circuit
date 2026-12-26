// The electricity: works out the current through every part (Ohm's law and Kirchhoff's laws).
(function (root) {
  "use strict";

  const Board = root.Board || require("./board.js");

  // Every number to tune
  const WIRE_OHMS = 0.01;
  const BATTERY_OHMS = 0.5;
  const LED_VOLTS = 2;
  const LED_OHMS = 50;
  const LED_LIT_AMPS = 0.003;
  const LED_BURNT_AMPS = 0.03;
  const SHORT_AMPS = 0.5;
  // A tiny leak to ground, so parts joined to nothing still have an answer
  const LEAK = 1e-9;

  // What a part does in the sums: its resistance, and the volts it pushes back with.
  // Returns null when no current can pass.
  function modelOf(part, ledIsOn) {
    if (part.type === "wire") {
      return { ohms: WIRE_OHMS, volts: 0 };
    }
    if (part.type === "switch") {
      return part.closed ? { ohms: WIRE_OHMS, volts: 0 } : null;
    }
    if (part.type === "resistor") {
      return { ohms: part.value, volts: 0 };
    }
    if (part.type === "battery") {
      return { ohms: BATTERY_OHMS, volts: part.value };
    }
    // An LED lets nothing through until it has its 2 volts, the right way round
    return ledIsOn ? { ohms: LED_OHMS, volts: LED_VOLTS } : null;
  }

  // Solve a set of simultaneous equations (Gaussian elimination)
  function solveEquations(matrix, answers) {
    const size = answers.length;
    for (let column = 0; column < size; column += 1) {
      // Use the row with the biggest number in this column, to keep the sums accurate
      let best = column;
      for (let row = column + 1; row < size; row += 1) {
        if (Math.abs(matrix[row][column]) > Math.abs(matrix[best][column])) {
          best = row;
        }
      }
      [matrix[column], matrix[best]] = [matrix[best], matrix[column]];
      [answers[column], answers[best]] = [answers[best], answers[column]];
      // Take this column out of every row below
      for (let row = column + 1; row < size; row += 1) {
        const share = matrix[row][column] / matrix[column][column];
        for (let i = column; i < size; i += 1) {
          matrix[row][i] -= share * matrix[column][i];
        }
        answers[row] -= share * answers[column];
      }
    }
    // Work back up from the last row
    const result = new Array(size).fill(0);
    for (let row = size - 1; row >= 0; row -= 1) {
      let total = answers[row];
      for (let i = row + 1; i < size; i += 1) {
        total -= matrix[row][i] * result[i];
      }
      result[row] = total / matrix[row][row];
    }
    return result;
  }

  // The volts on every strip, for one guess at which LEDs are on
  function voltsFor(parts, ledsOn) {
    // The minus rail is 0 volts; every other strip in use is one unknown
    const strips = [];
    parts.forEach((part) => {
      [part.from, part.to].forEach((hole) => {
        const strip = Board.stripOf(hole);
        if (strip !== "-" && !strips.includes(strip)) {
          strips.push(strip);
        }
      });
    });
    const matrix = strips.map((_, row) => strips.map((__, column) => (row === column ? LEAK : 0)));
    const answers = strips.map(() => 0);

    parts.forEach((part) => {
      const model = modelOf(part, ledsOn[part.id]);
      if (!model) {
        return;
      }
      const from = strips.indexOf(Board.stripOf(part.from));
      const to = strips.indexOf(Board.stripOf(part.to));
      // Both legs in one strip: the board itself bypasses the part
      if (from === to) {
        return;
      }
      const conductance = 1 / model.ohms;
      const push = model.volts * conductance;
      if (from >= 0) {
        matrix[from][from] += conductance;
        answers[from] += push;
      }
      if (to >= 0) {
        matrix[to][to] += conductance;
        answers[to] -= push;
      }
      if (from >= 0 && to >= 0) {
        matrix[from][to] -= conductance;
        matrix[to][from] -= conductance;
      }
    });

    const solved = solveEquations(matrix, answers);
    const volts = { "-": 0 };
    strips.forEach((strip, index) => { volts[strip] = solved[index]; });
    return volts;
  }

  // Volts across a part, from its first leg to its second
  function voltsAcross(part, volts) {
    return volts[Board.stripOf(part.from)] - volts[Board.stripOf(part.to)];
  }

  function currentThrough(part, volts, ledIsOn) {
    const model = modelOf(part, ledIsOn);
    const sameStrip = Board.stripOf(part.from) === Board.stripOf(part.to);
    // A battery with both legs in one strip is shorted by the board
    if (sameStrip && part.type === "battery") {
      return -model.volts / model.ohms;
    }
    if (!model || sameStrip) {
      return 0;
    }
    return (voltsAcross(part, volts) - model.volts) / model.ohms;
  }

  // Is the guess right? LEDs guessed on must carry current; LEDs guessed off must lack the volts
  function guessFits(leds, ledsOn, volts) {
    return leds.every((led) => {
      if (ledsOn[led.id]) {
        return currentThrough(led, volts, true) >= -1e-9;
      }
      return voltsAcross(led, volts) <= LED_VOLTS + 1e-6;
    });
  }

  // Solve the whole circuit. Returns the current (amps) and volts across each part, by its id,
  // and which LEDs are lit or burnt, and whether a battery is shorted.
  function solve(parts) {
    const leds = parts.filter((part) => part.type === "led");
    const guesses = 2 ** leds.length;
    let ledsOn = {};
    let volts = {};
    // Try every mix of LEDs on and off until one fits
    for (let guess = 0; guess < guesses; guess += 1) {
      ledsOn = {};
      leds.forEach((led, index) => { ledsOn[led.id] = Math.floor(guess / 2 ** index) % 2 === 1; });
      volts = voltsFor(parts, ledsOn);
      if (guessFits(leds, ledsOn, volts)) {
        break;
      }
    }

    const amps = {};
    const across = {};
    parts.forEach((part) => {
      amps[part.id] = currentThrough(part, volts, ledsOn[part.id]);
      across[part.id] = voltsAcross(part, volts);
    });
    const batteries = parts.filter((part) => part.type === "battery");
    const burnt = leds.filter((led) => amps[led.id] > LED_BURNT_AMPS).map((led) => led.id);
    const lit = leds.filter((led) => amps[led.id] >= LED_LIT_AMPS && amps[led.id] <= LED_BURNT_AMPS)
      .map((led) => led.id);
    const shorted = batteries.some((battery) => Math.abs(amps[battery.id]) > SHORT_AMPS);
    return { amps, across, lit, burnt, shorted };
  }

  const Circuit = { solve, LED_BURNT_AMPS };
  root.Circuit = Circuit;
  if (typeof module !== "undefined") {
    module.exports = Circuit;
  }
})(typeof window !== "undefined" ? window : globalThis);
