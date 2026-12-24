// A page of the control room: a language model of this computer may improvise small talk. Owner: W19.2. What it may do is decided in server/talk/model.js.

export function modelTab(folk) {
  const { app } = folk, { h, icon } = app.ui;

  function mount(el) {
    let open = true, busy = false;
    const toggle = h('input.switch', { type: 'checkbox', id: 'folk-model-on', onchange: () => ask({ on: toggle.checked }) });
    const list = h('select', { id: 'folk-model-name', onchange: () => ask({ name: list.value }) }), row = h('div.field-line', { hidden: true }, h('label', { for: 'folk-model-name' }, 'Model'), list);
    const state = h('p.folk-model-state', { role: 'status' }), again = h('button.small', { hidden: true, onclick: () => ask({}) }, 'Look again');

    async function ask(change) {
      if (busy) return;
      busy = true;
      toggle.disabled = list.disabled = again.disabled = true;
      state.className = 'folk-model-state';
      state.textContent = 'One moment...';
      try { const s = await folk.ask('model', change); if (open) draw(s); } catch (err) { if (open) { toggle.checked = !change.on && toggle.checked; tell(err.message, 'bad'); again.hidden = false; } }
      busy = false;
      toggle.disabled = list.disabled = again.disabled = false;
    }
    function tell(text, kind) { state.replaceChildren(icon(kind === 'good' ? 'check' : kind === 'bad' ? 'triangle-alert' : 'book-open', 18), h('span', null, text)); state.className = `folk-model-state is-${kind}`; }
    function draw(s) {
      toggle.checked = s.on;
      row.hidden = !s.models.length;
      list.replaceChildren(...s.models.map(name => h('option', { value: name, selected: name === s.name }, name)));
      again.hidden = !s.on;
      if (!s.on) tell('Off. Everybody speaks from the book: written lines, the same quality for everybody.', 'book');
      else if (s.error) tell(s.error, 'bad');
      else tell(`On. ${s.name} improvises small talk.`, 'good');
    }

    el.append(h('div.folk-model', null,
      h('h3', null, 'Small talk from a language model'),
      h('p', null, 'The fourteen people of Overglass have written lines, and those are all they need. If Ollama runs on this computer, a model may improvise their small talk as well.'),
      h('div.field-line', null, h('label', { for: 'folk-model-on' }, 'Let a local model improvise'), toggle), row, state, again,
      h('ul', null,
        h('li', null, 'Only the program at 127.0.0.1:11434 on this computer is asked, and only while the switch is on.'),
        h('li', null, 'Nothing about any player is sent to it, not even a name.'),
        h('li', null, 'Its lines are marked in the conversation, filtered and kept short. Favours, gifts, news and secrets always come from the book.'),
        h('li', null, 'If it takes longer than four seconds, a written line comes instead.'))));
    ask({});
    return () => { open = false; };
  }

  app.tryUse('ops')?.tab?.({ id: 'folk.model', title: 'Townsfolk', icon: 'message-circle', order: 65, mount });
}
