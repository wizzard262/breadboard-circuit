// The breadboard: its holes, where they sit, and which are joined inside the board.
// A hole is named by its row and column: "c7", or "+7" and "-7" for the two power rails.
(function (root) {
  "use strict";

  const COLUMNS = 12;
  const TOP_ROWS = ["a", "b", "c", "d", "e"];
  const BOTTOM_ROWS = ["f", "g", "h", "i", "j"];

  // Distances in the drawing
  const PITCH = 44;
  const LEFT = 128;
  const ROW_Y = makeRowPositions();

  // The height of every row, with a gap down the middle of the board
  function makeRowPositions() {
    const positions = { "+": 42, "-": 574 };
    TOP_ROWS.forEach((row, index) => { positions[row] = 98 + index * PITCH; });
    BOTTOM_ROWS.forEach((row, index) => { positions[row] = 342 + index * PITCH; });
    return positions;
  }

  function rowOf(hole) {
    return hole.charAt(0);
  }

  function columnOf(hole) {
    return Number(hole.slice(1));
  }

  function isRail(hole) {
    const row = rowOf(hole);
    return row === "+" || row === "-";
  }

  // The metal strip under a hole: holes on the same strip are joined together
  function stripOf(hole) {
    const row = rowOf(hole);
    // Each rail is one long strip
    if (isRail(hole)) {
      return row;
    }
    // Elsewhere, five holes in a column share a strip, and the middle gap splits them
    const half = TOP_ROWS.includes(row) ? "top" : "bottom";
    return half + columnOf(hole);
  }

  function positionOf(hole) {
    const x = LEFT + (columnOf(hole) - 1) * PITCH;
    const y = ROW_Y[rowOf(hole)];
    return { x: x, y: y };
  }

  function distanceBetween(holeA, holeB) {
    const a = positionOf(holeA);
    const b = positionOf(holeB);
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // How far a wire bows to one side, so it doesn't hide the holes under it
  function wireBow(length) {
    return Math.min(18, length / 5);
  }

  function allHoles() {
    const rows = ["+"].concat(TOP_ROWS, BOTTOM_ROWS, ["-"]);
    const holes = [];
    rows.forEach((row) => {
      for (let column = 1; column <= COLUMNS; column += 1) {
        holes.push(row + column);
      }
    });
    return holes;
  }

  const Board = {
    COLUMNS, PITCH, TOP_ROWS, BOTTOM_ROWS,
    isRail, stripOf, positionOf, distanceBetween, wireBow, allHoles
  };
  root.Board = Board;
  if (typeof module !== "undefined") {
    module.exports = Board;
  }
})(typeof window !== "undefined" ? window : globalThis);
