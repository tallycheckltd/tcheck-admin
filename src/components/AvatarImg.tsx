import { useState } from 'react';

/**
 * A person's picture (cartoon avatar or photo) laid over whatever initials sit underneath it.
 * The parent needs `relative overflow-hidden`; until the image loads, or if it fails, the
 * initials show through.
 */
export function AvatarImg({ url, alt = '' }: { url?: string | null; alt?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) return null;
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className="absolute inset-0 w-full h-full object-cover bg-white dark:bg-slate-900"
    />
  );
}
