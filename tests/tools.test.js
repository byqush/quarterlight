// The tools are what everybody trusts when they say "it works", so they are tested against the real platform.
import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { ROOT, TMP, parse, sleep, wantsHelp } from '../tools/lib-args.mjs';
import { alive, lockOneOf, tryLock } from '../tools/lib-lock.mjs';
import { assertAllowed, claimPort, isFree } from '../tools/lib-port.mjs';
import { scan, generateBodies } from '../tools/lib-source.mjs';
import { checkStatic } from '../tools/lib-static.mjs';
import { startServer } from '../tools/lib-server.mjs';
import { floorAt, percentiles, runBots } from '../tools/lib-bots.mjs';
import { lanAddresses } from '../tools/lib-start.mjs';
import { calm, server } from '../tools/testkit.mjs';
import { large } from '../tools/lib-assert.mjs';
import { play } from '../tools/play.mjs';
import { makeCell, SHAPE } from '../shared/cells.js';

const WORK = path.join(TMP, `tools-test-${process.pid}`);
const write = (file, text) => { const full = path.join(WORK, file); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); return full; };
/** A platform with one small flat world as its hub, so these tests depend on the kernel alone and not on what the city looks like today. */
const modulesDir = path.join(WORK, 'modules');
before(() => {
  write('modules/pad/module.json', JSON.stringify({ id: 'pad', title: 'Test pad', squad: 'L20', requires: [] }));
  write('modules/pad/server/worlds.js', `export default function (reg) {
  reg.templates.add({
    id: 'pad:flat', title: 'Pad', blurb: 'A floor.', version: 1, size: [2, 2, 2], system: { slug: 'overglass', name: 'Test pad', visibility: 'public' },
    generate(w) { const [block] = reg.blocks.all(); w.box(0, 0, 0, 63, 3, 63, w.block(block.id)); w.spawn(32.5, 4, 32.5, 0); },
  });
}\n`);
});
after(() => fs.rmSync(WORK, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Node wants 10 GB to show that two lists of four thousand small things differ, and a player hangs together with the whole server. */
test('a comparison of something large fails at once and in a few lines, with the place where the two sides part', () => {
  const make = () => ({ list: Array.from({ length: 4000 }, (_, i) => ({ i, name: `thing ${i}`, at: [i, i + 1, i + 2] })) }), a = make(), b = make();
  const told = fn => { try { fn(); } catch (err) { return err; } return null; };
  assert.equal(told(() => { assert.deepEqual(a, b); assert.equal(a, a); }), null, 'two that are the same');
  b.list[3210].at[1] = 'moved';
  const apart = told(() => assert.deepEqual(a, b)), nobody = told(() => assert.equal(a, null, 'nobody is here'));
  assert.match(apart.message, /They part at \.list\.3210\.at\.1:\n  is         3211\n  should be  'moved'/);
  assert.match(nobody.message, /^nobody is here \(too large/);
  for (const err of [apart, nobody]) { assert.ok(err instanceof assert.AssertionError); assert.ok(err.message.length < 5000, `${err.message.length} letters`); assert.ok(!large(err.actual, err.expected)); }
  const small = told(() => assert.deepEqual({ a: 1 }, { a: 2 }));
  assert.equal(small.operator, 'deepStrictEqual', 'what is small fails as always');
  assert.deepEqual(small.actual, { a: 1 });
});

/** Runs a tool like a person would. NODE_TEST_CONTEXT would make a nested test runner believe it is part of this one. */
function start(args, opts = {}) {
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const child = spawn(opts.command ?? process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts.spawn });
  child.text = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { child.text += d; });
  child.ended = once(child, 'close').then(([code]) => ({ code, text: child.text }));
  return child;
}
const tool = (...args) => start(args).ended;
async function until(fn, ms, what, more = () => '') {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await fn()) return;
  assert.fail(`${what} did not happen within ${ms} ms\n${more()}`);
}

