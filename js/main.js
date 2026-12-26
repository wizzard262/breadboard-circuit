// The page: taps, buttons, the tray and moving between levels.
(function () {
  "use strict";

  const VERSION = 2;
  const SAVE_KEY = "breadboardCircuit.solved";
  const NAMES = { wire: "Wire", led: "LED", resistor: "Resistor", switch: "Switch", battery: "Battery" };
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

  // ---- Saving which levels are solved ----

  function loadSolved() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      // Storage can be blocked; the game still plays
      return [];
    }
  }

  function markSolved() {
    if (solvedLevels.includes(levelIndex)) {
      return;
    }
    solvedLevels.push(levelIndex);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(solvedLevels));
    } catch (error) {
      // Not saved: only the ticks are lost
    }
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
    const index = LEVELS.findIndex((_, i) => !solvedLevels.includes(i));
    return index < 0 ? 0 : index;
  }

  // ---- Drawing the page ----

  function render(message) {
    const result = Game.solveNow(state);
    const verdict = Game.judge(state);
    if (verdict.solved) {
      markSolved();
    }
    Draw.drawParts(partsLayer, state, result, selectedId);
    Draw.drawPreview(previewLayer, firstHole, null);
    renderGoals(verdict);
    renderTray();
    renderLevelButtons();
    renderPartButtons();
    renderStatus(message);
    renderWin(verdict.solved);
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
      const isSolved = solvedLevels.includes(index);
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
    const hasDirection = isLoose && (part.type === "led" || part.type === "battery");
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
    const item = held || wireItem();
    const hasDirection = item.type === "led" || item.type === "battery";
    if (firstHole) {
      return "Now tap the hole for the other leg.";
    }
    return hasDirection ? "Tap a hole for its + leg." : "Tap a hole for its first leg.";
  }

  function renderWin(isSolved) {
    // Breaking the circuit brings the card back for the next time it works
    if (!isSolved) {
      winClosed = false;
    }
    byId("win").hidden = !isSolved || winClosed;
    const isLast = levelIndex === LEVELS.length - 1;
    byId("next").hidden = isLast;
    const allDone = solvedLevels.length === LEVELS.length;
    byId("winTitle").textContent = allDone ? "Solved! That's all ten." : "Solved!";
  }

  // ---- Placing parts ----

  function wireItem() {
    return state.level.tray.find((item) => item.type === "wire");
  }

  function pickUp(item) {
    const wasHeld = held === item;
    dropEverything();
    // Tapping the same one again puts it back
    held = wasHeld ? null : item;
    render();
  }

  function useHole(hole) {
    // With nothing in hand, two holes make a wire
    const item = held || wireItem();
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
    render(part.fixed ? "That one is glued down." : "");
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
    const partElement = event.target.closest("[data-part]");
    pressedHole = null;
    // A part under the pointer wins, unless you're busy placing one
    if (partElement && !isPlacing) {
      usePart(partElement.dataset.part);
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
      Draw.drawPreview(previewLayer, firstHole, point);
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
    Draw.drawPreview(previewLayer, firstHole, point);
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
  byId("restart").addEventListener("click", () => openLevel(levelIndex));
  byId("next").addEventListener("click", () => {
    openLevel(levelIndex + 1);
    window.scrollTo(0, 0);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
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
})();
