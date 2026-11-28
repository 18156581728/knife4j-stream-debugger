import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const baseUrl = process.argv[2] || "http://localhost:8080";
const pageUrl = /\/doc\.html|\/index\.html/.test(baseUrl)
  ? baseUrl
  : `${baseUrl.replace(/\/$/, "")}/doc.html`;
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
  throw new Error("Chrome or Edge was not found. Set CHROME_PATH to run the E2E test.");
}

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ["--disable-gpu"]
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 }
});
const page = await context.newPage();
const errors = [];

page.on("console", message => {
  if (message.type() === "error" && !message.text().includes("favicon.ico")) {
    errors.push(message.text());
  }
});
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(pageUrl, {
    waitUntil: "networkidle",
    timeout: 45000
  });

  await page.locator(".workbench-grid").waitFor({ timeout: 20000 });
  await page.getByText("SseEmitter 流式调试", { exact: true }).waitFor();

  const left = await page.locator(".request-panel").boundingBox();
  const right = await page.locator(".response-panel").boundingBox();
  if (!left || !right || right.x < left.x + left.width - 20) {
    throw new Error("Request and response panels are not displayed side by side");
  }

  const treeGroup = page
    .locator(".tree-group-heading")
    .filter({ hasText: "SseEmitter 流式调试" });
  const groupTitle = treeGroup.locator(".tree-group-title");
  if ((await treeGroup.getAttribute("aria-expanded")) === "true") {
    await treeGroup.click();
    await page.waitForTimeout(260);
  }
  const titleBefore = await groupTitle.boundingBox();
  await treeGroup.click();
  await page.waitForTimeout(260);
  const titleAfter = await groupTitle.boundingBox();
  if (!titleBefore || !titleAfter || Math.abs(titleBefore.x - titleAfter.x) > 1) {
    throw new Error("Tree text shifted horizontally while expanding a node");
  }
  await page.getByText("每秒发送一条普通消息，共五条", { exact: true }).click();
  await page.locator(".response-example").waitFor();
  await page.locator(".response-example").getByText("源码", { exact: true }).click();
  await page.locator(".response-example .markdown-source").waitFor();
  await page.locator(".response-example").getByText("预览", { exact: true }).click();
  await page.locator(".response-example .markdown-body").waitFor();

  const startedAt = Date.now();
  await page.getByRole("button", { name: /发送请求/ }).click();
  await page.waitForFunction(() => {
    return Boolean(document.querySelector(".event-card")?.textContent?.includes("event-1"));
  }, null, { timeout: 3000 });
  const firstEventMillis = Date.now() - startedAt;

  await page.locator(".response-status.completed").waitFor({ timeout: 8000 });
  const eventCards = await page.locator(".event-card").count();
  if (eventCards !== 5) {
    throw new Error(`Expected 5 SSE events, received ${eventCards}`);
  }
  if (firstEventMillis >= 2000) {
    throw new Error(`First SSE event arrived too late: ${firstEventMillis} ms`);
  }
  if (process.env.E2E_SCREENSHOT) {
    await mkdir(path.dirname(process.env.E2E_SCREENSHOT), { recursive: true });
    await page.screenshot({ path: process.env.E2E_SCREENSHOT, fullPage: false });
  }

  const regularGroup = page
    .locator(".tree-group-heading")
    .filter({ hasText: "普通响应回归" });
  if ((await regularGroup.getAttribute("aria-expanded")) !== "true") {
    await regularGroup.click();
    await page.waitForTimeout(260);
  }
  await page.getByText("校验路径参数和请求 Header 输入", { exact: true }).click();
  const pathInput = page
    .locator(".field-row")
    .filter({ hasText: "id" })
    .locator("input");
  await pathInput.click();
  await pathInput.fill("session-123");
  if ((await pathInput.inputValue()) !== "session-123") {
    throw new Error("Path parameter input is not editable");
  }
  await page.locator(".header-section").waitFor();
  await page.getByRole("button", { name: "添加请求 Header" }).click();
  const customHeaderRow = page.locator(".custom-header-row").last();
  await customHeaderRow.locator(".custom-header-name").fill("X-Request-Source");
  await customHeaderRow.locator(".custom-header-value").fill("api-studio");
  await page.locator(".font-scale-select").click();
  await page
    .locator(".ant-select-dropdown:visible .ant-select-item-option")
    .filter({ hasText: "大" })
    .click();
  const fontScale = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue("--font-scale")
  );
  if (fontScale !== "1.2") {
    throw new Error(`Unexpected font scale after switching: ${fontScale}`);
  }

  await page.waitForTimeout(350);
  const localDraftKeys = await page.evaluate(() =>
    Object.keys(localStorage).filter(key =>
      key.startsWith("knife4j.debugWorkspace.v2:")
    )
  );
  if (!localDraftKeys.length) {
    throw new Error("Request configuration was not written to local storage");
  }
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".workbench-grid").waitFor({ timeout: 20000 });
  const restoredPathInput = page
    .locator(".field-row")
    .filter({ hasText: "id" })
    .locator("input");
  if ((await restoredPathInput.inputValue()) !== "session-123") {
    throw new Error("Path parameter was not restored after page reload");
  }
  const restoredCustomHeader = page.locator(".custom-header-row").last();
  if (
    (await restoredCustomHeader.locator(".custom-header-name").inputValue()) !==
      "X-Request-Source" ||
    (await restoredCustomHeader.locator(".custom-header-value").inputValue()) !==
      "api-studio"
  ) {
    throw new Error("Custom request header was not restored after page reload");
  }
  if (
    (await page.evaluate(() =>
      document.documentElement.style.getPropertyValue("--font-scale")
    )) !== "1.2"
  ) {
    throw new Error("Font scale preference was not restored after page reload");
  }

  const reopenedPage = await context.newPage();
  reopenedPage.on("pageerror", error => errors.push(error.message));
  try {
    await reopenedPage.goto(page.url(), {
      waitUntil: "networkidle",
      timeout: 45000
    });
    await reopenedPage.locator(".workbench-grid").waitFor({ timeout: 20000 });
    const reopenedPathInput = reopenedPage
      .locator(".field-row")
      .filter({ hasText: "id" })
      .locator("input");
    const reopenedPathValue = await reopenedPathInput.inputValue();
    if (reopenedPathValue !== "session-123") {
      const storageDebug = await reopenedPage.evaluate(() =>
        Object.fromEntries(
          Object.keys(localStorage)
            .filter(key => key.startsWith("knife4j.debugWorkspace.v2:"))
            .map(key => [key, localStorage.getItem(key)])
        )
      );
      throw new Error(
        `Path parameter was not restored in a new page: value=${reopenedPathValue}, url=${reopenedPage.url()}, storage=${JSON.stringify(storageDebug)}`
      );
    }
    const reopenedCustomHeader = reopenedPage
      .locator(".custom-header-row")
      .last();
    if (
      (await reopenedCustomHeader.locator(".custom-header-name").inputValue()) !==
        "X-Request-Source" ||
      (await reopenedCustomHeader
        .locator(".custom-header-value")
        .inputValue()) !== "api-studio"
    ) {
      throw new Error("Custom request header was not restored in a new page");
    }
    await reopenedPage.getByRole("button", { name: "加载示例" }).click();
    await reopenedPage.waitForTimeout(100);
    if ((await reopenedPathInput.inputValue()) === "session-123") {
      throw new Error("Loading examples did not clear the saved path parameter");
    }
    if ((await reopenedPage.locator(".custom-header-row").count()) !== 0) {
      throw new Error("Loading examples did not clear saved custom headers");
    }
  } finally {
    await reopenedPage.close();
  }
  if (process.env.E2E_HEADER_SCREENSHOT) {
    await mkdir(path.dirname(process.env.E2E_HEADER_SCREENSHOT), { recursive: true });
    await page.screenshot({ path: process.env.E2E_HEADER_SCREENSHOT, fullPage: false });
  }
  await page.getByRole("button", { name: "全局认证与 Header" }).click();
  await page.getByText("认证与全局 Header", { exact: true }).waitFor();
  await page.locator(".ant-modal-close").click();
  await page.locator(".ant-modal-wrap").waitFor({ state: "hidden" });

  const sseGroupAfterReload = page
    .locator(".tree-group")
    .filter({ hasText: "SseEmitter 流式调试" });
  const sseHeadingAfterReload = sseGroupAfterReload.locator(
    ".tree-group-heading"
  );
  if ((await sseHeadingAfterReload.getAttribute("aria-expanded")) !== "true") {
    await sseHeadingAfterReload.click();
    await page.waitForTimeout(260);
  }
  await sseGroupAfterReload
    .locator(".tree-operation")
    .filter({ hasText: "校验 POST JSON、Authorization 与自定义 Header" })
    .click();
  if ((await page.locator(".custom-header-row").count()) !== 0) {
    throw new Error("Request configuration leaked between operations");
  }
  await page
    .locator(".field-row")
    .filter({ hasText: "Authorization" })
    .locator("input")
    .fill("Bearer e2e-token");
  await page
    .locator(".field-row")
    .filter({ hasText: "X-Debug-Token" })
    .locator("input")
    .fill("e2e-debug");
  await page.getByRole("button", { name: /发送请求/ }).click();
  await page.locator(".response-status.completed").waitFor({ timeout: 8000 });
  await page.waitForFunction(() => {
    const text = document.querySelector(".event-list")?.textContent || "";
    return text.includes('"authorization":"present"') || text.includes('"authorization": "present"');
  });
  const postStreamText = (await page.locator(".event-list").textContent()) || "";
  if (!postStreamText.includes("e2e-debug")) {
    throw new Error("POST SSE debugging did not send the custom header");
  }
  const jsonToggle = page.locator(".event-json-toggle").first();
  await jsonToggle.waitFor();
  const firstEventBody = page.locator(".event-card pre").first();
  if ((await firstEventBody.textContent())?.includes("\n")) {
    throw new Error("JSON event content was not displayed as the raw string by default");
  }
  await jsonToggle.click();
  if (!(await firstEventBody.textContent())?.includes("\n")) {
    throw new Error("JSON event toggle did not format the event content");
  }
  await jsonToggle.click();
  if ((await firstEventBody.textContent())?.includes("\n")) {
    throw new Error("JSON event toggle did not restore the raw string");
  }

  await page.getByText("持续发送，用于主动停止", { exact: true }).click();
  await page.getByRole("button", { name: /发送请求/ }).click();
  await page.locator(".event-card").first().waitFor({ timeout: 4000 });
  await page.locator(".response-actions").getByRole("button", { name: "停止" }).click();
  await page.locator(".response-status.cancelled").waitFor({ timeout: 3000 });
  const countAfterStop = await page.locator(".event-card").count();
  await page.waitForTimeout(1200);
  const countLater = await page.locator(".event-card").count();
  if (countLater !== countAfterStop) {
    throw new Error("SSE stream kept rendering events after cancellation");
  }

  await page.getByRole("button", { name: /接口文档/ }).click();
  await page.getByText("请求参数", { exact: true }).waitFor();
  await page.keyboard.press("Escape");

  if (errors.length) {
    throw new Error(`Browser console errors:\n${errors.join("\n")}`);
  }

  console.log(
    JSON.stringify(
      {
        url: pageUrl,
        firstEventMillis,
        eventCards,
        sideBySide: true,
        postStream: true,
        jsonFormatting: true,
        cancellation: true,
        customHeaders: true,
        parameterPersistence: true,
        localStoragePersistence: true,
        loadExamplesReset: true,
        operationIsolation: true,
        fontScalePersistence: true,
        completed: true
      },
      null,
      2
    )
  );
} finally {
  await browser.close();
}