describe('command lines', () => {
  const SPEC = { at: ['numbers', null, ''], only: ['list', null, ''], size: ['size', [1, 1], ''], n: ['number', 3, ''], noHud: ['flag', false, ''] };
  test('options, defaults, minus signs and words', () => {
    assert.deepEqual(parse(['race', '--at', '-4,10.5,3', '--only=core,race', '--size', '800x600', '--no-hud'], SPEC),
      { _: ['race'], at: [-4, 10.5, 3], only: ['core', 'race'], size: [800, 600], n: 3, noHud: true });
  });
  test('mistakes are named', () => {
    assert.throws(() => parse(['--wrold', 'x'], SPEC), /unknown option --wrold/);
    assert.throws(() => parse(['--n', 'many'], SPEC), /--n needs a number/);
    assert.throws(() => parse(['--at'], SPEC), /--at needs a value/);
    assert.throws(() => parse(['--size', 'big'], SPEC), /1600x900/);
  });
  test('a tool without words refuses each one and says what was probably meant', () => {
    const spec = { port: ['port', 2525, ''], data: ['folder', 'data', ''] }, strict = (...argv) => parse(argv, spec, { words: false });
    assert.throws(() => strict('2626'), /"2626" belongs to no option\. Did you mean: --port 2626/);
    assert.throws(() => strict('-p', '2626'), /"-p" belongs to no option\. Try --help/);
    assert.throws(() => strict('--data', 'D:\\my', 'worlds'), /Did you mean: --data "D:\\my worlds"/);
    for (const way of [['--data', 'D:\\my'], ['--data=D:\\my']]) assert.throws(() => strict(...way, 'own', 'worlds', '--port', '2626'), /Did you mean: --data "D:\\my own worlds"$/, 'the whole name, not half of it');
    assert.equal(strict('--data', 'D:\\my worlds"').data, 'D:\\my worlds', 'Windows makes the last backslash and the mark behind it one letter');
    assert.throws(() => strict('--data', 'D:\\my worlds" --port 2626'), /Leave out the backslash .*: --data "D:\\my worlds"$/);
    for (const port of ['0', '70000', '25.5', 'many']) assert.throws(() => strict('--port', port), /whole number from 1 to 65535/, port);
    assert.equal(strict('--port', '2626').port, 2626);
    for (const word of ['--help', '-h', '/?']) assert.equal(wantsHelp([word]), true, word);
    assert.equal(wantsHelp(['--data', 'help']), false);
  });
  test('the doctor says nothing about experiments of Node', async () => {
    const { text } = await tool('tools/doctor.mjs', '--json', '--data', path.join(WORK, 'none'), '--port', String((await claimPort().then(c => { c.release(); return c; })).port));
    assert.doesNotMatch(text, /Experimental/);
    assert.ok(JSON.parse(text).length > 5, text);
  });
});

