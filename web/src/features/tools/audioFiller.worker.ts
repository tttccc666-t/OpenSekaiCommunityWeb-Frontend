import { vorbisEncoder } from './audioFiller.vorbis';

let encode: Awaited<ReturnType<typeof vorbisEncoder>>;
self.onmessage = async ({ data }) => {
  try {
    if (typeof data.channels === 'number') {
      encode = await vorbisEncoder(data);
      self.postMessage('ready');
    } else {
      self.postMessage(encode(data.channels, data.done) ?? 'ready');
    }
  } catch {
    self.postMessage('error');
  }
};
