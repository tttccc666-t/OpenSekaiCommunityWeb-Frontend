// Site-owned UI templates only. Run before interpolation: a title, username or
// piece of user input must never become the target of a substitution.
const phrases: Readonly<Record<string, string>> = {
  谱面广场: '刻薄广场',
  最新谱面: '刚出炉的刻薄谱面',
  热门谱面: '刻薄人气榜',
  随机试听: '随机听点刻薄的',
  换一组: '换批刻薄的',
  '曲名、谱师或 #标签': '搜曲名、谱师或 #刻薄标签',
  网站设置: '刻薄设置',
  外观: '刻薄外观',
  界面语言: '刻薄话 / 语言',
  跟随浏览器: '跟着浏览器刻薄',
  上传谱面: '上传刻薄谱',
  发布谱面: '发布刻薄谱',
  下载谱面: '带走刻薄谱',
  在线制谱: '在线写刻薄谱',
  谱面分析: '刻薄点评',
  定数预测: '刻薄估分',
  作品与共创: '刻薄共创',
  上架申请: '申请刻薄上架',
  管理后台: '刻薄后台',
  站内信: '刻薄来信',
  '登录 / 注册': '加入刻薄派',
  返回: '刻薄退场',
  取消: '不刻薄了',
  确定: '就要刻薄',
  保存: '留住刻薄',
  删除: '刻薄删掉',
  重新加载: '再刻薄一次',
  暂无: '还没刻薄',
  搜索: '刻薄搜搜',
  '加载中…': '正在酝酿刻薄…',
  踩音偏差: '检测到bpm187',
  检测到踩音偏差: '检测到bpm187',
};
export function keboText(source: string): string {
  if (!source.trim() || source.includes('刻薄') || source === '检测到bpm187') return source;
  if (Object.hasOwn(phrases, source)) return phrases[source];
  // Prefer a noun or verb within a short label; keep sentence punctuation and
  // format placeholders intact, even when Chinese and Latin text are mixed.
  if (source.length > 22 || /[。！？\n]/.test(source)) return '刻薄提醒：' + source;
  const noun =
    /(谱面|谱师|评论|用户|活动|音频|作品|设置|记录|消息|公告|难度|预览|文件|工具|封面|标签|工单|图表)/;
  if (noun.test(source)) return source.replace(noun, '刻薄$1');
  const verb =
    /^(查看|开始|继续|重新|去|前往|我的|全部|最新|更多|打开|选择|添加|修改|移除|上传|提交)(?=.)/;
  if (verb.test(source)) return source.replace(verb, '$1刻薄');
  return '刻薄' + (/^[A-Za-z0-9{]/.test(source) ? ' · ' : '') + source;
}

export function aprilDay(date = new Date()): string {
  return date.getMonth() === 3 && date.getDate() === 1 ? String(date.getFullYear()) : '';
}
