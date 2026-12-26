import { tr } from '../../i18n';
import createDOMPurify from 'dompurify';
import { marked } from 'marked';
import { safeMarkdownImage, safeWebUrl } from './urls';

const allowedTags = [
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'strong',
  'em',
  'del',
  's',
  'hr',
  'br',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'img',
  'sup',
  'sub',
];

/** Markdown is untrusted even when authored by an administrator. Never return parser output directly. */
export function renderMarkdown(
  source: string,
  browserWindow: Window & typeof globalThis = window,
): string {
  if (source.length > 500_000) throw new Error(tr('正文较长，暂时无法安全显示。'));
  const purifier = createDOMPurify(browserWindow);
  const html = marked.parse(source, { async: false, gfm: true, breaks: false });
  const fragment = purifier.sanitize(html, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: ['href', 'title', 'src', 'alt', 'colspan', 'rowspan', 'start', 'align'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    FORBID_ATTR: ['style', 'id', 'name', 'srcset'],
    RETURN_DOM_FRAGMENT: true,
  });
  const origin = browserWindow.location.origin;
  // Explicit DOM operations only add validated URLs and plain text, never more HTML.
  for (const image of fragment.querySelectorAll('img')) {
    const src = image.getAttribute('src');
    if (safeMarkdownImage(src, origin)) {
      image.setAttribute('loading', 'lazy');
      image.setAttribute('decoding', 'async');
      image.setAttribute('referrerpolicy', 'no-referrer');
    } else if (safeWebUrl(src, true)) {
      const link = browserWindow.document.createElement('a');
      link.setAttribute('href', src);
      link.textContent = tr(
        '查看外部图片{0}',
        image.getAttribute('alt') ? `：${image.getAttribute('alt')}` : '',
      );
      image.replaceWith(link);
    } else {
      image.replaceWith(
        browserWindow.document.createTextNode(image.getAttribute('alt') || tr('图片不可用')),
      );
    }
  }
  for (const link of fragment.querySelectorAll('a')) {
    const href = link.getAttribute('href');
    if (!safeWebUrl(href, true)) {
      link.removeAttribute('href');
      continue;
    }
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('referrerpolicy', 'no-referrer');
    if (new URL(href, origin).origin !== origin) link.setAttribute('target', '_blank');
  }
  const container = browserWindow.document.createElement('div');
  container.append(fragment);
  return container.innerHTML;
}
