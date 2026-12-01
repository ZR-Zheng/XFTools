import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('MathSketch opens from search and restores and exports a drawing', async ({
  page,
  context
}) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: '搜索工具' }).fill('数轴');
  const launch = page.getByRole('link', {
    name: '数学画图助手 · 在新标签页打开'
  });
  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    launch.click()
  ]);
  await expect(tab).toHaveURL(/\/math\/sketch$/);

  const iframe = tab.locator('iframe[title="数学画图助手"]');
  await expect(iframe).toHaveAttribute('src', /\/math-sketch\/index\.html$/);
  const frame = iframe.contentFrame();
  const heading = frame.getByRole('heading', { name: '数学画图助手' });
  await expect(heading).toBeVisible();
  await frame.getByRole('button', { name: '矩形', exact: true }).click();
  await frame.getByLabel('空白绘图画布').press('Enter');
  await expect(frame.getByLabel('SVG 图形')).toBeVisible();

  await tab.reload();
  await expect(frame.getByLabel('SVG 图形')).toBeVisible();
  const [download] = await Promise.all([
    tab.waitForEvent('download'),
    frame.getByRole('button', { name: '导出 PNG', exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const png = await readFile(await download.path());
  expect(png.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  );

  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await iframe.boundingBox()).toMatchObject({
    x: 0,
    y: 0,
    width: 375,
    height: 812
  });
  await expect(heading).toBeVisible();
});

test('MathSketch reloads a replacement build with a new editor bundle', async ({
  page
}) => {
  await page.goto('/math/sketch');
  const frame = page.frameLocator('iframe[title="数学画图助手"]');
  const heading = frame.getByRole('heading', { name: '数学画图助手' });
  await expect(heading).toBeVisible();

  const originalEntry = await readFile('public/math-sketch/index.html', 'utf8');
  const originalScript = await frame
    .locator('script[type="module"][src]')
    .evaluate((script: HTMLScriptElement) => ({
      src: script.getAttribute('src')!,
      path: new URL(script.src).pathname
    }));
  const replacement = './assets/replacement-editor.js';
  await page.route('**/math-sketch/assets/replacement-editor.js', (route) =>
    route.fulfill({ path: `public${originalScript.path}` })
  );
  await page.route('**/math-sketch/index.html', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: originalEntry.replace(originalScript.src, replacement)
    })
  );

  const bundle = page.waitForResponse(
    '**/math-sketch/assets/replacement-editor.js'
  );
  await page.reload();
  expect((await bundle).ok()).toBe(true);
  await expect(heading).toBeVisible();
});
