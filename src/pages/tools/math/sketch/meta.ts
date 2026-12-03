import { lazy } from 'react';
import { defineTool } from '@tools/defineTool';

export const mathSketch = defineTool('math', {
  path: 'sketch',
  standalone: true,
  loadFullLocale: false,
  icon: 'mdi:shape-outline',
  component: lazy(() => import('./index')),
  keywords: [
    'MathSketch',
    '数学画图助手',
    '数学绘图',
    '教学绘图',
    '几何',
    '数轴',
    '线段图',
    '分数条'
  ],
  i18n: {
    name: 'translation:mathSketch.title',
    description: 'translation:mathSketch.description',
    shortDescription: 'translation:mathSketch.shortDescription',
    userTypes: ['generalUsers']
  }
});
