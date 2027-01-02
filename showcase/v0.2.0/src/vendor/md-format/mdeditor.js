/* ============================================================================
 * mdeditor.js — md-format as an EMBEDDABLE editor.
 * ----------------------------------------------------------------------------
 * The demo page used to own all of its runtime in index.html; this file is
 * that same machinery pulled out behind one factory so anything can host an
 * editor: the demo page, a SPA, an app-specific toolbar UI, you name it.
 *
 * Usage:
 *
 *     import { createEditor } from "./mdeditor.js";
 *     const ed = createEditor(document.getElementById("app"), {
 *         value:  "# hi\n\nedit me",
 *         theme:  "auto",             // "auto" | "green" | "light" | "nightowl" | palette object
 *         palette: { accent: "#f80" }, // optional colour overrides (friendly keys or --md-*)
 *         toolbar: "simple",          // "simple" | "full" | array of ids | false
 *         onChange: md => saveToServer(md),
 *     });
 *     ed.command("bold");   // drive it from YOUR OWN toolbar
 *
 * What gets built (all under the container you hand over):
 *
 *     .mdedit
 *       .mdedit-bar        ← compact formatting toolbar + optional More/Options trays
 *         button.tbtn      ← icon buttons for the common tools
 *       .mdedit-cols       ← the writing surface (visual, split or markdown)
 *         .mdedit-pane     ← editor:  textarea.mdedit-editor
 *         .mdedit-divider  ← draggable splitter (changes a RATIO, not px)
 *         .mdedit-pane     ← preview: div.mdedit-scroll → div.md
 *
 * Visual editing is the default. The rendered document is contenteditable, so
 * people who do not know Markdown can just write and use the formatting
 * buttons; Markdown source and the side-by-side split remain available from
 * the optional editor-options tray.
 *
 * Theme: "auto" reads the host's existing CSS custom properties (the app's
 * surface/text/accent variables, or the md-format demo's --bg/--panel/--text
 * set), follows light/dark switches, and updates live. Hosts can also pass a
 * named theme or a palette object, or call ed.setPalette({...}).
 *
 * The returned object is the whole public API (see the bottom of this file
 * for the instance methods): getMarkdown / setMarkdown / focus / command /
 * setView / setOutput / setTheme / setPalette / getPalette / setSyncScroll /
 * onChange / onRender / destroy. It also exposes the raw DOM refs (editor,
 * preview, panes, divider, toolbarBar) so a host can style or poke at the
 * surface without fighting the API — the demo's self-test leans on exactly that.
 *
 * Style & palette live in mdeditor.css; themes are just --md-* variables.
 * ========================================================================== */

import { parse } from "./mdparser.js";
import { format, render } from "./renderers.js";
import { domToMarkdown } from "./domtomd.js";
import { sanitizeHtml } from "./sanitize.js";

/* re-export the engine — a host that buys the editor gets the whole pipeline
 * for free (render tables to html, feed the AST to a linter, …). */
export { parse, render, format, domToMarkdown, sanitizeHtml };

/* One-line safe rendering: parse + render + strip executable markup. Use this
 * whenever the output goes into innerHTML (stored notes, user-authored
 * documents). */
export function formatSafe(text, type = "html", opts = {}) {
    const out = format(text, type, opts);
    return type === "html" ? sanitizeHtml(out, opts) : out;
}

/* ============================================================================
 * renderMathWithKatex(container) — the OPTIONAL maths prettifier hook.
 * ----------------------------------------------------------------------------
 * md-format parses and renders maths on its own ($x$, $$x$$): it draws
 * <span class="md-math" data-tex="…"> / <div class="md-math md-math-display">
 * with the raw tex as the visible fallback, so the maths is ALWAYS readable.
 *
 * Call this if your page has a KaTeX build loaded (window.katex): every
 * .md-math element inside `container` gets swapped to real typeset maths,
 * and the raw tex stays in data-tex for lossless round-tripping. Without
 * window.katex it is a no-op — no bundling, no dependency, nothing breaks.
 * The editor's own refresh() calls it automatically; hosts that render with
 * `render(parse(md), "html")` themselves can call it after injecting.
 * ========================================================================== */
export function renderMathWithKatex(container) {
    if (typeof window === "undefined" || !window.katex) return;
    for (const el of container.querySelectorAll(".md-math")) {
        const tex = el.getAttribute("data-tex") || el.textContent;
        try {
            window.katex.render(tex, el, {
                displayMode: el.classList.contains("md-math-display"),
                throwOnError: false,   // a bad formula keeps its raw tex
            });
        } catch (err) { /* leave the raw tex as-is */ }
    }
}

/* ============================================================================
 * THE TOOL REGISTRY — one plain list of what the toolbar can do.
 * Each tool is { id, label, title, group }: the id is (a) the data-tool
 * attribute the click handler reads and (b) what you pass to ed.command().
 * `label` is the fallback innerHTML; `icon` is the compact SVG (or glyph)
 * used by default, and `menuLabel` is the readable text used in the More tray.
 * Tools get cluster separators between groups so the bar reads marks | blocks.
 * ========================================================================== */
const svg = (body) => `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${body}</svg>`;
export const MDEDITOR_TOOLS = [
    { id: "bold", label: "<b>B</b>", title: "Bold", group: "inline" },
    { id: "italic", label: "<i>I</i>", title: "Italic", group: "inline" },
    { id: "strike", label: "<s>S</s>", title: "Strikethrough", group: "inline" },
    { id: "code", label: "Inline code", title: "Inline code", menuLabel: "Inline code", group: "inline",
      icon: svg('<path d="M6 4.5 2.5 8 6 11.5M10 4.5 13.5 8 10 11.5"/>') },
    { id: "h1", label: "H1", title: "Large heading", menuLabel: "Large heading", group: "heading" },
    { id: "h2", label: "H", title: "Heading", menuLabel: "Heading", group: "heading" },
    { id: "h3", label: "H3", title: "Small heading", menuLabel: "Small heading", group: "heading" },
    { id: "quote", label: "Quotation", title: "Quote", menuLabel: "Quote", group: "block",
      icon: svg('<path d="M3 9.5h2.7V7c0-1.6-.8-2.5-2.4-2.9M9.3 9.5h2.7V7c0-1.6-.8-2.5-2.4-2.9"/>') },
    { id: "ul", label: "&#8226; List", title: "Bullet list", menuLabel: "Bullet list", group: "block",
      icon: svg('<path d="M6 4h7M6 8h7M6 12h7M3 4h.01M3 8h.01M3 12h.01"/>') },
    { id: "ol", label: "1. List", title: "Numbered list", menuLabel: "Numbered list", group: "block",
      icon: svg('<path d="M6 4h7M6 8h7M6 12h7"/><text x="1.2" y="5.5" font-size="4" style="fill:currentColor;stroke:none">1</text><text x="1.2" y="9.5" font-size="4" style="fill:currentColor;stroke:none">2</text><text x="1.2" y="13.5" font-size="4" style="fill:currentColor;stroke:none">3</text>') },
    { id: "task", label: "[ ] Task", title: "Task checkbox", menuLabel: "Task list", group: "block",
      icon: svg('<rect x="2.2" y="6.2" width="4.2" height="4.2" rx="1"/><path d="m3.2 8.3.8.8L5.5 7.4M8.8 8.3h4.5M2.2 3.2h11.6"/>') },
    { id: "link", label: "Link", title: "Link", menuLabel: "Link", group: "insert",
      icon: svg('<path d="M6.8 9.2 9.2 6.8M5.3 10.7 4 12a2 2 0 0 1-2.8-2.8l1.3-1.3a2 2 0 0 1 2.8 0M10.7 5.3 12 4a2 2 0 0 1 2.8 2.8l-1.3 1.3a2 2 0 0 1-2.8 0"/>') },
    { id: "img", label: "Image", title: "Image", menuLabel: "Image", group: "insert",
      icon: svg('<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.4" cy="6.1" r="1"/><path d="m3 11 3-2.8 2.2 1.9 2.1-1.8L13 11"/>') },
    { id: "codeblock", label: "Code block", title: "Code block", menuLabel: "Code block", group: "insert",
      icon: svg('<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="m6 6.5-1.6 1.5L6 9.5M10 6.5l1.6 1.5L10 9.5"/>') },
    { id: "hr", label: "&#8212;", title: "Divider", menuLabel: "Divider", group: "insert",
      icon: svg('<path d="M2.5 8h11"/>') },
];
/* Sensible default for people who just want to write: marks, heading, lists
 * and links. Everything else lives in the toolbar's More tray. */
const SIMPLE_TOOL_IDS = ["bold", "italic", "h2", "ul", "ol", "link"];

/* ============================================================================
 * THEMES — palettes as CSS-variable maps. A string name picks one of these;
 * a plain object is merged over the host/auto palette (or the green default),
 * so customising is as simple as { accent: "hotpink" } or
 * { "--md-bg": "#101010" }. Friendly colour keys are normalised to --md-*.
 * Simply add keys to MDEDITOR_THEMES to register a reusable theme of your own.
 * ========================================================================== */
