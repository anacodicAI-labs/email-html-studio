# Gmail HTML Studio

> Built and maintained by **Varanjot Singh** — Applied AI Researcher at AnacodicAI Labs.
> [LinkedIn](https://www.linkedin.com/in/varandhillon/)

A tiny Chrome extension that lets you paste raw email **HTML** and inject the
**rendered** version straight into a webmail compose window.

Most webmail compose boxes won't accept raw HTML — paste code and you just see
code. HTML Studio adds a small panel where you paste your HTML, click a button,
and the designed email (tables, inline CSS, buttons, hosted images) appears in
the compose body, ready to send.

No build step. No npm. No permissions beyond running on the webmail sites listed
below. One file of logic.

## Supported webmail providers

- Gmail (`mail.google.com`)
- Outlook on the web (`outlook.live.com`, `outlook.office.com`, `outlook.office365.com`)
- Yahoo Mail (`mail.yahoo.com`)
- Titan Email (`*.titan.email`, e.g. `secureserver.titan.email`)
- Zoho Mail (`mail.zoho.com`)
- Proton Mail (`mail.proton.me`)
- AOL Mail (`mail.aol.com`)
- Yandex Mail (`mail.yandex.com`)
- GMX (`www.gmx.com`)

Some of these (Titan, Zoho, and others built on TinyMCE/CKEditor-style editors)
render the rich-text compose box inside a same-origin `<iframe>` rather than
directly in the page like Gmail does. The extension runs in every frame and
relays the inject request via `postMessage` so it reaches whichever frame
actually holds the editor.

Not supported: providers where the mail UI shares a domain with unrelated apps
(e.g. iCloud Mail lives under `icloud.com` alongside Photos/Drive), since a
host permission there would run the extension everywhere on that domain.

---

## Install (Load unpacked)

This extension is not on the Chrome Web Store — you load it from the folder.

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (toggle, top-right).
3. Click **Load unpacked**.
4. Select **this repository's root folder** (the one containing `manifest.json`).
5. Open [Gmail](https://mail.google.com) and refresh the tab.

A dark **HTML → Compose** panel appears at the top-right, below the Gmail header.

> After editing any file, click **Reload** on `chrome://extensions`, then
> hard-refresh Gmail (`Cmd/Ctrl + Shift + R`).

---

## Use

1. Click **Compose** in Gmail to open a new message.
2. Paste your email HTML into the panel's text box (inline CSS works best).
3. Click **Inject into compose** — the rendered email fills the compose body.
4. Add your subject and recipients, send yourself a **test first**, then send.

There's a generic starting template in `examples/sample-email.html` you can paste
to see how it works.

Buttons:
- **Inject into compose** — applies your HTML to the active compose body.
- **Copy HTML** — copies the editor contents to your clipboard.

The panel is draggable (grab the title bar) and collapsible (the `−` button).

---

## Writing HTML that survives Gmail

Gmail strips a lot. For reliable rendering:

- Use **inline CSS** (`style="..."`) instead of `<style>` blocks where possible.
- Use **tables** for layout, not flexbox/grid.
- Images must be **hosted at a public `https://` URL** — Gmail can't show local
  files, and it strips `data:` URIs. Verify an image URL by opening it in an
  incognito tab; if it loads there, it loads in Gmail.
- Keep the layout to ~600px wide.

---

## If the panel doesn't appear

- Confirm the extension is **enabled** on `chrome://extensions`, click **Reload**,
  then hard-refresh Gmail.
- Use Gmail in a normal browser tab (the panel mounts on the top frame only).
- If **Inject into compose** says it can't find the body, click inside the
  message area once and try again. Gmail's DOM changes over time.

### No-extension fallback

You don't strictly need the extension. Open your `.html` file in a browser to see
the rendered email, select all (`Cmd/Ctrl + A`), copy, and paste into Gmail
compose — Gmail keeps most of the styling. The extension just makes this cleaner
and repeatable.

---

## Privacy

The extension runs **only** on the webmail domains listed above. It requests no
permissions, makes no network requests, and sends no data anywhere. Everything
happens locally in your browser.

---

## Project layout

```
gmail-html-studio/
├── manifest.json          # extension manifest (Load unpacked points at this folder)
├── content.js             # the panel + Gmail compose injection logic
├── examples/
│   └── sample-email.html  # a generic demo email to try the tool
├── README.md
├── LICENSE
└── .gitignore
```

---

## Author

I built Gmail HTML Studio to make sending hand-coded HTML emails through Gmail
painless — paste the markup, inject it into compose, done. Feedback and pull
requests are welcome.

**Varanjot Singh** — Applied AI Researcher, AnacodicAI Labs
[LinkedIn](https://www.linkedin.com/in/varandhillon/)

## License

MIT — see [LICENSE](LICENSE).
