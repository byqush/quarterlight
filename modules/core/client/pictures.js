// A canvas as a file, without stopping the page.
//
// canvas.toBlob looks harmless, but a canvas lives on the graphics card: before the page gets its picture back it waits until the card has done
// everything it was asked before. In a city that is just being built that took 250 to 400 ms for one picture of 144 pixels, and 25 to 95 ms later on.
// Here the picture is handed to a worker while it still lies on the card, and the worker does the waiting.
const waiting = new Map();                 // number of the order -> what to call with the picture
let worker = null, count = 0;

function answer(id, blob) {
  waiting.get(id)?.(blob);
  waiting.delete(id);
}

function hire() {
  worker = new Worker(new URL('./pictures-worker.js', import.meta.url), { type: 'module', name: 'pictures' });
  worker.onmessage = ({ data }) => answer(data.id, data.blob);
  worker.onerror = () => {                 // it could not start or has stopped: nobody waits for ever, and the next order hires a new one
    worker.terminate();
    worker = null;
    for (const id of [...waiting.keys()]) answer(id, null);
  };
}

/** As canvas.toBlob: what the canvas shows at this moment is taken, whatever is drawn on it afterwards. Resolves to a Blob, or to null when there is no picture. */
export async function blobOf(canvas, type = 'image/png', quality = undefined) {
  const bitmap = await createImageBitmap(canvas).catch(() => null), id = ++count;
  if (!bitmap) return null;
  if (!worker) hire();
  return new Promise(done => {
    waiting.set(id, done);
    worker.postMessage({ id, bitmap, type, quality }, [bitmap]);
  });
}
