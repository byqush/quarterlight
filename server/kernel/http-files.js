// The files of the page: all of them in memory, one version for all, and the scripts the browser will need, read from their own imports.
//
// Left alone, a browser finds these files one import after the other, and asks for each of them again on every visit. The page spares it both.
// It names every script at once (modulepreload), and every address in it carries a version: /v/<version>/client/main.js. The version is counted
// from the contents of all files, and under it goes out what it was counted from. So such an address never changes its meaning, and a browser may
// keep it for good; after an update the page names other addresses. The plain address /client/main.js works as well and is asked for every time.
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const AREAS = ['client', 'shared', 'modules', 'vendor'];
const START = '/client/main.js', PAGE = '/client/index.html';
const IMPORT_MAP = /(<script\b[^>]*\btype\s*=\s*["']?importmap[^>]*>)([\s\S]*?)(<\/script>)/i, MAIN = /<script\b[^>]*\btype\s*=\s*["']?module\b/i;
/** import x from '...', export { x } from '...', import '...' and import('...'). A match inside a comment does no harm: what is no file is left out. */
const IMPORTS = /\b(?:import|export)\b[^'"`;()]*?\bfrom\s*(['"])([^'"\n]+)\1|\bimport\s*\(?\s*(['"])([^'"\n]+)\3/g;

export const importsOf = text => [...new Set([...text.matchAll(IMPORTS)].map(m => m[2] ?? m[4]))];

/** The address behind the name in an import, as the browser finds it: a path, or a name of the import map, whole or up to its last slash. */
export function resolveImport(name, from, map) {
  if (/^\.{0,2}\//.test(name)) return new URL(name, `http://x${from}`).pathname;
  const key = Object.hasOwn(map, name) ? name : Object.keys(map).find(k => k.endsWith('/') && name.startsWith(k));
  return key === undefined ? null : map[key] + name.slice(key.length);
}

const sum = data => createHash('sha256').update(data).digest('hex');

/** publicFile(parts) says where a public address lies on the disk, or null. modules() is the list of GET /api/boot. */
export function createFiles({ publicFile, modules }) {
  const kept = new Map();                // address -> what was read, so that only changed files are read again
  let current = { version: null, files: new Map() }, looking = null, next = null;

  async function read(path) {
    const place = publicFile(path.split('/').slice(1));
    if (!place) return null;
    const file = join(place[0], ...place[1]);
    try {
      const { size, mtimeMs } = await stat(file), stamp = `${size} ${mtimeMs}`, old = kept.get(path);
      if (old?.stamp === stamp) return old;
      const data = await readFile(file), made = { path, stamp, data, sum: sum(data), imports: /\.m?js$/.test(path) ? importsOf(data.toString('utf8')) : [] };
      kept.set(path, made);
      return made;
    } catch { return null; }             // not there: whoever imports it will say so
  }

  /** Every file below the public folders of the kernel and of the modules that are on. */
  async function list() {
    const areas = ['/client', '/shared', ...modules().flatMap(m => [`/modules/${m.id}/client`, `/modules/${m.id}/shared`])];
    const found = await Promise.all(areas.map(async area => {
      const [folder] = publicFile([...area.split('/').slice(1), 'x']) ?? [];
      const inside = folder ? await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => []) : [];
      return inside.filter(e => e.isFile()).map(e => area + join(e.parentPath, e.name).slice(folder.length).replaceAll('\\', '/'));
    }));
    return found.flat();
  }

  /** Reads what is new. Asked for with every visit of the page, because that is the moment when a new version may begin. */
  async function look() {
    const reading = new Map(), once = path => reading.get(path) ?? reading.set(path, read(path)).get(path);
    const listed = await list(), page = await once(PAGE);
    if (!page) return null;
    await Promise.all(listed.map(once));
    const html = page.data.toString('utf8').replace(/\r\n?/g, '\n'), map = JSON.parse(IMPORT_MAP.exec(html)?.[2] ?? '{}').imports ?? {};

    /** Everything the entries need that is not in `known` yet, from the entries inwards. */
    async function reach(entries, known) {
      const way = new Set(entries), out = [];
      for (const path of way) {          // it grows while we walk along it
        const file = known.has(path) ? null : await once(path);
        if (!file) continue;
        known.add(path);
        out.push(path);
        for (const name of file.imports) { const to = resolveImport(name, path, map); if (to) way.add(to); }
      }
      return out;
    }
    const known = new Set(), kernel = await reach([START], known);
    const rest = await reach(modules().flatMap(m => ['shared', 'client'].filter(side => m[side]).map(side => `/modules/${m.id}/${side}/index.js`)), known);
    const files = new Map();
    for (const [path, file] of reading) if (await file) files.set(path, await file);
    const version = sum([...files.values()].map(f => `${f.path} ${f.sum}`).sort().join('\n')).slice(0, 12);
    current = { version, files };
    return { version, html, map, kernel, rest };
  }

  /** A look that began after the visitor came, and never more than one at a time: whoever comes while one is running shares the next. */
  function fresh() {
    if (!looking) return looking = look().finally(() => { looking = null; });
    return next ??= looking.catch(() => {}).then(() => { next = null; return fresh(); });
  }

  /**
   * The page as it goes out: index.html with the version in its addresses, and with the names of all scripts. A browser that gets all of them at once
   * compiles hundreds of files before it runs the first line. So those of the modules lie in a <template>, where nothing happens to them until
   * app.js takes them out: when the kernel is there and starts to build itself, which leaves the line free. Low, so that the title gets its letters
   * and icons in between.
   */
  async function page() {
    const seen = await fresh();
    if (!seen) return null;
    const base = `/v/${seen.version}`, at = path => (AREAS.includes(path.split('/')[1]) ? base + path : path);
    const imports = Object.fromEntries([...Object.entries(seen.map).map(([name, path]) => [name, at(path)]), ...AREAS.map(area => [`/${area}/`, `${base}/${area}/`])]);
    const names = (paths, more = '') => paths.map(path => `<link rel="modulepreload" href="${at(path)}"${more}>`).join('\n  ');
    return seen.html
      .replace(IMPORT_MAP, (_, open, text, close) => open + JSON.stringify({ imports }) + close)
      .replace(/\b(href|src)="(\/client\/[^"]*)"/g, (_, key, path) => `${key}="${at(path)}"`)
      .replace(MAIN, tag => `${names(seen.kernel)}\n  <template id="modules">${names(seen.rest, ' fetchpriority="low"')}</template>\n  ${tag}`);
  }

  return { page, find: (version, path) => (version === current.version ? current.files.get(path) ?? null : null) };
}
