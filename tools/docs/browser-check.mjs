#!/usr/bin/env node
/**
 * @file Browser pass — `node tools/docs/browser-check.mjs [base-url]`.
 * @module tools/docs/browser-check
 * @license GPL-3.0-only
 *
 * The one check the build cannot make. Everything the pipeline produces is
 * HTML, but the runner, the search and the sizing protocol are client code: a
 * page can be perfect in the file and broken in the browser, and did — the
 * search field built its result hrefs without the page's own prefix, which no
 * file-level gate could see.
 *
 * It drives headless Chromium through `@nakednous/scholion/probe` — the
 * transport the sites share — and states only its own flags, and reports, per
 * page:
 *
 *   - console errors raised by the page or by a sketch's frame;
 *   - a sketch frame that never got sized (the p5 canvas would stay 1×1);
 *   - a video shortcode that does not play: the poster must link to the watch
 *     page and must become the in-page player when it is clicked;
 *   - the search field, on a nested page: type a query, click the first hit,
 *     and require the landing page to be the one the query names;
 *   - the editor, on a page with sketches: the package's bundle mounts one view
 *     per figure, hides its textarea, marks no fallback, draws its focus ring,
 *     and every `--cm-*` role it states clears 4.5:1 on the editor's own
 *     surface in both themes.
 *
 * The site must be served first, since the search index is fetched:
 *
 *     npm run build && npm run docs
 *     python3 -m http.server -d site 8000
 *     node tools/docs/browser-check.mjs http://127.0.0.1:8000/
 *
 * `CHROME` names the binary (default `chromium`, passed through as `CHROME_BIN`),
 * and `--disable-gpu` is this site's: sizing a canvas and styling a ring need no
 * GPU. Extensions are off: a
 * system-wide entry (`plasma-browser-integration`) would otherwise load its
 * native host, which aborts without a display. Exit 1 on any failure.
 */

import { launch, sleep } from '@nakednous/scholion/probe';

const base = (process.argv[2] ?? 'http://127.0.0.1:8000/').replace(/\/$/, '');
/** Pages that exercise each shape: a sketch, a listing, a folder page, search. */
const checks = [
  { path: 'docs/properties/read_write/width/', sketch: true, editor: true },
  { path: 'docs/mutators/rand/rand_times/', sketch: true, domText: true, uses: true },
  { path: 'docs/mutators/record_placement/', sketch: true, editor: true, uses: true },
  { path: 'docs/reference/host/', terms: 60 },
  { path: 'docs/reference/quadrille_surface/', terms: 40 },
  { path: 'docs/p5_functions/create_quadrille/create_quadrille_FEN/', sketch: true, video: true },
  { path: 'docs/algebra/merge/', sketch: true, footnotes: true },
  { path: 'docs/mutators/fill/', folder: true },
  { path: 'docs/accessors/queries/pick/', sketch: true, editor: true, uses: true },
  { path: 'docs/properties/read_only/mouse_row/', sketch: true, editor: true, uses: true },
  { path: 'docs/properties/read_only/mouse_col/', sketch: true, editor: true, uses: true },
];

// The transport is @nakednous/scholion/probe: one Chromium, one CDP session and
// the calls a page needs. This site states only its own flags — no GPU is needed
// to size a canvas or style a ring, and the tall window fits the longest sketch —
// and its own reporting, below.
if (process.env.CHROME && !process.env.CHROME_BIN) process.env.CHROME_BIN = process.env.CHROME;
const browser = await launch({ flags: ['--disable-gpu', '--hide-scrollbars'], profilePrefix: 'p5q-browser-', width: 1400, height: 1600 });
const evaluate = (expression) => browser.evaluate(expression);

/** The run's console errors, drained from the session's own event stream. */
const consoleErrors = [];
function drainEvents() {
  for (const msg of browser.events.splice(0)) {
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      consoleErrors.push(d.exception?.description ?? d.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  }
}

const failures = [];
const fail = (page, msg) => { failures.push(`${page}  ${msg}`); };

/** `#rgb` / `#rrggbb` / `rgb(…)` → `[r, g, b]`. */
function channels(css) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(css).trim());
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  return (String(css).match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map(Number);
}

