// tests/e2e_mdeditor_spaces.mjs
// Focused e2e regression test for mdeditor WYSIWYG trailing-space preservation
// across block and inline boundaries (Journal + Exam Q/A share createEditor).
import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = normalize(join(new URL(import.meta.url).pathname, "..", ".."));
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml"
};

const FIXTURE_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="/src/vendor/md-format/mdeditor.css">
</head>
<body>
  <div id="host" style="width:640px;height:360px"></div>
  <script type="module">
    import { createEditor } from "/src/vendor/md-format/mdeditor.js";
    window.ed = createEditor(document.getElementById("host"), {
      value: "",
      storage: "e2e-mdeditor-spaces",
      softBreaks: true,
      placeholder: "Write..."
    });
  </script>
</body>
</html>`;

const server = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent((req.url || "/").split("?")[0]);
    if (p === "/__mdeditor_spaces__.html") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(FIXTURE_HTML);
      return;
    }
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
    const data = await readFile(file);
    const ext = "." + file.split(".").pop();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(500); res.end();
  }
});

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};

async function placeCaretEnd(page, selector) {
  await page.evaluate((sel) => {
    const md = document.querySelector("#host .md");
    md.focus();
    const target = md.querySelector(sel) || md;
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(range);
  }, selector);
}

async function getMd(page) {
  return page.evaluate(() => window.ed.getMarkdown());
}

async function setMd(page, value) {
  await page.evaluate((v) => window.ed.setMarkdown(v), value);
  await delay(30);
}

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");

let browser;
try {
  browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  await page.goto(`${base}/__mdeditor_spaces__.html`, { waitUntil: "networkidle0" });

  // 1. Single paragraph, end of document
  await setMd(page, "");
  await placeCaretEnd(page, ".md");
  await page.keyboard.type("hello");
  await delay(200);
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  let md = await getMd(page);
  check("single para end-of-doc preserves space", md === "hello world", `got ${JSON.stringify(md)}`);

  // 2. Two paragraphs, end of first paragraph
  await setMd(page, "hello\n\nsecond");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("non-final paragraph preserves trailing space across sync", md === "hello world\n\nsecond", `got ${JSON.stringify(md)}`);

  // 3. Multi-word typing around debounce boundary in non-final paragraph
  await setMd(page, "hello\n\nsecond");
  await placeCaretEnd(page, "p");
  for (const ch of " one two three") {
    await page.keyboard.type(ch);
    await delay(150);
  }
  await delay(200);
  md = await getMd(page);
  check("multi-word 150ms typing in non-final paragraph", md === "hello one two three\n\nsecond", `got ${JSON.stringify(md)}`);

  // 4. Fast " a " burst then "b" (forces refresh with trailing space)
  await setMd(page, "hello\n\nsecond");
  await placeCaretEnd(page, "p");
  await page.keyboard.type(" a ");
  await delay(200);
  await page.keyboard.type("b");
  await delay(200);
  md = await getMd(page);
  check("fast burst ending with space preserves space after refresh", md === "hello a b\n\nsecond", `got ${JSON.stringify(md)}`);

  // 5. Single paragraph with trailing blank lines in source
  await setMd(page, "hello\n\n");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("trailing blank lines source preserves space", md === "hello world", `got ${JSON.stringify(md)}`);

  // 6. Inline formatting at end of paragraph
  await setMd(page, "**hello**");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("bold inline end preserves space", md === "**hello world**", `got ${JSON.stringify(md)}`);

  // 7. Non-final list item
  await setMd(page, "- hello\n- second");
  await placeCaretEnd(page, "li");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("non-final list item preserves space", md === "- hello world\n- second", `got ${JSON.stringify(md)}`);

  // 8. Heading followed by body
  await setMd(page, "# hello\n\nbody");
  await placeCaretEnd(page, "h1");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("heading preserves trailing space", md === "# hello world\n\nbody", `got ${JSON.stringify(md)}`);

  // 9. Blockquote followed by body
  await setMd(page, "> hello\n\nbody");
  await placeCaretEnd(page, "blockquote p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("world");
  await delay(200);
  md = await getMd(page);
  check("blockquote preserves trailing space", md === "> hello world\n\nbody", `got ${JSON.stringify(md)}`);

  // 10. Inline formatting variants (code, italic, strikethrough, link)
  await setMd(page, "`code`\n\nsecond");
  await placeCaretEnd(page, "code");
  await page.keyboard.press("Space");
  await delay(200);
  md = await getMd(page);
  check("inline code emits plain ASCII space after Space (no NBSP)", md === "`code `\n\nsecond" && !md.includes("\u00a0"), `got ${JSON.stringify(md)}`);
  await page.keyboard.type("word");
  await delay(200);
  md = await getMd(page);
  check("inline code preserves trailing space", md === "`code word`\n\nsecond", `got ${JSON.stringify(md)}`);

  await setMd(page, "*italic*\n\nsecond");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("word");
  await delay(200);
  md = await getMd(page);
  check("italic inline end preserves space", md === "*italic word*\n\nsecond", `got ${JSON.stringify(md)}`);

  await setMd(page, "[link](https://example.com)\n\nsecond");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  await page.keyboard.type("word");
  await delay(200);
  md = await getMd(page);
  check("link inline end preserves space", md === "[link](https://example.com) word\n\nsecond", `got ${JSON.stringify(md)}`);

  // 11. Source markdown never contains raw NBSP
  await setMd(page, "hello\n\nsecond");
  await placeCaretEnd(page, "p");
  await page.keyboard.press("Space");
  await delay(200);
  md = await getMd(page);
  check("getMarkdown emits plain ASCII space (no NBSP)", md === "hello \n\nsecond" && !md.includes("\u00a0"), `got ${JSON.stringify(md)}`);

  check("no page errors", pageErrors.length === 0, pageErrors.join(" | "));
} finally {
  if (browser) await browser.close();
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
