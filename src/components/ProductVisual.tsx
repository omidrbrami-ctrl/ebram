import { Suspense, lazy, useEffect, useState } from 'react';

const AtelierFlatSketch = lazy(() =>
  import('./AtelierFlatSketch').then((m) => ({ default: m.AtelierFlatSketch })),
);

const WIDE_LOCAL_IMAGES = new Set([
  'hero_arsenal_flagship_1797537141864',
  'arsenal_atelier_editorial_1797585358539',
]);

interface ProductVisualProps {
  imageUrl?: string;
  plateKey?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
  mode?: 'photo' | 'plate';
  angleDeg?: number;
  accentHex?: string;
  priority?: boolean;
  sizes?: string;
}

export function toWebpUrl(url?: string): string | null {
  if (!url) return null;
  if (url.startsWith('/src/assets/images/') && url.endsWith('.jpg')) {
    return `${url.slice(0, -4)}.webp`;
  }
  return null;
}

export function toWebpSrcSet(url?: string): string | null {
  if (!url || !url.startsWith('/src/assets/images/') || !url.endsWith('.jpg')) return null;
  const stem = url.slice(0, -4);
  const name = stem.slice('/src/assets/images/'.length);
  if (WIDE_LOCAL_IMAGES.has(name)) {
    return `${stem}-480.webp 480w, ${stem}-640.webp 640w, ${stem}-960.webp 960w, ${stem}.webp 1376w`;
  }
  return `${stem}-480.webp 480w, ${stem}.webp 960w`;
}

export function ProductVisual({
  imageUrl,
  plateKey,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
  mode = 'photo',
  angleDeg = 0,
  accentHex,
  priority = false,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const safeImageUrl =
    imageUrl &&
    ((imageUrl.startsWith('/') && !imageUrl.startsWith('//')) ||
      imageUrl.startsWith('https://') ||
      imageUrl.startsWith('http://'))
      ? imageUrl
      : undefined;
  const showPlate = mode === 'plate' || !safeImageUrl || failed;
  const webpSrcSet = toWebpSrcSet(safeImageUrl);
  const webpUrl = toWebpUrl(safeImageUrl);

  return (
    <div className={`relative w-full overflow-hidden bg-[#EFEFEE] ${aspectClass} ${className}`}>
      {showPlate ? (
        <Suspense fallback={<div className="w-full h-full bg-[#EFEFEE]" />}>
          <AtelierFlatSketch plateKey={plateKey} angleDeg={angleDeg} accentHex={accentHex} />
        </Suspense>
      ) : (
        <picture className="block w-full h-full">
          {(webpSrcSet || webpUrl) && (
            <source srcSet={webpSrcSet ?? webpUrl!} sizes={webpSrcSet ? sizes : undefined} type="image/webp" />
          )}
          <img
            src={safeImageUrl}
            alt={alt}
            width={960}
            height={717}
            referrerPolicy="no-referrer"
            loading={priority ? 'eager' : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
            fetchPriority={priority ? 'high' : 'auto'}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        </picture>
      )}
    </div>
  );
}
