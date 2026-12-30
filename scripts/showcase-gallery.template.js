/* Generated into /showcase/gallery.js by scripts/build-showcase.mjs. */

/* Keep the gallery lightweight: the version list is static HTML generated
 * from versions.json, so only the optional colour-theme control needs JS. */
(() => {
  "use strict";

  const root = document.documentElement;
  const toggle = document.getElementById("themeToggle");
  const themes = ["", "alpine", "purple"];

  if (!toggle) return;

  toggle.addEventListener("click", () => {
    const current = root.getAttribute("data-theme") || "";
    const index = themes.indexOf(current);
    const next = themes[(index + 1) % themes.length];

    if (next) root.setAttribute("data-theme", next);
    else root.removeAttribute("data-theme");
  });
})();
