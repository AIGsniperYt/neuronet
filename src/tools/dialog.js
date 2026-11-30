// Shared promise-based modal dialogs (confirm / prompt / alert / choice).
// Replaces native window.confirm / window.prompt / window.alert everywhere.

let root = null;

function ensureRoot() {
  if (root) return root;
  root = document.createElement("div");
  root.id = "nnDialogRoot";
  root.innerHTML =
    `<style>
      #nnDialogRoot{position:fixed;inset:0;z-index:200;display:none;align-items:center;justify-content:center;padding:18px;}
      #nnDialogRoot.open{display:flex;}
      #nnDialogOverlay{position:absolute;inset:0;background:rgba(4,10,16,.62);backdrop-filter:blur(5px);}
      #nnDialogBox{position:relative;width:min(440px,100%);max-height:calc(100dvh - 36px);overflow:auto;background:linear-gradient(145deg,var(--panel-strong,#242424),var(--bg-2));border:1px solid var(--glass-border);border-radius:18px;padding:22px;
        box-shadow:0 24px 80px rgba(0,0,0,.36);color:var(--text-main);animation:nn-dialog-in .18s ease-out;}
      @keyframes nn-dialog-in{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      #nnDialogStandard[hidden],#nnDialogChoice[hidden]{display:none!important;}
      #nnDialogMsg{font-size:.95rem;color:var(--text-main);margin:0 0 6px;line-height:1.5;white-space:pre-line;}
      #nnDialogInput{width:100%;box-sizing:border-box;margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--glass-border);
        background:rgba(var(--overlay-rgb),.05);color:var(--text-main);font:inherit;font-size:max(16px,.9rem);}
      #nnDialogActions{display:flex;gap:10px;justify-content:flex-end;margin-top:18px;}
      .nn-dialog-btn{border:1px solid var(--glass-border);background:rgba(var(--overlay-rgb),.06);color:var(--text-main);padding:8px 16px;border-radius:10px;font:inherit;font-size:.85rem;cursor:pointer;}
      .nn-dialog-btn:hover{background:rgba(var(--overlay-rgb),.12);}
      .nn-dialog-btn.primary{background:var(--accent,#2cffb3);border-color:transparent;color:var(--accent-contrast);font-weight:600;}
      .nn-dialog-btn.danger{background:#ff8c8c;border-color:transparent;color:#2a0000;font-weight:600;}

      #nnDialogBox.nn-choice-dialog{width:min(570px,100%);padding:clamp(20px,4vw,30px);border-radius:22px;}
      .nn-choice-eyebrow{display:flex;align-items:center;gap:9px;color:var(--accent);font-size:.72rem;font-weight:750;letter-spacing:.13em;text-transform:uppercase;margin-bottom:13px;}
      .nn-choice-eyebrow:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 12px var(--accent-soft);}
      .nn-choice-title{font-size:clamp(1.35rem,4vw,1.7rem);font-weight:700;letter-spacing:-.035em;line-height:1.18;margin:0 0 8px;color:var(--text-main);}
      .nn-choice-description{font-size:.94rem;line-height:1.55;color:var(--text-muted);margin:0 0 21px;max-width:48ch;}
      .nn-choice-options{display:grid;gap:11px;}
      .nn-choice-option{appearance:none;display:grid;grid-template-columns:44px minmax(0,1fr) 18px;align-items:start;gap:13px;width:100%;padding:16px;text-align:left;
        border:1px solid var(--glass-border);border-radius:15px;background:rgba(var(--overlay-rgb),.035);color:var(--text-main);font:inherit;cursor:pointer;transition:border-color .16s ease,background .16s ease,transform .16s ease,box-shadow .16s ease;}
      .nn-choice-option:hover{transform:translateY(-1px);border-color:rgba(var(--accent-rgb),.55);background:rgba(var(--accent-rgb),.055);}
      .nn-choice-option:focus-visible{outline:2px solid var(--accent);outline-offset:3px;}
      .nn-choice-option[data-recommended="true"]{border-color:rgba(var(--accent-rgb),.48);background:rgba(var(--accent-rgb),.055);}
      .nn-choice-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:12px;background:rgba(var(--accent-rgb),.12);color:var(--accent);font-size:1.3rem;font-weight:700;}
      .nn-choice-option[data-tone="warning"] .nn-choice-icon{background:rgba(218,151,55,.13);color:var(--warning,#d99b38);}
      .nn-choice-copy{min-width:0;}
      .nn-choice-heading{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 5px;font-size:1rem;font-weight:700;line-height:1.3;}
      .nn-choice-tag{display:inline-flex;align-items:center;border-radius:999px;padding:3px 7px;background:rgba(var(--accent-rgb),.13);color:var(--accent);font-size:.66rem;line-height:1.25;font-weight:750;letter-spacing:.045em;text-transform:uppercase;}
      .nn-choice-option[data-tone="warning"] .nn-choice-tag{background:rgba(218,151,55,.14);color:var(--warning,#d99b38);}
      .nn-choice-text{font-size:.85rem;line-height:1.48;color:var(--text-muted);margin:0;}
      .nn-choice-detail{font-size:.78rem;line-height:1.4;color:var(--text-muted);margin:8px 0 0;padding-top:8px;border-top:1px solid var(--glass-border);}
      .nn-choice-arrow{align-self:center;color:var(--text-muted);font-size:1.1rem;transition:transform .16s ease,color .16s ease;}
      .nn-choice-option:hover .nn-choice-arrow{transform:translateX(3px);color:var(--accent);}
      .nn-choice-footer{display:flex;align-items:flex-start;gap:9px;margin-top:17px;padding:12px 13px;border-radius:12px;background:rgba(var(--overlay-rgb),.035);color:var(--text-muted);font-size:.77rem;line-height:1.48;}
      .nn-choice-footer-mark{flex:none;color:var(--warning,#d99b38);font-weight:800;}
      @media(max-width:480px){
        #nnDialogRoot{padding:12px;}
        #nnDialogBox.nn-choice-dialog{max-height:calc(100dvh - 24px);padding:19px;border-radius:18px;}
        .nn-choice-option{grid-template-columns:38px minmax(0,1fr) 14px;gap:10px;padding:13px;}
        .nn-choice-icon{width:36px;height:36px;border-radius:10px;}
      }
      @media(prefers-reduced-motion:reduce){#nnDialogBox{animation:none}.nn-choice-option,.nn-choice-arrow{transition:none}}
    </style>
    <div id="nnDialogOverlay"></div>
    <div id="nnDialogBox" role="dialog" aria-modal="true" aria-labelledby="nnDialogMsg">
      <div id="nnDialogStandard">
        <p id="nnDialogMsg"></p>
        <input id="nnDialogInput" type="text" style="display:none;" />
        <div id="nnDialogActions"></div>
      </div>
      <div id="nnDialogChoice" hidden>
        <div class="nn-choice-eyebrow" id="nnChoiceEyebrow"></div>
        <h2 class="nn-choice-title" id="nnChoiceTitle"></h2>
        <p class="nn-choice-description" id="nnChoiceDescription"></p>
        <div class="nn-choice-options" id="nnChoiceOptions"></div>
        <div class="nn-choice-footer" id="nnChoiceFooter" hidden>
          <span class="nn-choice-footer-mark" aria-hidden="true">!</span>
          <span id="nnChoiceFooterText"></span>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);
  return root;
}

function cleanup() {
  if (root) {
    root.classList.remove("open");
    root.setAttribute("aria-hidden", "true");
  }
}

function show({ message, prompt, okLabel, okClass, cancel, cancelLabel }) {
  ensureRoot();
  const standard = document.getElementById("nnDialogStandard");
  const choice = document.getElementById("nnDialogChoice");
  const box = document.getElementById("nnDialogBox");
  standard.hidden = false;
  choice.hidden = true;
  box.classList.remove("nn-choice-dialog");
  box.setAttribute("aria-labelledby", "nnDialogMsg");
  box.removeAttribute("aria-describedby");
  const msg = document.getElementById("nnDialogMsg");
  const input = document.getElementById("nnDialogInput");
  const actions = document.getElementById("nnDialogActions");
  msg.textContent = message;
  input.style.display = prompt ? "" : "none";
  if (prompt) input.value = prompt.initial || "";
  actions.innerHTML = "";
  return new Promise((resolve) => {
    const btnOK = document.createElement("button");
    btnOK.className = "nn-dialog-btn " + (okClass || "primary");
    btnOK.textContent = okLabel || "OK";
    const btnCancel = document.createElement("button");
    btnCancel.className = "nn-dialog-btn";
    btnCancel.textContent = cancelLabel || "Cancel";

    const overlay = document.getElementById("nnDialogOverlay");
    const finalize = (val) => { cleanup(); resolve(val); detach(); };
    const onOK = () => finalize(prompt ? (input.value ?? "") : true);
    const onCancel = () => finalize(prompt ? null : false);
    const onKey = (e) => { if (e.key === "Enter" && prompt) onOK(); else if (e.key === "Escape") onCancel(); };
    const detach = () => {
      btnOK.removeEventListener("click", onOK);
      btnCancel.removeEventListener("click", onCancel);
      overlay.removeEventListener("click", onCancel);
      document.removeEventListener("keydown", onKey);
    };

    btnOK.addEventListener("click", onOK);
    if (cancel !== false) { btnCancel.addEventListener("click", onCancel); actions.appendChild(btnCancel); }
    else btnOK.textContent = okLabel || "OK";
    actions.appendChild(btnOK);
    overlay.addEventListener("click", onCancel);
    document.addEventListener("keydown", onKey);

    root.setAttribute("aria-hidden", "false");
    root.classList.add("open");
    if (prompt) setTimeout(() => { input.focus(); input.select(); }, 0);
    else btnOK.focus();
  });
}

function showChoice({ eyebrow = "DEVICE SETUP", title, description, options, footer = "" }) {
  if (!Array.isArray(options) || options.length < 2) {
    throw new Error("A choice dialog requires at least two options.");
  }
  ensureRoot();
  const standard = document.getElementById("nnDialogStandard");
  const choice = document.getElementById("nnDialogChoice");
  const box = document.getElementById("nnDialogBox");
  standard.hidden = true;
  choice.hidden = false;
  box.classList.add("nn-choice-dialog");
  box.setAttribute("aria-labelledby", "nnChoiceTitle");
  box.setAttribute("aria-describedby", "nnChoiceDescription");

  document.getElementById("nnChoiceEyebrow").textContent = eyebrow;
  document.getElementById("nnChoiceTitle").textContent = title;
  document.getElementById("nnChoiceDescription").textContent = description;
  document.getElementById("nnChoiceFooter").hidden = !footer;
  document.getElementById("nnChoiceFooterText").textContent = footer;

  const container = document.getElementById("nnChoiceOptions");
  container.innerHTML = "";
  const buttons = options.map((option) => {
    if (typeof option?.value !== "string" || !option.value) {
      throw new Error("Every choice dialog option requires a non-empty string value.");
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nn-choice-option";
    button.dataset.tone = option.tone || "default";
    button.dataset.recommended = String(!!option.recommended);
    button.setAttribute("aria-label", [option.title, option.description].filter(Boolean).join(". "));

    const icon = document.createElement("span");
    icon.className = "nn-choice-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = option.glyph || "•";

    const copy = document.createElement("span");
    copy.className = "nn-choice-copy";
    const heading = document.createElement("span");
    heading.className = "nn-choice-heading";
    const headingText = document.createElement("span");
    headingText.textContent = option.title || option.value;
    heading.appendChild(headingText);
    if (option.tag) {
      const tag = document.createElement("span");
      tag.className = "nn-choice-tag";
      tag.textContent = option.tag;
      heading.appendChild(tag);
    }
    const descriptionText = document.createElement("span");
    descriptionText.className = "nn-choice-text";
    descriptionText.textContent = option.description || "";
    copy.append(heading, descriptionText);
    if (option.detail) {
      const detail = document.createElement("span");
      detail.className = "nn-choice-detail";
      detail.textContent = option.detail;
      copy.appendChild(detail);
    }

    const arrow = document.createElement("span");
    arrow.className = "nn-choice-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";

    button.append(icon, copy, arrow);
    return button;
  });

  const overlay = document.getElementById("nnDialogOverlay");
  return new Promise((resolve) => {
    const detach = () => {
      for (const button of buttons) button.removeEventListener("click", button._nnChoose);
      document.removeEventListener("keydown", onKey);
    };
    const finalize = (value) => { cleanup(); resolve(value); detach(); };
    for (let index = 0; index < buttons.length; index += 1) {
      const button = buttons[index];
      button._nnChoose = () => finalize(options[index].value);
      button.addEventListener("click", button._nnChoose);
      container.appendChild(button);
    }
    // This is a required setup decision. Escape and backdrop clicks do not
    // silently select a mode (especially the destructive guest option).
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        return;
      }
      if (event.key !== "Tab") return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    root.setAttribute("aria-hidden", "false");
    root.classList.add("open");
    buttons[0].focus();
  });
}

export const dialog = {
  confirm: (message, okLabel = "OK", okClass = "primary", cancelLabel) => show({ message, okLabel, okClass, cancelLabel }),
  prompt: (message, initial = "") => show({ message, prompt: true, initial }),
  alert: (message) => show({ message, cancel: false }),
  choose: (options) => showChoice(options)
};
