// The page: taps, buttons, the tray and moving between levels.
(function () {
  "use strict";

  const VERSION = 4;
  const SAVE_KEY = "breadboardCircuit.solvedLevels";
  // Up to v3 the ticks were level numbers. These are the ids of those ten levels, in their old order;
  // the two empty ones made way for the diode and the capacitor.
  const OLD_SAVE_KEY = "breadboardCircuit.solved";
  const OLD_LEVELS = ["loop", "", "push", "ohms", "switch", "series", "parallel", "", "batteries", "master"];
  // How often a capacitor's level moves on, in seconds
  const TICK = 0.1;
  const NAMES = {
    wire: "Wire", led: "LED", resistor: "Resistor", switch: "Switch", battery: "Battery",
    diode: "Diode", capacitor: "Capacitor"
  };
  const byId = (id) => document.getElementById(id);

  const svg = byId("board");
  const partsLayer = byId("parts");
  const previewLayer = byId("preview");
  const loupe = byId("loupe");

  let levelIndex = 0;
  let state = null;
  // The tray item in hand, the hole its first leg is in, and the placed part picked out
  let held = null;
  let firstHole = null;
  let selectedId = null;
  // Where the press began, to tell a drag from a tap
  let pressedHole = null;
  // A finger is on the board, choosing a hole
  let isAiming = false;
  // The win card was put away, to go on playing with a solved circuit
  let winClosed = false;
  let solvedLevels = loadSolved();
  // The words under the board that a tick must not wipe, and what the last tick drew
  let shownMessage = "";
  let lastLook = "";

  // ---- Saving which levels are solved ----

  function loadSolved() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      return Array.isArray(saved) ? saved : loadOldSolved();
    } catch (error) {
      // Storage can be blocked; the game still plays
      return [];
    }
  }

  // Ticks saved by v3 or earlier, for the levels that are still here
  function loadOldSolved() {
    const numbers = JSON.parse(localStorage.getItem(OLD_SAVE_KEY));
    if (!Array.isArray(numbers)) {
      return [];
    }
    return numbers.map((number) => OLD_LEVELS[number]).filter(Boolean);
  }

  function isLevelSolved(index) {
    return solvedLevels.includes(LEVELS[index].id);
  }

  function markSolved() {
    if (isLevelSolved(levelIndex)) {
      return;
    }
    solvedLevels.push(state.level.id);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(solvedLevels));
    } catch (error) {
      // Not saved: only the ticks are lost
    }
    // Only the solve that finishes the set gets here with all ten, so the star shows once
    if (LEVELS.every((_, index) => isLevelSolved(index))) {
      showStar();
    }
  }

  // The big gold star for finishing every level
  function showStar() {
    byId("star").hidden = false;
    byId("closeStar").focus();
  }

  // ---- Levels ----

  function openLevel(index) {
    levelIndex = index;
    state = Game.newGame(LEVELS[index]);
    dropEverything();
    // Fill in the words for this level
    const title = (index + 1) + ". " + state.level.name;
    byId("levelName").textContent = title;
    byId("helpName").textContent = title;
    byId("helpTask").textContent = state.level.task;
    byId("idea").textContent = state.level.idea;
    byId("task").textContent = state.level.task;
    byId("hintText").textContent = state.level.hint;
    byId("hint").open = false;
    byId("why").textContent = state.level.why;
    winClosed = false;
    showHelp(true);
    render();
  }

  // The idea card: only a phone treats it as a card; bigger screens always show it
  function showHelp(isOpen) {
    byId("help").classList.toggle("open", isOpen);
  }

  // Put down whatever is in hand or picked out
  function dropEverything() {
    held = null;
    firstHole = null;
    selectedId = null;
  }

  function firstUnsolved() {
    const index = LEVELS.findIndex((_, i) => !isLevelSolved(i));
    return index < 0 ? 0 : index;
  }

  // ---- Drawing the page ----

  function render(message) {
    const result = Game.solveNow(state);
    const verdict = Game.judge(state);
    if (verdict.solved) {
      markSolved();
    }
    shownMessage = message;
    drawCircuit(result);
    drawPreview(null);
    renderGoals(verdict);
    renderTray();
    renderLevelButtons();
    renderPartButtons();
    renderStatus(message);
    renderWin(verdict.solved);
  }

  // The parts, and the red ✕ by the one picked out
  function drawCircuit(result) {
    Draw.drawParts(partsLayer, state, result, selectedId);
    const picked = selectedId ? Game.findPart(state, selectedId) : null;
    if (picked && !picked.fixed) {
      Draw.drawRemoveBadge(partsLayer, picked);
    }
  }

  // The first leg, with a cross on every hole too close for the second
  function drawPreview(point) {
    const tooClose = firstHole ? Game.holesTooClose(itemInHand(), firstHole) : [];
    Draw.drawPreview(previewLayer, firstHole, point, tooClose);
  }

  // Capacitors fill and empty as time passes: redraw only when it would look different
  function passTime() {
    Game.tick(state, TICK);
    const result = Game.solveNow(state);
    const currents = Object.values(result.amps).map((amps) => (amps * 1000).toFixed(1));
    const charges = state.parts.map((part) => part.charge.toFixed(1));
    const look = currents.concat(charges).join();
    if (look === lastLook) {
      return;
    }
    lastLook = look;
    drawCircuit(result);
    renderStatus(shownMessage);
  }

  function renderGoals(verdict) {
    const items = state.level.goals.map((goal, index) => {
      const item = document.createElement("li");
      item.textContent = goal.text;
      item.className = verdict.met[index] ? "met" : "";
      return item;
    });
    byId("goals").replaceChildren(...items);
  }

  function renderTray() {
    const buttons = state.level.tray.map((item) => {
      const left = Game.remaining(state, item);
      const button = document.createElement("button");
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const name = document.createElement("span");
      const count = document.createElement("b");
      Draw.drawIcon(icon, item);
      icon.setAttribute("aria-hidden", "true");
      name.textContent = nameOf(item);
      count.textContent = "×" + left;
      button.append(icon, name, count);
      button.disabled = left < 1;
      button.setAttribute("aria-pressed", String(held === item));
      button.addEventListener("click", () => pickUp(item));
      return button;
    });
    byId("tray").replaceChildren(...buttons);
  }

  function nameOf(item) {
    if (item.type === "resistor") {
      return item.value + " Ω";
    }
    return NAMES[item.type];
  }

  function renderLevelButtons() {
    const buttons = LEVELS.map((level, index) => {
      const button = document.createElement("button");
      const isSolved = isLevelSolved(index);
      button.textContent = index + 1;
      button.title = level.name;
      button.className = isSolved ? "solved" : "";
      button.setAttribute("aria-label", "Level " + (index + 1) + ", " + level.name + (isSolved ? ", solved" : ""));
      if (index === levelIndex) {
        button.setAttribute("aria-current", "true");
      }
      button.addEventListener("click", () => openLevel(index));
      return button;
    });
    byId("levels").replaceChildren(...buttons);
  }

  // Remove and Turn round only work with a loose part picked out
  function renderPartButtons() {
    const part = selectedId ? Game.findPart(state, selectedId) : null;
    const isLoose = Boolean(part) && !part.fixed;
    const hasDirection = isLoose && Game.hasDirection(part);
    byId("remove").disabled = !isLoose;
    byId("turn").disabled = !hasDirection;
  }

  function renderStatus(message) {
    const status = byId("status");
    if (message) {
      status.textContent = message;
      status.className = "";
      return;
    }
    if (held || firstHole) {
      status.textContent = placingHelp();
      status.className = "";
      return;
    }
    const description = Game.describe(state);
    status.textContent = description.text;
    status.className = description.mood;
  }

  function placingHelp() {
    if (firstHole) {
      return "Now tap the hole for the other leg.";
    }
    return Game.hasDirection(itemInHand()) ? "Tap a hole for its + leg." : "Tap a hole for its first leg.";
  }

  function renderWin(isSolved) {
    // Breaking the circuit brings the card back for the next time it works
    if (!isSolved) {
      winClosed = false;
    }
    byId("win").hidden = !isSolved || winClosed;
    const isLast = levelIndex === LEVELS.length - 1;
    byId("next").hidden = isLast;
  }

  // ---- Placing parts ----

  function wireItem() {
    return state.level.tray.find((item) => item.type === "wire");
  }

  // With nothing in hand, two holes make a wire
  function itemInHand() {
    return held || wireItem();
  }

  function pickUp(item) {
    const wasHeld = held === item;
    dropEverything();
    // Tapping the same one again puts it back
    held = wasHeld ? null : item;
    render();
  }

  function useHole(hole) {
    const item = itemInHand();
    if (!firstHole) {
      const problem = Game.whyNotHole(state, item, hole);
      const noneLeft = Game.remaining(state, item) < 1;
      if (problem || noneLeft) {
        render(problem || "No wires left. Tap a wire, then Remove, to use it again.");
        return;
      }
      selectedId = null;
      firstHole = hole;
      render();
      return;
    }
    // The same hole again: change your mind
    if (hole === firstHole) {
      firstHole = null;
      render();
      return;
    }
    // A wire begun by accident doesn't get in the way of picking a part out
    const partInHole = Game.partAt(state, hole);
    if (!held && partInHole) {
      usePart(partInHole.id);
      return;
    }
    const problem = Game.place(state, item, firstHole, hole);
    if (!problem) {
      dropEverything();
    }
    render(problem);
  }

  function usePart(id) {
    const part = Game.findPart(state, id);
    dropEverything();
    selectedId = id;
    if (part.type === "switch") {
      Game.flip(state, id);
    }
    render(pickedMessage(part));
  }

  function pickedMessage(part) {
    if (part.fixed) {
      return "That one is glued down.";
    }
    // A switch was flipped, so say what the circuit does now
    return part.type === "switch" ? "" : "Tap the red ✕ to take it out.";
  }

  // ---- Pointer ----

  // The pointer's place in the drawing
  function pointOf(event) {
    const point = new DOMPoint(event.clientX, event.clientY);
    return point.matrixTransform(svg.getScreenCTM().inverse());
  }

  // The nearest hole, if the pointer is close enough to one
  function holeNear(point) {
    let nearest = null;
    let shortest = Board.PITCH * 0.6;
    Board.allHoles().forEach((hole) => {
      const at = Board.positionOf(hole);
      const distance = Math.hypot(at.x - point.x, at.y - point.y);
      if (distance < shortest) {
        shortest = distance;
        nearest = hole;
      }
    });
    return nearest;
  }

  svg.addEventListener("pointerdown", (event) => {
    const isPlacing = Boolean(held || firstHole);
    pressedHole = null;
    if (event.target.closest("[data-remove]")) {
      removeSelected();
      return;
    }
    // A part near the pointer wins, unless you're busy placing one
    const nearParts = isPlacing ? [] : Pick.partsNear(state.parts, pointOf(event));
    if (nearParts.length > 0) {
      usePart(Pick.choose(nearParts, selectedId).id);
      return;
    }
    // A finger hides the hole under it, so it chooses first and lets go to plug in
    if (event.pointerType === "touch") {
      isAiming = true;
      svg.setPointerCapture(event.pointerId);
      aim(event);
      return;
    }
    const hole = holeNear(pointOf(event));
    if (!hole) {
      dropEverything();
      render();
      return;
    }
    const isFirstLeg = !firstHole;
    useHole(hole);
    // Only a press that set the first leg can become a drag
    pressedHole = isFirstLeg ? firstHole : null;
  });

  svg.addEventListener("pointermove", (event) => {
    if (isAiming) {
      aim(event);
      return;
    }
    // A finger that isn't choosing a hole shows nothing
    if (event.pointerType === "touch") {
      return;
    }
    const point = pointOf(event);
    Draw.highlightStrip(svg, holeNear(point));
    if (firstHole) {
      drawPreview(point);
    }
  });

  // Dragging from hole to hole works too. Listen on the window, as a drag can end anywhere.
  window.addEventListener("pointerup", (event) => {
    if (!pressedHole) {
      return;
    }
    const hole = holeNear(pointOf(event));
    const wasDragged = hole && hole !== pressedHole;
    pressedHole = null;
    if (wasDragged) {
      useHole(hole);
    }
  });

  svg.addEventListener("pointerleave", () => Draw.highlightStrip(svg, null));

  // ---- Choosing a hole with a finger ----

  // Show the hole under the finger, big, in a magnifier above it
  function aim(event) {
    const point = pointOf(event);
    const hole = holeNear(point);
    Draw.highlightStrip(svg, hole);
    drawPreview(point);
    if (hole) {
      Draw.drawAim(previewLayer, hole);
    }
    Draw.aimLoupe(loupe, hole ? Board.positionOf(hole) : point);
    placeLoupe(event);
  }

  // Above the finger; beside it when there's no room above
  function placeLoupe(event) {
    loupe.toggleAttribute("hidden", false);
    const size = loupe.getBoundingClientRect().width;
    const gap = 46;
    const hasRoomAbove = event.clientY - gap - size > 0;
    let left = event.clientX - size / 2;
    let top = event.clientY - gap - size;
    if (!hasRoomAbove) {
      const goesLeft = event.clientX > window.innerWidth / 2;
      left = goesLeft ? event.clientX - gap - size : event.clientX + gap;
      top = 4;
    }
    // Keep it on the screen
    const furthestRight = window.innerWidth - size - 4;
    loupe.style.left = Math.max(4, Math.min(furthestRight, left)) + "px";
    loupe.style.top = top + "px";
  }

  function stopAiming() {
    isAiming = false;
    loupe.toggleAttribute("hidden", true);
    Draw.highlightStrip(svg, null);
  }

  svg.addEventListener("pointerup", (event) => {
    if (!isAiming) {
      return;
    }
    const hole = holeNear(pointOf(event));
    stopAiming();
    // Letting go off the board changes nothing
    if (hole) {
      useHole(hole);
    } else {
      render();
    }
  });

  svg.addEventListener("pointercancel", () => {
    if (isAiming) {
      stopAiming();
      render();
    }
  });

  // ---- Buttons and keys ----

  function removeSelected() {
    Game.remove(state, selectedId);
    selectedId = null;
    render();
  }

  byId("remove").addEventListener("click", removeSelected);
  byId("turn").addEventListener("click", () => {
    Game.turnRound(state, selectedId);
    render();
  });
  byId("openHelp").addEventListener("click", () => showHelp(true));
  byId("closeHelp").addEventListener("click", () => showHelp(false));
  byId("closeWin").addEventListener("click", () => {
    winClosed = true;
    render();
  });
  byId("closeStar").addEventListener("click", () => { byId("star").hidden = true; });
  byId("restart").addEventListener("click", () => openLevel(levelIndex));
  byId("next").addEventListener("click", () => {
    openLevel(levelIndex + 1);
    window.scrollTo(0, 0);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      byId("star").hidden = true;
      dropEverything();
      render();
    }
    const isDelete = event.key === "Delete" || event.key === "Backspace";
    if (isDelete && selectedId) {
      removeSelected();
    }
  });

  // ---- Start ----

  byId("version").textContent = "v" + VERSION;
  Draw.drawBoard(svg, byId("base"));
  openLevel(firstUnsolved());
  window.setInterval(passTime, TICK * 1000);
})();
