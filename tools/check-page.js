// Plays all ten levels in visible browser windows by tapping, and saves screenshots.
//   node tools/check-page.js 01
//   node tools/check-page.js 01 https://wizzard262.github.io/breadboard-circuit/   (the live one)
// Borrows Playwright from ..\harrier-carrier-playwright-tests. The windows stay open till you close them.
"use strict";
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("../../harrier-carrier-playwright-tests/node_modules/playwright");
const Board = require("../js/board.js");
const LEVELS = require("../js/levels.js");
const SOLUTIONS = require("../tests/solutions.js");

const number = process.argv[2] || "00";
const pageUrl = process.argv[3] || pathToFileURL(path.join(__dirname, "..", "index.html")).href;
const shotPath = (name) => path.join(__dirname, "..", "screenshots", number + "-" + name + ".png");
let failures = 0;

function check(isRight, words) {
  console.log((isRight ? "ok    " : "FAIL  ") + words);
  if (!isRight) {
    failures += 1;
  }
}

// Tap a hole, wherever the board is on the screen
async function tapHole(page, hole) {
  const box = await page.locator('[data-hole="' + hole + '"]').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function buildLevel(page, index) {
  await page.locator("#levels button").nth(index).click();
  await placeParts(page, index);
}

// Put in every part of the answer, then turn every switch on
async function placeParts(page, index) {
  for (const [type, from, to, value] of SOLUTIONS[index]) {
    const trayIndex = LEVELS[index].tray.findIndex((item) => item.type === type && item.value === value);
    await page.locator("#tray button").nth(trayIndex).click();
    await tapHole(page, from);
    await tapHole(page, to);
  }
  const switches = await page.locator("[data-part]:has(.switch)").count();
  for (let i = 0; i < switches; i += 1) {
    await page.locator("[data-part]:has(.switch)").nth(i).locator(".knob").click();
  }
}

// A window of its own, with its own saved ticks, that reports any page errors
async function openGame(browser, width, height) {
  const context = await browser.newContext({ viewport: { width: width, height: height } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => check(false, "page error: " + error.message));
  page.on("console", (message) => { if (message.type() === "error") { check(false, message.text()); } });
  await page.goto(pageUrl);
  return page;
}

async function playLevels(browser, first, last) {
  const page = await openGame(browser, 1200, 800);
  for (let index = first; index <= last; index += 1) {
    await buildLevel(page, index);
    check(await page.locator("#win").isVisible(), "level " + (index + 1) + " solved by tapping");
    check(await page.locator("#star").isHidden(), "level " + (index + 1) + " shows no star yet");
    if ([2, 7, 8, 9].includes(index)) {
      await page.screenshot({ path: shotPath("level-" + (index + 1)) });
    }
  }
  // Solved levels are remembered
  await page.reload();
  const ticks = await page.locator("#levels .solved").count();
  check(ticks === last - first + 1, ticks + " ticks after a reload");
}

// With nine levels ticked, the tenth brings the star, once only
async function checkStar(browser, name, width, height) {
  const page = await openGame(browser, width, height);
  await page.evaluate(() => {
    const ids = LEVELS.map((level) => level.id).filter((id) => id !== "loop");
    localStorage.setItem("breadboardCircuit.solvedLevels", JSON.stringify(ids));
  });
  await page.reload();
  const closeHelp = page.locator("#closeHelp");
  if (await closeHelp.isVisible()) {
    await closeHelp.click();
  }
  check(await page.locator("#star").isHidden(), name + " no star before the last level");
  await placeParts(page, 0);
  check(await page.locator("#star").isVisible(), name + " the star shows when all ten are done");
  await page.waitForTimeout(900);
  await page.screenshot({ path: shotPath(name) });
  const button = await page.locator("#closeStar").boundingBox();
  check(button.y + button.height <= height, name + " the star's button is on the screen");
  await page.locator("#closeStar").click();
  // Solve it again, then open the page again: no star
  await page.locator("#levels button").nth(0).evaluate((element) => element.click());
  if (await closeHelp.isVisible()) {
    await closeHelp.click();
  }
  await placeParts(page, 0);
  check(await page.locator("#win").isVisible() && await page.locator("#star").isHidden(), name + " no star the second time");
  await page.reload();
  check(await page.locator("#star").isHidden(), name + " no star when the page opens again");
}

// Ticks from v3 (level numbers) carry over to the levels that are still here
async function checkOldTicks(browser) {
  const page = await openGame(browser, 1200, 800);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("breadboardCircuit.solved", JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  });
  await page.reload();
  check(await page.locator("#levels .solved").count() === 8, "all ten old ticks become eight");
  const current = await page.locator("#levels [aria-current]").textContent();
  check(current === "8", "the game opens at the new diode level");
}

// The crosses, the red X, an accidental wire, and the fading LED
async function checkPlacing(browser) {
  const page = await openGame(browser, 1200, 800);
  await page.locator("#tray button").nth(1).click();
  await tapHole(page, "c4");
  check(await page.locator(".too-close").count() === 8, "eight crosses round the first leg");
  await page.screenshot({ path: shotPath("crosses") });
  await tapHole(page, "c7");
  check(await page.locator(".too-close").count() === 0, "the crosses go when the part is in");
  // Start a wire by accident, then tap the LED's leg
  await tapHole(page, "h9");
  check(await page.locator(".too-close").count() === 0, "no crosses for a wire");
  await tapHole(page, "c7");
  check(await page.locator(".badge").isVisible(), "an accidental wire doesn't stop a part being picked");
  await page.screenshot({ path: shotPath("remove-badge") });
  await page.locator(".badge").click();
  check(await page.locator("[data-part]").count() === 0, "the red X takes the part out");
  // The capacitor level, switched off after it has filled
  await buildLevel(page, 8);
  await page.waitForTimeout(500);
  await page.locator("[data-part] .knob").click();
  await page.waitForTimeout(1000);
  check(await page.locator(".led.lit").count() === 1, "the LED still glows a second after switching off");
  await page.screenshot({ path: shotPath("fading") });
  await page.waitForTimeout(4000);
  check(await page.locator(".led.lit").count() === 0, "then it goes dark");
}

// Drag a wire with nothing in hand, pick it out, remove it
async function checkDragging(browser) {
  const page = await openGame(browser, 1200, 800);
  await page.screenshot({ path: shotPath("start") });
  const start = await page.locator('[data-hole="+3"]').boundingBox();
  const end = await page.locator('[data-hole="-9"]').boundingBox();
  await page.mouse.move(start.x + 5, start.y + 5);
  await page.mouse.down();
  await page.mouse.move(end.x + 5, end.y + 5, { steps: 5 });
  await page.mouse.up();
  check(/Short circuit/.test(await page.locator("#status").textContent()), "dragging a wire rail to rail shorts");
  await page.screenshot({ path: shotPath("short") });
  await page.mouse.click((start.x + end.x) / 2 + 12, (start.y + end.y) / 2 + 1);
  await page.locator("#remove").click();
  check(await page.locator("[data-part]").count() === 0, "the wire is removed");
}

// Play the levels with a finger. Letting go of a hole plugs the leg in.
async function checkPhone(browser, name, width, height, levels) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => check(false, name + " page error: " + error.message));
  await page.goto(pageUrl);
  await page.screenshot({ path: shotPath(name + "-idea") });
  // The privacy policy can be reached on the idea card
  const privacy = page.locator("#privacy");
  await privacy.scrollIntoViewIfNeeded();
  const privacyBox = await privacy.boundingBox();
  check(privacyBox !== null && privacyBox.y >= 0 && privacyBox.y + privacyBox.height <= height, name + " privacy policy link can be reached");

  for (const index of levels) {
    await page.evaluate((i) => document.querySelectorAll("#levels button")[i].click(), index);
    await page.locator("#closeHelp").tap();
    // Nothing may be off the screen or need scrolling
    const fit = await page.evaluate(() => {
      const root = document.documentElement;
      const tools = document.querySelector(".tools").getBoundingClientRect();
      const pitch = document.querySelector("#board").getScreenCTM().a * 44;
      return { fits: root.scrollWidth <= innerWidth && root.scrollHeight <= innerHeight && tools.bottom <= innerHeight, pitch: pitch };
    });
    check(fit.fits, name + " level " + (index + 1) + " fits on one screen (holes " + fit.pitch.toFixed(0) + "px apart)");
    await page.screenshot({ path: shotPath(name + "-level-" + (index + 1) + "-start") });
    for (const [type, from, to, value] of SOLUTIONS[index]) {
      const trayIndex = LEVELS[index].tray.findIndex((item) => item.type === type && item.value === value);
      await page.locator("#tray button").nth(trayIndex).tap();
      await fingerOnHole(page, from);
      await fingerOnHole(page, to);
    }
    for (const knob of await page.locator("[data-part] .knob").elementHandles()) {
      const id = await knob.evaluate((element) => element.closest("[data-part]").dataset.part);
      await page.locator('[data-part="' + id + '"] .knob').tap({ force: true });
    }
    check(await page.locator("#win").isVisible(), name + " level " + (index + 1) + " solved by finger");
    await page.screenshot({ path: shotPath(name + "-level-" + (index + 1) + "-win") });
  }

  // Press one hole, slide to the next, and only the last one counts
  await page.evaluate(() => document.querySelectorAll("#levels button")[0].click());
  await page.locator("#closeHelp").tap();
  const touch = await context.newCDPSession(page);
  const send = (type, points) => touch.send("Input.dispatchTouchEvent", { type: type, touchPoints: points });
  await send("touchStart", [await middleOf(page, "c4")]);
  await send("touchMove", [await middleOf(page, "c6")]);
  check(await page.locator("#loupe").isVisible(), name + " magnifier shows under a finger");
  await page.screenshot({ path: shotPath(name + "-magnifier") });
  await send("touchEnd", []);
  check(await page.locator("#loupe").isHidden(), name + " magnifier goes when you let go");
  await fingerOnHole(page, "c9");
  check(await page.locator("[data-part]").count() === 1, name + " a wire goes in after sliding");
  // A thin wire can be picked with a finger and taken out
  const first = await middleOf(page, "c6");
  const last = await middleOf(page, "c9");
  await page.touchscreen.tap((first.x + last.x) / 2, first.y + 3);
  await page.locator("#remove").tap();
  check(await page.locator("[data-part]").count() === 0, name + " the wire comes out by finger");
}

async function middleOf(page, hole) {
  const box = await page.locator('[data-hole="' + hole + '"]').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function fingerOnHole(page, hole) {
  const at = await middleOf(page, hole);
  await page.touchscreen.tap(at.x, at.y);
}

(async () => {
  const browser = await chromium.launch({ headless: false, slowMo: 10 });
  // Many windows at once, to finish sooner
  await Promise.all([
    playLevels(browser, 0, 4), playLevels(browser, 5, 9), checkDragging(browser), checkPlacing(browser), checkOldTicks(browser),
    checkStar(browser, "star", 1200, 800), checkStar(browser, "star-phone", 412, 860), checkStar(browser, "star-sideways", 860, 390),
    checkPhone(browser, "phone", 412, 860, [0, 7, 8, 9]),
    checkPhone(browser, "small-phone", 360, 600, [2, 8, 9]),
    checkPhone(browser, "sideways", 860, 390, [7, 8, 9])
  ]);
  console.log("FINISHED, failures: " + failures);
  await new Promise((resolve) => browser.on("disconnected", resolve));
})().catch((error) => {
  console.log("FINISHED with an error: " + error.message);
  process.exit(1);
});