describe('locks and ports', () => {
  test('a slot is given once and comes back', () => {
    const name = `t${process.pid}`, a = tryLock(name, 0);
    assert.ok(a);
    assert.equal(tryLock(name, 0), null);
    a();
    const b = tryLock(name, 0);
    assert.ok(b);
    b();
  });
  test('a slot of a process that was killed is free again', async () => {
    const name = `k${process.pid}`;
    const script = write('holder.mjs', `import { tryLock } from ${JSON.stringify(new URL('../tools/lib-lock.mjs', import.meta.url).href)};\nconsole.log(tryLock(${JSON.stringify(name)}, 0) ? 'got it' : 'no');\nsetInterval(() => {}, 1000);\n`);
    const holder = start([script]);
    await until(() => holder.text.includes('got it'), 5000, 'taking the slot');
    assert.equal(tryLock(name, 0), null, 'a living owner keeps it');
    holder.kill('SIGKILL');
    await holder.ended;
    assert.equal(alive(holder.pid), false);
    const free = await lockOneOf(name, 1, { timeout: 3000 });
    free();
  });
  test('never more owners than slots, even with many waiting processes', async () => {
    const name = `m${process.pid}`, log = path.join(WORK, 'owners.txt');
    const script = write('worker.mjs', `import fs from 'node:fs';\nimport { lockOneOf } from ${JSON.stringify(new URL('../tools/lib-lock.mjs', import.meta.url).href)};\n`
      + `const free = await lockOneOf(${JSON.stringify(name)}, 2);\nfs.appendFileSync(${JSON.stringify(log)}, '+');\nawait new Promise(r => setTimeout(r, 150));\nfs.appendFileSync(${JSON.stringify(log)}, '-');\nfree();\n`);
    const all = await Promise.all(Array.from({ length: 7 }, () => tool(script)));
    assert.deepEqual(all.map(r => r.code), Array(7).fill(0), all.map(r => r.text).join('\n'));
    let now = 0, most = 0;
    for (const c of fs.readFileSync(log, 'utf8')) { now += c === '+' ? 1 : -1; most = Math.max(most, now); }
    assert.equal(now, 0);
    assert.ok(most <= 2, `${most} owners at once`);
  });
  test('who waits longest is next', async () => {
    const name = `q${process.pid}`, held = tryLock(name, 0), order = [];
    const waiters = [];
    for (const who of ['first', 'second', 'third']) {
      waiters.push(lockOneOf(name, 1, { timeout: 20000 }).then(async free => { order.push(who); await sleep(30); free(); }));
      await sleep(15);
    }
    held();
    await sleep(5);
    waiters.push(lockOneOf(name, 1, { timeout: 20000 }).then(free => { order.push('late'); free(); }));
    await Promise.all(waiters);
    assert.deepEqual(order, ['first', 'second', 'third', 'late']);
    assert.deepEqual(fs.readdirSync(path.join(TMP, 'locks')).filter(f => f.startsWith(`${name}-`)), [], 'nothing stays behind');
  });
  test('ports are free, private and never one of the reserved ones', async () => {
    const [a, b] = await Promise.all([claimPort(), claimPort()]);
    assert.notEqual(a.port, b.port);
    assert.ok(a.port >= 9130 && a.port <= 9199);
    a.release(); b.release();
    assert.throws(() => assertAllowed(2525), /reserved/);
  });
});

describe('reading source code', () => {
  test('comments, texts, templates and regular expressions are told apart from code', () => {
    const s = scan('const a = "Math.random()"; // Math.random()\nconst b = `x ${call(`in ${deep}`)} y`; /* Date.now() */\nconst c = 4 / 2 / 1, d = /["\'`/*]/.test(a);\nend();');
    assert.ok(!/Math|Date/.test(s.code));
    for (const word of ['call(', 'deep', '4 / 2 / 1', '.test(a)', 'end()']) assert.ok(s.code.includes(word), `${word} is code`);
    assert.equal(s.code.length, s.source.length);
    assert.equal(s.lineOf(s.source.indexOf('end()')), 4);
  });
  test('finds generate functions in every spelling, but not calls', () => {
    const bodies = code => { const s = scan(code); return generateBodies(s).map(b => s.source.slice(b.from, b.to)); };
    assert.equal(bodies('x({ generate(w) { a(); } })')[0], '{ a(); ');
    assert.equal(bodies('x({ generate: w => { b({}); } })')[0], '{ b({}); ');
    assert.equal(bodies('function generateHill(w, { h = 1 } = {}) { c(); }')[0], '{ c(); ');
    assert.deepEqual(bodies('generate(world); const g = generateHill(w);'), []);
  });
});

