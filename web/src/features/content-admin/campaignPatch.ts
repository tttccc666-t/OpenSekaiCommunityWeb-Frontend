import { tr } from '../../i18n';
import { postJson } from '../../lib/http';
import { parseCampaignCss } from '../community/campaignCss';
import { requestKey } from './contract';

export type PatchMode = 'all' | 'mobile' | 'hover';
export function patchParts(root: ShadowRoot) {
  const result: Record<string, string> = {};
  const add = (key: string, label: string) => {
    if (root.querySelector(key)) result[key] = label;
  };
  add('.hero', tr('首屏'));
  add('.hero .title', tr('活动标题'));
  add('.hero .logo', tr('标题图'));
  add('.hero .artwork', tr('活动头图'));
  add('.hero .info', tr('首屏信息'));
  add('.hero .tagline', tr('首屏宣传语'));
  add('.hero .dates', tr('活动时间'));
  add('.hero .join', tr('参加活动'));
  root.querySelectorAll('.story > .section').forEach((_, i) => {
    const chapter = '.section-' + (i + 1);
    const name = tr('第 {0} 段', i + 1);
    add(chapter, name);
    add(chapter + ' .inner', name + ' · ' + tr('版式'));
    add(chapter + ' .heading', name + ' · ' + tr('段落标题'));
    add(chapter + ' .body', name + ' · ' + tr('段落正文'));
    add(chapter + ' .illustration', name + ' · ' + tr('活动头图'));
    add(chapter + ' .logo', name + ' · ' + tr('标题图'));
  });
  return result;
}
export function presentation(node: Element) {
  const css = getComputedStyle(node);
  return [
    'color',
    'background-color',
    'font-size',
    'font-weight',
    'letter-spacing',
    'line-height',
    'text-align',
    'padding',
    'border-radius',
    'width',
    'height',
    'display',
    'gap',
    'opacity',
    'object-fit',
    'object-position',
  ]
    .map((name) => name + ': ' + css.getPropertyValue(name))
    .join('; ')
    .slice(0, 1100);
}
export function patchText(part: string, mode: PatchMode, declarations: unknown) {
  if (
    typeof declarations !== 'string' ||
    declarations.length > 4096 ||
    /[{}@]|\/\*|\*\//.test(declarations) ||
    !/^-?[a-zA-Z_][\w-]*\s*:\s*\S/.test(declarations.trim()) ||
    !/^(?:\.hero(?: \.(?:title|logo|tagline|join|dates|artwork|info))?|\.section-[1-4](?: \.(?:heading|body|illustration|logo|inner))?)$/.test(
      part,
    )
  )
    return '';
  // The structural parser constrains the sheet. Also reject a whole block
  // of unrecognized declarations rather than reporting a no-op as a change.
  const style = document.createElement('div').style;
  style.cssText = declarations;
  if (!style.length) return '';
  const rule =
    '.poster ' +
    part +
    (mode === 'hover' ? ':hover' : '') +
    ' {\n  ' +
    declarations.trim().replaceAll('\n', '\n  ') +
    '\n}';
  const patch =
    mode === 'mobile'
      ? '@container poster (width < 640px) {\n  ' + rule.replaceAll('\n', '\n  ') + '\n}'
      : rule;
  return parseCampaignCss(patch).count === 1 ? patch : '';
}
export async function generatePatch(
  part: string,
  mode: PatchMode,
  presentation: string,
  brief: string,
  csrf: string,
  signal: AbortSignal,
) {
  const data = await postJson<Record<string, unknown>>(
    '/web-api/content-admin.php',
    {
      resource: 'events',
      action: 'generate',
      kind: 'patch',
      requestId: requestKey(),
      csrf,
      part,
      brief,
      presentation: mode + '; ' + presentation,
    },
    'content-admin',
    signal,
  );
  signal.throwIfAborted();
  const rule =
    data?.kind === 'patch' && data.part === part ? patchText(part, mode, data.declarations) : '';
  if (!rule) throw new Error(tr('局部样式无效，已保留原稿。'));
  return rule;
}
