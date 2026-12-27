// Makes every picture from the real game: the app icons, the Google Play pictures and the harriercarrier.com banner.
//   node tools/make-pictures.js [folder for the banner]
// Borrows Playwright from ..\harrier-carrier-playwright-tests, in visible windows. They stay open till you close them.
"use strict";
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("../../harrier-carrier-playwright-tests/node_modules/playwright");
const SOLUTIONS = require("../tests/solutions.js");

const ROOT = path.join(__dirname, "..");
const pageUrl = pathToFileURL(path.join(ROOT, "index.html")).href;
const bannerFolder = process.argv[2] || path.join(ROOT, "..", "..", "Azure", "HarrierCarrierWebsite", "assets");
// Each Android screen density's folder, and its icon size
const ICON_SIZES = { "drawable": 192, "drawable-mdpi": 48, "drawable-hdpi": 72, "drawable-xhdpi": 96, "drawable-xxhdpi": 144, "drawable-xxxhdpi": 192 };

// A page with a level built on it, all switches on
async function openBuilt(browser, viewport, scale, index) {
  const context = await browser.newContext({ viewport: viewport, deviceScaleFactor: scale });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(pageUrl);
  await page.locator("#levels button").nth(index).evaluate((button) => button.click());
  if (await page.locator("#closeHelp").isVisible()) {
    await page.locator("#closeHelp").click();
  }
  for (const [type, from, to, value] of SOLUTIONS[index]) {
    const trayIndex = await page.evaluate(([level, wanted]) => {
      return LEVELS[level].tray.findIndex((item) => item.type === wanted.type && item.value === wanted.value);
    }, [index, { type: type, value: value }]);
    await page.locator("#tray button").nth(trayIndex).click();
    for (const hole of [from, to]) {
      const box = await page.locator('[data-hole="' + hole + '"]').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
  }
  const knobs = await page.locator("[data-part] .knob").count();
  for (let i = 0; i < knobs; i += 1) {
    await page.locator("[data-part] .knob").nth(i).click();
  }
  // Nothing picked out or lit up under the pointer
  await page.keyboard.press("Escape");
  await page.mouse.move(1, 1);
  return page;
}

// A strip can light up again when the page changes size under the pointer, so put it out just before the picture
async function takePicture(page, options) {
  await page.evaluate(() => document.querySelectorAll(".strip.on").forEach((strip) => strip.classList.remove("on")));
  return page.screenshot(options);
}

// The finished level 10 with the title beside it
async function makeWidePicture(browser, width, height, scale, titleSize, boardRight) {
  const page = await openBuilt(browser, { width: 1200, height: 800 }, scale, 9);
  await page.setViewportSize({ width: width, height: height });
  await page.evaluate(([size, right]) => {
    const board = document.querySelector("#board");
    document.body.replaceChildren(board);
    const card = document.createElement("div");
    card.innerHTML = "<h1>Breadboard<br>Circuit</h1><p>Ten circuits. Seven parts.<br><b>Light them up.</b></p>";
    document.body.append(card);
    // The board leans off the top and bottom on the right; the words sit on the left
    board.style.cssText = "position:fixed;right:" + right + ";top:50%;width:auto;height:128%;max-height:none;transform:translateY(-50%) rotate(-5deg)";
    card.style.cssText = "position:fixed;left:6%;top:50%;transform:translateY(-50%);color:#fbf7ea";
    const title = card.querySelector("h1");
    title.style.cssText = "position:static;width:auto;height:auto;clip-path:none;margin:0;line-height:1;font-size:" + size + "px";
    card.querySelector("p").style.cssText = "margin:.8em 0 0;line-height:1.35;font-size:" + size * 0.36 + "px";
    card.querySelector("b").style.color = "#ffd23f";
  }, [titleSize, boardRight]);
  return page;
}

// A lit LED plugged into the board
function iconSvg(size) {
  const holes = [];
  for (let x = 64; x <= 448; x += 96) {
    for (const y of [400, 480]) {
      holes.push('<rect x="' + (x - 14) + '" y="' + (y - 14) + '" width="28" height="28" rx="7" fill="#3d423f"/>');
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 512 512">'
    + '<defs><radialGradient id="g"><stop offset="0" stop-color="#ff8a5c" stop-opacity=".95"/><stop offset="1" stop-color="#ff3b2f" stop-opacity="0"/></radialGradient></defs>'
    + '<rect width="512" height="512" fill="#123c37"/><rect y="350" width="512" height="162" fill="#f3eedd"/>' + holes.join("")
    + '<circle cx="256" cy="180" r="230" fill="url(#g)"/>'
    + '<path d="M212 270 V340 L160 372 V400 M300 270 V340 L352 372 V400" fill="none" stroke="#aeb6b6" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/>'
    + '<path d="M156 262 V170 a100 100 0 0 1 200 0 V262 Z" fill="#ff3b2f"/><rect x="138" y="246" width="236" height="38" rx="10" fill="#d32a20"/>'
    + '<path d="M190 176 a66 66 0 0 1 48 -62" fill="none" stroke="#ffd9cf" stroke-width="18" stroke-linecap="round"/></svg>';
}

async function makeIcons(browser) {
  const page = await browser.newPage();
  const save = async (size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent('<body style="margin:0">' + iconSvg(size).replace("<svg", '<svg style="display:block"') + "</body>");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
  };
  await save(512, path.join(ROOT, "store", "icon-512.png"));
  for (const [folder, size] of Object.entries(ICON_SIZES)) {
    await save(size, path.join(ROOT, "android", "Resources", folder, "icon.png"));
  }
}

async function makeBanner(browser) {
  const page = await makeWidePicture(browser, 1200, 450, 2, 84, "2%");
  const png = (await takePicture(page)).toString("base64");
  for (const [width, name] of [[2400, "breadboard_circuit_banner.webp"], [1440, "breadboard_circuit_banner_1440.webp"]]) {
    // The browser turns the picture into webp
    const webp = await page.evaluate(async ([data, w]) => {
      const image = new Image();
      image.src = "data:image/png;base64," + data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = w * 900 / 2400;
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", 0.9).split(",")[1];
    }, [png, width]);
    fs.writeFileSync(path.join(bannerFolder, name), Buffer.from(webp, "base64"));
  }
}

async function makeFeature(browser) {
  const page = await makeWidePicture(browser, 1024, 500, 1, 66, "-12%");
  await takePicture(page, { path: path.join(ROOT, "store", "feature-graphic.png") });
}

// Google Play's phone screenshots, 1080 x 1920
async function makePhoneShot(browser, number, index) {
  const page = await openBuilt(browser, { width: 432, height: 768 }, 2.5, index);
  await takePicture(page, { path: path.join(ROOT, "store", "phone-" + number + ".png") });
}

(async () => {
  const browser = await chromium.launch({ headless: false, slowMo: 5 });
  await Promise.all([
    makeIcons(browser), makeBanner(browser), makeFeature(browser),
    makePhoneShot(browser, 1, 9), makePhoneShot(browser, 2, 2), makePhoneShot(browser, 3, 5), makePhoneShot(browser, 4, 8)
  ]);
  console.log("FINISHED");
  await new Promise((resolve) => browser.on("disconnected", resolve));
})().catch((error) => {
  console.log("FINISHED with an error: " + error.message);
  process.exit(1);
});