describe('house rules', () => {
  const rules = async (files, opts = {}) => {
    const root = path.join(WORK, `rules-${Math.random().toString(36).slice(2)}`);
    for (const [file, text] of Object.entries(files)) write(path.join(path.relative(WORK, root), file), text);
    const { findings } = await checkStatic({ root, ...opts });
    return findings.map(f => `${f.warn ? 'warn ' : ''}${f.file}:${f.line} ${f.text}`);
  };
  const manifest = (id, more = {}) => JSON.stringify({ id, title: id, squad: 'L00', requires: [], ...more });

  test('a clean module passes', async () => {
    assert.deepEqual(await rules({
      'shared/rng.js': 'export const rng = 1;\n',
      'modules/a/module.json': manifest('a'),
      'modules/a/shared/index.js': 'import { rng } from \'../../../shared/rng.js\';\nexport default function (reg) { reg.props.add({ id: `a:${rng}`, window: 1 }); }\n',
      'modules/a/server/index.js': 'import fs from \'node:fs\';\nexport default { setup(k) { k.now(); fs.existsSync(\'x\'); return Math.random(); } };\n',
      'modules/a/server/worlds.js': 'export default function (reg) { reg.templates.add({ generate(w) { w.set(1, 1, 1, w.rng.int(0, 1)); } }); } // no Math.random here\n',
      'modules/a/client/index.js': 'import * as THREE from \'three\';\nimport { rng } from \'/shared/rng.js\';\nimport { b } from \'./b.js\';\nexport default { setup(app) { app.ui.root.innerHTML = \'\'; return [THREE, rng, b]; } };\n',
      'modules/a/client/b.js': 'export const b = /x/;\n',
    }), []);
  });

  test('every broken rule is named with file and line', async () => {
    const found = await rules({
      'shared/bad.js': 'export const w = () => window.innerWidth;\nimport \'node:fs\';\n',
      'modules/a/module.json': manifest('b', { requires: ['ghost'] }),
      'modules/a/client/index.js': 'import \'../../c/client/x.js\';\nimport \'../server/secret.js\';\nimport \'/client/kernel/net.js\';\nimport \'lodash\';\nimport \'./nowhere.js\';\nel.innerHTML = `<b>${name}</b>`;\nel.innerHTML = \'<i>\' + name;\nel.innerHTML = name;\n',
      'modules/a/client/broken.js': 'let x = 1;\nlet x = 2;\n',
      'modules/a/client/long.js': '\n'.repeat(701),
      'modules/a/server/secret.js': 'export const s = 1;\n',
      'modules/a/server/worlds.js': 'import { hill } from \'./hill.js\';\nexport default hill;\n',
      'modules/a/server/hill.js': '\nexport const hill = () => Math.random();\n',
      'modules/c/client/x.js': '',
      'client/kernel/net.js': '',
    });
    const has = re => assert.ok(found.some(f => re.test(f)), `${re} is missing in\n${found.join('\n')}`);
    has(/^shared\/bad\.js:1 window does not exist/); has(/^shared\/bad\.js:2 "node:fs" exists only in Node/);
    has(/^modules\/a\/module\.json:1 "id" must be "a"/); has(/requires "ghost"/); has(/^modules\/c\/module\.json:1 is missing/);
    has(/index\.js:1 .*belongs to module c/); has(/index\.js:2 client\/ files cannot import from server/); has(/index\.js:3 .*kernel code/);
    has(/index\.js:4 package "lodash"/); has(/index\.js:5 .*does not exist/);
    has(/^modules\/a\/client\/index\.js:6 innerHTML/); has(/^modules\/a\/client\/index\.js:7 innerHTML/); has(/^warn modules\/a\/client\/index\.js:8 innerHTML/);
    has(/broken\.js:2 syntax error/); has(/long\.js:700 has 701 lines/); has(/hill\.js:2 Math\.random is used while a world is generated/);
  });

  test('a sentence that names a key is found, wherever a player could read it', async () => {
    const wrong = {
      'modules/a/client/index.js': ['Press E to open.', 'Jump, hold Space, glide.', 'Walk up to somebody, press the right mouse button.', 'Point and press 1 to 9 for a slot.', 'HOLD SHIFT', 'You\\\'ve lost it. Tap the Q key.', 'The arrow keys go on.', 'Undo (Ctrl+Z)',
        'Favourite (Shift + Enter)', 'Shift and the wheel make it larger.', 'The other mouse button takes it back.', 'No mouse? H does the same.', 'Look, a right click.', 'Send (Enter)'],
      'modules/a/shared/help.js': ['Watch until you press Escape.'], 'modules/a/server/worlds.js': ['Jump, then hold Shift.'], 'client/kernel/ui.js': ['In the game: hold V.'],
    };
    const right = ['Press [[interact.use]] beside somebody.', 'PRESS START', 'Press a key', 'PRESS A KEY', 'Tap Use, or hold Jump and Enter the door.', 'Hold on. Every door is a window.', 'You hit A Wall.', 'A tap places it.', 'Go to the Control room.', 'What a hit', 'keys', 'Shift+KeyB', 'Ctrl+Shift+KeyZ', 'Leave (Esc)', 'The Night Shift', 'I does it.', 'The right button is red.'];
    const list = texts => texts.map((t, i) => `export const t${i} = '${t}';\n`).join('');
    const found = await rules({
      'modules/a/module.json': manifest('a'), ...Object.fromEntries(Object.entries(wrong).map(([file, texts]) => [file, list(texts)])),
      'modules/a/client/right.js': `${list(right)}// press E\nexport const r = /press E/, g = app => \`Press \${app.input.glyph('x')} to go.\`, h = \`Hold \${g} or\npress Q\`;\n`,
      'modules/a/test/a.test.js': 'export const t = "press E";\n',
    });
    const last = right.length + 3, expected = [`modules/a/client/right.js:${last}`, ...Object.entries(wrong).flatMap(([file, texts]) => texts.map((_, i) => `${file}:${i + 1}`))];
    assert.deepEqual(found.map(f => /^warn (\S+)/.exec(f)?.[1] ?? f).sort(), expected.sort(), found.join('\n'));
    assert.ok(found.every(f => /names a key/.test(f)));
  });

  test('the shared folder of this project keeps them', async () => {
    const { findings } = await checkStatic();
    assert.deepEqual(findings.filter(f => !f.warn && f.file.startsWith('shared/')), []);
    assert.deepEqual(findings.filter(f => !f.warn && f.file.startsWith('tools/')), []);
  });
});

