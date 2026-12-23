// Little boxes that think. Owner: W06.1. Ids, ports and data keys are frozen; sizes, colliders, lamps and words may change.
import { port } from '../ports.js';

const BOX = { category: 'Circuits', size: [0.8, 0.95, 0.5], colliders: [{ c: [0, 0.42, 0], h: [0.36, 0.42, 0.2] }] };

export const CIRCUITS = [
  {
    id: 'logic:gate', title: 'Gate', ...BOX, tags: ['and', 'or', 'not', 'if'],
    data: { rule: 'all' }, schema: { rule: ['all', 'any', 'one', 'none'] },
    fields: [{
      key: 'rule', label: 'On when', type: 'choice',
      options: [{ value: 'all', label: 'All wires are on' }, { value: 'any', label: 'Any wire is on' }, { value: 'one', label: 'Exactly one is on' }, { value: 'none', label: 'None is on' }],
    }],
    gadget: {
      icon: 'git-merge', blurb: 'Looks at every wire that comes in and decides. Two plates into one gate: both must be pressed.',
      ins: [port('in', 'Wires', 'level')], outs: [port('out', 'Decision', 'level')],
    },
  },
  {
    id: 'logic:delay', title: 'Delay', ...BOX, tags: ['wait', 'later', 'time'],
    data: { seconds: 2 }, schema: { seconds: 'num:0.1..600' },
    fields: [{ key: 'seconds', label: 'Seconds', type: 'number', min: 0.1, max: 600 }],
    gadget: {
      icon: 'timer', blurb: 'Passes a signal on after a while.',
      ins: [port('in', 'Signal'), port('cancel', 'Forget it')], outs: [port('out', 'Later')],
    },
  },
  {
    id: 'logic:clock', title: 'Clock', ...BOX, tags: ['repeat', 'timer', 'metronome'],
    data: { seconds: 2 }, schema: { seconds: 'num:0.2..600' },
    fields: [{ key: 'seconds', label: 'Every … seconds', type: 'number', min: 0.2, max: 600 }],
    gadget: {
      icon: 'metronome', blurb: 'Ticks again and again. With a wire to "Run" it ticks only while that is on.',
      ins: [port('run', 'Run', 'level')], outs: [port('tick', 'Tick')],
    },
  },
  {
    id: 'logic:counter', title: 'Counter', ...BOX, tags: ['count', 'sum'],
    data: { target: 3, again: true }, schema: { target: 'int:1..9999', again: 'bool' },
    fields: [{ key: 'target', label: 'Rings at', type: 'number', min: 1, max: 9999 }, { key: 'again', label: 'Then starts over', type: 'toggle' }],
    gadget: {
      icon: 'hash', blurb: 'Counts signals and rings when it reaches its number.',
      ins: [port('add', 'Count one'), port('sub', 'Take one away'), port('reset', 'Back to zero')],
      outs: [port('full', 'Reached'), port('count', 'Number', 'number')],
    },
  },
  {
    id: 'logic:memory', title: 'Memory', ...BOX, tags: ['remember', 'latch', 'switch'],
    data: { start: false }, schema: { start: 'bool' },
    fields: [{ key: 'start', label: 'On at the beginning', type: 'toggle' }],
    gadget: {
      icon: 'toggle-left', blurb: 'Stays on once it was switched on, until something switches it off.',
      ins: [port('flip', 'Flip'), port('on', 'Switch on'), port('off', 'Switch off')], outs: [port('state', 'State', 'level')],
    },
  },
  {
    id: 'logic:dice', title: 'Dice', ...BOX, tags: ['random', 'chance'],
    data: { ways: 2 }, schema: { ways: 'int:2..4' },
    fields: [{ key: 'ways', label: 'Ways', type: 'number', min: 2, max: 4 }],
    gadget: {
      icon: 'dices', blurb: 'Sends the signal one way or another. Nobody knows which.',
      ins: [port('roll', 'Roll')], outs: [port('one', 'One'), port('two', 'Two'), port('three', 'Three'), port('four', 'Four')],
    },
  },
];
