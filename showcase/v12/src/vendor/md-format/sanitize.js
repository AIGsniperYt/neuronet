/* ============================================================================
 * sanitize.js — make rendered HTML safe to inject into the host page.
 * ----------------------------------------------------------------------------
 * md-format deliberately passes raw HTML through (see renderers.js). That is
 * useful for authors, but a host that renders stored Markdown into innerHTML
 * needs a safety boundary. This module is that boundary, kept in the library so
 * every host does not have to re-implement the same allow/deny rules.
 *
 * What it removes:
 *   - executable/embedded elements: script, style, iframe, object, embed, svg…
 *   - form controls, except task-list checkboxes
 *   - inline event handlers (onclick, onerror, …), srcdoc, action, formaction
 *   - dangerous URL schemes (allows only http:, https:, mailto:, relative/#,
 *     and safe data:image/* on <img> src)
 *
 * It is intentionally DOM-based (browser only) and non-opinionated about
 * layout: classes, ids and data attributes survive.
 * ========================================================================== */

const REMOVE_TAGS =
    "script, style, iframe, object, embed, svg, math, base, button, video, audio, source, track, link, meta, form, textarea, select, foreignobject, noscript";

const URL_ATTRS = new Set(["href", "src", "xlink:href", "poster", "formaction", "action"]);

function isSafeUrl(raw, { allowDataImage = false } = {}) {
    // Strip ASCII control chars and whitespace before checking the scheme so
    // obfuscations like "java\tscript:" or " javascript:" cannot bypass checks.
    const compact = String(raw ?? "").replace(/[\u0000-\u0020\u007f]+/g, "");
    if (!compact) return true;
    if (compact.startsWith("#") || compact.startsWith("/") || compact.startsWith("./") || compact.startsWith("../")) {
        return true;
    }
    const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(compact);
    if (!schemeMatch) return true; // relative path without scheme
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === "http" || scheme === "https" || scheme === "mailto") return true;
    if (allowDataImage && scheme === "data") {
        return /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(compact);
    }
    return false;
}

export function sanitizeHtml(html, opts = {}) {
    const allowCheckboxes = opts.allowCheckboxes !== false;
    const template = document.createElement("template");
    template.innerHTML = String(html ?? "");

    template.content.querySelectorAll(REMOVE_TAGS).forEach((node) => node.remove());

    template.content.querySelectorAll("input").forEach((node) => {
        const type = String(node.getAttribute("type") || "").toLowerCase();
        if (!allowCheckboxes || type !== "checkbox") {
            node.remove();
            return;
        }
        // Task checkboxes are display-only; keep just the state attributes.
        [...node.attributes].forEach((attr) => {
            if (!["type", "checked", "disabled"].includes(attr.name.toLowerCase())) {
                node.removeAttribute(attr.name);
            }
        });
    });

    template.content.querySelectorAll("*").forEach((node) => {
        const tag = node.tagName.toLowerCase();
        [...node.attributes].forEach((attr) => {
            const name = attr.name.toLowerCase();
            if (name.startsWith("on") || name === "srcdoc") {
                node.removeAttribute(attr.name);
                return;
            }
            if (URL_ATTRS.has(name)) {
                const allowDataImage = tag === "img" && name === "src";
                if (!isSafeUrl(attr.value, { allowDataImage })) {
                    node.removeAttribute(attr.name);
                }
            }
        });
    });

    return template.innerHTML;
}
