import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const target = process.argv[2] || "http://127.0.0.1:5173/";
const output = process.argv[3] || path.join(process.cwd(), ".visual", "workspace.png");
const viewportWidth = Number(process.env.VIEWPORT_WIDTH || 1440);
const viewportHeight = Number(process.env.VIEWPORT_HEIGHT || 960);
const candidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
].filter(Boolean);

let executablePath = null;
for (const candidate of candidates) {
  try {
    await access(candidate);
    executablePath = path.resolve(candidate);
    break;
  } catch {
    // Try the next browser.
  }
}

if (!executablePath) {
  throw new Error("Chrome or Edge was not found.");
}

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ["--disable-gpu"]
});
const page = await browser.newPage({
  viewport: { width: viewportWidth, height: viewportHeight },
  deviceScaleFactor: 1
});
const errors = [];
page.on("console", message => {
  if (message.type() === "error") {
    errors.push(message.text());
  }
});
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(target, { waitUntil: "networkidle", timeout: 45000 });
  await page.locator(".workbench-grid").waitFor({ timeout: 20000 });
  await mkdir(path.dirname(output), { recursive: true });
  await page.screenshot({ path: output, fullPage: false });
  const measurements = await page.evaluate(() => {
    const shell = document.querySelector(".app-shell")?.getBoundingClientRect();
    const body = document.querySelector(".app-body")?.getBoundingClientRect();
    const stage = document.querySelector(".main-stage")?.getBoundingClientRect();
    const workbench = document.querySelector(".api-workbench")?.getBoundingClientRect();
    const grid = document.querySelector(".workbench-grid")?.getBoundingClientRect();
    const request = document.querySelector(".request-panel")?.getBoundingClientRect();
    const response = document.querySelector(".response-panel")?.getBoundingClientRect();
    const sidebar = document.querySelector(".api-sidebar")?.getBoundingClientRect();
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      shell: shell && { height: shell.height },
      body: body && { height: body.height },
      stage: stage && { height: stage.height, display: getComputedStyle(document.querySelector(".main-stage")).display },
      workbench: workbench && { height: workbench.height },
      grid: grid && { height: grid.height },
      sidebar: sidebar && { x: sidebar.x, width: sidebar.width, height: sidebar.height },
      request: request && { x: request.x, width: request.width, height: request.height },
      response: response && { x: response.x, width: response.width, height: response.height },
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth
    };
  });
  console.log(JSON.stringify({ output, measurements, errors }, null, 2));
} finally {
  await browser.close();
}
