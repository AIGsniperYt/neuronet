// Shared promise-based modal dialogs (confirm / prompt / alert / choice).
// All dialogs use the modal and button styles defined by the NeuroNet shell.

let root = null;

function ensureRoot() {
  if (root) return root;
  root = document.createElement("div");
  root.id = "nnDialogRoot";
  root.className = "modal-overlay";
  root.style.display = "none";
  root.style.zIndex = "10021";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `
    <div id="nnDialogBox" class="modal-content" role="dialog" aria-modal="true" aria-labelledby="nnDialogMsg">
      <div id="nnDialogStandard">
        <p id="nnDialogMsg" class="modal-desc"></p>
        <input id="nnDialogInput" type="text" autocomplete="off" style="display:none;width:100%;margin:0 0 16px;padding:10px 12px;border:1px solid var(--glass-border);border-radius:10px;background:var(--field-surface);color:var(--text-main);font:inherit;" />
        <div id="nnDialogActions" class="modal-actions"></div>
      </div>
      <div id="nnDialogChoice" hidden>
        <h3 id="nnChoiceTitle" class="modal-title"></h3>
        <p id="nnChoiceDescription" class="modal-desc"></p>
        <p id="nnChoiceDetails" class="modal-desc"></p>
        <div id="nnChoiceActions" class="modal-actions"></div>
      </div>
    </div>`;
  document.body.appendChild(root);
  return root;
}

function openRoot() {
  root.setAttribute("aria-hidden", "false");
  root.style.display = "flex";
}

function cleanup() {
  if (!root) return;
  root.style.display = "none";
  root.setAttribute("aria-hidden", "true");
}

function resetDialogLayout() {
  ensureRoot();
  const standard = document.getElementById("nnDialogStandard");
  const choice = document.getElementById("nnDialogChoice");
  standard.hidden = false;
  choice.hidden = true;
  document.getElementById("nnDialogBox").classList.remove("nn-choice-dialog");
  document.getElementById("nnDialogBox").setAttribute("aria-labelledby", "nnDialogMsg");
  document.getElementById("nnDialogBox").removeAttribute("aria-describedby");
}

function show({ message, prompt, okLabel, okClass, cancel, cancelLabel }) {
  resetDialogLayout();
  const msg = document.getElementById("nnDialogMsg");
  const input = document.getElementById("nnDialogInput");
  const actions = document.getElementById("nnDialogActions");
  msg.textContent = message;
  msg.style.whiteSpace = "pre-line";
  input.style.display = prompt ? "" : "none";
  if (prompt) input.value = prompt.initial || "";
  actions.replaceChildren();

  return new Promise((resolve) => {
    const btnOK = document.createElement("button");
    btnOK.type = "button";
    btnOK.className = okClass === "danger" ? "btn btn-danger" :
      okClass === "primary" ? "btn primary" : "btn";
    btnOK.textContent = okLabel || "OK";

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "btn";
    btnCancel.textContent = cancelLabel || "Cancel";

    const onCancel = () => finalize(prompt ? null : false);
    const onOK = () => finalize(prompt ? (input.value ?? "") : true);
    const onKey = (event) => {
      if (event.key === "Enter" && prompt) onOK();
      else if (event.key === "Escape") onCancel();
    };
    const onOverlay = (event) => {
      if (event.target === root) onCancel();
    };
    const detach = () => {
      btnOK.removeEventListener("click", onOK);
      btnCancel.removeEventListener("click", onCancel);
      root.removeEventListener("click", onOverlay);
      document.removeEventListener("keydown", onKey);
    };
    function finalize(value) {
      cleanup();
      detach();
      resolve(value);
    }

    btnOK.addEventListener("click", onOK);
    if (cancel !== false) {
      btnCancel.addEventListener("click", onCancel);
      actions.appendChild(btnCancel);
    }
    actions.appendChild(btnOK);
    root.addEventListener("click", onOverlay);
    document.addEventListener("keydown", onKey);
    openRoot();
    if (prompt) setTimeout(() => { input.focus(); input.select(); }, 0);
    else btnOK.focus();
  });
}

function showChoice({ title, description, details = [], note = "", options }) {
  if (!Array.isArray(options) || options.length < 2) {
    throw new Error("A choice dialog requires at least two options.");
  }
  resetDialogLayout();
  const standard = document.getElementById("nnDialogStandard");
  const choice = document.getElementById("nnDialogChoice");
  const box = document.getElementById("nnDialogBox");
  standard.hidden = true;
  choice.hidden = false;
  box.classList.add("nn-choice-dialog");
  box.setAttribute("aria-labelledby", "nnChoiceTitle");
  box.setAttribute("aria-describedby", "nnChoiceDescription");

  document.getElementById("nnChoiceTitle").textContent = title || "Choose an option";
  document.getElementById("nnChoiceDescription").textContent = description || "";

  const detailElement = document.getElementById("nnChoiceDetails");
  detailElement.replaceChildren();
  for (const [index, detail] of details.entries()) {
    if (index) detailElement.append(document.createElement("br"), document.createElement("br"));
    if (detail?.title) {
      const heading = document.createElement("strong");
      heading.textContent = detail.title + ": ";
      detailElement.appendChild(heading);
    }
    detailElement.appendChild(document.createTextNode(String(detail?.description || "")));
  }
  if (note) {
    if (details.length) detailElement.append(document.createElement("br"), document.createElement("br"));
    detailElement.appendChild(document.createTextNode(note));
  }
  detailElement.hidden = details.length === 0 && !note;

  const actions = document.getElementById("nnChoiceActions");
  actions.replaceChildren();
  const buttons = options.map((option) => {
    if (typeof option?.value !== "string" || !option.value ||
        typeof option?.label !== "string" || !option.label) {
      throw new Error("Every choice option needs a value and label.");
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = option.primary ? "btn primary" : "btn";
    button.setAttribute("aria-label", option.label);

    if (typeof option.icon === "string" && /^fa-[a-z0-9-]+$/.test(option.icon)) {
      const icon = document.createElement("i");
      icon.classList.add("fa-solid", option.icon, "fa-fw");
      icon.setAttribute("aria-hidden", "true");
      button.appendChild(icon);
      button.appendChild(document.createTextNode(" "));
    }
    button.appendChild(document.createTextNode(option.label));
    return button;
  });

  return new Promise((resolve) => {
    const finalize = (value) => {
      cleanup();
      detach();
      resolve(value);
    };
    const detach = () => {
      for (const button of buttons) button.removeEventListener("click", button._nnChoose);
      root.removeEventListener("click", onOverlay);
      document.removeEventListener("keydown", onKey);
    };
    const onOverlay = (event) => {
      // This is a required retention choice; clicking outside does not choose
      // either option or silently select the data-deleting guest mode.
      if (event.target === root) event.preventDefault();
    };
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

    buttons.forEach((button, index) => {
      button._nnChoose = () => finalize(options[index].value);
      button.addEventListener("click", button._nnChoose);
      actions.appendChild(button);
    });
    root.addEventListener("click", onOverlay);
    document.addEventListener("keydown", onKey);
    openRoot();
    buttons[0].focus();
  });
}

export const dialog = {
  confirm: (message, okLabel = "OK", okClass = "primary", cancelLabel) =>
    show({ message, okLabel, okClass, cancelLabel }),
  prompt: (message, initial = "") => show({ message, prompt: true, initial }),
  alert: (message) => show({ message, cancel: false }),
  choose: (options) => showChoice(options)
};
