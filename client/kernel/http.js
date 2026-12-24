// JSON over HTTP to our own server. Every failure becomes an Error whose message can be shown to a player. err.status is the status, 0 without an
// answer, and err.data the whole answer, for refusals that say more than a sentence.

const TIMEOUT = 15000;

function sentence(status) {
  if (status === 401) return 'Please sign in first.';
  if (status === 403) return 'You are not allowed to do that.';
  if (status === 404) return 'That does not exist here.';
  if (status === 413) return 'That is too large to send.';
  if (status === 429) return 'That was a little too fast. Wait a moment and try again.';
  return status >= 500 ? 'The server stumbled over that. Try again in a moment.' : 'The server refused that.';
}

export function createHttp(app, fetcher = (...a) => fetch(...a)) {
  async function call(method, path, body) {
    let res;
    try {
      res = await fetcher(path, {
        method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT),
        headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      const late = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw Object.assign(new Error(late ? 'The server took too long to answer. Try again.' : 'The server cannot be reached. Is Quarterlight still running?'), { status: 0, cause: err });
    }
    const text = await res.text().catch(() => '');
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    if (!res.ok) throw Object.assign(new Error(typeof data?.error === 'string' ? data.error : sentence(res.status)), { status: res.status, data });
    if (text && data === null && text.trim() !== 'null') throw Object.assign(new Error('The server sent an answer that makes no sense.'), { status: res.status });
    return data;
  }

  return {
    get: path => call('GET', path),
    post: (path, body = {}) => call('POST', path, body),
    del: path => call('DELETE', path),
  };
}
