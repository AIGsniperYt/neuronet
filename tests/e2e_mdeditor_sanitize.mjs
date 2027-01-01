// tests/e2e_mdeditor_sanitize.mjs
// Verifies mdeditor preview sanitizes raw HTML, SVG/script elements, inline
// event handlers, and obfuscated dangerous URL schemes before DOM injection.
import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = normalize(join(new URL(import.meta.url).pathname, "..", ".."));
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json"
};

const FIXTURE_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><link rel="stylesheet" href="/src/vendor/md-format/mdeditor.css"></head>
<body>
  <div id="host" style="width:640px;height:360px"></div>
  <script type="module">
    import { createEditor } from "/src/vendor/md-format/mdeditor.js";
    window.__xss = 0;
    window.ed = createEditor(document.getElementById("host"), {
      value: "",
      storage: "e2e-mdeditor-sanitize",
      softBreaks: true
    });
  </script>
</body>
</html>`;

const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url || "/").split("?")[0]);
  if (p === "/__sanitize__.html") {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(FIXTURE_HTML);
    return;
  }
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME["." + file.split(".").pop()] || "application/octet-stream" });
  res.end(await readFile(file));
});

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");

let browser;
try {
  browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.goto(`${base}/__sanitize__.html`, { waitUntil: "networkidle0" });

  const payload = [
    '<img src="x" onerror="window.__xss=1">',
    '<svg onload="window.__xss=2"></svg>',
    '<script>window.__xss=3</script>',
    '<a href="java\tscript:window.__xss=4">obfuscated</a>',
    '<a href="vbscript:window.__xss=5">vbs</a>',
    '<a href="https://example.com">safe</a>'
  ].join("\n\n");

  await page.evaluate((v) => window.ed.setMarkdown(v), payload);
  await delay(150);

  const result = await page.evaluate(() => {
    const md = document.querySelector("#host .md");
    return {
      xss: window.__xss,
      hasScript: !!md.querySelector("script"),
      hasSvg: !!md.querySelector("svg"),
      hasOnerror: !!md.querySelector("[onerror]"),
      hasOnload: !!md.querySelector("[onload]"),
      hrefs: Array.from(md.querySelectorAll("a")).map((a) => a.getAttribute("href"))
    };
  });

  check("no script executed", result.xss === 0, `xss=${result.xss}`);
  check("script element stripped", !result.hasScript);
  check("svg element stripped", !result.hasSvg);
  check("onerror attribute stripped", !result.hasOnerror);
  check("onload attribute stripped", !result.hasOnload);
  check("obfuscated javascript: and vbscript: hrefs stripped", result.hrefs.filter(Boolean).length === 1 && result.hrefs.includes("https://example.com"), JSON.stringify(result.hrefs));
} finally {
  if (browser) await browser.close();
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
