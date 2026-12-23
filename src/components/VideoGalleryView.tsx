import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Film, Link2 } from 'lucide-react';
import type { Language } from '../types/case';
import {
  EXTERNAL_PAGE_SIZE,
  OWN_PAGE_SIZE,
  formatDuration,
  pageCount,
  paginateItems,
  type ExternalVideoRecord,
  type OwnVideoRecord,
  type VideoCatalogManifest,
} from '../lib/videoCatalog';

interface VideoGalleryViewProps {
  lang: Language;
}

type LoadState = 'loading' | 'ready' | 'error';

function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return { ref, visible };
}

function CopyPromptButton({
  lang,
  prompt,
  copied,
  onCopy,
}: {
  lang: Language;
  prompt: string;
  copied: boolean;
  onCopy: (prompt: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onCopy(prompt)}
      className="min-h-[40px] min-w-[7.5rem] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg bg-[#F5C400] text-zinc-950 hover:bg-[#E5B800] cursor-pointer whitespace-nowrap"
    >
      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      <span>{copied ? (lang === 'zh' ? '已复制' : 'Copied') : lang === 'zh' ? '复制提示词' : 'Copy prompt'}</span>
    </button>
  );
}

function OwnVideoPlayer({
  lang,
  item,
}: {
  lang: Language;
  item: OwnVideoRecord;
}) {
  const { ref, visible } = useInView<HTMLDivElement>();
  const [missing, setMissing] = useState(false);
  const [ready, setReady] = useState(false);
  const portrait = item.height > item.width;

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    fetch(item.videoSrc, { method: 'HEAD' })
      .then((res) => {
        const type = res.headers.get('content-type') || '';
        if (!cancelled) {
          if (res.ok && type.includes('video')) setReady(true);
          else setMissing(true);
        }
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, item.videoSrc]);

  return (
    <div
      ref={ref}
      className={`relative overflow-hidden rounded-xl bg-zinc-950 ${portrait ? 'aspect-[9/16] max-h-[420px] mx-auto' : 'aspect-video'}`}
    >
      {missing ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
          <Film className="w-6 h-6 text-[#F5C400]" aria-hidden="true" />
          <p className="text-xs text-zinc-200 leading-relaxed">
            {lang === 'zh'
              ? '视频文件尚未发布到站点。提示词仍可复制。'
              : 'This video file is not published on the site yet. The prompt is still available.'}
          </p>
          <p className="text-[10px] font-mono text-zinc-500 break-all">{item.videoSrc}</p>
        </div>
      ) : visible && ready ? (
        <video
          className="h-full w-full object-contain bg-black"
          controls
          playsInline
          preload="metadata"
          width={item.width}
          height={item.height}
          onError={() => setMissing(true)}
        >
          <source src={item.videoSrc} type="video/mp4" />
        </video>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[11px] text-zinc-500">
          {lang === 'zh' ? '滚动到此处后加载播放器' : 'Player loads when this card is on screen'}
        </div>
      )}
    </div>
  );
}

