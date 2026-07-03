/**
 * HTML Studio — content script
 * Injects a shadow-DOM panel with an HTML editor and applies HTML to the compose body.
 *
 * Different webmail providers render the rich-text compose box differently:
 * Gmail/Outlook/Yahoo put a plain `contenteditable` div in the top document,
 * while others (Titan, Zoho, some TinyMCE/CKEditor-based editors) put it inside
 * a same-origin `<iframe>`. `all_frames: true` runs this script in every frame;
 * each frame finds its own compose target, and the top frame's panel broadcasts
 * the inject request via postMessage so an iframe-hosted editor can pick it up.
 */

const PANEL_ID = "gmail-html-studio-root";
const MSG_INJECT = "ghs-inject-html";
const MSG_ACK = "ghs-inject-ack";

const STARTER = `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#222;line-height:1.5;">
  <tr><td style="padding:16px;">
    <p style="margin:0 0 12px;">Hi there,</p>
    <p style="margin:0;">Use <strong>inline CSS</strong> for best results.</p>
  </td></tr>
</table>`;

function isVisible(el) {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

/** Bonus score for common "this is the message body" label patterns across providers. */
function labelScore(el) {
  const label = (
    el.getAttribute("aria-label") ||
    el.getAttribute("aria-labelledby") ||
    el.getAttribute("title") ||
    el.getAttribute("placeholder") ||
    el.id ||
    el.className ||
    ""
  ).toLowerCase();
  if (/message body|compose body|email body|mail body/.test(label)) return 3;
  if (/\bbody\b/.test(label)) return 2;
  if (/compose|editor|content|tinymce|cke_editable/.test(label)) return 1;
  return 0;
}

/**
 * Finds the most likely rich-text compose box in the current document.
 * Works generically across providers instead of relying on Gmail-only markup.
 * @returns {HTMLElement | null}
 */
function findComposeBody() {
  /** @type {HTMLElement | null} */
  let best = null;
  let bestScore = -Infinity;

  const dialogs = document.querySelectorAll('div[role="dialog"]');
  const scopes = dialogs.length ? Array.from(dialogs) : [document];

  for (const scope of scopes) {
    const candidates = scope.querySelectorAll(
      '[contenteditable="true"], [contenteditable=""], div[role="textbox"]',
    );
    for (const el of candidates) {
      if (!(el instanceof HTMLElement)) continue;
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      const area = r.width * r.height;
      const score = area + labelScore(el) * 50000;
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
  }

  return best;
}

/**
 * @param {HTMLElement} el
 * @param {string} html
 */
function injectHtmlIntoCompose(el, html) {
  el.focus();
  const sel = window.getSelection();
  if (sel) {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  let ok = false;
  try {
    document.execCommand("selectAll", false);
    ok = document.execCommand("insertHTML", false, html);
  } catch {
    ok = false;
  }

  if (!ok) {
    el.innerHTML = html;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/**
 * Every frame (top document and same-origin iframes) listens for inject
 * requests, since the rich-text editor may live inside an iframe instead of
 * the top document. Replies with an ack so the top frame's panel knows
 * whether the HTML actually landed somewhere.
 */
window.addEventListener("message", (event) => {
  if (!event.data || event.data.__ghs !== MSG_INJECT) return;
  const target = findComposeBody();
  const ok = !!target;
  if (target) injectHtmlIntoCompose(target, event.data.html);
  if (event.source && typeof event.source.postMessage === "function") {
    event.source.postMessage({ __ghs: MSG_ACK, ok }, "*");
  }
});

/**
 * Tries the local document first; if no compose box is found here (likely
 * because it lives inside a child iframe), broadcasts to all child frames
 * and waits briefly for one of them to ack.
 * @param {string} html
 * @param {(ok: boolean) => void} onResult
 */
function injectAcrossFrames(html, onResult) {
  const localTarget = findComposeBody();
  if (localTarget) {
    injectHtmlIntoCompose(localTarget, html);
    onResult(true);
    return;
  }

  if (window.frames.length === 0) {
    onResult(false);
    return;
  }

  let settled = false;
  function ackListener(event) {
    if (!event.data || event.data.__ghs !== MSG_ACK || !event.data.ok) return;
    settled = true;
    window.removeEventListener("message", ackListener);
    clearTimeout(timer);
    onResult(true);
  }
  window.addEventListener("message", ackListener);

  for (let i = 0; i < window.frames.length; i++) {
    try {
      window.frames[i].postMessage({ __ghs: MSG_INJECT, html }, "*");
    } catch {
      /* ignore unreachable frame */
    }
  }

  const timer = setTimeout(() => {
    if (!settled) {
      window.removeEventListener("message", ackListener);
      onResult(false);
    }
  }, 800);
}

/** Only the top window builds the floating panel UI. */
if (window.self !== window.top) {
  /* no-op: this frame instance only handles the message listener above */
} else {

function createPanel() {
  if (document.getElementById(PANEL_ID)) return;
  if (!document.body) return;

  const host = document.createElement("div");
  host.id = PANEL_ID;
  /** Host must not use `all: initial` — that resets display and can hide the panel */
  host.style.cssText =
    "display:block;position:fixed;top:0;left:0;width:0;height:0;margin:0;padding:0;border:0;z-index:2147483647;pointer-events:none;";

  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host { }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    .wrap {
      pointer-events: auto;
      position: fixed;
      top: 72px;
      right: 16px;
      width: min(440px, calc(100vw - 32px));
      max-height: calc(100vh - 96px);
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      background: #0f172a;
      color: #e2e8f0;
      border-radius: 10px;
      box-shadow: 0 12px 40px rgba(0,0,0,.4);
      border: 1px solid #334155;
      overflow: hidden;
    }
    .collapsed .body { display: none; }
    .collapsed.wrap {
      width: auto;
      max-height: none;
      min-width: 200px;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      background: #1e293b;
      border-bottom: 1px solid #334155;
      cursor: grab;
    }
    .head:active { cursor: grabbing; }
    .title { font-weight: 600; font-size: 14px; margin: 0; }
    .hint { font-size: 11px; color: #94a3b8; margin: 0 0 8px; line-height: 1.4; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; }
    button {
      cursor: pointer;
      border: none;
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 13px;
      font-weight: 500;
    }
    .btn-primary { background: #3b82f6; color: #fff; }
    .btn-primary:hover { background: #2563eb; }
    .btn-secondary { background: #334155; color: #e2e8f0; }
    .btn-secondary:hover { background: #475569; }
    .btn-ghost { background: transparent; color: #94a3b8; padding: 4px 8px; }
    .body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1; }
    textarea {
      width: 100%;
      min-height: 220px;
      flex: 1;
      resize: vertical;
      border: 1px solid #475569;
      border-radius: 6px;
      padding: 10px;
      font-family: ui-monospace, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      line-height: 1.45;
      background: #020617;
      color: #e2e8f0;
    }
    textarea:focus { outline: 2px solid #3b82f6; outline-offset: 0; }
    .status { font-size: 12px; min-height: 1.2em; }
    .status.ok { color: #4ade80; }
    .status.err { color: #f87171; }
  `;

  const wrap = document.createElement("div");
  wrap.className = "wrap";

  const head = document.createElement("div");
  head.className = "head";
  const title = document.createElement("p");
  title.className = "title";
  title.textContent = "HTML → Compose";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "btn-ghost";
  toggle.setAttribute("aria-expanded", "true");
  toggle.textContent = "−";
  head.appendChild(title);
  head.appendChild(toggle);

  const body = document.createElement("div");
  body.className = "body";

  const hint = document.createElement("p");
  hint.className = "hint";
  hint.innerHTML =
    "Open <strong>Compose</strong> first. Inline CSS &amp; https images work best. If inject fails, click in the message body and try again.";

  const ta = document.createElement("textarea");
  ta.value = STARTER;
  ta.spellcheck = false;

  const status = document.createElement("div");
  status.className = "status";

  const row = document.createElement("div");
  row.className = "row";

  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "btn-primary";
  apply.textContent = "Inject into compose";

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "btn-secondary";
  copy.textContent = "Copy HTML";

  row.appendChild(apply);
  row.appendChild(copy);

  body.appendChild(hint);
  body.appendChild(ta);
  body.appendChild(row);
  body.appendChild(status);

  wrap.appendChild(head);
  wrap.appendChild(body);
  shadow.appendChild(style);
  shadow.appendChild(wrap);

  let dx = 0;
  let dy = 0;
  let dragging = false;
  head.addEventListener("mousedown", (e) => {
    if (e.target === toggle) return;
    dragging = true;
    const rect = wrap.getBoundingClientRect();
    wrap.style.position = "fixed";
    wrap.style.left = `${rect.left}px`;
    wrap.style.top = `${rect.top}px`;
    wrap.style.right = "auto";
    wrap.style.width = `${rect.width}px`;
    dx = e.clientX - rect.left;
    dy = e.clientY - rect.top;
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    wrap.style.left = `${e.clientX - dx}px`;
    wrap.style.top = `${e.clientY - dy}px`;
  });
  window.addEventListener("mouseup", () => {
    dragging = false;
  });

  toggle.addEventListener("click", () => {
    const collapsed = wrap.classList.toggle("collapsed");
    toggle.textContent = collapsed ? "+" : "−";
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  });

  apply.addEventListener("click", () => {
    status.textContent = "";
    status.className = "status";
    const html = ta.value;
    try {
      injectAcrossFrames(html, (ok) => {
        if (ok) {
          status.textContent = "Injected. Review before sending.";
          status.classList.add("ok");
        } else {
          status.textContent = "Could not find compose body. Open Compose, click in the message area, and try again.";
          status.classList.add("err");
        }
      });
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
      status.classList.add("err");
    }
  });

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(ta.value);
      status.textContent = "Copied to clipboard.";
      status.className = "status ok";
    } catch {
      status.textContent = "Copy failed.";
      status.className = "status err";
    }
  });
}

function boot() {
  function tryMount() {
    if (!document.body) return;
    createPanel();
  }

  tryMount();
  if (document.getElementById(PANEL_ID)) return;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tryMount, { once: true });
  }

  const waitBody = new MutationObserver(() => {
    if (document.body && !document.getElementById(PANEL_ID)) {
      createPanel();
      if (document.getElementById(PANEL_ID)) waitBody.disconnect();
    }
  });
  waitBody.observe(document.documentElement, { childList: true, subtree: true });

  /** Gmail’s SPA can remove our node; re-mount periodically if missing */
  setInterval(() => {
    if (document.body && !document.getElementById(PANEL_ID)) {
      createPanel();
    }
  }, 3000);
}

boot();
}
