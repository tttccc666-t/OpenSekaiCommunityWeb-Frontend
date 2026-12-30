import { tr } from '../../i18n';

export const cssLimit = 128 * 1024;
export const cssBytes = (css: string) => new TextEncoder().encode(css).length;
const pairs: Record<string, string> = { '{': '}', '(': ')', '[': ']' };

// Use the browser for the cascade, nesting, selectors and values. This scanner
// only enforces the same boundaries as server/lib/event-css.php. Mask strings
// and comments so content, including Unicode escapes, is kept byte-for-byte.
export function parseCampaignCss(css = '') {
  const fail = (error: string, offset = 0) => ({
    error,
    line: css.slice(0, offset).split(/\r\n?|\n/).length,
    text: '',
    count: 0,
  });
  if (cssBytes(css) > cssLimit) return fail(tr('CSS 不能超过 128 KiB。'));
  const control = css.search(/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/);
  if (control >= 0) return fail(tr('CSS 含有不可显示的控制字符。'), control);
  const stack: { end: string; at: number }[] = [];
  const edits: { at: number; end: number; to: string }[] = [];
  let count = 0,
    start = 0,
    code = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i]!;
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) return fail(tr('CSS 注释缺少 */。'), i);
      code += ' '.repeat(end + 2 - i);
      i = end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const open = i;
      while (++i < css.length && css[i] !== ch) {
        if (css[i] === '\\') {
          i++;
          if (css[i] === '\r' && css[i + 1] === '\n') i++;
        } else if (/[\r\n\f]/.test(css[i]!)) return fail(tr('CSS 字符串缺少结束引号。'), open);
      }
      if (i >= css.length) return fail(tr('CSS 字符串缺少结束引号。'), open);
      code += '"' + ' '.repeat(i - open - 1) + '"';
      continue;
    }
    code += ch;
    const end = pairs[ch];
    if (end) {
      if (stack.length >= 64) return fail(tr('CSS 嵌套过深。'), i);
      stack.push({ end, at: i });
    } else if ('}])'.includes(ch) && stack.pop()?.end !== ch)
      return fail(tr('CSS 括号不匹配。'), i);
    if (stack.length || (ch !== '}' && ch !== ';')) continue;

    const unsafe = code.search(
      /\\|@import|:\s*(?:host\b|slotted\b)|(?:url|src|image|image-set|expression|element)\s*\(|<\/?(?:style|script)\b/i,
    );
    if (unsafe !== -1)
      return fail(
        tr(
          'CSS 仅限宣传区：不支持外链、宿主选择器、脚本或字符串外的转义。图片请使用 var(--banner-image) 或 var(--logo-image)。',
        ),
        start + unsafe,
      );
    if (ch === ';' && !/^\s*@layer\b/i.test(code)) return fail(tr('请填写完整的 CSS 规则。'), i);
    if (ch === '}') count++;
    // Old width breakpoints must follow the editor canvas, not the monitor.
    // Keep feature queries, orientation, motion and print media native.
    for (const match of code.matchAll(
      /:root(?![\w-])|@media(?=\s*\(\s*(?:(?:min-|max-)?width\s*[:<=>]|[\d.]+[\w%]+\s*[<=>]+\s*width\b)[^(){}]*\)\s*\{)/gi,
    )) {
      const at = start + match.index;
      edits.push({
        at,
        end: at + match[0].length,
        to: match[0][0] === ':' ? '.poster' : '@container poster ',
      });
    }
    start = i + 1;
    code = '';
  }
  if (stack.length) return fail(tr('CSS 括号未闭合。'), stack[stack.length - 1]!.at);
  if (code.trim()) return fail(tr('请填写完整的 CSS 规则。'), start + code.search(/\S/));
  let text = '',
    from = 0;
  for (const edit of edits) {
    text += css.slice(from, edit.at) + edit.to;
    from = edit.end;
  }
  return { error: '', line: 0, text: text + css.slice(from), count };
}
