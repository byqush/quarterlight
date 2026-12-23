# Worlds

Making worlds, keeping them, lighting them, finding them.

- `shared/messages.js` every message with its schema; `moods.js` skies to choose from; `stage.js` the six worlds of the house; `props-*.js` our props.
- `server/core/` cards, likes, guest books, visitor numbers, covers, and the thread that draws miniatures. `client/core/` turns miniatures into pictures.
- `wish` makes a world, `keep` looks after it, `atlas` finds it, `ignite` lights it, `stage` holds the showcase worlds. Each has a server file, a folder in `client/` and a style sheet.

Design, data flow and services: `docs/squads/L07.md`. Tests: `node --test modules/worlds/test/*.test.js`.