describe('small helpers', () => {
  test('bots find the floor', () => {
    const blocks = new Map(), cell = (x, y, z) => blocks.get(`${x},${y},${z}`) ?? 0;
    for (let x = 0; x < 9; x++) for (let z = 0; z < 3; z++) blocks.set(`${x},0,${z}`, 1);
    for (let z = 0; z < 3; z++) { blocks.set(`4,1,${z}`, 1); blocks.set(`6,1,${z}`, 1); blocks.set(`6,2,${z}`, 1); blocks.set(`8,1,${z}`, makeCell(1, SHAPE.SLAB)); }
    assert.equal(floorAt(cell, 1.5, 1, 1.5), 1);
    assert.equal(floorAt(cell, 4.5, 1, 1.5), 2, 'one step up');
    assert.equal(floorAt(cell, 6.5, 1, 1.5), null, 'a wall');
    assert.equal(floorAt(cell, 8.5, 1, 1.5), 1.5, 'a slab');
    assert.equal(floorAt(cell, 20, 1, 1.5), null, 'nothing below');
    assert.deepEqual(percentiles([3, 1, 2]), { p50: 2, p95: 2, p99: 2, max: 3 });
  });
  test('friends get only addresses that can work', () => {
    const v4 = (address, internal = false) => ({ family: 'IPv4', address, internal });
    assert.deepEqual(lanAddresses({ 'Wi-Fi': [v4('192.168.1.20'), { family: 'IPv6', address: 'fe80::1' }], 'vEthernet (WSL)': [v4('172.20.0.1')], Loopback: [v4('127.0.0.1', true)], Ethernet: [v4('169.254.3.4')] }), ['192.168.1.20']);
  });
});

describe('test runner', () => {
  test('exit code and report follow the tests', async () => {
    const good = write('good.test.js', 'import test from \'node:test\';\ntest(\'fine\', () => {});\n');
    const bad = write('bad.test.js', 'import test from \'node:test\';\ntest(\'fine\', () => {});\ntest(\'the sky is green\', () => { throw new Error(\'it is dusk\'); });\n');
    const a = await tool('tools/test.mjs', good), b = await tool('tools/test.mjs', good, bad), c = await tool('tools/test.mjs', 'no-such-thing');
    assert.equal(a.code, 0, a.text);
    assert.match(a.text, /1 passed, 1 files/);
    assert.equal(b.code, 1, b.text);
    assert.match(b.text, /1 failed, 2 passed, 2 files/);
    assert.match(b.text, /the sky is green \(line 3\)[\s\S]*it is dusk/);
    assert.equal(c.code, 1);
    assert.match(c.text, /neither a module, nor a test file/);
  });
});

