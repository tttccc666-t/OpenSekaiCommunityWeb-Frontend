import init from '@audio/encode-ogg';

// Preserve mono/stereo. As in the original tool, mix additional channels into
// their corresponding side instead of silently dropping them for Vorbis.
function stereo(planes: Float32Array[]) {
  if (planes.length <= 2) return planes;
  const pair = [new Float32Array(planes[0].length), new Float32Array(planes[0].length)];
  planes.forEach((plane, i) => {
    const side = i % 2;
    const target = pair[side];
    const count = Math.floor((planes.length + 1 - side) / 2);
    for (let n = 0; n < plane.length; n++) target[n] += plane[n] / count;
  });
  return pair;
}

export async function vorbisEncoder({
  sampleRate,
  channels,
  quality,
}: {
  sampleRate: number;
  channels: number;
  quality: number;
}) {
  // libvorbis quality 0.0–1.0 is expressed on a 0–10 scale by this wrapper.
  const encoder = await init({ sampleRate, channels, quality: quality * 10 });
  const parts: BlobPart[] = [];
  return (planes: Float32Array[], done: boolean) => {
    const part = encoder.encode(stereo(planes));
    if (part.length) parts.push(part.slice());
    if (!done) return;
    parts.push(encoder.flush().slice());
    encoder.free();
    return new Blob(parts, { type: 'audio/ogg' });
  };
}