function ExternalVideoPlayer({
  lang,
  item,
}: {
  lang: Language;
  item: ExternalVideoRecord;
}) {
  const { ref, visible } = useInView<HTMLDivElement>();
  const [failed, setFailed] = useState(false);

  if (!item.video_url) {
    return (
      <a
        href={item.source_url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex aspect-video items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#EAB308]"
      >
        <Link2 className="w-4 h-4" aria-hidden="true" />
        {lang === 'zh' ? '打开来源页面观看' : 'Watch on the source page'}
      </a>
    );
  }

  return (
    <div ref={ref} className="relative overflow-hidden rounded-xl bg-zinc-950 aspect-video">
      {failed ? (
        <a
          href={item.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-zinc-200"
        >
          <ExternalLink className="w-5 h-5 text-[#F5C400]" aria-hidden="true" />
          {lang === 'zh' ? '第三方视频无法内嵌播放，请打开来源页面。' : 'This third-party video cannot be embedded. Open the source page.'}
        </a>
      ) : visible ? (
        <video
          className="h-full w-full object-contain bg-black"
          controls
          playsInline
          preload="none"
          onError={() => setFailed(true)}
        >
          <source src={item.video_url} type="video/mp4" />
        </video>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[11px] text-zinc-500">
          {lang === 'zh' ? '滚动到此处后加载播放器' : 'Player loads when this card is on screen'}
        </div>
      )}
    </div>
  );
}

function Pager({
  lang,
  page,
  pages,
  onPage,
}: {
  lang: Language;
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
      >
        {lang === 'zh' ? '上一页' : 'Previous'}
      </button>
      <p className="text-xs text-zinc-500">
        {lang === 'zh' ? `第 ${page} / ${pages} 页` : `Page ${page} of ${pages}`}
      </p>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="min-h-[40px] px-3 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
      >
        {lang === 'zh' ? '下一页' : 'Next'}
      </button>
    </div>
  );
}

export function VideoGalleryView({ lang }: VideoGalleryViewProps) {
  const isZh = lang === 'zh';
  const [state, setState] = useState<LoadState>('loading');
  const [manifest, setManifest] = useState<VideoCatalogManifest | null>(null);
  const [ownVideos, setOwnVideos] = useState<OwnVideoRecord[]>([]);
  const [externalVideos, setExternalVideos] = useState<ExternalVideoRecord[]>([]);
  const [ownPage, setOwnPage] = useState(1);
  const [externalPage, setExternalPage] = useState(1);
  const [query, setQuery] = useState('');
  const [playableOnly, setPlayableOnly] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [manifestRes, ownRes, externalRes] = await Promise.all([
          fetch('/data/videos/manifest.json'),
          fetch('/data/videos/own.json'),
          fetch('/data/videos/external.json'),
        ]);
        if (!manifestRes.ok || !ownRes.ok || !externalRes.ok) {
          throw new Error('video catalog fetch failed');
        }
        const [nextManifest, nextOwn, nextExternal] = await Promise.all([
          manifestRes.json(),
          ownRes.json(),
          externalRes.json(),
        ]);
        if (cancelled) return;
        setManifest(nextManifest);
        setOwnVideos(Array.isArray(nextOwn) ? nextOwn : []);
        setExternalVideos(Array.isArray(nextExternal) ? nextExternal : []);
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredExternal = useMemo(() => {
    const q = query.trim().toLowerCase();
    return externalVideos.filter((item) => {
      if (playableOnly && !item.video_url) return false;
      if (!q) return true;
      return [item.title, item.prompt, item.model, item.source_name, item.id]
        .join('\n')
        .toLowerCase()
        .includes(q);
    });
  }, [externalVideos, playableOnly, query]);

  const ownPages = pageCount(ownVideos.length, OWN_PAGE_SIZE);
  const externalPages = pageCount(filteredExternal.length, EXTERNAL_PAGE_SIZE);
  const ownSlice = paginateItems(ownVideos, ownPage, OWN_PAGE_SIZE);
  const externalSlice = paginateItems(filteredExternal, Math.min(externalPage, externalPages), EXTERNAL_PAGE_SIZE);

  const handleCopy = (key: string, prompt: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(prompt).catch(() => {});
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  };

  if (state === 'loading') {
    return (
      <div className="py-20 text-center text-sm text-zinc-500">
        {isZh ? '正在加载视频目录...' : 'Loading the video catalog...'}
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="py-16 px-6 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl">
        <h1 className="font-display text-xl font-bold">{isZh ? '视频目录暂时无法加载' : 'Video catalog unavailable'}</h1>
        <p className="mt-2 text-sm text-zinc-500">
          {isZh ? '请稍后刷新页面。现有图库页面不受影响。' : 'Refresh the page in a moment. The image gallery remains available.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#CA8A04] dark:text-[#F5C400]">
          {isZh ? '视频提示词' : 'Video prompts'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
          {isZh ? '视频画廊' : 'Video Gallery'}
        </h1>
        <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {isZh
            ? '先看本站自制视频与完整生成提示词，再浏览公开来源的 AI 视频记录。外部合集并不全是美妆或人像视频；每条都保留原始出处。第三方视频只链接、不下载、不转存。'
            : 'Start with the site owner’s own videos and exact prompts, then browse public AI-video records. The external set is not a beauty-only collection, and every card keeps its source attribution. Third-party files are linked, never downloaded or rehosted.'}
        </p>
        {manifest && (
          <p className="text-xs text-zinc-500">
            {isZh
              ? `自制 ${manifest.ownPublishedCount} 条 · 外部公开 ${manifest.externalPublishedCount} / ${manifest.externalSourceCount} 条（已排除不合规或未成年主体记录）`
              : `${manifest.ownPublishedCount} owner videos · ${manifest.externalPublishedCount} of ${manifest.externalSourceCount} external records shown after SFW and minor-subject filtering`}
          </p>
        )}
      </header>

      <section className="space-y-4" aria-labelledby="own-videos-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="own-videos-heading" className="font-display text-xl font-bold">
              {isZh ? '本站自制视频' : 'Owner videos'}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              {isZh
                ? '每条均可播放（文件发布后），并附带生成时使用的完整提示词。'
                : 'Each card is playable once the file is published, and includes the exact generation prompt.'}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ownSlice.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 sm:p-4 space-y-3 shadow-[var(--shadow-card)]"
            >
              <OwnVideoPlayer lang={lang} item={item} />
              <div className="space-y-1">
                <p className="text-[11px] font-mono text-zinc-400">{item.id} · {item.series}</p>
                <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
                <p className="text-[11px] text-zinc-500">
                  {item.width}×{item.height}
                  {item.duration ? ` · ${formatDuration(item.duration)}` : ''}
                </p>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-5">{item.prompt}</p>
              <CopyPromptButton
                lang={lang}
                prompt={item.prompt}
                copied={copiedKey === `own:${item.id}`}
                onCopy={(prompt) => handleCopy(`own:${item.id}`, prompt)}
              />
            </article>
          ))}
        </div>
        <Pager lang={lang} page={ownPage} pages={ownPages} onPage={setOwnPage} />
      </section>

      <section className="space-y-4" aria-labelledby="external-videos-heading">
        <div className="space-y-3">
          <h2 id="external-videos-heading" className="font-display text-xl font-bold">
            {isZh ? '外部公开 AI 视频记录' : 'External public AI-video records'}
          </h2>
          <p className="text-xs text-zinc-500 max-w-3xl leading-relaxed">
            {isZh
              ? '这些记录来自公开提示词合集。is_beauty 只是关键词猜测，不能当作美妆分类。有 video_url 时才内嵌播放；否则只提供来源页链接。'
              : 'These records come from public prompt collections. The is_beauty flag is only a noisy keyword guess, not a beauty classification. A player is shown only when video_url is present; otherwise the card links out to the source page.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setExternalPage(1);
              }}
              placeholder={isZh ? '搜索标题、提示词、模型或来源' : 'Search title, prompt, model, or source'}
              className="min-h-[40px] w-full sm:max-w-md px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
            />
            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={playableOnly}
                onChange={(e) => {
                  setPlayableOnly(e.target.checked);
                  setExternalPage(1);
                }}
              />
              {isZh ? '只看可内嵌播放的记录' : 'Only records with a video URL'}
            </label>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {externalSlice.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 sm:p-4 space-y-3 shadow-[var(--shadow-card)]"
            >
              <ExternalVideoPlayer lang={lang} item={item} />
              <div className="space-y-1">
                <p className="text-[11px] font-mono text-zinc-400">{item.id} · {item.model}</p>
                <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
                <p className="text-[11px] text-zinc-500">
                  {isZh ? '来源' : 'Source'}: {item.source_name}
                </p>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-5">{item.prompt}</p>
              <div className="flex flex-wrap items-center gap-2">
                <CopyPromptButton
                  lang={lang}
                  prompt={item.prompt}
                  copied={copiedKey === `ext:${item.id}`}
                  onCopy={(prompt) => handleCopy(`ext:${item.id}`, prompt)}
                />
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-[#F5C400]"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  {isZh ? '查看来源' : 'View source'}
                </a>
              </div>
            </article>
          ))}
        </div>
        {filteredExternal.length === 0 && (
          <p className="text-sm text-zinc-500">{isZh ? '没有匹配的外部记录。' : 'No matching external records.'}</p>
        )}
        <Pager
          lang={lang}
          page={Math.min(externalPage, externalPages)}
          pages={externalPages}
          onPage={setExternalPage}
        />
      </section>
    </div>
  );
}