describe('measuring time', () => {
  test('the calmest sample counts, and enough is enough', async () => {
    const times = [9, 4, 7];
    assert.equal(await calm(i => times[i], { samples: 3 }), 4);
    let asked = 0;
    assert.equal(await calm(() => { asked++; return 1; }, { samples: 9, enough: 2 }), 1);
    assert.equal(asked, 1);
    await assert.rejects(calm(() => 'fast'), /needs a number/);
  });

  test('timed tests wait until all others are done, and still count', async () => {
    const kit = pathToFileURL(path.join(ROOT, 'tools/testkit.mjs')).href;
    const file = write('timed.test.js', `import test from 'node:test';\nimport { timed } from '${kit}';\ntimed('quick', () => {});\ntest('ordinary', () => {});\n`);
    const r = await tool('tools/test.mjs', file, '--verbose');
    assert.equal(r.code, 0, r.text);
    assert.ok(r.text.indexOf('ordinary') < r.text.indexOf('quick'), r.text);
    assert.match(r.text, /2 passed, 1 files/);
  });
});

describe('a private server', () => {
  test('a server that cannot start says why', async () => {
    const file = write('crash.mjs', 'console.error(\'the database is on fire\');\nprocess.exit(3);\n');
    await assert.rejects(startServer({ file }), /exit 3[\s\S]*the database is on fire/);
  });
  test('starts, answers, and leaves nothing behind', async () => {
    const s = await startServer({ only: ['core'] });
    assert.ok(fs.existsSync(s.dataDir));
    assert.equal((await fetch(`${s.url}/healthz`)).status, 200);
    assert.deepEqual(await s.stop(), { code: 0 });
    assert.equal(alive(s.child.pid), false);
    assert.equal(fs.existsSync(s.dataDir), false);
    assert.equal(await isFree(s.port), true);
  });
  test('serve.mjs takes the server down even when it is killed itself', async () => {
    const { port, release } = await claimPort();                      // held to the end: other test files look for free ports at the same time
    const serve = start(['tools/serve.mjs', '--port', String(port), '--only', 'core']);
    await until(() => serve.text.includes(`READY http://127.0.0.1:${port}/`), 60000, 'READY', () => serve.text);
    assert.equal(await isFree(port), false);
    serve.kill('SIGKILL');
    await serve.ended;
    await until(() => isFree(port), 15000, 'the server leaving');
    release();
  });
  test('data that is kept is saved, also when the tool is killed', async () => {
    const { port, release } = await claimPort(), data = path.join(WORK, 'kept');
    const serve = start(['tools/serve.mjs', '--port', String(port), '--only', 'core', '--quiet', '--data', data]);
    await until(() => serve.text.includes('READY'), 60000, 'READY', () => serve.text);
    serve.kill('SIGKILL');
    await until(() => isFree(port), 15000, 'the server leaving');
    await until(() => fs.readdirSync(data).length === 1, 5000, 'closing the database', () => fs.readdirSync(data).join());
    release();
  });
});

