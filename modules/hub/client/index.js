import { gear, piston, turnGear, movePiston } from './machine.js';

export default {
  setup(app) {
    app.props.model('hub:gear', { build: gear, update(view, prop) { turnGear(view, app.net.now() / 1000); } });
    app.props.model('hub:piston', { build: piston, update(view, prop) { movePiston(view, prop.data, app.net.now() / 1000); } });
  },
};
