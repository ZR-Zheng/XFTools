import { transparentImage } from '../generic/remove-background/canvas';
import { decodeImage } from './render-image';
import { isCanvasSize, type ImageSource } from './session';

export type BrushMode = 'erase' | 'restore';
export type Point = { x: number; y: number };
export type Stroke = {
  mode: BrushMode;
  diameter: number;
  points: readonly Point[];
};
export type CutoutAdjustments = {
  strokes: readonly Stroke[];
  feather: number;
};

function brushMask(context: CanvasRenderingContext2D, stroke: Stroke) {
  const { points } = stroke;
  const start = points[0];
  context.globalCompositeOperation =
    stroke.mode === 'erase' ? 'destination-out' : 'source-over';
  context.fillStyle = context.strokeStyle = '#000';
  context.lineCap = context.lineJoin = 'round';
  context.lineWidth = stroke.diameter;
  context.beginPath();
  if (points.length === 1) {
    context.arc(start.x, start.y, stroke.diameter / 2, 0, 2 * Math.PI);
    context.fill();
  } else {
    context.moveTo(start.x, start.y);
    for (let index = 1; index < points.length; index++) {
      const { x, y } = points[index];
      context.lineTo(x, y);
    }
    context.stroke();
  }
}

function featherMask(
  ctx: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  radius: number
) {
  // Draw only the blurred shadow, offsetting the sharp image outside the canvas.
  ctx.save();
  ctx.shadowColor = '#000';
  ctx.shadowBlur = radius * 2;
  ctx.shadowOffsetX = mask.width;
  ctx.drawImage(mask, -mask.width, 0);
  ctx.restore();
}

export function renderCutout(
  canvas: HTMLCanvasElement,
  original: ImageSource,
  initial: ImageSource,
  strokes: readonly Stroke[],
  feather: number
) {
  const { width, height } = canvas;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('无法创建抠图画布。');
  context.clearRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  if (!strokes.length && feather === 0) {
    context.drawImage(initial.image, 0, 0, width, height);
    return;
  }

  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  try {
    const alpha = mask.getContext('2d', { willReadFrequently: true });
    if (!alpha) throw new Error('无法创建抠图蒙版。');
    alpha.imageSmoothingQuality = 'high';
    alpha.drawImage(initial.image, 0, 0, width, height);
    alpha.save();
    alpha.scale(width / original.width, height / original.height);
    for (const stroke of strokes) brushMask(alpha, stroke);
    alpha.restore();
    if (feather > 0) {
      featherMask(context, mask, (feather * width) / original.width);
      alpha.clearRect(0, 0, width, height);
      alpha.drawImage(canvas, 0, 0);
      context.clearRect(0, 0, width, height);
    }
    context.drawImage(original.image, 0, 0, width, height);
    // Keep the original RGB and cap the mask at the original alpha. Reading
    // strips keeps temporary pixel buffers small for full-resolution exports.
    for (let y = 0; y < height; y += 128) {
      const rows = Math.min(128, height - y);
      const pixels = context.getImageData(0, y, width, rows);
      const coverage = alpha.getImageData(0, y, width, rows).data;
      for (let a = 3; a < coverage.length; a += 4)
        pixels.data[a] = Math.min(pixels.data[a], coverage[a]);
      context.putImageData(pixels, 0, y);
    }
  } finally {
    mask.width = mask.height = 0;
  }
}

export async function exportCutout(
  original: ImageSource,
  initial: ImageSource,
  strokes: readonly Stroke[],
  feather: number,
  filename: File
) {
  if (!isCanvasSize(original))
    throw new Error('图片超过画布处理上限，请先裁剪或缩小图片。');
  const canvas = document.createElement('canvas');
  canvas.width = original.width;
  canvas.height = original.height;
  try {
    renderCutout(canvas, original, initial, strokes, feather);
    return await decodeImage(await transparentImage(canvas, filename));
  } finally {
    canvas.width = canvas.height = 0;
  }
}