export const MDEDITOR_THEMES = {
    green: {
        "--md-bg": "#0b0f0c", "--md-panel": "#101612", "--md-panel2": "#151d17",
        "--md-border": "#1d2a20", "--md-text": "#e8f5ee", "--md-muted": "#7f9b8d",
        "--md-accent": "#4cff9a", "--md-accent-dim": "#2fa265",
        "--md-code-bg": "#0a0f0b", "--md-link": "#5fb8ff", "--md-strike": "#9aa",
    },
    light: {
        "--md-bg": "#f7f8f5", "--md-panel": "#ffffff", "--md-panel2": "#f0f2ec",
        "--md-border": "#d8ded2", "--md-text": "#1e2a1e", "--md-muted": "#5f7568",
        "--md-accent": "#0c8a4d", "--md-accent-dim": "#148a55",
        "--md-code-bg": "#f0f2ec", "--md-link": "#0b5bb5", "--md-strike": "#6b7a6b",
    },
    nightowl: {
        "--md-bg": "#011627", "--md-panel": "#01111f", "--md-panel2": "#0a2438",
        "--md-border": "#1d3b5f", "--md-text": "#d6deeb", "--md-muted": "#637777",
        "--md-accent": "#82aaff", "--md-accent-dim": "#5b8bc4",
        "--md-code-bg": "#01111f", "--md-link": "#82aaff", "--md-strike": "#8ea3b3",
    },
};

const PALETTE_CSS_VAR = /^--md-[a-z0-9-]+$/i;
const PALETTE_ALIASES = {
    bg: "--md-bg", background: "--md-bg",
    panel: "--md-panel", surface: "--md-panel", chrome: "--md-panel",
    panel2: "--md-panel2", elevated: "--md-panel2",
    border: "--md-border",
    text: "--md-text", foreground: "--md-text",
    muted: "--md-muted", placeholder: "--md-muted",
    accent: "--md-accent", primary: "--md-accent",
    accentDim: "--md-accent-dim", "accent-dim": "--md-accent-dim", accent_dim: "--md-accent-dim", accentMuted: "--md-accent-dim",
    codeBg: "--md-code-bg", "code-bg": "--md-code-bg", code_bg: "--md-code-bg",
    link: "--md-link",
    strike: "--md-strike",
};

/* Normalise a caller's palette object to --md-* CSS variables. Accepts both
 * friendly colour keys ({ accent, bg, text, ... }) and raw --md-* names.
 * Non-colour metadata such as { scheme: "light" } is read separately. */
export function normalizePalette(input) {
    const palette = {};
    if (!input || typeof input !== "object") return palette;
    for (const [rawKey, value] of Object.entries(input)) {
        if (value == null || value === "" || rawKey === "scheme" || rawKey === "colorScheme") continue;
        let key = rawKey;
        if (!key.startsWith("--")) key = PALETTE_ALIASES[rawKey] || PALETTE_ALIASES[rawKey.toLowerCase()] || "";
        if (!key || !PALETTE_CSS_VAR.test(key)) continue;
        palette[key] = String(value);
    }
    return palette;
}

/* CSS expressions that make the editor inherit a host page's live palette.
 * Two conventions are recognised: NeuroNet's semantic variables
 * (--bg-1/--text-main/--accent/...) and the generic md-format demo set
 * (--bg/--panel/--text/--accent/...). */
const APP_HOST_PALETTE = {
    "--md-bg": "var(--panel-strong, var(--bg-2, var(--bg-1, #101612)))",
    "--md-panel": "var(--bg-2, var(--panel-bg, var(--bg-1, #0b0f0c)))",
    "--md-panel2": "var(--bg-glow, var(--bg-2, var(--panel-bg, #151d17)))",
    "--md-border": "color-mix(in srgb, var(--text-main, #e8f5ee) 14%, transparent)",
    "--md-text": "var(--text-main, #e8f5ee)",
    "--md-muted": "var(--text-muted, color-mix(in srgb, var(--text-main, #7f9b8d) 68%, transparent))",
    "--md-accent": "var(--accent, #4cff9a)",
    "--md-accent-dim": "var(--accent-deep, var(--accent, #2fa265))",
    "--md-code-bg": "var(--field-surface, var(--field-surface-soft, rgba(128, 140, 150, 0.12)))",
    "--md-link": "var(--info, var(--accent, #5fb8ff))",
    "--md-strike": "var(--text-muted, var(--text-main, #9aa))",
};
const GENERIC_HOST_PALETTE = {
    "--md-bg": "var(--bg, #0b0f0c)",
    "--md-panel": "var(--panel, #101612)",
    "--md-panel2": "var(--panel2, #151d17)",
    "--md-border": "var(--border, #1d2a20)",
    "--md-text": "var(--text, #e8f5ee)",
    "--md-muted": "var(--muted, #7f9b8d)",
    "--md-accent": "var(--accent, #4cff9a)",
    "--md-accent-dim": "var(--accent-dim, var(--accent, #2fa265))",
    "--md-code-bg": "var(--code-bg, var(--panel2, #0a0f0b))",
    "--md-link": "var(--link, var(--accent, #5fb8ff))",
    "--md-strike": "var(--strike, var(--muted, #9aa))",
};

/* Pure helper: decide which host palette expressions apply, given a reader for
 * host CSS custom properties. Exported so tests (and hosts) can inspect it. */
export function resolveHostPalette(readVar) {
    if (typeof readVar !== "function") return null;
    const has = (name) => String(readVar(name) ?? "").trim().length > 0;
    if (has("--text-main") || has("--bg-1") || has("--panel-strong") || has("--surface-rgb")) {
        return { ...APP_HOST_PALETTE };
    }
    if (has("--bg") || has("--panel") || has("--text")) return { ...GENERIC_HOST_PALETTE };
    return null;
}

const VIEWS = ["split", "md", "preview"];
const OUTPUTS = ["html", "htmlsrc", "text", "ansi", "markdown", "ast"];

/* tiny helper: make a div with the given class */
const div = cls => { const d = document.createElement("div"); d.className = cls; return d; };
let helpTipCounter = 0;

/* ============================================================================
 * createEditor(container, opts) — THE one factory.
 * Accepts and normalises options, then assembles the DOM, wires every event
 * and boots the first render. Everything is private closure state except the
 * refs/API deliberately published on the returned object (below).
 * ========================================================================== */
