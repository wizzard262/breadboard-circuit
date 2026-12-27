// Draws the board and its parts as SVG.
(function (root) {
  "use strict";

  const Board = root.Board;
  const SVG = "http://www.w3.org/2000/svg";
  const WIDTH = 656;
  const HEIGHT = 616;
  const WIRE_COLOURS = ["#e07b1a", "#7a4fc9", "#2486c7", "#b8327a", "#3f8f3a", "#8a5a2b", "#5b6670"];
  const LED_COLOURS = ["#ff3b2f", "#2fd45a"];
  // The coloured bands that say a resistor's size
  const BANDS = {
    100: ["#6b3f1d", "#111", "#6b3f1d"],
    330: ["#e8731a", "#e8731a", "#6b3f1d"],
    470: ["#f2c21a", "#7a3fb0", "#6b3f1d"],
    680: ["#2a62c9", "#8b9299", "#6b3f1d"],
    1000: ["#6b3f1d", "#111", "#c9281e"],
    4700: ["#f2c21a", "#7a3fb0", "#c9281e"]
  };

  // Make one SVG element inside a parent
  function add(parent, name, attributes, text) {
    const element = document.createElementNS(SVG, name);
    Object.keys(attributes).forEach((key) => element.setAttribute(key, attributes[key]));
    if (text !== undefined) {
      element.textContent = text;
    }
    parent.appendChild(element);
    return element;
  }

  // ---- The empty board ----

  function drawBoard(svg, base) {
    svg.setAttribute("viewBox", "0 0 " + WIDTH + " " + HEIGHT);
    add(base, "rect", { x: 96, y: 8, width: 552, height: 600, rx: 14, class: "board" });
    add(base, "rect", { x: 96, y: 296, width: 552, height: 24, class: "gap" });
    drawStrips(base);
    drawLabels(base);
    Board.allHoles().forEach((hole) => {
      const at = Board.positionOf(hole);
      add(base, "rect", { x: at.x - 6, y: at.y - 6, width: 12, height: 12, rx: 3, class: "hole", "data-hole": hole });
    });
  }

  // A faint channel behind each set of joined holes
  function drawStrips(svg) {
    const rails = [["+", "rail-plus"], ["-", "rail-minus"]];
    rails.forEach(([row, className]) => {
      const start = Board.positionOf(row + 1);
      const end = Board.positionOf(row + Board.COLUMNS);
      addStrip(svg, row, start, end, className);
    });
    for (let column = 1; column <= Board.COLUMNS; column += 1) {
      addStrip(svg, "top" + column, Board.positionOf("a" + column), Board.positionOf("e" + column), "");
      addStrip(svg, "bottom" + column, Board.positionOf("f" + column), Board.positionOf("j" + column), "");
    }
  }

  function addStrip(svg, strip, start, end, className) {
    add(svg, "rect", {
      x: start.x - 13, y: start.y - 13,
      width: end.x - start.x + 26, height: end.y - start.y + 26,
      rx: 9, class: "strip " + className, "data-strip": strip
    });
  }

  function drawLabels(svg) {
    Board.TOP_ROWS.concat(Board.BOTTOM_ROWS).forEach((row) => {
      add(svg, "text", { x: 106, y: Board.positionOf(row + 1).y + 4, class: "label" }, row);
    });
    for (let column = 1; column <= Board.COLUMNS; column += 1) {
      add(svg, "text", { x: Board.positionOf("e" + column).x, y: 312, class: "label" }, column);
    }
  }

  // Light up the strip a hole belongs to
  function highlightStrip(svg, hole) {
    const wanted = hole ? Board.stripOf(hole) : "";
    svg.querySelectorAll(".strip").forEach((element) => {
      element.classList.toggle("on", element.dataset.strip === wanted);
    });
  }

  // ---- The parts ----

  // Everything needed to draw between two holes: a group whose x axis runs from leg to leg
  function partGroup(layer, part) {
    const from = Board.positionOf(part.from);
    const to = Board.positionOf(part.to);
    const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    const length = Board.distanceBetween(part.from, part.to);
    const group = add(layer, "g", { transform: "translate(" + from.x + " " + from.y + ") rotate(" + angle + ")" });
    return { group: group, length: length, angle: angle };
  }

  // Text inside a turned part, kept the right way up
  function addUprightText(group, x, y, angle, text, className) {
    add(group, "text", { x: 0, y: 0, class: className, transform: "translate(" + x + " " + y + ") rotate(" + -angle + ")" }, text);
  }

  // How far along each part's dots have got, so a redraw carries on from there
  const flows = {};

  // The share of one step (0 to 1) this part's dots have moved, at their new speed from now on
  function flowPhase(key, seconds) {
    const now = performance.now() / 1000;
    const old = flows[key];
    const phase = old ? (old.phase + (now - old.time) / old.seconds) % 1 : 0;
    flows[key] = { phase: phase, seconds: seconds, time: now };
    return phase;
  }

  // Dots that move along a path, the way the current goes
  function addFlow(parent, path, amps, key) {
    const milliamps = Math.abs(amps) * 1000;
    if (milliamps < 0.1) {
      return;
    }
    // More current, faster dots (within what the eye can follow)
    const seconds = Math.min(2.4, Math.max(0.25, 8 / milliamps));
    const direction = amps > 0 ? "normal" : "reverse";
    const delay = -flowPhase(key, seconds) * seconds;
    const style = "animation-duration:" + seconds + "s;animation-delay:" + delay + "s;animation-direction:" + direction;
    add(parent, "path", { d: path, class: "flow", style: style });
  }

  function wirePath(length) {
    const bow = Board.wireBow(length);
    return "M0 0 Q" + length / 2 + " " + -bow + " " + length + " 0";
  }

  function drawWire(shape, part, look) {
    const path = wirePath(shape.length);
    add(shape.group, "path", { d: path, class: "wire-edge" });
    add(shape.group, "path", { d: path, class: "wire", stroke: WIRE_COLOURS[look.index % WIRE_COLOURS.length] });
    addFlow(shape.group, path, look.amps, part.id);
  }

  function drawLegs(shape, part, look) {
    const path = "M0 0 H" + shape.length;
    add(shape.group, "path", { d: path, class: "leg" });
    addFlow(shape.group, path, look.amps, part.id);
  }

  function drawResistor(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    add(shape.group, "rect", { x: middle - 28, y: -10, width: 56, height: 20, rx: 9, class: "resistor" });
    BANDS[part.value].forEach((colour, index) => {
      add(shape.group, "rect", { x: middle - 18 + index * 12, y: -10, width: 6, height: 20, fill: colour });
    });
    addUprightText(shape.group, middle, -19, shape.angle, part.value + " Ω", "tag");
  }

  function drawLed(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    const colour = look.burnt ? "#3a3330" : LED_COLOURS[look.index % LED_COLOURS.length];
    if (look.lit) {
      // Brighter with more current
      const glow = 26 + Math.min(22, look.amps * 1000);
      add(shape.group, "circle", { cx: middle, cy: 0, r: glow, fill: colour, class: "glow" });
    }
    add(shape.group, "circle", { cx: middle, cy: 0, r: 17, fill: colour, class: look.lit ? "led lit" : "led" });
    // The arrow shows the way current may go
    add(shape.group, "path", { d: "M" + (middle - 6) + " -7 L" + (middle + 6) + " 0 L" + (middle - 6) + " 7 Z", class: "led-arrow" });
    addUprightText(shape.group, 12, -13, shape.angle, "+", "plus");
    if (look.burnt) {
      addUprightText(shape.group, middle, -26, shape.angle, "burnt!", "tag bad");
    } else if (look.amps > 0.0001) {
      addUprightText(shape.group, middle, -26, shape.angle, (look.amps * 1000).toFixed(1) + " mA", "tag");
    }
  }

  function drawSwitch(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    add(shape.group, "rect", { x: middle - 26, y: -15, width: 52, height: 30, rx: 6, class: "switch" });
    add(shape.group, "rect", { x: middle - 19, y: -8, width: 38, height: 16, rx: 8, class: part.closed ? "slot on" : "slot" });
    add(shape.group, "circle", { cx: middle + (part.closed ? 11 : -11), cy: 0, r: 9, class: "knob" });
    addUprightText(shape.group, middle, -24, shape.angle, part.closed ? "on" : "off", "tag");
  }

  function drawBattery(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    add(shape.group, "rect", { x: middle - 30, y: -14, width: 60, height: 28, rx: 5, class: "cell" });
    add(shape.group, "rect", { x: middle - 30, y: -14, width: 18, height: 28, rx: 5, class: "cell-plus" });
    addUprightText(shape.group, middle - 21, 0, shape.angle, "+", "cell-text");
    addUprightText(shape.group, middle + 8, 0, shape.angle, part.value + "V", "cell-text small");
  }

  // A black body with an arrow, and a silver band at the − end
  function drawDiode(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    add(shape.group, "rect", { x: middle - 22, y: -11, width: 44, height: 22, rx: 4, class: "diode" });
    add(shape.group, "rect", { x: middle + 11, y: -11, width: 6, height: 22, class: "diode-band" });
    add(shape.group, "path", { d: "M" + (middle - 11) + " -7 L" + (middle + 5) + " 0 L" + (middle - 11) + " 7 Z", class: "led-arrow" });
    addUprightText(shape.group, 12, -13, shape.angle, "+", "plus");
  }

  // A blue drum with a bar that shows how full it is
  function drawCapacitor(shape, part, look) {
    drawLegs(shape, part, look);
    const middle = shape.length / 2;
    const full = Math.min(1, Math.abs(look.charge) / look.supplyVolts);
    add(shape.group, "rect", { x: middle - 28, y: -15, width: 56, height: 30, rx: 7, class: "capacitor" });
    add(shape.group, "rect", { x: middle - 20, y: -6, width: 40, height: 12, rx: 3, class: "charge-slot" });
    add(shape.group, "rect", { x: middle - 20, y: -6, width: 40 * full, height: 12, rx: 3, class: "charge" });
    addUprightText(shape.group, middle, -24, shape.angle, part.value + " µF", "tag");
  }

  const DRAWERS = {
    wire: drawWire, resistor: drawResistor, led: drawLed, switch: drawSwitch, battery: drawBattery,
    diode: drawDiode, capacitor: drawCapacitor
  };

  // The main battery at the side, with its leads to the two rails
  function drawSupply(layer, volts, result) {
    const plusLead = "M48 226 V42 H122";
    const minusLead = "M48 390 V574 H122";
    add(layer, "path", { d: plusLead, class: "lead plus-lead" });
    add(layer, "path", { d: minusLead, class: "lead minus-lead" });
    // Current leaves at + and comes back at −
    const amps = -result.amps.supply;
    addFlow(layer, plusLead, amps, "plus lead");
    addFlow(layer, minusLead, -amps, "minus lead");
    add(layer, "rect", { x: 36, y: 216, width: 24, height: 12, rx: 3, class: "terminal" });
    add(layer, "rect", { x: 14, y: 226, width: 68, height: 164, rx: 9, class: "cell" });
    add(layer, "rect", { x: 14, y: 226, width: 68, height: 48, rx: 9, class: "cell-plus" });
    add(layer, "text", { x: 48, y: 260, class: "cell-text big" }, "+");
    add(layer, "text", { x: 48, y: 324, class: "cell-text big" }, volts + "V");
    add(layer, "text", { x: 48, y: 376, class: "cell-text big" }, "−");
    if (result.shorted) {
      add(layer, "text", { x: 48, y: 412, class: "tag bad" }, "hot!");
    }
  }

  // Draw every part, with what the electricity is doing in it
  function drawParts(layer, state, result, selectedId) {
    layer.replaceChildren();
    drawSupply(layer, state.level.volts, result);
    const counts = {};
    // Wires go on last, so they lie over the parts
    const others = state.parts.filter((part) => part.type !== "wire");
    const wires = state.parts.filter((part) => part.type === "wire");
    others.concat(wires).forEach((part) => {
      const index = counts[part.type] || 0;
      counts[part.type] = index + 1;
      const shape = partGroup(layer, part);
      shape.group.setAttribute("class", "part" + (part.id === selectedId ? " selected" : ""));
      shape.group.setAttribute("data-part", part.id);
      const look = {
        index: index,
        amps: result.amps[part.id],
        lit: result.lit.includes(part.id),
        burnt: result.burnt.includes(part.id),
        charge: part.charge,
        supplyVolts: state.level.volts
      };
      DRAWERS[part.type](shape, part, look);
      // The plugged-in ends
      add(shape.group, "circle", { cx: 0, cy: 0, r: 5, class: "plug" });
      add(shape.group, "circle", { cx: shape.length, cy: 0, r: 5, class: "plug" });
    });
  }

  // A red ✕ beside the part picked out: tap it to take the part off the board
  function drawRemoveBadge(layer, part) {
    const from = Board.positionOf(part.from);
    const to = Board.positionOf(part.to);
    const length = Board.distanceBetween(part.from, part.to);
    // To one side of the middle; the part's words are on the other side
    const away = 42;
    const x = (from.x + to.x) / 2 - (to.y - from.y) / length * away;
    const y = (from.y + to.y) / 2 + (to.x - from.x) / length * away;
    // Keep it all on the drawing
    const edge = 26;
    const safeX = Math.max(edge, Math.min(WIDTH - edge, x));
    const safeY = Math.max(edge, Math.min(HEIGHT - edge, y));
    const group = add(layer, "g", { transform: "translate(" + safeX + " " + safeY + ")", class: "badge", "data-remove": part.id });
    add(group, "circle", { r: 26, class: "badge-reach" });
    add(group, "circle", { r: 17, class: "badge-disc" });
    add(group, "path", { d: "M-6 -6 L6 6 M6 -6 L-6 6", class: "badge-cross" });
  }

  // A small red cross on a hole that can't be used
  function drawCross(layer, hole) {
    const at = Board.positionOf(hole);
    const arm = 7;
    const path = "M" + (at.x - arm) + " " + (at.y - arm) + " l14 14 m0 -14 l-14 14";
    add(layer, "path", { d: path, class: "too-close" });
  }

  // The first leg, the holes too close to it, and the dashed line to the pointer
  function drawPreview(layer, from, point, tooClose) {
    layer.replaceChildren();
    if (!from) {
      return;
    }
    tooClose.forEach((hole) => drawCross(layer, hole));
    const start = Board.positionOf(from);
    add(layer, "circle", { cx: start.x, cy: start.y, r: 11, class: "preview-hole" });
    if (point) {
      add(layer, "line", { x1: start.x, y1: start.y, x2: point.x, y2: point.y, class: "preview" });
    }
  }

  // A ring round the hole the finger is choosing
  function drawAim(layer, hole) {
    const at = Board.positionOf(hole);
    add(layer, "circle", { cx: at.x, cy: at.y, r: 13, class: "aim" });
  }

  // Point the magnifier at a place on the board
  function aimLoupe(loupe, point) {
    const across = Board.PITCH * 3;
    loupe.setAttribute("viewBox", [point.x - across / 2, point.y - across / 2, across, across].join(" "));
  }

  // A small picture of a part, for its tray button
  function drawIcon(svg, item) {
    svg.setAttribute("viewBox", "-8 -22 104 44");
    const group = add(svg, "g", {});
    const shape = { group: group, length: 88, angle: 0 };
    const look = { index: 0, amps: 0, lit: false, burnt: false, charge: 1, supplyVolts: 1 };
    DRAWERS[item.type](shape, { value: item.value, closed: false }, look);
    // The button has its own words
    group.querySelectorAll(".tag").forEach((tag) => tag.remove());
  }

  root.Draw = { drawBoard, highlightStrip, drawParts, drawRemoveBadge, drawPreview, drawAim, aimLoupe, drawIcon };
})(window);
