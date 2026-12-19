const STEPS = [
  { selector: "#sidebar", title: "Your workspace", body: "Your pinned tools and main navigation live here. Keep frequently used tools close; everything else remains available in the catalogue." },
  { selector: "#browseToolsBtn", title: "Find any tool", body: "Browse all tools to search, open or pin capabilities. Your starting approach never locks features." },
  { selector: "#sidebarQuickSubjects", title: "Switch subjects", body: "Use Subjects to move between the areas of work you are studying. Your tools remain available as you change context." },
  { selector: "#toolContainer", title: "Do the learning work", body: "The active tool opens here. NeuroNet should help you capture, practise and organise real work—not make you configure the system endlessly." },
  { selector: "#sidebarProfile", title: "Workspace controls and help", body: "Account and workspace settings live here. You can replay this tour whenever you need a reminder." }
];
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"\']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "\'": "&#39;" })[char]);

export function createInterfaceTour({ getDatabaseName = () => "neuronet" } = {}) {
  const root = document.createElement("div");
  root.className = "nn-interface-tour";
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");
  let index = 0;
  let target = null;
  let restoreFocus = null;

  const storageKey = () => "neuronet:interface-tour:v1:" + encodeURIComponent(String(getDatabaseName?.() || "neuronet"));
  function readState() {
    try { const value = JSON.parse(localStorage.getItem(storageKey()) || "null"); return value && typeof value === "object" ? value : null; }
    catch { return null; }
  }
  function writeState(status) {
    try { localStorage.setItem(storageKey(), JSON.stringify({ status, updatedAt: Date.now() })); }
    catch (error) { console.warn("[ONBOARDING] Interface tour state could not be saved:", error); }
  }
  function clearTarget() { target?.classList.remove("nn-interface-tour-target"); target = null; }
  function visibleFocusTarget(element) { return Boolean(element?.isConnected && element !== document.body && element.getClientRects?.().length); }
  function render() {
    clearTarget();
    const step = STEPS[index];
    const element = document.querySelector(step.selector);
    if (element) { target = element; element.classList.add("nn-interface-tour-target"); element.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "auto" }); }
    root.innerHTML = '<section class="nn-interface-tour-panel" role="dialog" aria-modal="false" aria-labelledby="nnInterfaceTourTitle">' +
      '<div class="nn-interface-tour-meta">INTERFACE TOUR · ' + (index + 1) + " OF " + STEPS.length + '</div>' +
      '<h3 id="nnInterfaceTourTitle">' + escapeHtml(step.title) + '</h3><p>' + escapeHtml(step.body) + '</p>' +
      (element ? "" : '<p class="nn-interface-tour-missing">This control is not visible in the current layout. Continue to the next part.</p>') +
      '<div class="nn-interface-tour-actions"><button type="button" data-tour-dismiss>Skip tour</button><div>' +
      '<button type="button" data-tour-back ' + (index === 0 ? "disabled" : "") + '>Back</button>' +
      '<button type="button" class="primary" data-tour-next>' + (index === STEPS.length - 1 ? "Finish" : "Next") + '</button></div></div></section>';
    root.querySelector("[data-tour-next]")?.focus();
  }
  function close(status = "completed") {
    if (root.hidden) return;
    clearTarget(); root.hidden = true; root.setAttribute("aria-hidden", "true"); writeState(status);
    const focusTarget = visibleFocusTarget(restoreFocus) ? restoreFocus : document.getElementById("browseToolsBtn");
    focusTarget?.focus(); restoreFocus = null;
  }
  function open({ force = false, returnFocus = null } = {}) {
    const state = readState();
    if (!force && ["completed", "skipped"].includes(state?.status)) return false;
    if (!root.isConnected) document.body.appendChild(root);
    const preferredFocus = visibleFocusTarget(returnFocus) ? returnFocus : document.activeElement;
    restoreFocus = visibleFocusTarget(preferredFocus) ? preferredFocus : document.getElementById("browseToolsBtn"); index = 0; root.hidden = false; root.setAttribute("aria-hidden", "false"); render(); return true;
  }
  function maybeOpen() { return open({ force: false }); }
  root.addEventListener("click", (event) => {
    const button = event.target.closest("button"); if (!button) return;
    if (button.hasAttribute("data-tour-dismiss")) { close("skipped"); return; }
    if (button.hasAttribute("data-tour-back")) { index = Math.max(0, index - 1); render(); return; }
    if (button.hasAttribute("data-tour-next")) { if (index === STEPS.length - 1) close("completed"); else { index += 1; render(); } }
  });
  document.addEventListener("keydown", (event) => { if (!root.hidden && event.key === "Escape") { event.preventDefault(); close("skipped"); } });
  function mount() {
    if (!root.isConnected) document.body.appendChild(root);
    if (!document.getElementById("nnInterfaceTourStyles")) {
      const style = document.createElement("style"); style.id = "nnInterfaceTourStyles";
      style.textContent = ".nn-interface-tour{position:fixed;inset:0;z-index:1300;pointer-events:none}.nn-interface-tour[hidden]{display:none!important}.nn-interface-tour-target{outline:2px solid var(--accent)!important;outline-offset:4px!important;border-radius:9px!important;box-shadow:0 0 0 4px rgba(var(--accent-rgb),.16)!important}.nn-interface-tour-panel{position:absolute;right:22px;top:22px;width:min(390px,calc(100vw - 28px));padding:18px;border:1px solid var(--accent);border-radius:15px;background:var(--bg-2);color:var(--text-main);box-shadow:0 18px 55px rgba(0,0,0,.42);pointer-events:none}.nn-interface-tour-panel h3{margin:6px 0;font-size:19px}.nn-interface-tour-panel p{margin:0;color:var(--text-muted);font-size:13px;line-height:1.55}.nn-interface-tour-meta{font-size:10px;letter-spacing:.12em;color:var(--accent);font-weight:800}.nn-interface-tour-actions{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:15px}.nn-interface-tour-actions>div{display:flex;gap:7px}.nn-interface-tour-actions button{pointer-events:auto;border:1px solid var(--glass-border);border-radius:8px;padding:8px 11px;background:transparent;color:var(--text-main);font:inherit;font-size:12px;cursor:pointer}.nn-interface-tour-actions button.primary{background:var(--accent);color:var(--accent-contrast);font-weight:750}.nn-interface-tour-actions button:disabled{opacity:.4}.nn-interface-tour-missing{margin-top:8px!important;font-size:11px!important}@media(max-width:760px){.nn-interface-tour-panel{right:10px;top:10px}}@media(prefers-reduced-motion:reduce){.nn-interface-tour *{animation:none!important;transition:none!important}}";
      document.head.appendChild(style);
    }
  }
  return { mount, open, maybeOpen, close, getState: readState };
}