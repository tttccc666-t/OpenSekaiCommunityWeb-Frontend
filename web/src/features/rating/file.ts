import { tr } from '../../i18n';
import { readChart } from '../tools/engine/timing';
import { difficulties, levelLabel } from '../catalog/types';

export async function readDraftFile(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!/\.zip$/i.test(file.name)) {
    const { chart } = await readChart(file);
    return { chart, level: '', difficulty: undefined };
  }
  const { openZip } = await import('../tools/editor/zip');
  const zip = await openZip(file, signal);
  const manifest = await zip.get('manifest.json', 'application/json');
  let data;
  try {
    data = JSON.parse((await manifest.text()).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(tr('请检查谱面包中的 manifest.json。'));
  }
  const difficulty = difficulties.find(
    (d) => d === String(data?.musicDifficultyType).toLowerCase(),
  );
  if (!difficulty) throw new Error(tr('无法从清单中读取难度类别，请检查 musicDifficultyType。'));
  const level =
    Number.isSafeInteger(data?.playLevel) && data.playLevel > 0
      ? levelLabel({ playLevel: data.playLevel, isPlus: data.isPlus === true })
      : '';
  const { chart } = await readChart(await zip.get('score.json', 'application/json'));
  return { chart, difficulty, level };
}
