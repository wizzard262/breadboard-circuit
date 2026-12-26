// The ten levels: one simple physics idea each.
//   volts: the main battery, joined to the two rails
//   tray:  the parts you are given
//   fixed: parts already glued to the board
//   goals: what must be true; each check is given every switch setting, solved (see game.js)
//   why:   the physics, shown once it is solved
(function (root) {
  "use strict";

  // ---- Checks shared by the levels ----

  // The run with every switch on (or the only run, when there are no switches)
  function allOn(runs) {
    return runs[runs.length - 1];
  }

  function litCount(run) {
    return run.result.lit.length;
  }

  function lights(count) {
    return (runs) => litCount(allOn(runs)) === count;
  }

  // The current through the only LED, in thousandths of an amp
  function ledBetween(low, high) {
    return (runs) => {
      const run = allOn(runs);
      const led = run.parts.find((part) => part.type === "led");
      if (!led) {
        return false;
      }
      const milliamps = run.result.amps[led.id] * 1000;
      return milliamps >= low && milliamps <= high;
    };
  }

  // The main battery gives out something, but no more than this
  function batteryAtMost(high) {
    return (runs) => {
      const milliamps = -allOn(runs).result.amps.supply * 1000;
      return milliamps > 1 && milliamps <= high;
    };
  }

  function dark(run) {
    return litCount(run) === 0;
  }

  // With one switch: works when on, dark when off
  function switchTurnsItOff(runs) {
    const hasSwitch = runs.length === 2;
    return hasSwitch && litCount(runs[1]) > 0 && dark(runs[0]);
  }

  // With two switches: turning just one of them off leaves this many LEDs lit.
  // Runs come in the order: both off, first on, second on, both on.
  function oneSwitchLeaves(count) {
    return (runs) => {
      if (runs.length !== 4 || litCount(runs[3]) !== 2) {
        return false;
      }
      return litCount(runs[1]) === count || litCount(runs[2]) === count;
    };
  }

  const LEVELS = [
    {
      name: "Close the loop",
      idea: "Electricity only flows round a complete loop: out of the battery's + side and back into its − side.",
      task: "Light the LED.",
      volts: 3,
      tray: [{ type: "wire", count: 3 }, { type: "led", count: 1 }],
      fixed: [],
      goals: [{ text: "The LED is lit", check: lights(1) }],
      hint: "Wire from the red + rail to a column. Put the LED's + leg in that same column and its other leg a few columns along. Then wire that column to the blue − rail.",
      why: "The current had a full loop to go round. Break it anywhere and it stops everywhere."
    },
    {
      name: "One way only",
      idea: "An LED is a one-way street. Current must go in at its + leg.",
      task: "This LED is glued down. Wire it up so it lights.",
      volts: 3,
      tray: [{ type: "wire", count: 4 }],
      fixed: [{ type: "led", from: "c8", to: "c5" }],
      goals: [{ text: "The LED is lit", check: lights(1) }],
      hint: "Find the LED's + leg: it's on the right. The red + rail has to reach that column.",
      why: "LED means light-emitting diode. A diode lets current through in one direction and blocks the other."
    },
    {
      name: "Too much push",
      idea: "This battery is 9 volts: three times the push. On its own, that burns out an LED.",
      task: "Light the LED without burning it.",
      volts: 9,
      tray: [{ type: "wire", count: 3 }, { type: "led", count: 1 }, { type: "resistor", value: 330, count: 1 }],
      fixed: [],
      goals: [{ text: "The LED is lit, not burnt", check: lights(1) }],
      hint: "Make one loop: + rail, resistor, LED, − rail. The resistor and the LED share a column where they meet.",
      why: "Volts push the current; a resistor holds it back. It can go before or after the LED, as the current is the same all round a loop."
    },
    {
      name: "Pick a resistor",
      idea: "Ohm's law: current = volts ÷ ohms. The LED uses 2 of the 9 volts, so about 7 are left for the resistor.",
      task: "Get close to 10 mA through the LED.",
      volts: 9,
      tray: [
        { type: "wire", count: 3 }, { type: "led", count: 1 },
        { type: "resistor", value: 100, count: 1 },
        { type: "resistor", value: 680, count: 1 },
        { type: "resistor", value: 4700, count: 1 }
      ],
      fixed: [],
      goals: [{ text: "The LED has 8 to 12 mA", check: ledBetween(8, 12) }],
      hint: "10 mA is 0.01 amps. 7 ÷ 0.01 = 700 ohms. Which resistor is nearest?",
      why: "7 volts ÷ 680 ohms is about 0.01 amps, or 10 mA. Fewer ohms let more current through; more ohms let less."
    },
    {
      name: "Flip the switch",
      idea: "A switch is a gap you can open and close.",
      task: "Make the switch turn the LED on and off.",
      volts: 9,
      tray: [
        { type: "wire", count: 4 }, { type: "led", count: 1 },
        { type: "resistor", value: 330, count: 1 }, { type: "switch", count: 1 }
      ],
      fixed: [],
      goals: [
        { text: "Switch on: the LED is lit", check: (runs) => runs.length === 2 && litCount(runs[1]) === 1 },
        { text: "Switch off: the LED is dark", check: switchTurnsItOff }
      ],
      hint: "Put the switch in the loop, in line with the resistor and the LED. Tap the switch to flip it.",
      why: "Opening the switch breaks the loop. In one loop it works wherever you put it."
    },
    {
      name: "In a line",
      idea: "In series means one after another. The same current goes through every part.",
      task: "Light both LEDs, and save the battery.",
      volts: 9,
      tray: [{ type: "wire", count: 4 }, { type: "led", count: 2 }, { type: "resistor", value: 330, count: 1 }],
      fixed: [],
      goals: [
        { text: "Both LEDs are lit", check: lights(2) },
        { text: "The battery gives 15 mA or less", check: batteryAtMost(15) }
      ],
      hint: "One single loop: resistor, then an LED, then the other LED. The first LED's − leg shares a column with the second one's + leg.",
      why: "The same current lit both LEDs, so it was used twice. Side by side, each would need its own current from the battery."
    },
    {
      name: "Side by side",
      idea: "In parallel means side by side. Each branch gets the battery's full volts.",
      task: "Light both LEDs from only 3 volts.",
      volts: 3,
      tray: [{ type: "wire", count: 6 }, { type: "led", count: 2 }],
      fixed: [],
      goals: [{ text: "Both LEDs are lit", check: lights(2) }],
      hint: "In a line they would need 2 + 2 = 4 volts. Give each LED its own path: both + legs reach the + rail, both − legs reach the − rail.",
      why: "Each LED got the full 3 volts. The lights in a house are wired in parallel too, so one can go out and the rest stay on."
    },
    {
      name: "Two roads",
      idea: "Two resistors side by side let more current through than one, like opening a second road.",
      task: "One 1000 Ω resistor is too much. Get at least 10 mA through the LED.",
      volts: 9,
      tray: [{ type: "wire", count: 5 }, { type: "led", count: 1 }, { type: "resistor", value: 1000, count: 2 }],
      fixed: [],
      goals: [{ text: "The LED has 10 to 20 mA", check: ledBetween(10, 20) }],
      hint: "Put both resistors between the same two columns, in different rows.",
      why: "Two equal resistors in parallel act like one of half the size: 500 Ω. In a line they would add up to 2000 Ω."
    },
    {
      name: "Stack the batteries",
      idea: "Batteries in a line add up: 3 volts + 3 volts = 6 volts.",
      task: "These two LEDs are glued in a line, so they need more than 4 volts. Light them both.",
      volts: 3,
      tray: [{ type: "wire", count: 4 }, { type: "battery", value: 3, count: 1 }],
      fixed: [{ type: "led", from: "c6", to: "c8" }, { type: "led", from: "d8", to: "d10" }],
      goals: [{ text: "Both LEDs are lit", check: lights(2) }],
      hint: "Put the spare battery in the loop. Its − leg goes towards the + rail, and its + leg towards the first LED's + leg.",
      why: "The second battery pushed the same way as the first, so their volts added up. Turn it round and they cancel out."
    },
    {
      name: "Master switch",
      idea: "Put it all together: series, parallel, resistors and switches.",
      task: "Build two lights. A master switch turns off both. The other switch turns off just one.",
      volts: 9,
      tray: [
        { type: "wire", count: 7 }, { type: "led", count: 2 },
        { type: "resistor", value: 470, count: 2 }, { type: "switch", count: 2 }
      ],
      fixed: [],
      goals: [
        { text: "Both switches on: both LEDs lit", check: (runs) => runs.length === 4 && litCount(runs[3]) === 2 },
        { text: "Master switch off: both dark", check: oneSwitchLeaves(0) },
        { text: "Other switch off: just one goes dark", check: oneSwitchLeaves(1) }
      ],
      hint: "The master switch comes first, straight after the + rail. Then split into two branches, each with a resistor and an LED. The second switch goes in only one branch.",
      why: "The master sits where all the current passes. The other switch sits in one branch, so it only stops that one. The main switch in a house works like this."
    }
  ];

  root.LEVELS = LEVELS;
  if (typeof module !== "undefined") {
    module.exports = LEVELS;
  }
})(typeof window !== "undefined" ? window : globalThis);
