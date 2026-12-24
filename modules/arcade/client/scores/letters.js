// Three letters of one's own, turned like the wheels of an old machine. The server decides which it takes. Owner: W16.4.
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];

/** Fills el and returns a function that takes it away again. */
export function letters(app, el) {
  const { h, icon } = app.ui, now = () => [...(app.store.get('me')?.initials ?? 'YOU')].slice(0, 3);
  let value = now(), busy = false;
  const note = h('p.arcade-letters-note', { role: 'status' }), save = h('button.primary.small', { onclick: keep }, 'Put them on the tables');

  function turn(i, by) {
    const at = LETTERS.indexOf(value[i]);
    value[i] = LETTERS[(Math.max(0, at) + by + LETTERS.length) % LETTERS.length];
    app.audio.play('ui:tab');
    note.textContent = '';
    draw();
  }
  const wheels = [0, 1, 2].map(i => {
    const glass = h('span.arcade-wheel-glass', {
      tabindex: '0', role: 'spinbutton', 'aria-label': `Letter ${i + 1}`, 'aria-valuemin': 0, 'aria-valuemax': LETTERS.length - 1,
      onkeydown: e => {
        const key = e.key.toUpperCase();
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'ArrowUp') turn(i, -1); else if (e.key === 'ArrowDown') turn(i, 1);
        else if (e.key === 'ArrowLeft') wheels[i - 1]?.glass.focus(); else if (e.key === 'ArrowRight') wheels[i + 1]?.glass.focus();
        else if (e.key === 'Enter') { if (!save.disabled) keep(); } else if (LETTERS.includes(key)) { value[i] = key; note.textContent = ''; draw(); wheels[i + 1]?.glass.focus(); } else return;
        e.preventDefault(); e.stopPropagation();
      },
      onwheel: e => { e.preventDefault(); if (Math.abs(e.deltaY) > 3) turn(i, Math.sign(e.deltaY)); },
    });
    return { glass, el: h('div.arcade-wheel', null, h('button.square', { tabindex: '-1', 'aria-label': `Letter ${i + 1}, one back`, onclick: () => turn(i, -1) }, icon('chevron-up', 18)), glass, h('button.square', { tabindex: '-1', 'aria-label': `Letter ${i + 1}, one on`, onclick: () => turn(i, 1) }, icon('chevron-down', 18))) };
  });

  function draw() {
    const same = value.join('') === now().join('');
    wheels.forEach(({ glass }, i) => { glass.textContent = value[i]; glass.setAttribute('aria-valuetext', value[i]); glass.setAttribute('aria-valuenow', Math.max(0, LETTERS.indexOf(value[i]))); });
    save.disabled = busy || same;
  }
  async function keep() {
    if (busy) return;
    busy = true; draw();
    try {
      await app.net.request('me.update', { initials: value.join('') });
      note.classList.remove('is-wrong');
      note.textContent = 'Done. That is what they read now.';
      app.audio.play('ui:confirm');
    } catch (err) { note.classList.add('is-wrong'); note.textContent = err.message; app.audio.play('ui:error'); } finally { busy = false; draw(); }
  }
  const off = app.store.on('me', (me, old) => { if (me?.initials !== old?.initials) { value = now(); draw(); } });
  el.append(h('div.arcade-wheels', null, wheels.map(w => w.el)), h('div.arcade-letters-side', null, h('strong', null, 'Your three letters'), h('p.sub', null, 'They stand beside every score of yours, here and on the walls.'), save, note));
  draw();
  return off;
}