describe('test kit', () => {
  let s;
  before(async () => { s = await server({ modulesDir }); });
  after(() => s?.stop());

  test('two players meet, move and see each other', async () => {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    const info = await ann.enter('overglass');
    assert.equal(info.world.slug, 'overglass');
    assert.ok(ann.chunkCount > 0, 'chunks arrived');
    await bob.enter('overglass');
    const joined = await ann.next('player.join', d => d.player.name === 'Bob');
    const { x, y, z } = bob.you;
    for (let i = 1; i <= 8; i++) { bob.move(x + i * 0.1, y, z, { vx: 2 }); await sleep(50); }
    bob.move(x + 0.8, y, z);          // standing: a moving body is sent slightly ahead of its last report
    await until(() => ann.snaps().some(n => n.players.some(p => p.netId === joined.player.netId && Math.abs(p.x - x - 0.8) < 0.05)), 3000, 'Ann seeing Bob move');
    assert.equal(s.kernel.rooms.playerOf(bob.me.id).room, s.kernel.rooms.playerOf(ann.me.id).room);
    await bob.close();
    await ann.close();
  });

  test('requests, refusals and waiting speak clearly', async () => {
    const cy = await s.client({ name: 'Cy' });
    const t = await cy.request('clock', { c: 5 });
    assert.equal(t.c, 5);
    await assert.rejects(cy.request('travel', { world: 'no-such-world' }), err => err.message.length > 5);
    await assert.rejects(cy.next('never', null, 60), /Cy waited 60 ms for "never"/);
    await cy.close();
    assert.throws(() => cy.send('clock', { c: 1 }), /not connected/);
  });

  test('block edits report what the server decided', async () => {
    const dee = await s.client({ name: 'Dee' });
    await dee.enter('overglass');
    const room = s.kernel.rooms.ofUser(dee.me.id), at = dee.you, cell = [Math.floor(at.x) + 2, Math.floor(at.y) + 3, Math.floor(at.z)];
    const before = room.voxels.get(...cell);
    const refused = await dee.edit([...cell, makeCell(1)]);
    assert.equal(refused.ok, false);
    assert.ok(refused.reason);
    assert.equal(room.voxels.get(...cell), before);
    s.kernel.worlds.setRole(room.world.id, dee.me.id, 'editor');
    room.edit([...cell, makeCell(2)], { save: false });
    await dee.next('edits', e => e.cells[3] === makeCell(2));
    assert.equal(dee.cell(...cell), makeCell(2));
    await dee.close();
  });
});

describe('bots', () => {
  test('a small crowd walks and is measured', async () => {
    const s = await server({ modulesDir });
    try {
      const r = await runBots({ url: s.url, n: 6, seconds: 3, chat: null });
      assert.equal(r.connected, 6);
      assert.equal(r.kicked, null);
      assert.ok(r.moved > 1, `they walked ${r.moved} m`);
      assert.ok(r.inPerClient > 100, `${r.inPerClient} B/s`);
      assert.ok(r.rtt.p50 > 0);
      assert.ok(Object.keys(r.timings).some(n => /tick/.test(n)), 'the server publishes its tick time');
    } finally { await s.stop(); }
  });
});

describe('browser', () => {
  let s;
  before(async () => { s = await server({ modulesDir }); });
  after(() => s?.stop());

  test('two players in a real browser, and a picture', async () => {
    await play({ server: s, world: 'overglass', size: [960, 540], quality: 1 }, async ({ app, shot, second, wait }) => {
      const bob = await second('Bob');
      await wait(app => app.players.all().length === 2);
      assert.equal(await bob.app((app, n) => app.store.get('me').name + n, 1), 'Bob1');
      const file = await shot(path.join(WORK, 'two.png'));
      assert.ok(fs.statSync(file).size > 20000, 'the picture is not empty');
    });
  });
  test('errors of the page make the run fail', async () => {
    await assert.rejects(play({ server: s, size: [640, 360], quality: 0 }, async ({ page }) => {
      await page.evaluate(() => { setTimeout(() => { throw new Error('a loose cable'); }); });
      await sleep(300);
    }), /logged errors[\s\S]*a loose cable/);
  });
});

