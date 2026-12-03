import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Glyph from '@components/workbench/Glyph';
import ImageCanvas from './ImageCanvas';
import ImageCutoutSurface, { type CutoutBackdrop } from './ImageCutoutSurface';
import {
  exportCutout,
  type BrushMode,
  type CutoutAdjustments,
  type Stroke
} from './cutout-mask';
import { decodeImage } from './render-image';
import { snapshotFile, type ImageSnapshot } from './snapshot';
import type { ImageSource } from './session';

const brushTools = [
  { id: 'erase', label: '擦除' },
  { id: 'restore', label: '恢复' },
  { id: 'pan', label: '移动画布' }
] as const;

export default function ImageCutoutDialog({
  snapshot,
  input,
  initial,
  adjustments,
  onClose,
  onConfirm
}: {
  snapshot: ImageSnapshot;
  input?: File;
  initial?: ImageSource;
  adjustments?: CutoutAdjustments;
  onClose: () => void;
  onConfirm: (result: ImageSource, adjustments: CutoutAdjustments) => void;
}) {
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [original, setOriginal] = useState<ImageSource>();
  const [tool, setTool] = useState<BrushMode | 'pan'>('erase');
  const [diameter, setDiameter] = useState(24);
  const [feather, setFeather] = useState(adjustments?.feather ?? 0);
  const [backdrop, setBackdrop] = useState<CutoutBackdrop>('transparent');
  const [showOriginal, setShowOriginal] = useState(false);
  const [history, setHistory] = useState<{
    strokes: readonly Stroke[];
    index: number;
  }>({
    strokes: adjustments?.strokes ?? [],
    index: adjustments?.strokes.length ?? 0
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const strokes = useMemo(
    () => history.strokes.slice(0, history.index),
    [history]
  );
  const canConfirm = !!adjustments || strokes.length > 0 || feather > 0;
  const canUndo = history.index > 0;
  const canRedo = history.index < history.strokes.length;
  const stepHistory = (direction: number) =>
    setHistory((current) => ({
      ...current,
      index: Math.max(
        0,
        Math.min(current.strokes.length, current.index + direction)
      )
    }));

  useEffect(() => {
    const element = dialog.current;
    const controller = new AbortController();
    const { signal } = controller;
    element?.showModal();
    void Promise.resolve()
      .then(async () => {
        signal.throwIfAborted();
        const file = input ?? (await snapshotFile(snapshot, signal));
        const image = await decodeImage(file);
        if (!signal.aborted) setOriginal(image);
      })
      .catch((reason: unknown) => {
        if (!signal.aborted)
          setError(reason instanceof Error ? reason.message : '无法读取原图。');
      });
    return () => {
      controller.abort();
      element?.close();
    };
  }, [snapshot, input]);

  const confirm = async () => {
    if (!original || !canConfirm || saving) return;
    setSaving(true);
    setError('');
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      if (!dialog.current?.open) return;
      const result = await exportCutout(
        original,
        initial ?? original,
        strokes,
        feather,
        original.file
      );
      if (dialog.current?.open) onConfirm(result, { strokes, feather });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法生成抠图结果。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="iw-cutout-dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        const key = event.key.toLowerCase();
        if (!(event.ctrlKey || event.metaKey) || (key !== 'z' && key !== 'y'))
          return;
        event.stopPropagation();
        if (
          saving ||
          event.altKey ||
          (event.target as HTMLElement).closest('input, select')
        )
          return;
        event.preventDefault();
        stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
      }}
    >
      <header className="iw-cutout-heading">
        <h2 id={heading}>修整抠图</h2>
        <button
          type="button"
          className="iw-icon-button"
          aria-label="关闭修整"
          disabled={saving}
          onClick={onClose}
        >
          <Glyph name="close" size={19} />
        </button>
      </header>
      {original ? (
        <div className="iw-layout iw-cutout-layout">
          <ImageCanvas
            source={original}
            size={original}
            loading={false}
            onError={setError}
            renderSurface={(displaySize) => (
              <ImageCutoutSurface
                original={original}
                initial={initial ?? original}
                strokes={strokes}
                feather={feather}
                brush={showOriginal || saving || tool === 'pan' ? null : tool}
                diameter={diameter}
                showOriginal={showOriginal}
                backdrop={backdrop}
                displaySize={displaySize}
                onStroke={(stroke) =>
                  setHistory((current) => ({
                    strokes: [
                      ...current.strokes.slice(0, current.index),
                      stroke
                    ],
                    index: current.index + 1
                  }))
                }
                onError={setError}
              />
            )}
          />
          <aside className="iw-sidebar iw-settings">
            <fieldset disabled={saving}>
              <div
                className="iw-task-actions"
                role="group"
                aria-label="画笔工具"
              >
                {brushTools.map(({ id, label }) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={tool === id && !showOriginal}
                    onClick={() => {
                      setTool(id);
                      setShowOriginal(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="iw-slider">
                <span>画笔大小</span>
                <output aria-hidden="true">{diameter} px</output>
                <input
                  aria-label="画笔大小"
                  type="range"
                  min={4}
                  max={128}
                  value={diameter}
                  onChange={(event) => setDiameter(event.target.valueAsNumber)}
                />
              </label>
              <label className="iw-slider">
                <span>边缘羽化</span>
                <output aria-hidden="true">{feather} px</output>
                <input
                  aria-label="边缘羽化"
                  type="range"
                  min={0}
                  max={20}
                  value={feather}
                  onChange={(event) => setFeather(event.target.valueAsNumber)}
                />
              </label>
              <label className="iw-field">
                预览底色
                <select
                  value={backdrop}
                  onChange={(event) =>
                    setBackdrop(event.target.value as CutoutBackdrop)
                  }
                >
                  <option value="transparent">透明棋盘格</option>
                  <option value="white">白色</option>
                  <option value="black">黑色</option>
                </select>
              </label>
              <div
                className="iw-task-actions"
                role="group"
                aria-label="预览与历史"
              >
                <button
                  type="button"
                  aria-pressed={showOriginal}
                  onClick={() => setShowOriginal(!showOriginal)}
                >
                  查看原图
                </button>
                <button
                  type="button"
                  className="iw-icon-button"
                  aria-label="撤销画笔"
                  title="撤销画笔"
                  disabled={!canUndo}
                  onClick={() => stepHistory(-1)}
                >
                  <Glyph name="undo" size={18} />
                </button>
                <button
                  type="button"
                  className="iw-icon-button"
                  aria-label="重做画笔"
                  title="重做画笔"
                  disabled={!canRedo}
                  onClick={() => stepHistory(1)}
                >
                  <Glyph name="redo" size={18} />
                </button>
              </div>
            </fieldset>
          </aside>
        </div>
      ) : (
        !error && (
          <p className="iw-cutout-loading" role="status">
            正在读取原图…
          </p>
        )
      )}
      <footer className="iw-cutout-footer">
        {error && (
          <p className="iw-alert" role="alert">
            {error}
          </p>
        )}
        <div className="iw-settings-actions">
          <button type="button" disabled={saving} onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="iw-primary"
            disabled={!original || !canConfirm || saving}
            onClick={() => void confirm()}
          >
            {saving ? '正在生成 PNG…' : '确认修整'}
          </button>
        </div>
      </footer>
    </dialog>
  );
}
