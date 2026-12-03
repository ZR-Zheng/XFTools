import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { renderCutout, type BrushMode, type Stroke } from './cutout-mask';
import { previewSize } from './render-image';
import type { ImageSource, Size } from './session';

export type CutoutBackdrop = 'transparent' | 'white' | 'black';

export default function ImageCutoutSurface({
  original,
  initial,
  strokes,
  feather,
  brush,
  diameter,
  showOriginal,
  backdrop,
  displaySize,
  onStroke,
  onError
}: {
  original: ImageSource;
  initial: ImageSource;
  strokes: readonly Stroke[];
  feather: number;
  brush: BrushMode | null;
  diameter: number;
  showOriginal: boolean;
  backdrop: CutoutBackdrop;
  displaySize: Size;
  onStroke: (stroke: Stroke) => void;
  onError: (error: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const active = useRef<{ id: number; stroke: Stroke } | null>(null);
  const [pending, setPending] = useState<Stroke | null>(null);
  const raster = previewSize(original);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      try {
        renderCutout(
          canvas.current,
          original,
          showOriginal ? original : initial,
          showOriginal ? [] : pending ? [...strokes, pending] : strokes,
          showOriginal ? 0 : feather
        );
      } catch {
        onError('无法预览抠图结果。');
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [original, initial, strokes, feather, pending, showOriginal, onError]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    if (cursor.current) {
      cursor.current.hidden =
        event.pointerType === 'touch' ||
        x < 0 ||
        y < 0 ||
        x >= bounds.width ||
        y >= bounds.height;
      cursor.current.style.left = `${x}px`;
      cursor.current.style.top = `${y}px`;
    }
    return {
      x: (x * original.width) / bounds.width,
      y: (y * original.height) / bounds.height
    };
  };

  return (
    <div
      className="iw-image-surface iw-cutout-surface"
      data-backdrop={backdrop}
      data-brush={brush ?? undefined}
      style={displaySize}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label="抠图画布"
        width={raster.width}
        height={raster.height}
        onPointerDown={(event) => {
          if (!brush || event.button !== 0 || active.current) return;
          event.stopPropagation();
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const stroke = {
            mode: brush,
            diameter: (diameter * original.width) / displaySize.width,
            points: [point(event)]
          };
          active.current = { id: event.pointerId, stroke };
          setPending(stroke);
        }}
        onPointerMove={(event) => {
          if (!brush) return;
          const next = point(event);
          const current = active.current;
          if (current?.id !== event.pointerId) return;
          const { stroke } = current;
          current.stroke = { ...stroke, points: [...stroke.points, next] };
          setPending(current.stroke);
        }}
        onPointerUp={(event) => {
          const current = active.current;
          if (current?.id !== event.pointerId) return;
          const { stroke } = current;
          const end = point(event);
          const last = stroke.points.at(-1)!;
          onStroke(
            end.x === last.x && end.y === last.y
              ? stroke
              : { ...stroke, points: [...stroke.points, end] }
          );
          active.current = null;
          setPending(null);
        }}
        onLostPointerCapture={(event) => {
          if (active.current?.id !== event.pointerId) return;
          active.current = null;
          setPending(null);
        }}
        onPointerLeave={() => {
          if (cursor.current) cursor.current.hidden = true;
        }}
      />
      {brush && (
        <span
          ref={cursor}
          className="iw-brush-cursor"
          style={{ width: diameter, height: diameter }}
          aria-hidden="true"
          hidden
        />
      )}
    </div>
  );
}