/** WCAG contrast ratio between two colours. */
function contrast(a, b) {
  const lum = (css) => {
    const [r, g, bl] = channels(css);
    const f = (c) => c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4;
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [la, lb] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
}

for (const check of checks) {
  drainEvents();
  consoleErrors.length = 0;
  await browser.navigate(`${base}/${check.path}`);
  await sleep(2500);
  if (await evaluate('document.readyState') !== 'complete') { fail(check.path, 'did not load'); continue; }

  // A frame that never got sized is a sketch the reader cannot see. The runner
  // mounts when a figure nears the viewport, so the check scrolls first and
  // then waits — the frame is created on intersection, not on load.
  if (check.sketch) {
    await evaluate(`document.querySelector('figure.example')?.scrollIntoView({ block: 'center' })`);
    let size = '';
    for (let i = 0; i < 16 && !size; i++) {
      await sleep(500);
      size = await evaluate(`document.querySelector('iframe.sketch')?.dataset.size || ''`);
    }
    if (!size) fail(check.path, 'sketch frame never mounted or never sized');

    // The canvas has to start at the frame's origin: a margin on p5's <main>
    // wrapper once showed as a blank strip along the sketch's top and left.
    const at = await evaluate(`(() => {
      const c = document.querySelector('iframe.sketch')?.contentDocument?.querySelector('canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top)];
    })()`);
    if (!at) fail(check.path, 'no canvas in the frame');
    else if (at[0] !== 0 || at[1] !== 0) fail(check.path, `canvas starts at (${at.join(', ')}), not the frame's origin`);
  }
  if (check.folder) {
    const kids = await evaluate(`document.querySelectorAll('.children h3').length`);
    if (!kids) fail(check.path, 'no child anchors on a directory page');
  }
  // p5's DOM helpers (createP, createDiv) put text beside the canvas, on the
  // stage's own dark background: it has to be readable there.
  if (check.domText) {
    const info = await evaluate(`(() => {
      const f = document.querySelector('iframe.sketch');
      if (!f || !f.contentDocument) return null;
      const d = f.contentDocument;
      const el = [...d.body.children].find((e) => e.tagName !== 'CANVAS');
      if (!el) return null;
      const w = f.contentWindow;
      return { text: el.textContent.trim().slice(0, 40),
               color: w.getComputedStyle(el).color,
               bg: w.getComputedStyle(d.body).backgroundColor };
    })()`);
    if (!info) fail(check.path, 'no DOM text beside the canvas to check');
    else {
      const ratio = contrast(info.color, info.bg);
      if (!(ratio >= 4.5)) fail(check.path, `DOM text "${info.text}" is ${info.color} on ${info.bg} (contrast ${ratio.toFixed(1)}:1)`);
    }
  }
  // The editor: the package's bundle, one view per figure, the box the sketch's
  // code sits in, its focus ring, and the token roles the site states.
  if (check.editor) {
    const editor = await evaluate(`(() => {
      const figure = document.querySelector('figure.example');
      const view = figure && figure.querySelector('.cm-editor');
      const textarea = figure && figure.querySelector('textarea.source');
      return {
        views: document.querySelectorAll('.cm-editor').length,
        fallback: document.querySelectorAll('figure.example[data-editor="fallback"]').length,
        hidden: textarea ? (textarea.hidden || getComputedStyle(textarea).display === 'none') : false,
        hasView: !!view,
      };
    })()`);
    if (!editor.hasView) fail(check.path, 'the editor did not mount');
    if (editor.fallback) fail(check.path, `${editor.fallback} figure(s) fell back to a bare textarea`);
    if (!editor.hidden) fail(check.path, 'the textarea is still visible under the editor');

    // The ring: `:has(.cm-content:focus-visible)` is what the theme draws it
    // from, and Chromium matches that on a real pointer press — not on a script's
    // `focus()`, which is not a user interaction. So the editor is clicked.
    let box = true;
    try { await browser.click('.cm-content'); } catch (_) { box = false; }
    if (!box) fail(check.path, 'no editor content to focus');
    else {
      await sleep(250);
      const ring = await evaluate(`(() => {
        const view = document.querySelector('.cm-editor');
        const css = getComputedStyle(view);
        return { width: css.outlineWidth, style: css.outlineStyle, color: css.outlineColor };
      })()`);
      if (!ring || ring.style === 'none' || parseFloat(ring.width) < 2) {
        fail(check.path, `the editor drew no focus ring (${JSON.stringify(ring)})`);
      }
    }

    // Every role the site states, against the editor's own surface, in both
    // themes. A custom property's value is not resolved until something uses it,
    // so each role is read through an element that does.
    const tokens = ['keyword', 'atom', 'builtin', 'tag', 'def', 'type', 'string', 'string-2',
      'variable-2', 'property', 'operator', 'number', 'comment', 'invalid'];
    for (const theme of ['light', 'dark']) {
      const measured = await evaluate(`(() => {
        const root = document.documentElement;
        const was = root.dataset.theme;
        root.dataset.theme = ${JSON.stringify(theme)};
        const probe = document.createElement('div');
        probe.style.display = 'none';
        document.body.appendChild(probe);
        const read = (prop) => { probe.style.color = prop; return getComputedStyle(probe).color; };
        const surface = read('var(--bg-2)');
        const roles = ${JSON.stringify(tokens)}.map((name) => [name, read('var(--cm-' + name + ')')]);
        probe.remove();
        root.dataset.theme = was;
        return { roles, surface };
      })()`);
      for (const [name, value] of measured.roles) {
        if (!value) continue;                       // the sheet states only the roles it states
        const ratio = contrast(value, measured.surface);
        if (!(ratio >= 4.5)) fail(check.path, `--cm-${name} is ${value} on ${measured.surface} in ${theme} (${ratio.toFixed(2)}:1)`);
      }
    }
  }
  // The generated tables: a page with a directive must carry its rows.
  if (check.terms) {
    const rows = await evaluate(`document.querySelectorAll('.terms tr[id]').length`);
    if (rows < check.terms) fail(check.path, `${rows} term row(s), expected at least ${check.terms}`);
  }
  // The per-page block at the foot of a page that carries sketches.
  if (check.uses) {
    const names = await evaluate(`document.querySelectorAll('.uses dd code').length`);
    if (!names) fail(check.path, 'no "what this page uses" block');
  }
  if (check.footnotes) {
    const notes = await evaluate(`document.querySelectorAll('.footnotes li').length`);
    if (!notes) fail(check.path, 'footnotes did not render');
  }
  drainEvents();
  for (const err of consoleErrors) fail(check.path, `console: ${err.split('\n')[0]}`);

  // The shortcode: a poster that links out, which `assets/video.js` upgrades to
  // the in-page player. The click is the assertion — a page ships no frame, so
  // what reaches YouTube is the reader's request, and the upgrade is invisible
  // to every file-level gate. After the console check on purpose: the frame's
  // own noise is the reader's, not the page's.
  if (check.video) {
    const poster = await evaluate(`(() => {
      const a = document.querySelector('.video .play');
      return a && { href: a.href, img: !!a.querySelector('img') };
    })()`);
    if (!poster) fail(check.path, 'no video poster');
    else if (!poster.img) fail(check.path, 'the video poster carries no thumbnail');
    else if (!/youtube\.com\/watch\?v=/.test(poster.href)) fail(check.path, `the poster links to ${poster.href}`);
    await evaluate(`document.querySelector('.video .play')?.click()`);
    await sleep(400);
    const player = await evaluate(`document.querySelector('.video iframe')?.src || ''`);
    if (!player.includes('youtube-nocookie.com/embed/')) {
      fail(check.path, `the poster did not become a player (${player || 'no frame'})`);
    }
  }

  // The search: only from a nested page, where a missing prefix shows.
  if (check.path.includes('/width/')) {
    for (const [query, expected] of [['sort', 'docs/visual_algorithms/sort/'], ['ring', 'docs/accessors/instance_creators/ring/'], ['reach', 'docs/accessors/queries/reach/'], ['recordPlacement', 'docs/mutators/record_placement/']]) {
      await evaluate(`(() => { const f = document.querySelector('.sidebar .search');
        f.focus(); f.value = ${JSON.stringify(query)};
        f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await sleep(800);
      // The entry that names the page must be the first hit: a summary match
      // outranking a title is a search bug, not a test to relax.
      const hit = await evaluate(`(() => { const a = document.querySelector('.sidebar .results a');
        return a && a.href; })()`);
      if (!hit) { fail(check.path, `search "${query}" returned nothing`); continue; }
      if (!hit.includes(`/${expected}`)) fail(check.path, `search "${query}" → ${hit}, expected …/${expected}`);
      await evaluate(`document.querySelector('.sidebar .results a').click()`);
      await sleep(1200);
      const landed = await evaluate('location.pathname');
      if (!landed.includes(`/${expected}`)) fail(check.path, `search "${query}" landed on ${landed}`);
      await browser.navigate(`${base}/${check.path}`);
      await sleep(1500);
    }
  }
}

await browser.close();
if (failures.length) {
  for (const f of failures) console.error(`[check] ${f}`);
  console.error(`[check] ${failures.length} failure(s) against ${base}`);
  process.exit(1);
}
console.log(`[check] ${checks.length} page(s), search clicks and sketch frames: all good against ${base}`);
// The report is complete.
process.exit(0);
