import { useEffect, useState } from 'react';
import './static-tool-frame.css';

type FrameSource = { src: string } | { srcDoc: string };

async function loadFrame(
  entryPath: string,
  signal: AbortSignal
): Promise<FrameSource> {
  const url = new URL(
    `${import.meta.env.BASE_URL}${entryPath}`,
    window.location.href
  );
  const response = await fetch(url, { cache: 'no-cache', signal });
  if (!response.ok) throw new Error('Missing tool index');

  const entry = new DOMParser().parseFromString(
    await response.text(),
    'text/html'
  );
  if (
    entry.title === 'XFTools' ||
    !entry.querySelector('script[type="module"][src]')
  ) {
    throw new Error('Missing tool entry module');
  }
  const scripts = entry.querySelectorAll('script[src^="/assets/"]');
  const links = entry.querySelectorAll('link[href^="/assets/"]');
  if (!scripts.length && !links.length) return { src: url.href };

  // Some Vite builds point at /assets. Resolve those entry tags in the tool's folder.
  const base = entry.createElement('base');
  base.href = new URL('./', url).href;
  entry.head.prepend(base);
  for (const script of scripts) {
    script.setAttribute('src', `.${script.getAttribute('src')}`);
  }
  for (const link of links) {
    link.setAttribute('href', `.${link.getAttribute('href')}`);
  }
  return { srcDoc: `<!doctype html>\n${entry.documentElement.outerHTML}` };
}

export default function StaticToolFrame({
  title,
  entryPath
}: {
  title: string;
  entryPath: string;
}) {
  const [source, setSource] = useState<FrameSource>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void loadFrame(entryPath, controller.signal).then(
      (entry) => {
        if (!controller.signal.aborted) setSource(entry);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      }
    );
    return () => controller.abort();
  }, [entryPath]);

  if (!source)
    return (
      <p className="static-tool-status" role={failed ? 'alert' : 'status'}>
        {failed
          ? `无法加载${title}，请检查构建文件是否完整。`
          : `正在加载${title}…`}
      </p>
    );

  return <iframe {...source} title={title} className="static-tool-frame" />;
}