describe('playing from the command line', () => {
  const id = `t${process.pid}`, drive = (...args) => tool('tools/drive.mjs', id, ...args);
  let sign = 0;                                 // every command may wait minutes for its turn, and tools/test.mjs gives up a file that is silent for that long
  before(async () => {
    sign = setInterval(() => console.error('playing from the command line, or waiting for a turn'), 60000);
    const opened = await tool('tools/drive.mjs', 'open', id, '--only', 'core', '--as', 'Ann', '--world', 'overglass', '--size', '960x540');
    assert.equal(opened.code, 0, opened.text);
  });
  after(async () => { clearInterval(sign); await tool('tools/drive.mjs', 'close', id); });
  test('a session stays open, obeys real keys and tells what happened', { timeout: 900000 }, async () => {
    const first = await drive('js [app.player.x, app.player.z]', 'key w 700', 'js [app.player.x, app.player.z]', 'turn 90', 'read');
    assert.equal(first.code, 0, first.text);
    const [a, b] = [...first.text.matchAll(/^ {2}(\[[-\d.,e]+\])$/gm)].map(m => JSON.parse(m[1]));
    assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 1, `the key moved nobody: ${first.text}`);
    assert.match(first.text, /^now: .+, walk/m);
    const second = await drive('join Bob', 'Bob: walk Ann', 'shot together', 'sheet', 'press "no such button"', 'shot never');
    assert.equal(second.code, 1);
    assert.match(second.text, /reached player Ann/);
    assert.match(second.text, /STOPPED: nothing on the screen says "no such button"/);
    assert.doesNotMatch(second.text, /> shot never/);
    const sheet = /(\.tmp\/drive\/\S+-sheet\.jpg)/.exec(second.text)[1];
    assert.ok(fs.statSync(path.join(ROOT, sheet)).size > 5000);
  });
  test('several fingers, and buttons that stay down', { timeout: 900000 }, async () => {
    const hands = `${id}h`, play = (...args) => tool('tools/drive.mjs', hands, ...args), state = 'js [app.input.held(\'jump\'), Math.round(app.input.move.z)]';
    const opened = await tool('tools/drive.mjs', 'open', hands, '--join', id, '--touch', '--pad', '--as', 'Pia', '--world', 'overglass', '--size', '844x390');
    assert.equal(opened.code, 0, opened.text);
    const said = text => [...text.matchAll(/^ {2}(\[(?:true|false),-?\d+\])$/gm)].map(m => m[1]);
    try {
      // Two thumbs: one walks, the other one looks, then holds the jump. Lifting one leaves the other where it is.
      const glass = await play('finger 1 down 130 290', 'finger 1 move 130 220', 'wait 200', 'js app.player.yaw', 'swipe 500 180 400 180 200', 'wait 100', 'js app.player.yaw', 'finger 2 down 774 312', 'wait 200', state, 'finger 2 up', 'wait 200', state);
      assert.equal(glass.code, 0, glass.text);
      const [from, to] = [...glass.text.matchAll(/^ {2}(-?[\d.]+)$/gm)].map(m => +m[1]);
      assert.ok(Math.abs(to - from) > 0.2, `the second finger did not turn the head: ${glass.text}`);
      assert.deepEqual(said(glass.text), ['[true,-1]', '[false,-1]'], glass.text);
      assert.match(glass.text, /still held: finger 1 at 130,220/);
      const later = await play(state, 'finger 1 up', 'wait 200', state, 'finger 1 up');
      assert.deepEqual(said(later.text), ['[false,-1]', '[false,0]'], 'a finger stays down between two calls');
      assert.match(later.text, /STOPPED: finger 1 is not on the glass/);
      const pad = await play('pad hold A', 'pad hold left 0 -1', 'pad right 0.8 0 200', 'wait 100', state, 'pad release 0', 'wait 100', state, 'pad release', 'wait 100', state);
      assert.deepEqual(said(pad.text), ['[true,-1]', '[false,-1]', '[false,0]'], pad.text);
      assert.doesNotMatch(pad.text, /still held/);
    } finally { await tool('tools/drive.mjs', 'close', hands); }
  });
  test('it survives a killed server and leaves nothing behind', async () => {
    const back = await drive('server kill', 'wait 500', 'server start', 'wait 6000', 'js app.net.online');
    assert.match(back.text, /the server runs again/);
    assert.match(back.text, /^ {2}true$/m, back.text);
    const file = path.join(TMP, 'drive', `${id}.json`), { pid } = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal((await tool('tools/drive.mjs', 'close', id)).code, 0);
    await until(() => !alive(pid), 15000, 'the end of the session');
    assert.equal(fs.existsSync(file), false);
  });
});
