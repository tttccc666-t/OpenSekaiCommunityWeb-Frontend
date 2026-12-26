import { tr } from '../../i18n';
import {
  AudioBufferSink,
  BlobSource,
  Input,
  MP4,
  QTFF,
  WEBM,
  type WrappedAudioBuffer,
} from 'mediabunny';
import { checkLength } from './audioFiller';

// Keep gaps between video timestamps, trimming any AAC priming before t=0.
// Bound both the actual decoded samples and the timeline (a single corrupt
// timestamp must not turn a short song into a huge audio allocation).
export async function decodeTrack(
  file: File,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const input = new Input({ formats: [MP4, QTFF, WEBM], source: new BlobSource(file) });
  const abort = () => input.dispose();
  signal.addEventListener('abort', abort, { once: true });
  try {
    if (!(await input.canRead()))
      throw new Error(tr('无法识别视频，请检查文件或尝试 MP4、MOV 格式。'));
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error(tr('此视频不包含音轨。'));
    if (!(await track.canDecode()))
      throw new Error(tr('浏览器无法解码该视频的音轨，请先转换为 WAV 或 MP3。'));
    const sampleRate = await track.getSampleRate();
    const numberOfChannels = await track.getNumberOfChannels();
    const duration = await track.getDurationFromMetadata().catch(() => null);
    if (duration && duration > 0) checkLength(Math.ceil(duration * sampleRate), numberOfChannels);
    const chunks: WrappedAudioBuffer[] = [];
    let length = 0,
      decoded = 0;
    for await (const chunk of new AudioBufferSink(track).buffers()) {
      signal.throwIfAborted();
      const { buffer, timestamp } = chunk;
      if (
        buffer.sampleRate !== sampleRate ||
        buffer.numberOfChannels !== numberOfChannels ||
        !Number.isFinite(timestamp)
      )
        throw new Error(tr('视频的音轨参数有变化，请先转换音频格式。'));
      decoded += buffer.length;
      length = Math.max(length, Math.round(timestamp * sampleRate) + buffer.length);
      checkLength(Math.max(length, decoded), numberOfChannels);
      chunks.push(chunk);
      if (chunks.length % 32 === 0 && duration && duration > 0)
        progress(Math.min(0.98, length / sampleRate / duration));
    }
    signal.throwIfAborted();
    checkLength(length, numberOfChannels);
    const result = new AudioBuffer({ length, sampleRate, numberOfChannels });
    for (const { buffer, timestamp } of chunks) {
      const start = Math.round(timestamp * sampleRate);
      for (let channel = 0; channel < numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        result.getChannelData(channel).set(data.subarray(Math.max(0, -start)), Math.max(0, start));
      }
    }
    return result;
  } catch (err) {
    signal.throwIfAborted();
    throw err;
  } finally {
    signal.removeEventListener('abort', abort);
    if (!signal.aborted) input.dispose();
  }
}
