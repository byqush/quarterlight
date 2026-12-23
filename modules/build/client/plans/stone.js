// The cornerstone: a slab of pale stone on a foot, a brass plate with the names of everybody who poured, and two small lamps so that it can be read at night.
import { nameList } from '../../shared/raising.js';

const LINES = 6;                                       // names that fit on the plate one below the other; more of them go side by side

export function defineStone(app) {
  const { h } = app.ui;

  app.props.model('build:cornerstone', {
    build(kit, data) {
      const g = kit.group(), d = data ?? {}, names = (d.names ?? []).map(String), stone = kit.mat({ color: '#b9ad97', rough: 0.85 }), dark = kit.mat({ color: '#6d6358', rough: 0.9 });
      const brass = kit.mat({ color: '#b98a45', rough: 0.35, metal: 0.7 }), plate = kit.mat({ color: '#1a1d30', rough: 0.45 }), bulb = kit.mat({ color: '#ffd27a', glow: '#ffd27a', glowPower: 2.4 });
      const still = kit.group(
        kit.box(1.5, 0.16, 0.7, dark, [0, 0.08, 0], { bevel: 0.03 }), kit.box(1.34, 0.12, 0.54, stone, [0, 0.22, -0.02], { bevel: 0.03 }),
        kit.box(1.2, 1.06, 0.3, stone, [0, 0.81, -0.08], { bevel: 0.04 }), kit.box(1.28, 0.1, 0.38, dark, [0, 1.39, -0.08], { bevel: 0.03 }),
        kit.box(1.08, 0.94, 0.03, brass, [0, 0.81, 0.075], { bevel: 0.01 }), kit.box(1.02, 0.88, 0.02, plate, [0, 0.81, 0.09], { bevel: 0.006 }),
        ...[-0.5, 0.5].flatMap(x => [kit.cyl(0.035, 0.05, 0.1, brass, [x, 0.33, 0.19], 10), kit.ball(0.045, bulb, [x, 0.4, 0.19])]));
      g.add(kit.join(still));
      const line = (text, y, high, wide, opts, x = 0) => {
        if (!text) return;
        const s = kit.sign(text, { size: 1, ...opts }), [w, tall] = s.userData.size, k = Math.min(high / tall, wide / w);
        s.scale.setScalar(k);
        s.position.set(x, y, 0.104);
        g.add(s);
      };
      line(String(d.title ?? ''), 1.14, 0.16, 0.94, { font: 'bungee', color: '#ffd27a' });
      line('raised by', 1.02, 0.085, 0.5, { font: 'barlow', color: '#c6bdb6' });
      const shown = names.slice(0, LINES * 2), two = shown.length > LINES, rest = names.length - shown.length + (d.more ?? 0), rows = Math.min(LINES, two ? Math.ceil(shown.length / 2) : shown.length);
      const step = Math.min(0.19, (rest ? 0.5 : 0.56) / Math.max(1, rows)), first = 0.95 - Math.max(0, 0.58 - rows * step - (rest ? 0.09 : 0)) / 2 - step / 2;
      shown.forEach((name, i) => line(name, first - (two ? i % rows : i) * step, step * 0.95, two ? 0.46 : 0.92, { font: 'barlow', color: '#f5ecdd' }, two ? (i < rows ? -0.25 : 0.25) : 0));
      if (rest) line(`and ${rest} more`, 0.41, 0.08, 0.6, { font: 'barlow', color: '#c6bdb6' });
      return g;
    },
    use(prop) {
      const d = prop.data ?? {}, names = (d.names ?? []).map(String), when = d.at ? new Date(d.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      app.audio.play('build:note1');
      return app.ui.dialog({
        title: String(d.title || 'Cornerstone'),
        body: h('div.build-raise-names', null, h('p', null, `Raised ${when ? `on ${when}` : 'together'}${d.blocks ? `, ${Number(d.blocks).toLocaleString('en-US')} blocks` : ''}, by`),
          h('ul', null, names.map(n => h('li', null, n))), d.more > 0 ? h('p', null, `and ${nameList([], d.more)}`) : null),
        actions: [{ id: 'ok', label: 'Well done', primary: true }],
      });
    },
  });
}
