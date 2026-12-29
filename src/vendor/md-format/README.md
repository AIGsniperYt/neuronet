md-format editor, vendored.

Upstream: https://github.com/AIGsniperYt/md-format (tools/md-format in the
website monorepo). This folder is a snapshot copied here so the app works
fully offline with no build step or network fetch.

The six files are self-contained ESM with only relative imports between
them - no bundler required. Public surface used by this app:

  createEditor(container, opts)         build an editor; returns an instance
    opts: { value, theme, palette, colors, toolbar, taskbar, storage,
            syncScroll, readonly, tabSize, softBreaks, onSoftBreaksChange }
    instance: setMarkdown / getMarkdown / setView("preview"|"md"|"split")
              / command(toolId) / undo / redo / setTheme / setPalette
              / getTheme / getPalette / setSoftBreaks / getSoftBreaks
              / onChange(cb) / onRender(cb) / focus / destroy

  Defaults are visual-first and theme-aware:
  - view: "preview" (the rendered document is editable; no Markdown knowledge
    required). Source ("md") and "split" stay available from the Options tray
    or via setView().
  - toolbar: "simple" shows common writing tools in the bar and puts the rest
    in a More tray. Also accepts "full", an array of tool ids, or false.
  - taskbar: true (default) adds a compact Options tray holding Undo/Redo,
    view switches and line-break style. Set false for a chrome-free embed.
  - softBreaks: true by default (Enter creates a visible line break).
  - theme: "auto" by default. Reads the host page's live palette (NeuroNet's
    --text-main/--bg-1/--panel-strong/--accent variables, or generic
    --bg/--panel/--text/--accent) and follows light/dark switches via root
    data-mode/data-theme, the neuronet-theme-change event, and system scheme
    changes. Named themes: "green", "light", "nightowl". A palette object
    (opts.palette / opts.colors / ed.setPalette) accepts friendly keys such as
    { accent, bg, panel, panel2, border, text, muted, codeBg, link, strike,
    scheme } or raw --md-* keys, overlaid on the auto host palette.
  onSoftBreaksChange: optional callback for persisted line-break toggles.
  parse(text) -> AST          (mdparser.js)
  render(ast, type) -> html|text|ansi|markdown   (renderers.js)
  domToMarkdown(element) -> markdown     (domtomd.js)
  renderMathWithKatex(container)          maths prettifier: no-op unless
                                          window.katex is loaded — call after
                                          injecting rendered html

To refresh a newer version: copy mdparser.js, renderers.js, domtomd.js,
sanitize.js, mdeditor.js, mdeditor.css from tools/md-format/ over this folder,
then re-verify with:  node --check src/vendor/md-format/*.js
