// The ten levels: one simple physics idea each.
//   id:    its name in the saved ticks; never change one
//   volts: the main battery, joined to the two rails
//   tray:  the parts you are given
//   fixed: parts already glued to the board
//   goals: what must be true; each check is given every switch setting, solved, and how many seconds
//          an LED glows after the switches go off (see game.js)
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

  // With two switches: one of them on its own lights this many LEDs
  function oneSwitchLights(count) {
    return (runs) => {
      const hasTwo = runs.length === 4;
      return hasTwo && (litCount(runs[1]) === count || litCount(runs[2]) === count);
    };
  }

  const LEVELS = [
    {
      id: "loop",
      name: "Close the loop",
      idea: "Electricity only flows round a complete loop: out of the battery's + side and back into its − side.",
      task: "Light the LED.",
      volts: 3,
      tray: [{ type: "wire", count: 3 }, { type: "led", count: 1 }],
      fixed: [],
      goals: [{ text: "The LED is lit", check: lights(1) }],
      hint: "Wire from the red + rail to a column. An LED only works one way round, so put its + leg in that same column and its other leg a few columns along. Then wire that column to the blue − rail.",
      why: "The current had a full loop to go round. Break it anywhere and it stops everywhere."
    },
    {
      id: "push",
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
      id: "ohms",
      name: "Pick a resistor",
      idea: "Ohm's law: current = volts ÷ ohms. The battery is 9 volts and the LED uses up 2 of them. The resistor gets the rest: 9 − 2 = 7 volts.",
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
      hint: "The resistor gets 9 − 2 = 7 volts, and 10 mA is 0.01 amps. 7 ÷ 0.01 = 700 ohms. There is no 700 Ω in the tray, so which one is nearest?",
      why: "The 9 volt battery, less 2 volts for the LED, left 7 volts for the resistor. 7 volts ÷ 680 ohms is about 0.01 amps, or 10 mA. Fewer ohms let more current through; more ohms let less."
    },
    {
      id: "switch",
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
      id: "series",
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
      id: "parallel",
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
      id: "batteries",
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
      id: "diode",
      name: "One way only",
      idea: "A diode is a one-way street: current goes in at its + leg and can't come back.",
      task: "Build two lights. One switch on its own lights both LEDs. The other on its own lights just one.",
      volts: 3,
      tray: [{ type: "wire", count: 5 }, { type: "led", count: 2 }, { type: "switch", count: 2 }, { type: "diode", count: 1 }],
      fixed: [],
      goals: [
        { text: "One switch on: both LEDs lit", check: oneSwitchLights(2) },
        { text: "Only the other on: just one lit", check: oneSwitchLights(1) },
        { text: "Both switches off: both dark", check: (runs) => runs.length === 4 && dark(runs[0]) }
      ],
      hint: "Give each LED its own switch, side by side. Then join the two columns where a switch meets an LED with the diode. Its + leg goes on the side of the switch that lights both.",
      why: "The diode let current cross to the second LED, but not back to the first. An LED is a diode too: LED means light-emitting diode."
    },
    {
      id: "capacitor",
      name: "Fade away",
      idea: "A capacitor stores electricity, like a bucket. It fills when the power is on and empties when the power goes.",
      task: "Make the LED fade out slowly when you switch it off.",
      volts: 9,
      tray: [
        { type: "wire", count: 4 }, { type: "led", count: 1 }, { type: "resistor", value: 330, count: 1 },
        { type: "switch", count: 1 }, { type: "capacitor", value: 4700, count: 1 }
      ],
      fixed: [],
      goals: [
        { text: "Switch on: the LED is lit", check: (runs) => runs.length === 2 && litCount(runs[1]) === 1 },
        { text: "Switch off: it glows for 2 seconds or more, then goes dark", check: (runs, fade) => switchTurnsItOff(runs) && fade >= 2 }
      ],
      hint: "First build a loop: switch, resistor, LED. Then add the capacitor side by side with the resistor and LED together: one leg just after the switch, the other in the LED's − column.",
      why: "Flip the switch off and watch. The full capacitor pushes current through the LED until it runs low. The resistor makes it empty slowly."
    },
    {
      id: "master",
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
