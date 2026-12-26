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
  for (const [type, from, to, value] of SOLUTIONS[index]) {
    const trayIndex = LEVELS[index].tray.findIndex((item) => item.type === type && item.value === value);
    await page.locator("#tray button").nth(trayIndex).click();
    await tapHole(page, from);
    await tapHole(page, to);
  }
  // Turn every switch on
  const switches = await page.locator("[data-part]:has(.switch)").count();
  for (let i = 0; i < switches; i += 1) {
    await page.locator("[data-part]:has(.switch)").nth(i).locator(".knob").click();
  }
}

// A window of its own, with its own saved ticks, that reports any page errors
async function openGame(browser, width, height) {
  const context = await browser.newContext({ viewport: { width: width, height: height } });
  const page = await context.newPage();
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
    if ([3, 8, 9].includes(index)) {
      await page.screenshot({ path: shotPath("level-" + (index + 1)) });
    }
  }
  // Solved levels are remembered
  await page.reload();
  const ticks = await page.locator("#levels .solved").count();
  check(ticks === last - first + 1, ticks + " ticks after a reload");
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

async function checkPhone(browser) {
  const page = await openGame(browser, 390, 844);
  await buildLevel(page, 9);
  check(await page.locator("#win").isVisible(), "level 10 solved at phone size");
  const isTooWide = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth > root.clientWidth;
  });
  check(!isTooWide, "no sideways scroll on a phone");
  await page.screenshot({ path: shotPath("phone") });
}

(async () => {
  const browser = await chromium.launch({ headless: false, slowMo: 10 });
  // Four windows at once, to finish sooner
  await Promise.all([
    playLevels(browser, 0, 4), playLevels(browser, 5, 9), checkDragging(browser), checkPhone(browser)
  ]);
  console.log("FINISHED, failures: " + failures);
  await new Promise((resolve) => browser.on("disconnected", resolve));
})().catch((error) => {
  console.log("FINISHED with an error: " + error.message);
  process.exit(1);
});
