import { useState } from 'react';
import { downloadFile } from '@utils/file';
import {
  runBackgroundTask,
  type BackgroundMode,
  type BackgroundResult
} from './background-task';
import ImageTaskStatus from './ImageTaskStatus';
import ImageCutoutDialog from './ImageCutoutDialog';
import type { CutoutAdjustments } from './cutout-mask';
import { decodeImage } from './render-image';
import { snapshotFile, type ImageSnapshot } from './snapshot';
import type { ImageSource } from './session';
import useImageTask from './use-image-task';

export type ImageComparison = { snapshot: ImageSnapshot; result: ImageSource };

export default function ImageBackgroundPanel({
  snapshot,
  comparing,
  disabled,
  onPreview,
  onApply
}: {
  snapshot: ImageSnapshot | null;
  comparing: boolean;
  disabled: boolean;
  onPreview: (comparison: ImageComparison | null) => void;
  onApply: (comparison: ImageComparison) => void;
}) {
  const [mode, setMode] = useState<BackgroundMode>('auto');
  const [editing, setEditing] = useState<ImageSnapshot | null>(null);
  const [refined, setRefined] = useState<
    (ImageComparison & { adjustments: CutoutAdjustments }) | null
  >(null);
  const task = useImageTask<{
    image: ImageSource;
    input: File;
    method: BackgroundResult['method'];
  }>(snapshot);
  const start = () => {
    if (!snapshot) return;
    setRefined(null);
    onPreview(null);
    void task.run(async (job) => {
      const input = await snapshotFile(snapshot, job.signal);
      const { file, method } = await runBackgroundTask(input, job, mode);
      const result = await decodeImage(file);
      job.signal?.throwIfAborted();
      onPreview({ snapshot, result });
      return { image: result, method, input };
    });
  };
  const currentRefinement = refined?.snapshot === snapshot ? refined : null;
  const comparison =
    currentRefinement ??
    (snapshot && task.result ? { snapshot, result: task.result.image } : null);
  return (
    <div className="iw-settings iw-task-panel">
      <h2>去背景</h2>
      <p className="iw-task-hint">
        {!snapshot
          ? '打开图片后即可去除背景。'
          : mode === 'auto'
            ? '适合人物、商品等主体明确的图片。'
            : '适合背景颜色一致、主体与底色有明显区别的图片。'}
      </p>
      <label className="iw-field">
        处理方式
        <select
          value={mode}
          disabled={task.running}
          onChange={(event) => {
            setMode(event.target.value as BackgroundMode);
            task.cancel();
            setRefined(null);
            onPreview(null);
          }}
        >
          <option value="auto">自动抠图</option>
          <option value="color">纯色去底</option>
        </select>
      </label>
      <button
        type="button"
        className={comparison ? undefined : 'iw-primary'}
        disabled={!snapshot || disabled || task.running}
        onClick={start}
      >
        开始去背景
      </button>
      <ImageTaskStatus {...task} />
      {task.result?.method === 'ai' && (
        <p className="iw-task-hint" role="status">
          AI 已识别主体并去除背景。
        </p>
      )}
      {task.result?.method === 'fallback' && (
        <p className="iw-task-hint" role="status">
          AI 抠图暂不可用，已用纯色去底处理。
        </p>
      )}
      {comparison && (
        <div className="iw-task-actions" role="group" aria-label="去背景对比">
          <button
            type="button"
            aria-pressed={!comparing}
            onClick={() => onPreview(null)}
          >
            处理前
          </button>
          <button
            type="button"
            aria-pressed={comparing}
            onClick={() => onPreview(comparison)}
          >
            去背景结果
          </button>
        </div>
      )}
      {snapshot && (
        <button
          type="button"
          disabled={disabled || task.running}
          onClick={() => setEditing(snapshot)}
        >
          {comparison ? '修整边缘' : '手动抠图'}
        </button>
      )}
      {comparison && (
        <div className="iw-task-actions">
          <button
            type="button"
            className="iw-primary"
            onClick={() => downloadFile(comparison.result.file)}
          >
            下载透明 PNG
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onApply(comparison)}
          >
            应用到画布
          </button>
        </div>
      )}
      {snapshot && editing === snapshot && (
        <ImageCutoutDialog
          snapshot={snapshot}
          input={task.result?.input}
          initial={task.result?.image}
          adjustments={currentRefinement?.adjustments}
          onClose={() => setEditing(null)}
          onConfirm={(result, adjustments) => {
            const next = { snapshot, result };
            setRefined({ ...next, adjustments });
            onPreview(next);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
