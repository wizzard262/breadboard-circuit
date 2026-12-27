// Which part did they mean? Finds the parts near a tap, even thin or overlapping ones. No drawing here.
(function (root) {
  "use strict";

  const Board = root.Board || require("./board.js");

  // How near a tap must be, in the drawing's units (holes are 44 apart)
  const REACH = 20;
  const LEG_REACH = 14;
  const SAMPLES = 24;

  function gapBetween(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // Points along a part, from leg to leg. A wire bows to one side, as it is drawn.
  function pointsAlong(part) {
    const from = Board.positionOf(part.from);
    const to = Board.positionOf(part.to);
    const length = gapBetween(from, to);
    const bow = part.type === "wire" ? Board.wireBow(length) : 0;
    // One unit sideways from the part
    const sideX = (to.y - from.y) / length;
    const sideY = -(to.x - from.x) / length;
    const points = [];
    for (let step = 0; step <= SAMPLES; step += 1) {
      const share = step / SAMPLES;
      const out = 2 * share * (1 - share) * bow;
      points.push({
        x: from.x + (to.x - from.x) * share + sideX * out,
        y: from.y + (to.y - from.y) * share + sideY * out
      });
    }
    return points;
  }

  // How far a tap is from a part. On one of its legs counts as less than nothing, so that part comes first.
  function distanceTo(part, point) {
    const toLegs = [part.from, part.to].map((hole) => gapBetween(Board.positionOf(hole), point));
    const nearestLeg = Math.min(...toLegs);
    if (nearestLeg < LEG_REACH) {
      return nearestLeg - LEG_REACH;
    }
    return Math.min(...pointsAlong(part).map((place) => gapBetween(place, point)));
  }

  // The parts within reach of a tap, nearest first
  function partsNear(parts, point) {
    const measured = parts.map((part) => ({ part: part, distance: distanceTo(part, point) }));
    const inReach = measured.filter((entry) => entry.distance <= REACH);
    inReach.sort((a, b) => a.distance - b.distance);
    return inReach.map((entry) => entry.part);
  }

  // Tapping the same place again moves on to the next part there, so a buried one can be reached.
  // A switch stays picked, as tapping it again flips it.
  function choose(nearParts, selectedId) {
    const index = nearParts.findIndex((part) => part.id === selectedId);
    if (index < 0) {
      return nearParts[0];
    }
    if (nearParts[index].type === "switch") {
      return nearParts[index];
    }
    return nearParts[(index + 1) % nearParts.length];
  }

  const Pick = { partsNear, choose };
  root.Pick = Pick;
  if (typeof module !== "undefined") {
    module.exports = Pick;
  }
})(typeof window !== "undefined" ? window : globalThis);
