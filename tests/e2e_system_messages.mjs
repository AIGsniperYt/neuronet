// tests/e2e_system_messages.mjs
// Focused smoke for app-shell system message channel.
import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = normalize(join(new URL(import.meta.url).pathname, "..", ".."));
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2"
};

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url || "/").split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
    const data = await readFile(file);
    const ext = "." + file.split(".").pop();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(500); res.end();
  }
});

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function openTool(page, name, context = {}) {
  await page.evaluate(async (toolName, ctx) => {
    if (typeof window.__neuronetOpenTool !== "function") throw new Error("openTool unavailable");
    await window.__neuronetOpenTool(toolName, ctx);
  }, name, context);
  await delay(300);
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/`;
  const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  try {
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);

    await openTool(page, "tasks");
    await page.waitForSelector("#tasksTool", { visible: true, timeout: 10000 });

    const apiExists = await page.evaluate(() => typeof window.__neuronetPushSystemMessage === "function");
    check("system message API exposed", apiExists);

    // push message
    await page.evaluate(() => {
      window.__neuronetPushSystemMessage({
        text: "Primary focus is drifting. Return to the main objective.",
        dedupeKey: "focus-drift",
        action: { label: "Open Scheduler", onClick: () => { window.__sysMsgAction = (window.__sysMsgAction || 0) + 1; } }
      });
    });
    await delay(200);

    const firstCount = await page.$$eval(".nn-system-message", (els) => els.length);
    const firstText = await page.$eval(".nn-system-message-text", (el) => el.textContent);
    const role = await page.$eval(".nn-system-message", (el) => el.getAttribute("role"));
    check("message rendered", firstCount === 1 && firstText.includes("Primary focus is drifting"));
    check("message has accessible role", role === "status");

    const overlay = await page.evaluate(() => {
      const root = document.getElementById("nnSystemMessages");
      const card = document.querySelector(".nn-system-message");
      const tool = document.getElementById("toolContainer");
      const rootStyle = getComputedStyle(root);
      const cardRect = card.getBoundingClientRect();
      const toolRect = tool.getBoundingClientRect();
      return {
        position: rootStyle.position,
        zIndex: Number(rootStyle.zIndex),
        rightGap: window.innerWidth - cardRect.right,
        bottomGap: window.innerHeight - cardRect.bottom,
        cardWidth: cardRect.width,
        rootParent: root.parentElement?.id || "",
        toolTop: toolRect.top,
        toolWidth: toolRect.width,
        rootWidth: root.getBoundingClientRect().width
      };
    });
    check("system message is fixed overlay", overlay.position === "fixed" && !overlay.rootParent.includes("mainContent"));
    check("system message anchored bottom-right", overlay.rightGap >= 0 && overlay.rightGap <= 40 && overlay.bottomGap >= 0 && overlay.bottomGap <= 40, JSON.stringify(overlay));
    check("system message is compact", overlay.cardWidth <= 380, String(overlay.cardWidth));
    check("system message sits above tool content", overlay.zIndex >= 1000, String(overlay.zIndex));
    check("system message does not displace the tool", overlay.rootWidth === 0 || overlay.toolTop === 0, JSON.stringify(overlay));

    // dedupe prevents duplicate spam
    await page.evaluate(() => {
      window.__neuronetPushSystemMessage({ text: "Primary focus is drifting. Return to the main objective.", dedupeKey: "focus-drift" });
      window.__neuronetPushSystemMessage({ text: "Primary focus is drifting. Return to the main objective.", dedupeKey: "focus-drift" });
    });
    await delay(100);
    const dedupedCount = await page.$$eval(".nn-system-message", (els) => els.length);
    check("dedupe prevents duplicate spam", dedupedCount === 1);

    // survives tool change
    await openTool(page, "scheduler");
    await page.waitForSelector("#schedulerTool", { visible: true, timeout: 10000 });
    await delay(200);
    const afterSwitchCount = await page.$$eval(".nn-system-message", (els) => els.length);
    const afterSwitchText = await page.$eval(".nn-system-message-text", (el) => el.textContent).catch(() => "");
    check("message survives tool change", afterSwitchCount === 1 && afterSwitchText.includes("Primary focus is drifting"));

    // action callback works and dismisses
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll(".nn-system-message-btn")).find((b) => b.textContent.includes("Open Scheduler"));
      if (!btn) throw new Error("action missing");
      btn.click();
    });
    await delay(250);
    const actionCalls = await page.evaluate(() => window.__sysMsgAction || 0);
    const afterActionCount = await page.$$eval(".nn-system-message", (els) => els.length);
    check("action callback works", actionCalls === 1);
    check("action dismisses message", afterActionCount === 0);

    // dismiss works
    await page.evaluate(() => {
      window.__neuronetPushSystemMessage({ text: "A second insight.", dedupeKey: "second" });
    });
    await delay(100);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll(".nn-system-message-btn")).find((b) => b.textContent.includes("Dismiss"));
      if (!btn) throw new Error("dismiss missing");
      btn.click();
    });
    await delay(250);
    const afterDismissCount = await page.$$eval(".nn-system-message", (els) => els.length);
    check("dismiss works", afterDismissCount === 0);

    const hardErrors = pageErrors.filter((msg) =>
      !msg.includes("favicon") && !msg.includes("ERR_BLOCKED_BY_CLIENT") &&
      /ReferenceError|TypeError|SyntaxError|Uncaught/.test(msg)
    );
    check("no hard page errors", hardErrors.length === 0, hardErrors.join(" | "));

    console.log(`\nSystem messages e2e: ${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  server.close();
  process.exit(1);
});
