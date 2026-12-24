// Waits for the graphics card in place of the page, see pictures.js.
self.onmessage = async ({ data: { id, bitmap, type, quality } }) => {
  let blob = null;
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('bitmaprenderer').transferFromImageBitmap(bitmap);
    blob = await canvas.convertToBlob({ type, quality });
  } catch { /* the picture was lost together with the graphics card: null says so */ }
  self.postMessage({ id, blob });
};
