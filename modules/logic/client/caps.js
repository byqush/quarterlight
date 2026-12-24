// The key cap on a button. On a phone the button itself is the key, so there is none.
export const cap = (app, action) => (app.input.device === 'touch' ? null : app.ui.h('kbd', null, app.input.glyph(action)));
