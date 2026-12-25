// What drive.mjs puts into the page before the game starts: eyes and ears for somebody who plays from the command line.
// The function is handed to the browser as text, so it may use nothing from outside.

export function eyes({ pad }) {
  const D = window.__drive = { ours: false, news: [], sounds: {}, seen: new Map(), pad: null };

  // ── standing still between two commands: no pictures are drawn, everything else goes on, as in a tab in the background ──
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), parked = new Map();
  let held = false, ids = 1e9;
  window.requestAnimationFrame = cb => { if (!held) return raf(cb); parked.set(++ids, cb); return ids; };
  window.cancelAnimationFrame = id => { if (!parked.delete(id)) caf(id); };
  D.hold = on => {
    held = on;
    if (on) return;
    const list = [...parked.values()];
    parked.clear();
    for (const cb of list) raf(cb);
  };

  // The hand on the real mouse of this computer reaches a page that has caught the pointer. Only our own movements count.
  window.addEventListener('mousemove', e => { if (document.pointerLockElement && !D.ours) e.stopImmediatePropagation(); }, true);

  if (pad) {
    const button = () => ({ pressed: false, touched: false, value: 0 });
    D.pad = { id: 'Drive pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, button), vibrationActuator: null };
    navigator.getGamepads = () => [D.pad, null, null, null];
    window.addEventListener('load', () => setTimeout(() => { const e = new Event('gamepadconnected'); e.gamepad = D.pad; window.dispatchEvent(e); }, 300));
  }

  // ── what appears on the screen ────────────────────────────────────────
  const clean = text => text.replace(/\s*\n\s*/g, ' | ').replace(/\s+/g, ' ').trim();
  const shape = text => text.replace(/\d+/g, '#');
  function seen(el) {
    if (!el.isConnected || el.closest('script, style') || !el.checkVisibility?.({ visibilityProperty: true })) return;
    const text = clean(el.innerText ?? '');
    if (text.length < 3 || !/\p{L}/u.test(text)) return;
    const key = shape(text), now = performance.now(), last = D.seen.get(key) ?? -1e9;
    D.seen.set(key, now);
    if (now - last < 6000) return;
    if (D.news.some(n => now - n.at < 400 && n.text.includes(text))) return;       // a part of what was reported a moment ago
    D.news.push({ at: now, text: text.length > 220 ? `${text.slice(0, 220)} ...` : text });
    if (D.news.length > 80) D.news.shift();
  }
  const start = () => new MutationObserver(list => {
    const fresh = new Set();
    for (const m of list) for (const n of m.addedNodes) { const el = n.nodeType === 1 ? n : n.parentElement; if (el) fresh.add(el); }
    if (!fresh.size) return;
    const tops = [...fresh].filter(el => { for (let p = el.parentElement; p; p = p.parentElement) if (fresh.has(p)) return false; return true; });
    setTimeout(() => tops.forEach(seen), 150);                                      // let it be filled first
  }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);

  const ears = setInterval(() => {
    if (!window.app?.audio?.onPlay) return;
    clearInterval(ears);
    window.app.audio.onPlay(id => { D.sounds[id] = (D.sounds[id] ?? 0) + 1; });
  }, 200);

  // ── reading the screen ────────────────────────────────────────────────
  const CONTROL = 'button, a[href], input, select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [role=option], [role=menuitem], [role=link], [contenteditable=true], [tabindex]:not([tabindex="-1"])';
  const visible = el => {
    if (!el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    for (let p = el; p && p !== document.body; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.08) return false;
    return true;
  };
  const middle = r => [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
  const inside = r => r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  function labelOf(el) {
    const by = el.getAttribute('aria-labelledby'), named = by && by.split(/\s+/).map(id => document.getElementById(id)?.innerText ?? '').join(' ');
    const own = clean(el.innerText ?? '') || el.getAttribute('aria-label') || clean(named || '') || el.labels?.[0]?.innerText || el.title || el.getAttribute('placeholder') || el.querySelector?.('img[alt]')?.alt || '';
    return clean(own);
  }
  function stateOf(el) {
    const s = [];
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') s.push('disabled');
    if (el.checked || el.getAttribute('aria-checked') === 'true') s.push('on');
    if (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true' || (el.getAttribute('aria-current') ?? 'false') !== 'false') s.push('chosen');
    if (el.getAttribute('aria-expanded') === 'true') s.push('open');
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|password)$/.test(el.type)) s.push(`value "${String(el.value).slice(0, 40)}"`);
    if (el === document.activeElement) s.push('has the focus');
    return s;
  }
  const hits = (el, x, y) => { const top = document.elementFromPoint(x, y); return !!top && (el === top || el.contains(top) || top.contains(el) && top.matches(CONTROL)); };
  const kindOf = el => el.getAttribute('role') || ({ A: 'link', INPUT: el.type === 'text' ? 'field' : el.type, TEXTAREA: 'field', SELECT: 'list', SUMMARY: 'button' })[el.tagName] || (el.tagName === 'BUTTON' ? 'button' : 'area');

  D.controls = () => [...document.querySelectorAll(CONTROL)].filter(visible).map(el => {
    const r = el.getBoundingClientRect(), [x, y] = middle(r), on = inside(r);
    return { el, kind: kindOf(el), label: labelOf(el), x, y, w: Math.round(r.width), h: Math.round(r.height), on, covered: on && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && !hits(el, x, y), state: stateOf(el) };
  });

  /** The screen as text, top to bottom. */
  D.read = () => {
    const groups = new Map(), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.nodeValue.replace(/\s+/g, ' ').trim(), el = n.parentElement;
      if (!text || !el || el.closest('script, style, noscript') || el.closest(CONTROL)) continue;
      let block = el;
      while (block.parentElement && /^(inline|contents)/.test(getComputedStyle(block).display)) block = block.parentElement;
      const g = groups.get(block) ?? { block, parts: [] };
      g.parts.push(text);
      groups.set(block, g);
    }
    const lines = [];
    for (const { block, parts } of groups.values()) {
      const r = block.getBoundingClientRect();
      if (!inside(r) || !visible(block)) continue;
      lines.push({ y: r.top, x: r.left, text: parts.join(' ') });
    }
    for (const c of D.controls()) {
      if (!c.on) continue;
      const small = c.w < 24 || c.h < 20 ? ` small ${c.w}x${c.h}` : '';
      lines.push({ y: c.y - c.h / 2, x: c.x - c.w / 2, text: `[${c.kind}] ${c.label || '(no name)'}  @${c.x},${c.y}${small}${c.covered ? ' COVERED' : ''}${c.state.length ? ` (${c.state.join(', ')})` : ''}` });
    }
    return lines.sort((a, b) => Math.abs(a.y - b.y) > 9 ? a.y - b.y : a.x - b.x).map(l => l.text);
  };

  /** The control a person would click when told "press <text>". Scrolls it into view when a list hides it. */
  D.find = async text => {
    const want = text.toLowerCase(), all = D.controls().filter(c => c.label);
    const rank = c => { const l = c.label.toLowerCase(), first = l.split(' | ')[0]; return l === want || first === want ? 0 : l.startsWith(want) ? 1 : l.includes(want) ? 2 : 9; };
    const best = all.map(c => ({ c, r: rank(c) + (c.on ? 0 : 0.5) + (c.covered ? 0.4 : 0) })).filter(b => b.r < 9).sort((a, b) => a.r - b.r || a.c.label.length - b.c.label.length)[0]?.c;
    let el = best?.el, scrolled = false;
    if (!el) {                                                                       // no control: any piece of text on the screen
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n && !el; n = walker.nextNode()) if (n.nodeValue.toLowerCase().includes(want) && visible(n.parentElement) && inside(n.parentElement.getBoundingClientRect())) el = n.parentElement;
    }
    if (!el) return { missing: true, near: all.filter(c => c.on).map(c => c.label.slice(0, 40)).slice(0, 30) };
    let r = el.getBoundingClientRect();
    const [mx, my] = middle(r);
    if (mx < 0 || my < 0 || mx >= innerWidth || my >= innerHeight || !hits(el, mx, my)) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      await new Promise(done => setTimeout(done, 80));
      const now = el.getBoundingClientRect();
      scrolled = Math.abs(now.top - r.top) > 1 || Math.abs(now.left - r.left) > 1;
      r = now;
    }
    const [x, y] = middle(r), top = document.elementFromPoint(x, y);
    return { x, y, label: best?.label ?? clean(el.innerText).slice(0, 60), kind: best?.kind ?? 'text', scrolled, disabled: !!el.disabled, by: hits(el, x, y) || el.contains(top) ? null : `${top?.tagName.toLowerCase()}.${String(top?.className ?? '').split(' ')[0]} "${clean(top?.innerText ?? '').slice(0, 50)}"` };
  };

  // ── the world around ──────────────────────────────────────────────────
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  D.where = () => {
    const app = window.app, p = app?.player, w = app?.store.get('world');
    if (!app) return null;
    return { mode: app.store.get('mode'), world: w?.name ?? null, slug: w?.slug ?? null, x: p?.x, y: p?.y, z: p?.z, yaw: p?.yaw, pitch: p?.pitch, move: p?.mode, grounded: p?.grounded, locked: !!document.pointerLockElement, open: app.ui.anyOpen(), prompt: app.interact.current()?.label ?? null, role: app.store.get('role'), coins: app.store.get('coins'), online: app.net.online };
  };
  /** Where something is, seen from the player: angle to the right in degrees, metres, height difference. */
  D.bearing = at => {
    const p = window.app.player, dx = at[0] - p.x, dy = at[1] - p.y, dz = at[2] - p.z;
    return { right: Math.round(-wrap(Math.atan2(-dx, -dz) - p.yaw) * 180 / Math.PI), far: Math.hypot(dx, dz), up: dy };
  };
  /** How far the crosshair lies beside a point, in degrees to the right and up. Over the shoulder the picture is not taken from the eyes. */
  D.beside = at => {
    const e = window.app.engine.camera.matrixWorld.elements, dx = at[0] - e[12], dy = at[1] - e[13], dz = at[2] - e[14], up = (y, x, z) => Math.atan2(y, Math.hypot(x, z));
    return { right: -wrap(Math.atan2(-dx, -dz) - Math.atan2(e[8], e[10])) * 180 / Math.PI, up: (up(dy, dx, dz) - up(-e[9], e[8], e[10])) * 180 / Math.PI };
  };
  D.things = radius => {
    const app = window.app, out = [];
    for (const p of app.players.all()) if (!p.me) out.push({ what: `player ${p.name}`, name: p.name, at: [p.x, p.y, p.z] });
    for (const p of app.props.all()) { const def = app.reg.props?.get(p.type); out.push({ what: `${def?.title ?? def?.label ?? def?.name ?? p.type} (${p.type})`, name: p.type, id: p.id, at: [p.x, p.y, p.z], text: p.data?.text ?? p.data?.title ?? p.data?.name ?? null }); }
    for (const e of app.ents.all()) out.push({ what: `${e.type}`, name: e.type, id: e.id, at: [e.x, e.y, e.z] });
    return out.map(t => ({ ...t, ...D.bearing(t.at) })).filter(t => t.far <= radius).sort((a, b) => a.far - b.far);
  };
  D.frames = ms => new Promise(done => {
    const list = [], from = performance.now();
    let last = from;
    const step = now => { list.push(now - last); last = now; if (now - from < ms) raf(step); else done(list.slice(2)); };
    raf(step);
  });
  D.take = () => { const out = { news: D.news.map(n => n.text), sounds: D.sounds }; D.news = []; D.sounds = {}; return out; };
}