export function createEditor(container, opts = {}) {
    if (!container) throw new Error("createEditor: a container element is required");
    if (!(container instanceof Element)) throw new Error("createEditor: container must be a DOM element");

    /* ---- normalise options ---------------------------------------- */
    const LAYOUT_VERSION = "2";
    const tabSize = Math.max(1, opts.tabSize ?? 2);
    const readonly = !!opts.readonly;
    const placeholder = opts.placeholder || "Start writing…";
    let currentView = opts.view || "preview";
    if (!VIEWS.includes(currentView)) currentView = "preview";
    let currentOutput = opts.output || "html";
    if (!OUTPUTS.includes(currentOutput)) currentOutput = "html";
    /* Non-programmer-friendly default: Enter behaves like a word processor
     * (visible line breaks). Hosts that want strict markdown can pass false. */
    let softBreaks = opts.softBreaks === undefined ? true : !!opts.softBreaks;

    /* persistence: pass `storage: false` to opt out, or a custom prefix.
     * The view mode, split ratio and theme are remembered under it. The layout
     * version migrates old split/source defaults to the new visual layout. */
    const storeKey = opts.storage === false ? null : (opts.storage || "mdedit");
    const store = {
        get(k, dflt) {
            if (!storeKey) return dflt;
            try { return localStorage.getItem(storeKey + ":" + k) ?? dflt; } catch { return dflt; }
        },
        set(k, v) {
            if (!storeKey) return;
            try { localStorage.setItem(storeKey + ":" + k, String(v)); } catch { /* private mode */ }
        },
    };
    const storedLayoutVersion = store.get("layout", "");
    const legacyLayout = storedLayoutVersion !== LAYOUT_VERSION;
    const storedView = legacyLayout ? currentView : store.get("view", currentView);
    if (VIEWS.includes(storedView)) currentView = storedView;
    const splitRatio = parseFloat(store.get("split", "0.5")) || 0.5;

    /* ---- where edits are remembered between folds ------------------ */
    const onChangeCbs = [];
    const onRenderCbs = [];
    let lastEmitted = null;

    /* ---- build the DOM under the container ------------------------- */
    container.classList.add("mdedit");
    const cols = div("mdedit-cols");
    const editorPane = div("mdedit-pane");
    const editor = document.createElement("textarea");
    editor.className = "mdedit-editor";
    editor.placeholder = placeholder;
    editor.spellcheck = false;
    editor.readOnly = readonly;
    editor.value = opts.value ?? "";
    editorPane.appendChild(editor);

    const dividerEl = div("mdedit-divider");
    const previewPane = div("mdedit-pane");
    const preview = div("mdedit-scroll");
    previewPane.appendChild(preview);
    cols.append(editorPane, dividerEl, previewPane);
    container.appendChild(cols);

    /* ---- toolbar + optional More / Options trays -------------------- */
    let toolbarBar = null;
    let viewControls = null;
    let historyControls = null;
    let moreToggle = null;
    let moreTray = null;
    let optionsToggle = null;
    let helpToggle = null;
    let helpPanel = null;
    let helpPinned = false;

    function makeToolButton(tool, { showLabel = false } = {}) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tbtn";
        btn.dataset.tool = tool.id;
        btn.title = tool.title;
        btn.setAttribute("aria-label", tool.title);
        const glyph = tool.icon || tool.label;
        btn.innerHTML = showLabel
            ? `${glyph}<span class="tbtn-label">${tool.menuLabel || tool.title}</span>`
            : glyph;
        return btn;
    }

    function makeToggleButton(attr, label, title) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mdedit-toggle";
        btn.setAttribute(attr, "");
        btn.setAttribute("aria-label", title);
        btn.setAttribute("aria-expanded", "false");
        btn.title = title;
        btn.innerHTML = `${label}<span class="mdedit-caret" aria-hidden="true">▾</span>`;
        return btn;
    }

    const wantsSimple = opts.toolbar === undefined || opts.toolbar === "simple";
    let wantedTools;
    if (wantsSimple) wantedTools = [...SIMPLE_TOOL_IDS];
    else if (opts.toolbar === false || opts.toolbar === null) wantedTools = [];
    else if (opts.toolbar === "full" || opts.toolbar === true) wantedTools = MDEDITOR_TOOLS.map(t => t.id);
    else if (Array.isArray(opts.toolbar)) wantedTools = opts.toolbar;
    else wantedTools = [...SIMPLE_TOOL_IDS];
    const renderedToolIds = wantedTools.filter(id => MDEDITOR_TOOLS.some(t => t.id === id));
    const extraTools = wantsSimple && !readonly
        ? MDEDITOR_TOOLS.map(t => t.id).filter(id => !wantedTools.includes(id))
        : [];
    const showTools = !readonly && renderedToolIds.length > 0;
    const showMore = !readonly && extraTools.length > 0;
    const showTaskbar = opts.taskbar !== false;

    if (showTools || showMore || showTaskbar) {
        toolbarBar = div("mdedit-bar");
        if (showTools) {
            let lastGroup = null;
            for (const id of renderedToolIds) {
                const tool = MDEDITOR_TOOLS.find(t => t.id === id);
                if (!tool) continue;
                if (tool.group !== lastGroup) {
                    if (lastGroup) toolbarBar.appendChild(div("sep"));
                    lastGroup = tool.group;
                }
                toolbarBar.appendChild(makeToolButton(tool, { showLabel: false }));
            }
        }
        if (showMore) {
            moreToggle = makeToggleButton("data-more-toggle", "More", "More formatting options");
            toolbarBar.appendChild(moreToggle);
            moreTray = div("mdedit-tray mdedit-more-tray");
            moreTray.hidden = true;
            moreTray.setAttribute("aria-label", "More formatting tools");
            for (const id of extraTools) {
                const tool = MDEDITOR_TOOLS.find(t => t.id === id);
                if (tool) moreTray.appendChild(makeToolButton(tool, { showLabel: true }));
            }
        }
        if (showTaskbar) {
            toolbarBar.appendChild(div("mdedit-spacer"));
            optionsToggle = makeToggleButton("data-options-toggle", "Options", "Editor options");
            toolbarBar.appendChild(optionsToggle);
            viewControls = div("mdedit-actions mdedit-tray mdedit-options-tray");
            viewControls.hidden = true;
            historyControls = div("mdedit-action-group");
            historyControls.setAttribute("aria-label", "History");
            for (const [value, label, title] of [
                ["undo", "Undo", "Undo the last edit (Ctrl/Cmd+Z)"],
                ["redo", "Redo", "Redo the last undone edit (Ctrl/Cmd+Y or Shift+Z)"]
            ]) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "mdedit-action mdedit-history-action";
                btn.dataset.history = value;
                btn.disabled = true;
                btn.title = title;
                btn.textContent = label;
                historyControls.appendChild(btn);
            }
            const optionLabel = (text, help) => {
                const span = document.createElement("span");
                span.className = "mdedit-tray-label";
                if (!help) {
                    span.textContent = text;
                    return span;
                }
                span.classList.add("mdedit-label-with-help");
                span.appendChild(document.createTextNode(text));
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "mdedit-help";
                btn.dataset.helpToggle = "";
                btn.textContent = "?";
                btn.setAttribute("aria-label", "Explain line break options");
                btn.setAttribute("aria-expanded", "false");
                span.appendChild(btn);
                helpToggle = btn;
                return span;
            };
            const viewGroup = div("mdedit-action-group");
            viewGroup.classList.add("mdedit-view-group");
            viewGroup.setAttribute("aria-label", "Editor view");
            for (const [value, label, title] of [
                ["preview", "Visual", "Write and format directly"],
                ["split", "Side by side", "Edit beside the formatted preview"],
                ["md", "Markdown", "Edit the Markdown source"]
            ]) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "mdedit-action mdedit-view-action";
                btn.dataset.view = value;
                btn.setAttribute("aria-pressed", "false");
                btn.setAttribute("aria-label", label);
                btn.title = title;
                btn.textContent = label;
                viewGroup.appendChild(btn);
            }
            const breakGroup = div("mdedit-action-group");
            breakGroup.setAttribute("aria-label", "Line break style");
            for (const [value, label, title] of [
                ["1", "Word breaks", "Treat each Enter as a visible line break"],
                ["0", "Strict lines", "Use strict Markdown line-break rules"]
            ]) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "mdedit-action mdedit-break-action";
                btn.dataset.softBreak = value;
                btn.setAttribute("aria-pressed", "false");
                btn.title = title;
                btn.textContent = label;
                breakGroup.appendChild(btn);
            }
            const LINE_BREAK_HELP = "Line breaks controls what pressing Enter does. Word breaks: each Enter starts a new visible line, like a word processor. Strict lines: a single Enter stays in the same paragraph; leave a blank line to start a new paragraph.";
            viewControls.append(
                historyControls,
                optionLabel("View"),
                viewGroup,
                optionLabel("Line breaks", LINE_BREAK_HELP),
                breakGroup
            );
            helpPanel = div("mdedit-help-panel");
            helpPanel.id = `mdedit-help-tip-${++helpTipCounter}`;
            helpPanel.hidden = true;
            helpPanel.setAttribute("role", "tooltip");
            helpPanel.innerHTML = "<strong>Line breaks</strong> controls what Enter does.<br><strong>Word breaks</strong> — each Enter starts a new visible line, like a word processor.<br><strong>Strict lines</strong> — a single Enter stays in the same paragraph; leave a blank line to start a new paragraph.";
            if (helpToggle) helpToggle.setAttribute("aria-describedby", helpPanel.id);
            viewControls.append(helpPanel);
        }
        if (moreTray) toolbarBar.appendChild(moreTray);
        if (viewControls) toolbarBar.appendChild(viewControls);
        if (toolbarBar.children.length) container.insertBefore(toolbarBar, cols);
        else toolbarBar = null;
    }

    /* the instance: public refs + API. Habit: `ed` closes over everything,
     * so handlers and the returned object always point at the same editor
     * even after setMarkdown/refresh churn. */
    const ed = {
        container, cols, editor, editorPane, preview, previewPane,
        divider: dividerEl, toolbarBar, viewControls,
        syncEnabled: opts.syncScroll !== false,
        tabSize, readonly,
        focus() { (currentView === "preview" ? (preview.querySelector(".md") || preview) : editor).focus(); },
    };

    /* abort controller: destroy() pulls the plug on every listener at once */
    const ac = new AbortController();
    const sig = { signal: ac.signal };

    /* ====================================================================
     * RENDERING — the one refresh() every source/format/view change routes
     * through. Parses once, asks the registry for the current output type,
     * and paints the preview. WYSIWYG (editing the rendered HTML) is only
     * true in the pretty html output while not in md-only view.
     * ================================================================== */
    let wysiwyg = false;

    /* a document-induced API object for onRender() — rebuild the stats each
     * pass rather than keeping a stale counter around. */
    const currentStats = { chars: 0, blocks: 0, ms: 0, source: "", type: "html", error: null };
    const historyPast = [];
    const historyFuture = [];
    let historyCurrent = editor.value;
    function noteEditorChange(next) {
        if (next === historyCurrent) return;
        historyPast.push(historyCurrent);
        historyFuture.length = 0;
        historyCurrent = next;
        syncTaskbar();
    }
    function restoreHistory(next) {
        historyCurrent = next;
        editor.value = next;
        refresh();
        if (currentView === "preview") {
            (preview.querySelector(".md") || preview).focus({ preventScroll: true });
        } else {
            editor.focus({ preventScroll: true });
            editor.setSelectionRange(next.length, next.length);
        }
        syncTaskbar();
    }
    function undo() {
        if (!historyPast.length) return;
        historyFuture.push(historyCurrent);
        restoreHistory(historyPast.pop());
    }
    function redo() {
        if (!historyFuture.length) return;
        historyPast.push(historyCurrent);
        restoreHistory(historyFuture.pop());
    }
    function emitRender() {
        for (const cb of onRenderCbs) {
            try { cb(currentStats); } catch { /* a host callback must never
                                               * take the editor down */ }
        }
    }
    function emitChange() {
        if (editor.value === lastEmitted) return;
        lastEmitted = editor.value;
        for (const cb of onChangeCbs) {
            try { cb(editor.value); } catch { /* same rule as above */ }
        }
    }

    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rootForMd = () => preview.querySelector(".md") || preview;

    /* In contenteditable with white-space: normal, a trailing ASCII space at
     * the end of a block collapses and gets swallowed by the next keystroke.
     * Promote it to NBSP (\u00a0) after rendering; domToMarkdown() maps \u00a0
     * back to a normal space so editor.value stays clean markdown. */
    function preserveTrailingSpacesForWysiwyg(root) {
        const blocks = root.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, td, th, div");
        for (const block of blocks) {
            if (block.closest("pre, .md-math")) continue;
            let lastText = null;
            const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
                acceptNode(node) {
                    const p = node.parentElement;
                    if (!p || p.closest("pre, .md-math")) return NodeFilter.FILTER_REJECT;
                    for (let cur = p; cur && cur !== block; cur = cur.parentElement) {
                        const tag = cur.tagName;
                        if (tag === "UL" || tag === "OL" || tag === "TABLE" ||
                            tag === "P" || tag === "DIV" || tag === "BLOCKQUOTE" ||
                            /^H[1-6]$/.test(tag)) {
                            return NodeFilter.FILTER_REJECT;
                        }
                    }
                    return NodeFilter.FILTER_ACCEPT;
                }
            });
            let n;
            while ((n = walker.nextNode())) {
                if (n.data) lastText = n;
            }
            if (lastText?.data.endsWith(" ")) {
                lastText.data = lastText.data.slice(0, -1) + "\u00a0";
            }
        }
    }

    function refresh() {
        try {
            const src = editor.value;
            const t0 = performance.now();

            // parse once, render however the current output type says
            const ast = parse(src);
            switch (currentOutput) {
                case "html": {
                    const html = sanitizeHtml(render(ast, "html", { softBreaks }));
                    preview.innerHTML = `<div class="md">${html}</div>`;
                    preview.removeAttribute("data-raw");
                    preview.classList.remove("raw");
                    // THE WYSIWYG switch: in html mode the preview is an
                    // editing surface (unless we're in md-only view). We mark
                    // the .md CONTENT element editable — not the scrolling
                    // container. Otherwise, with an empty/blank source the
                    // caret lands on the container itself and typed text
                    // becomes a stray text node outside .md, so rootForMd()
                    // (which reads .md) sees nothing and every keystroke is
                    // lost on save.
                    wysiwyg = currentView !== "md";
                    const mdEl = preview.querySelector(".md");
                    if (mdEl) mdEl.dataset.placeholder = placeholder;
                    (mdEl || preview).contentEditable = wysiwyg && !readonly ? "true" : "false";
                    if (wysiwyg && !readonly && mdEl) {
                        preserveTrailingSpacesForWysiwyg(mdEl);
                    }
                    // typing depends on the checkbox being clickable — the
                    // renderer emits it `disabled`, undo that.
                    for (const cb of preview.querySelectorAll('input[type="checkbox"]')) {
                        cb.disabled = false;
                    }
                    // prettify maths with KaTeX, if the host loaded it
                    renderMathWithKatex(preview);
                    break;
                }
                case "htmlsrc":
                case "text":
                case "ansi":
                case "markdown": {
                    wysiwyg = false;
                    preview.contentEditable = "false";
                    let out = render(ast, currentOutput);
                    if (currentOutput === "ansi") {
                        // make the invisible ESC control-char visible, and
                        // highlight it so the codes are legible.
                        out = out.replace(/\u001b/g, "\u241B");
                        out = out.replace(/␛\[/g, "&#92;x1b[");
                    }
                    preview.innerHTML = `<pre class="source ansi">${esc(out)}</pre>`;
                    preview.setAttribute("data-raw", "1");
                    preview.classList.add("raw");
                    break;
                }
                case "ast": {
                    wysiwyg = false;
                    preview.contentEditable = "false";
                    preview.innerHTML = `<pre class="source">${esc(JSON.stringify(ast, null, 2))}</pre>`;
                    preview.setAttribute("data-raw", "1");
                    preview.classList.add("raw");
                    break;
                }
            }

            currentStats.chars = src.length;
            currentStats.blocks = ast.children.length;
            currentStats.ms = performance.now() - t0;
            currentStats.source = src;
            currentStats.type = currentOutput;
            currentStats.error = null;
            emitRender();
            emitChange();
        } catch (err) {
            // never let a parse error nuke the host page — surface it
            preview.innerHTML = `<pre class="source" style="color:#ff6b6b">${esc(String(err && err.stack || err))}</pre>`;
            preview.classList.add("raw");
            currentStats.error = err;
            emitRender();
        }
    }

    /* debounced live re-render — typing stays smooth, stale nodes drop */
    let refreshTimer = null;
    function requestRefresh() {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(refresh, 120);
    }
    editor.addEventListener("input", () => {
        noteEditorChange(editor.value);
        requestRefresh();
    }, sig);

    /* ====================================================================
     * VIEW MODES — split / markdown-only / preview-only.
     * The whole-view switches hide a pane; the editor stays inside lib land
     * so a host just calls ed.setView("preview") and the panes obey. The
     * last chosen view is remembered so opening back up lands where you quit.
     * ================================================================== */
    function applyView({ focus = false } = {}) {
        const mdOnly = currentView === "md", pvOnly = currentView === "preview";
        editorPane.classList.toggle("gone", pvOnly);
        previewPane.classList.toggle("gone", mdOnly);
        dividerEl.style.display = mdOnly || pvOnly ? "none" : "";
        if (pvOnly) {
            /* visual editing: the textarea is hidden, the contenteditable .md
             * is the typing surface — focus it, not the invisible textarea. */
            editorPane.style.flex = "";
            previewPane.style.flex = "1 1 auto";
            if (focus) (preview.querySelector(".md") || preview).focus({ preventScroll: true });
        } else if (mdOnly) {
            /* source-only: let the source own the full row instead of keeping
             * the split ratio as a fixed flex-basis. */
            editorPane.style.flex = "1 1 auto";
            previewPane.style.flex = "";
            if (focus) editor.focus({ preventScroll: true });
        } else {
            /* side-by-side: restore the saved ratio and focus the source. */
            editorPane.style.flex = "";
            previewPane.style.flex = "";
            applySplit();
            if (focus) editor.focus({ preventScroll: true });
        }
        refresh();
    }

    /* ====================================================================
     * SYNC SCROLL — mirror editor scroll onto preview (and back).
     * Both panes have their own scrollbar. Setting `to.scrollTop` fires a
     * scroll event on `to`; blindly mirroring that back would ping-pong for
     * ever. The latch swallows the one echo and expires after 150ms.
     * ================================================================== */
    let syncingFrom = null;
    let syncingTimer = null;
    function scrollSync(from, to) {
        if (!ed.syncEnabled || syncingFrom) return;
        syncingFrom = from;
        clearTimeout(syncingTimer);
        syncingTimer = setTimeout(() => (syncingFrom = null), 150);
        const travel = Math.max(1, from.scrollHeight - from.clientHeight);
        const ratio = from.scrollTop / travel;
        to.scrollTop = ratio * Math.max(0, to.scrollHeight - to.clientHeight);
    }
    editor.addEventListener("scroll", () => {
        if (syncingFrom) { syncingFrom = null; return; }   // echo of our own write
        scrollSync(editor, preview);
    }, sig);
    preview.addEventListener("scroll", () => {
        if (syncingFrom) { syncingFrom = null; return; }   // echo of our own write
        scrollSync(preview, editor);
    }, sig);

    /* Tab in the source inserts spaces instead of jumping out of the pane.
     * Enter in the textarea (inside a <form>) triggers implicit form submission
     * in the browser before the submit handler fires — kill that so the newline
     * stays in the textarea and focus is not yanked. */
    editor.addEventListener("keydown", (e) => {
        const modifier = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        if (modifier && !e.altKey && (key === "z" || key === "y")) {
            e.preventDefault();
            if (key === "y" || (key === "z" && e.shiftKey)) redo();
            else undo();
            return;
        }
        if (e.key === "Tab") {
            e.preventDefault();
            const start = editor.selectionStart, end = editor.selectionEnd;
            const next = editor.value.slice(0, start) + " ".repeat(tabSize) + editor.value.slice(end);
            noteEditorChange(next);
            editor.value = next;
            editor.selectionStart = editor.selectionEnd = start + tabSize;
            refresh();
        } else if (e.key === "Enter") {
            e.preventDefault();
            const start = editor.selectionStart, end = editor.selectionEnd;
            const next = editor.value.slice(0, start) + "\n" + editor.value.slice(end);
            noteEditorChange(next);
            editor.value = next;
            editor.selectionStart = editor.selectionEnd = start + 1;
            refresh();
        }
    }, sig);

    /* ====================================================================
     * WYSIWYG — bidirectional writing through the rendered preview.
     * The preview is contenteditable, so the user types into REAL html.
     * Each edit we: (1) capture the caret as a stable DOM PATH (a chain of
     * child-indexes down into the .md tree — never text tokens, so nothing
     * can leak into the source), (2) walk the whole preview back to markdown,
     * (3) write CLEAN markdown into the source editor, (4) re-render from
     * that clean source, (5) walk the path again in the NEW dom to park the
     * caret exactly where the user left it. The source editor is
     * authoritative: preview edits become source edits, source edits still
     * drive the preview. Both directions, permanently in sync.
     * ================================================================== */

    /* snap the caret into {path, offset, context} — path is the child-index
    /* Filter out formatting-only whitespace text nodes between top-level block
     * elements and between list items. The renderer emits newlines/indentation
     * between <ul>/<li> nodes, while browsers insert or drop those whitespace
     * nodes while editing — counting them shifts the DOM path by one and makes
     * an Enter-created empty bullet resolve to the previous item. */
    function getFilteredKids(parent, rootContainer) {
        const isList = parent && parent.nodeType === Node.ELEMENT_NODE &&
            (parent.tagName === "UL" || parent.tagName === "OL");
        if (parent === rootContainer || isList) {
            return Array.from(parent.childNodes).filter(c => !(c.nodeType === Node.TEXT_NODE && /^\s+$/.test(c.data)));
        }
        return Array.from(parent.childNodes);
    }

    /* snap the caret into {path, offset, isText, len, context} — path is the child-index
     * list from the .md root down to the caret node (text or element); context is a prefix
     * of that node's text (if text node), used as a fallback anchor if the path shifts. */
    function saveCaretPath(container) {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return null;
        const node = sel.focusNode;
        if (!node || !container.contains(node)) return null;
        const off = sel.focusOffset;
        // Keep a semantic block anchor as well as the DOM path. Enter in a
        // contenteditable commonly changes a <p> into browser-created <div>s;
        // the child-index path then points at the previous block after the
        // markdown round-trip. A block-local text offset survives that shape
        // change and is the preferred restoration route.
        let block = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        const rootText = node.nodeType === Node.TEXT_NODE && node.parentNode === container;
        let blockIndex = -1;
        let blockOffset = 0;
        if (rootText) {
            // Typing into an empty contenteditable drops a raw text node
            // straight under the root. The markdown round-trip wraps it in
            // <p>, so anchor it to the corresponding logical block: otherwise
            // the path resolves to the new <p> as an element and the caret
            // lands at offset 0 (the start of what was just typed).
            for (const child of container.childNodes) {
                if (child === node) break;
                if (child.nodeType === Node.ELEMENT_NODE) blockIndex++;
                else if (child.nodeType === Node.TEXT_NODE && /\S/.test(child.data)) blockIndex++;
            }
            blockIndex++;
            blockOffset = off;
        } else {
            while (block && block.parentElement !== container) block = block.parentElement;
            blockIndex = block ? Array.prototype.indexOf.call(container.children, block) : -1;
            if (block && blockIndex >= 0) {
                try {
                    const before = document.createRange();
                    before.selectNodeContents(block);
                    before.setEnd(node, off);
                    blockOffset = before.toString().length;
                } catch { blockIndex = -1; }
            }
        }
        const isText = node.nodeType === Node.TEXT_NODE;
        const path = [];
        let n = node;
        while (n && n !== container) {
            const kids = getFilteredKids(n.parentNode, container);
            const idx = kids.indexOf(n);
            if (idx < 0) return null;
            path.unshift(idx);
            n = n.parentNode;
        }
        if (n !== container) return null;
        return {
            path,
            off,
            isText,
            len: isText ? node.data.length : 0,
            blockIndex,
            blockOffset,
            context: isText ? node.data.slice(0, 160) : ""
        };
    }

    /* walk the captured path down a FRESH dom */
    function locateCaretNode(container, path) {
        let node = container;
        for (const idx of path) {
            const kids = getFilteredKids(node, container);
            if (idx < kids.length) node = kids[idx];
            else return null;
        }
        return node;
    }

    function restoreCaretPath(container, state) {
        const mdEl = container.closest?.(".md") || container;
        mdEl.focus({ preventScroll: true });
        if (!state) return;

        const applyRange = (range) => {
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            mdEl.focus({ preventScroll: true });
        };

        /* Prefer the exact DOM path when the re-rendered tree still has the
         * same shape. This is what keeps a newly created empty list item
         * selected: the block-level text-offset fallback below can only see
         * flattened text, so it lands at the end of the previous item. */
        const pathNode = locateCaretNode(container, state.path);
        if (pathNode && (state.isText
                ? pathNode.nodeType === Node.TEXT_NODE
                : pathNode.nodeType === Node.ELEMENT_NODE)) {
            try {
                const range = document.createRange();
                if (pathNode.nodeType === Node.TEXT_NODE) {
                    range.setStart(pathNode, Math.min(state.off, pathNode.data.length));
                } else {
                    const off = Math.min(state.off, pathNode.childNodes.length);
                    range.setStart(pathNode, off);
                }
                range.collapse(true);
                applyRange(range);
                return;
            } catch { /* fall through to the semantic anchor */ }
        }

        if (state.blockIndex >= 0) {
            const block = container.children[state.blockIndex];
            if (block) {
                const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
                let n, left = state.blockOffset;
                while ((n = walker.nextNode())) {
                    // Strictly inside this text node; an offset exactly at its
                    // end may belong to a following (possibly empty) block.
                    if (left < n.data.length) {
                        const range = document.createRange();
                        range.setStart(n, left); range.collapse(true);
                        applyRange(range);
                        return;
                    }
                    left -= n.data.length;
                }
                const range = document.createRange();
                range.selectNodeContents(block);
                range.collapse(false);
                applyRange(range);
                return;
            }
        }

        let node = pathNode;
        if (!node) {
            // structure moved under us — find the survivor whose text matches.
            if (state.context && state.context.trim()) {
                const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
                let n;
                while ((n = walker.nextNode())) {
                    if (n.data && !/^\s+$/.test(n.data) && n.data.startsWith(state.context.slice(0, 40))) {
                        node = n;
                        break;
                    }
                }
            }
        }

        // If path or context search failed, target the block element corresponding to path[0] or last block
        if (!node) {
            const topKids = getFilteredKids(container, container);
            if (topKids.length) {
                const blockIdx = Math.min(state.path[0] ?? 0, topKids.length - 1);
                node = topKids[blockIdx];
            } else {
                node = container;
            }
        }

        try {
            const range = document.createRange();
            if (node.nodeType === Node.TEXT_NODE) {
                const off = state.isText ? Math.min(state.off, node.data.length) : 0;
                range.setStart(node, off);
                range.collapse(true);
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const off = state.isText ? 0 : Math.min(state.off, node.childNodes.length);
                range.setStart(node, off);
                range.collapse(true);
            }
            applyRange(range);
        } catch (err) {
            // fallback: focus container
        }
    }

    /* the full round trip for one preview edit */
    let wysiwygTimer = null;
    /* Terminal-whitespace-only diffs at the end of the document don't need a
     * full preview re-render; just keep source in sync with the live DOM. */
    const sameExceptTerminalSpace = (a, b) =>
        a.replace(/[ \t]+$/, "") === b.replace(/[ \t]+$/, "");
    function wysiwygSync() {
        const caret = saveCaretPath(rootForMd());   // capture BEFORE serialize
        let md;
        try { md = domToMarkdown(rootForMd()); }
        catch (err) { return; }
        if (md !== editor.value) {
            if (sameExceptTerminalSpace(md, editor.value)) {
                noteEditorChange(md);
                editor.value = md;
                emitChange();
                return;
            }
            // heal any self-links a previous round trip already minted:
            // `[https://x.y](https://x.y)` → plain `https://x.y`
            md = md.replace(/\[((?:https?:\/\/|www\.)[^\s\]\\]+)\]\(\1(?:\s*"[^"]*")?\)/g, "$1");
            const keptScroll = preview.scrollTop;   // the preview is a lens:
            noteEditorChange(md);
            editor.value = md;                      // clean source, no tokens
            refresh();                              // re-render from clean source
            preview.scrollTop = Math.min(keptScroll, preview.scrollHeight - preview.clientHeight);
            restoreCaretPath(rootForMd(), caret);   // caret home
        }
        // nothing material changed → the browser's own selection IS the caret.
    }
    const scheduleWysiwyg = () => {
        clearTimeout(wysiwygTimer);
        wysiwygTimer = setTimeout(wysiwygSync, 120);
    };
    preview.addEventListener("input", (ev) => {
        if (!wysiwyg) return;
        scheduleWysiwyg();
    }, sig);
    preview.addEventListener("keydown", (e) => {
        const modifier = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        if (!modifier || e.altKey || (key !== "z" && key !== "y")) return;
        e.preventDefault();
        if (key === "y" || (key === "z" && e.shiftKey)) redo();
        else undo();
    }, sig);

    /* a clicked task checkbox edits the DOM; fold it back too. We deliberately
     * do NOT intercept the toggle — in a contenteditable a checkbox's native
     * flip isn't reliably preventable, and fighting it double-flips. Let the
     * browser change it, then fold the now-current state via 'change'. */
    preview.addEventListener("change", (e) => {
        if (!wysiwyg) return;
        if (e.target instanceof HTMLInputElement && e.target.type === "checkbox") {
            scheduleWysiwyg();
        }
    }, sig);

    function getCaretRangeFromPoint(x, y) {
        if (typeof document.caretRangeFromPoint === "function") {
            return document.caretRangeFromPoint(x, y);
        } else if (typeof document.caretPositionFromPoint === "function") {
            const pos = document.caretPositionFromPoint(x, y);
            if (pos && pos.offsetNode) {
                const range = document.createRange();
                range.setStart(pos.offsetNode, pos.offset);
                range.collapse(true);
                return range;
            }
        }
        return null;
    }

    /* Cmd/Ctrl+click a link in the preview opens it rather than placing a
     * caret — a plain click still moves the caret (it's an editing surface).
     * Clicking anywhere on the preview pane places caret precisely at clicked coordinates. */
    preview.addEventListener("mousedown", (e) => {
        if (!(e.metaKey || e.ctrlKey)) return;
        if (e.target.closest("a")) e.preventDefault();
    }, sig);
    preview.addEventListener("click", (e) => {
        if (!wysiwyg || readonly) return;

        const a = e.target.closest("a");
        if (a && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            window.open(a.getAttribute("href") || a.href, "_blank", "noopener");
            return;
        }

        const mdEl = preview.querySelector(".md") || preview;
        mdEl.focus({ preventScroll: true });

        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && mdEl.contains(sel.focusNode)) return;

        const pointRange = getCaretRangeFromPoint(e.clientX, e.clientY);
        if (pointRange && mdEl.contains(pointRange.startContainer)) {
            sel?.removeAllRanges();
            sel?.addRange(pointRange);
        } else {
            const range = document.createRange();
            range.selectNodeContents(mdEl);
            range.collapse(false);
            sel?.removeAllRanges();
            sel?.addRange(range);
        }
    }, sig);

    /* ====================================================================
     * THE FORMATTING TOOLBAR — every press edits the SOURCE.
     * The source editor is authoritative (both panes render from it), so a
     * press always rewrites editor.value and refreshes. The tricky part is
     * figuring WHERE to apply when the caret lives in the WYSIWYG preview:
     * park two private-use sentinels at the selection, serialize the DOM to
     * markdown (sentinels ride along), read their positions, strip them —
     * the md is clean and the sentinels vanish when the preview re-renders.
     * No scanner can ever collide with \uE000 / \uE002.
     * ================================================================== */
    function setTrayOpen(tray, toggle, open) {
        if (!tray || !toggle) return;
        tray.hidden = !open;
        toggle.classList.toggle("active", open);
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    function positionHelpTip() {
        if (!helpPanel || !helpToggle || helpPanel.hidden) return;
        const rect = helpToggle.getBoundingClientRect();
        // Measure with the tooltip parked at 0,0: a host shell with
        // backdrop-filter/filter can turn itself into the fixed-position
        // containing block, so viewport coordinates need compensating.
        helpPanel.style.left = "0px";
        helpPanel.style.top = "0px";
        const tip = helpPanel.getBoundingClientRect();
        const originX = tip.left;
        const originY = tip.top;
        const margin = 8;
        let left = rect.left;
        if (left + tip.width > window.innerWidth - margin) left = window.innerWidth - tip.width - margin;
        left = Math.max(margin, left);
        let top = rect.bottom + 8;
        if (top + tip.height > window.innerHeight - margin) top = Math.max(margin, rect.top - tip.height - 8);
        helpPanel.style.left = `${Math.round(left - originX)}px`;
        helpPanel.style.top = `${Math.round(top - originY)}px`;
    }
    function setHelpTipOpen(open) {
        if (!helpPanel || !helpToggle) return;
        helpPanel.hidden = !open;
        helpToggle.setAttribute("aria-expanded", open ? "true" : "false");
        if (open) positionHelpTip();
    }
    function closeTrays() {
        setTrayOpen(moreTray, moreToggle, false);
        setTrayOpen(viewControls, optionsToggle, false);
        helpPinned = false;
        setHelpTipOpen(false);
    }
    if (toolbarBar) {
        toolbarBar.addEventListener("mousedown", (e) => {
            if (e.target.closest("button")) e.preventDefault();   // keep focus (caret)
        }, sig);
        toolbarBar.addEventListener("click", (e) => {
            const moreBtn = e.target.closest("[data-more-toggle]");
            if (moreBtn) {
                const open = moreBtn.getAttribute("aria-expanded") === "true";
                closeTrays();
                if (!open) setTrayOpen(moreTray, moreBtn, true);
                return;
            }
            const optionBtn = e.target.closest("[data-options-toggle]");
            if (optionBtn) {
                const open = optionBtn.getAttribute("aria-expanded") === "true";
                closeTrays();
                if (!open) setTrayOpen(viewControls, optionBtn, true);
                return;
            }
            const btn = e.target.closest(".tbtn[data-tool]");
            if (!btn) return;
            e.preventDefault();
            if (btn.closest(".mdedit-tray")) closeTrays();
            applyTool(btn.dataset.tool);
        }, sig);
        document.addEventListener("pointerdown", (event) => {
            if (toolbarBar.contains(event.target)) return;
            closeTrays();
        }, sig);
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") closeTrays();
        }, sig);
        if (helpToggle && helpPanel) {
            helpToggle.addEventListener("mouseenter", () => setHelpTipOpen(true));
            helpToggle.addEventListener("mouseleave", () => { if (!helpPinned) setHelpTipOpen(false); });
            helpToggle.addEventListener("focus", () => setHelpTipOpen(true));
            helpToggle.addEventListener("blur", () => { helpPinned = false; setHelpTipOpen(false); });
            helpToggle.addEventListener("click", (event) => {
                event.preventDefault();
                helpPinned = !helpPinned;
                if (helpPinned) setHelpTipOpen(true);
                else setHelpTipOpen(false);
            });
            helpToggle.addEventListener("mousedown", (event) => event.preventDefault());
            window.addEventListener("scroll", () => positionHelpTip(), { passive: true, signal: ac.signal });
            window.addEventListener("resize", () => positionHelpTip(), { passive: true, signal: ac.signal });
        }
    }

    /* placeSentinelInDom: drop a private-use sentinel into the LIVE dom at a
     * caret/selection edge, splitting the text node so the marker sits truly
     * BETWEEN characters (matching the rendered markdown offsets). */
    function placeSentinelInDom(node, off, marker) {
        if (node.nodeType !== Node.TEXT_NODE) {
            node.insertBefore(marker, node.childNodes[off] || null);
            return;
        }
        if (off === 0) {
            node.parentNode.insertBefore(marker, node);
        } else if (off >= node.length) {
            node.parentNode.insertBefore(marker, node.nextSibling);
        } else {
            const rest = node.splitText(off);
            node.parentNode.insertBefore(marker, rest);
        }
    }

    /* parkSelection: place the two private-use sentinels (\uE000 = selection
     * start, \uE002 = selection end) into the LIVE dom, then fold to markdown
     * and return it. domToMarkdown carries the sentinels through, so their md
     * indices ARE the selection's source offsets — the bridge between DOM
     * coordinates and markdown coordinates, which never share an offset space.

     * WHY this isn't just two naive "split at each offset" calls: the start
     * and end boundary of a Range can reference the SAME text node (the common
     * "select a few words inside one paragraph" case). Splitting that node at
     * the first offset truncates it, so the second boundary's offset — recorded
     * against the ORIGINAL length — no longer points where it did, and both
     * sentinels land at the selection START. The fix is to split at the HIGHER
     * offset first, so the lower offset is still valid when we split for it. */
    function parkSelection(range) {
        const S = document.createTextNode("\uE000");
        const E = document.createTextNode("\uE002");
        const start = { node: range.startContainer, off: range.startOffset };
        const end = { node: range.endContainer, off: range.endOffset };
        if (start.node === end.node) {
            // Same container — split at the higher offset first so the lower
            // one stays valid. START lands before END in document order.
            const a = Math.min(start.off, end.off);
            const b = Math.max(start.off, end.off);
            placeSentinelInDom(start.node, b, E);   // end first (higher offset)
            placeSentinelInDom(start.node, a, S);   // then start
        } else {
            // Different containers — park the end first because the start split
            // lives in a separate node and can't invalidate it.
            placeSentinelInDom(end.node, end.off, E);
            placeSentinelInDom(start.node, start.off, S);
        }
        return domToMarkdown(rootForMd());
    }

    /* parkSingleSentinel: a collapsed caret (no selected text) parks just the
     * start marker at the caret and returns the folded markdown, so the wrap
     * range collapses to [p, p) and formatText inserts markers with the caret
     * sitting between them. */
    function parkSingleSentinel(node, off) {
        placeSentinelInDom(node, off, document.createTextNode("\uE000"));
        return domToMarkdown(rootForMd());
    }

    /* wrapInline: bold / italic / strike / inline-code share this. Wraps the
     * selection in a marker pair; pressing the SAME button again UNWRAPS it.
     * With no selection it inserts the markers with the caret parked between
     * them. Returns { text, s, e } — applyTool uses `e` to place a collapsed
     * caret (see the "don't leave a highlight" note down there). */
    function wrapInline(src, s, e, pre, post) {
        const sel = src.slice(s, e);
        if (s === e) {
            const text = src.slice(0, s) + pre + post + src.slice(e);
            const at = s + pre.length;
            return { text, s: at, e: at };
        }
        const isWrapped = hasIndependentWrapper(src, s, e, pre, post);
        if (isWrapped) {
            const text = src.slice(0, s - pre.length) + sel + src.slice(e + post.length);
            return { text, s: s - pre.length, e: e - pre.length };
        }
        const text = src.slice(0, s) + pre + sel + post + src.slice(e);
        return { text, s, e: e + pre.length + post.length };
    }

    function delimiterRun(src, index, step) {
        const ch = src[index];
        if (!ch) return 0;
        let count = 0;
        for (let i = index; i >= 0 && i < src.length && src[i] === ch; i += step) count++;
        return count;
    }

    function hasIndependentWrapper(src, s, e, pre, post) {
        if (pre !== post || !pre || pre[0] !== post[0]) {
            return src.slice(Math.max(0, s - pre.length), s) === pre &&
                src.slice(e, e + post.length) === post;
        }
        const width = pre.length;
        if (src.slice(s - width, s) !== pre || src.slice(e, e + width) !== post) return false;
        const before = delimiterRun(src, s - 1, -1);
        const after = delimiterRun(src, e, 1);
        // A single star is the italic layer of ***text***, while a pair is
        // the bold layer. This keeps the three inline styles composable:
        // toggling italic on bold text adds/removes only its own layer.
        if (width === 1) return before % 2 === 1 && after % 2 === 1;
        return before >= width && after >= width;
    }

    function collapsedInlineRange(src, caret, pre, post) {
        const lineStart = src.lastIndexOf("\n", Math.max(0, caret - 1)) + 1;
        const newline = src.indexOf("\n", caret);
        const lineEnd = newline < 0 ? src.length : newline;
        const line = src.slice(lineStart, lineEnd);
        const prefixMatch = line.match(/^\s*(?:#{1,6}\s+|>\s+|(?:[-+*]|\d+[.)])\s+)/);
        let start = lineStart + (prefixMatch ? prefixMatch[0].length : 0);
        let end = lineEnd;
        // Do not wrap indentation or a block marker; formatting the content of
        // a list/heading keeps the markdown valid instead of producing
        // `**- item**` or `**# heading**`.
        while (end > start && /[ \t]/.test(src[end - 1])) end--;
        const body = src.slice(start, end);
        if (!body.trim()) return { s: caret, e: caret };
        if (hasIndependentWrapper(src, start + pre.length, end - post.length, pre, post)) {
            return { s: start + pre.length, e: end - post.length };
        }
        return { s: start, e: end };
    }

    /* linePrefix: headings, quotes and lists are PREFIX markers. Toggle the
     * prefix on every line the selection touches (like wrapInline's toggle) —
     * handles multi-line selections by splitting on \n. */
    function moveBlockPrefixOutsideInline(line, prefix) {
        const wrapped = line.match(/^(\*{1,3}|~{2,})([\s\S]*?)\1$/);
        if (!wrapped || !wrapped[2].startsWith(prefix)) return line;
        return prefix + wrapped[1] + wrapped[2].slice(prefix.length) + wrapped[1];
    }

    function linePrefix(text, s, e, prefix) {
        const ls = text.lastIndexOf("\n", Math.max(0, s - 1)) + 1;
        const selectionEnd = Math.max(s, e);
        const nl = text.indexOf("\n", Math.max(ls, selectionEnd - 1));
        const le = nl < 0 ? text.length : nl;
        const out = text.slice(ls, le).split("\n")
            .map(l => {
                if (l.startsWith(prefix)) return l.slice(prefix.length);
                const moved = moveBlockPrefixOutsideInline(l, prefix);
                return moved === l ? prefix + l : moved;
            })
            .join("\n");
        return { text: text.slice(0, ls) + out + text.slice(le), s: ls, e: ls + out.length };
    }

    /* formatText: the ONLY place a toolbar request knows markdown syntax.
     * Every case reduces to "wrap a span", "prefix some lines" or "drop a
     * block in". Returns null only when a prompt is cancelled — the caller
     * then bails without touching the source. */
    function formatText(src, s, e, tool) {
        const sel = src.slice(s, e);
        switch (tool) {
            case "bold": {
                if (s === e) ({ s, e } = collapsedInlineRange(src, s, "**", "**"));
                return wrapInline(src, s, e, "**", "**");
            }
            case "italic": {
                if (s === e) ({ s, e } = collapsedInlineRange(src, s, "*", "*"));
                return wrapInline(src, s, e, "*", "*");
            }
            case "strike": {
                if (s === e) ({ s, e } = collapsedInlineRange(src, s, "~~", "~~"));
                return wrapInline(src, s, e, "~~", "~~");
            }
            case "code": {
                if (s === e) ({ s, e } = collapsedInlineRange(src, s, "`", "`"));
                return wrapInline(src, s, e, "`", "`");
            }
            case "link": {
                const url = prompt("Link URL", "https://");
                if (!url) return null;
                const md = `[${sel || "text"}](${url})`;
                return { text: src.slice(0, s) + md + src.slice(e), s: s + md.length, e: s + md.length };
            }
            case "img": {
                const url = prompt("Image URL", "https://");
                if (!url) return null;
                const md = `![${sel || "alt"}](${url})`;
                return { text: src.slice(0, s) + md + src.slice(e), s: s + md.length, e: s + md.length };
            }
            case "h1": return linePrefix(src, s, e, "# ");
            case "h2": return linePrefix(src, s, e, "## ");
            case "h3": return linePrefix(src, s, e, "### ");
            case "quote": return linePrefix(src, s, e, "> ");
            case "ul": return linePrefix(src, s, e, "- ");
            case "ol": return linePrefix(src, s, e, "1. ");
            case "task": return linePrefix(src, s, e, "- [ ] ");
            case "codeblock": {
                const ls = src.lastIndexOf("\n", Math.max(0, s - 1)) + 1;
                const nl = src.indexOf("\n", e);
                const le = nl < 0 ? src.length : nl;
                const md = "```\n" + src.slice(ls, le) + "\n```";
                const text = src.slice(0, ls) + md + src.slice(le);
                return { text, s: ls + md.length, e: ls + md.length };
            }
            case "hr": {
                const md = "\n\n---\n\n";
                const text = src.slice(0, s) + md + src.slice(e);
                const at = s + md.length;
                return { text, s: at, e: at };
            }
        }
        return { text: src, s, e };
    }

    /* applyTool: the one shared entry point for every toolbar request, and
     * the backing of ed.command(). KNOWING WHERE THE EDIT MEANS is the hard
     * part: if the caret lives in the live preview we park sentinels at the
     * selection, fold the DOM to markdown and let the markdown OFFSETS
     * describe the region — the DOM and source never share coordinates, so
     * the sentinels are the only bridge. If the caret is in the textarea we
     * use selectionStart/End directly. */
    function applyTool(tool) {
        const selection = window.getSelection();
        const root = rootForMd();
        const selectionInPreview = !!(selection && selection.rangeCount && root.contains(selection.getRangeAt(0).startContainer));
        const caretInPreview = wysiwyg && !readonly &&
            (preview.contains(document.activeElement) || (currentView === "preview" && selectionInPreview));
        let src, s, e, caretState = null;
        if (caretInPreview) {
            const sel = window.getSelection();
            if (!sel.rangeCount) return;
            const r = sel.getRangeAt(0);
            if (!rootForMd().contains(r.startContainer)) return;
            // capture the caret on the LIVE dom BEFORE we park sentinels or
            // re-render; restored after with the same robust path the typing
            // path uses, so the caret no longer drifts after a wrap.
            caretState = saveCaretPath(rootForMd());
            // Park sentinels at the selection edges in the live dom, then fold
            // the DOM to markdown: the sentinel md indices are the wrap range.
            // When the selection is COLLAPSED (plain caret, nothing selected)
            // park a single sentinel so the range collapses to [p, p) and the
            // wrap simply inserts markers with the caret parked between them.
            const collapsed = r.collapsed ||
                (r.startContainer === r.endContainer &&
                 r.startContainer.nodeType === Node.TEXT_NODE &&
                 r.startOffset === r.endOffset);
            const md = collapsed
                ? parkSingleSentinel(r.startContainer, r.startOffset)
                : parkSelection(r);
            let a = md.indexOf("\uE000");
            let b = md.indexOf("\uE002");
            src = md.replace(/[\uE000\uE002]/g, "");
            // Map raw sentinel positions back into `src` (which has the
            // markers stripped): every marker before a position shifts it left.
            const strippedIndex = (rawIndex) => {
                if (rawIndex < 0) return rawIndex;
                let markers = 0;
                for (let i = 0; i < rawIndex; i++) {
                    if (md[i] === "\uE000" || md[i] === "\uE002") markers++;
                }
                return rawIndex - markers;
            };
            a = strippedIndex(a);
            b = strippedIndex(b);
            if (a < 0) a = 0;
            if (b < 0) b = src.length;
            if (collapsed) {
                // one sentinel → start === end === caret
                s = a;
                e = a;
            } else {
                if (a > b) { const t = a; a = b; b = t; }   // backwards selection
                // a is the first selected char, b is one-past-the-last.
                s = a;
                e = b;
                if (e < s) e = s;
            }
        } else {
            src = editor.value;
            s = editor.selectionStart ?? 0;
            e = editor.selectionEnd ?? 0;
        }
        const out = formatText(src, s, e, tool);
        if (!out) return;   // user cancelled a prompt
        noteEditorChange(out.text);
        editor.value = out.text;
        if (caretInPreview) {
            refresh();
            (preview.querySelector(".md") || preview).focus({ preventScroll: true });
            restoreCaretPath(rootForMd(), caretState);
        } else {
            editor.focus();
            // collapse the caret to the END of the formatted span: re-selecting
            // would leave a highlight and the next keystroke would REPLACE it,
            // nuking the format and the original text. A collapsed caret lets
            // typing continue straight after, nothing to overwrite.
            const at = Math.min(out.e, out.text.length);
            editor.setSelectionRange(at, at);
            refresh();
        }
    }

    /* ====================================================================
     * THE DRAGGABLE SPLITTER — changes a RATIO, never an absolute size.
     * flex-basis% is relative, so after a window resize the split keeps its
     * proportion — the panes are a lens, not bolted to the window.
     * ================================================================== */
    let ratio = splitRatio;
    const applySplit = () => {
        if (currentView !== "split") return;
        editorPane.style.flex = `0 0 ${(ratio * 100).toFixed(1)}%`;
        previewPane.style.flex = "1 1 0";
    };
    let dragging = false;
    dividerEl.addEventListener("mousedown", () => { dragging = true; dividerEl.classList.add("dragging"); }, sig);
    window.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        const rect = cols.getBoundingClientRect();
        ratio = Math.min(0.85, Math.max(0.15, (e.clientX - rect.left) / rect.width));
        applySplit();
    }, sig);
    window.addEventListener("mouseup", () => {
        if (!dragging) return;
        dragging = false;
        dividerEl.classList.remove("dragging");
        store.set("split", String(ratio));
    }, sig);

    /* ====================================================================
     * THE PUBLIC API.
     * ================================================================== */
    /* ---- theme resolution -------------------------------------------
     * "auto" follows the host's CSS variables live; named themes are the
     * built-in palettes; a custom object overlays friendly keys / --md-* vars
     * on the host (or fallback) palette. */
    let activeTheme = "auto";
    let customPaletteInput = null;
    let appliedPalette = {};
    let appliedVars = [];
    let themeObserver = null;

    function readHostVar(name) {
        try { return getComputedStyle(container).getPropertyValue(name); } catch { return ""; }
    }
    function detectColorScheme() {
        try {
            const root = document.documentElement;
            const computed = getComputedStyle(root).colorScheme || "";
            const hasLight = /(^|\s)light(\s|$)/.test(computed);
            const hasDark = /(^|\s)dark(\s|$)/.test(computed);
            if (hasLight && !hasDark) return "light";
            if (hasDark && !hasLight) return "dark";
            if (root.dataset.mode === "light") return "light";
            if (root.dataset.mode === "dark") return "dark";
        } catch { /* document unavailable in odd embeds */ }
        try {
            if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
        } catch { /* ignore */ }
        return "dark";
    }
    function applyPalette(palette, name, scheme) {
        for (const key of appliedVars) {
            try { container.style.removeProperty(key); } catch { /* ignore */ }
        }
        appliedVars = [];
        appliedPalette = {};
        container.dataset.theme = name;
        if (scheme === "light" || scheme === "dark") container.dataset.colorScheme = scheme;
        else delete container.dataset.colorScheme;
        if (!palette) return;
        for (const [k, v] of Object.entries(palette)) {
            if (!PALETTE_CSS_VAR.test(k)) continue;
            container.style.setProperty(k, String(v));
            appliedVars.push(k);
            appliedPalette[k] = String(v);
        }
    }
    function applyCurrentTheme() {
        if (activeTheme === "auto") {
            const scheme = detectColorScheme();
            const hostPalette = resolveHostPalette(readHostVar);
            if (hostPalette) applyPalette(hostPalette, "auto", scheme);
            else {
                const fallbackName = scheme === "light" ? "light" : "green";
                applyPalette(MDEDITOR_THEMES[fallbackName], "auto", scheme);
            }
            return;
        }
        if (activeTheme === "custom") {
            const requested = customPaletteInput?.scheme || customPaletteInput?.colorScheme;
            const scheme = requested === "light" || requested === "dark" ? requested : detectColorScheme();
            const hostPalette = resolveHostPalette(readHostVar);
            const base = hostPalette || MDEDITOR_THEMES[scheme === "light" ? "light" : "green"];
            applyPalette({ ...base, ...normalizePalette(customPaletteInput) }, "custom", scheme);
            return;
        }
        const name = MDEDITOR_THEMES[activeTheme] ? activeTheme : "green";
        applyPalette(MDEDITOR_THEMES[name], name, name === "light" ? "light" : "dark");
    }
    function refreshHostTheme() {
        if (activeTheme === "auto" || activeTheme === "custom") applyCurrentTheme();
    }

    ed.setView = (v) => {
        if (!VIEWS.includes(v)) return ed;
        currentView = v;
        store.set("view", v);
        syncTaskbar();
        closeTrays();
        applyView({ focus: true });
        return ed;
    };
    ed.getView = () => currentView;
    ed.setOutput = (o) => {
        if (!OUTPUTS.includes(o)) return ed;
        currentOutput = o;
        refresh();
        return ed;
    };
    ed.getOutput = () => currentOutput;
    ed.setTheme = (theme) => {
        if (typeof theme === "string") {
            if (theme === "auto") {
                activeTheme = "auto";
                customPaletteInput = null;
                store.set("theme", "auto");
            } else {
                const name = MDEDITOR_THEMES[theme] ? theme : "green";
                activeTheme = name;
                customPaletteInput = null;
                store.set("theme", name);
            }
            applyCurrentTheme();
            return ed;
        }
        if (theme && typeof theme === "object") {
            activeTheme = "custom";
            customPaletteInput = theme;
            store.set("theme", "");
            applyCurrentTheme();
            return ed;
        }
        activeTheme = "auto";
        customPaletteInput = null;
        store.set("theme", "auto");
        applyCurrentTheme();
        return ed;
    };
    ed.setPalette = (palette) => {
        if (palette && typeof palette === "object") return ed.setTheme(palette);
        if (palette === "auto" || palette == null) return ed.setTheme("auto");
        return ed;
    };
    ed.getPalette = () => ({ ...appliedPalette });
    ed.setSyncScroll = (on) => { ed.syncEnabled = !!on; return ed; };
    ed.setSoftBreaks = (on, { persist = true } = {}) => {
        softBreaks = !!on;
        syncTaskbar();
        if (persist && typeof opts.onSoftBreaksChange === "function") {
            try { opts.onSoftBreaksChange(softBreaks); } catch { /* host callback is advisory */ }
        }
        refresh();
        return ed;
    };
    ed.getSoftBreaks = () => softBreaks;
    ed.undo = () => { undo(); return ed; };
    ed.redo = () => { redo(); return ed; };
    ed.command = (tool) => { applyTool(tool); return ed; };
    ed.onChange = (cb) => { onChangeCbs.push(cb); return () => onChangeCbs.splice(onChangeCbs.indexOf(cb), 1); };
    ed.onRender = (cb) => { onRenderCbs.push(cb); return () => onRenderCbs.splice(onRenderCbs.indexOf(cb), 1); };
    ed.flush = () => {
        if (wysiwyg) {
            clearTimeout(wysiwygTimer);
            try {
                let md = domToMarkdown(rootForMd());
                if (md !== null && md !== undefined && md !== editor.value) {
                    md = md.replace(/\[((?:https?:\/\/|www\.)[^\s\]\\]+)\]\(\1(?:\s*"[^"]*")?\)/g, "$1");
                    noteEditorChange(md);
                    editor.value = md;
                }
            } catch (err) { /* fall through, keep last editor value */ }
        }
        return editor.value;
    };
    ed.setMarkdown = (md) => {
        const next = String(md ?? "");
        noteEditorChange(next);
        editor.value = next;
        refresh();
        return ed;
    };
    ed.getMarkdown = () => { ed.flush(); return editor.value; };
    ed.getTheme = () => activeTheme;
    ed.resize = () => { applySplit(); };
    ed.destroy = () => {
        if (themeObserver) { themeObserver.disconnect(); themeObserver = null; }
        ac.abort();
        clearTimeout(refreshTimer);
        clearTimeout(wysiwygTimer);
        clearTimeout(syncingTimer);
        for (const key of appliedVars) {
            try { container.style.removeProperty(key); } catch { /* ignore */ }
        }
        appliedVars = [];
        appliedPalette = {};
        delete container.dataset.theme;
        delete container.dataset.colorScheme;
        container.replaceChildren();
        container.classList.remove("mdedit");
    };

    function syncTaskbar() {
        if (!viewControls) return;
        viewControls.querySelectorAll("[data-view]").forEach((button) => {
            const active = button.dataset.view === currentView;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        viewControls.querySelectorAll("[data-soft-break]").forEach((button) => {
            const active = (button.dataset.softBreak === "1") === softBreaks;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        const historyRoot = historyControls || viewControls;
        const undoButton = historyRoot?.querySelector('[data-history="undo"]');
        const redoButton = historyRoot?.querySelector('[data-history="redo"]');
        if (undoButton) undoButton.disabled = !historyPast.length;
        if (redoButton) redoButton.disabled = !historyFuture.length;
    }
    if (viewControls) {
        viewControls.addEventListener("click", (event) => {
            const button = event.target.closest("button");
            if (!button || !viewControls.contains(button)) return;
            if (button.dataset.history === "undo") { undo(); return; }
            if (button.dataset.history === "redo") { redo(); return; }
            if (button.dataset.view) { ed.setView(button.dataset.view); return; }
            if (button.dataset.softBreak) {
                ed.setSoftBreaks(button.dataset.softBreak === "1");
                closeTrays();
            }
        }, sig);
        syncTaskbar();
    }

    /* follow the host page's theme switches even when hosts pass no theme */
    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
        themeObserver = new MutationObserver(refreshHostTheme);
        const target = container === document.documentElement ? document.body : document.documentElement;
        if (target) {
            try {
                themeObserver.observe(target, {
                    attributes: true,
                    attributeFilter: ["data-theme", "data-mode", "class", "style"],
                });
            } catch { /* ignore */ }
        }
    }
    window.addEventListener("neuronet-theme-change", refreshHostTheme, sig);
    if (typeof window.matchMedia === "function") {
        try {
            const mq = window.matchMedia("(prefers-color-scheme: light)");
            if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", refreshHostTheme, sig);
        } catch { /* ignore */ }
    }

    /* ---- boot ------------------------------------------------------ */
    const storedTheme = legacyLayout ? "" : store.get("theme", "");
    let initialTheme;
    if (opts.palette !== undefined && opts.palette !== null) initialTheme = opts.palette;
    else if (opts.colors !== undefined && opts.colors !== null) initialTheme = opts.colors;
    else if (opts.theme !== undefined) initialTheme = opts.theme;
    else if (storedTheme) initialTheme = storedTheme;
    else initialTheme = "auto";
    ed.setTheme(initialTheme);
    store.set("layout", LAYOUT_VERSION);
    store.set("view", currentView);
    applySplit();     // restore the saved split ratio
    lastEmitted = editor.value;
    applyView();      // boots the stored view mode AND does the first render (no focus steal)
    return ed;
}
