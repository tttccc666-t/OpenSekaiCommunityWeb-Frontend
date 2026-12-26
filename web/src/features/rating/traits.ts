import { tr } from '../../i18n';
// Names in the pinned model. A chart is searchable by its strongest tags,
// not by every trait that receives a percentile.
export const ratingTraits = [
  '4K',
  '手速',
  '爆发',
  '体力',
  '非交互',
  '楼梯',
  '判定干扰',
  '双押',
  '点滑混合',
  '左右分工',
  '交互',
  '锁手',
  '节奏精度',
  '滑后接点',
  '视认难',
  '定向滑',
  '滑键',
  '描点',
  '尾滑',
  '变拍',
  '单手双押',
  '多押',
  '多指键盘',
  '多指点滑',
  '纵连',
  '大移动',
  '出张',
  '小粒',
  '大小键',
  '曲折长条',
  '叠条',
  '换手',
  '换指',
  '尾判',
  '变速',
  '慢速',
  '认知难',
  '跳拍',
  '微纵连',
  '6K',
];
export const traitChoices = [
  {
    value: '',
    get label() {
      return tr('全部配置');
    },
  },
  ...ratingTraits.map((value) => ({
    value,
    get label() {
      return tr(value);
    },
  })),
];
