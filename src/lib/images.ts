import { useEffect, useState } from 'react';
import { db } from '../db/db';

/** Object URL for an image stored in IndexedDB (revoked on unmount). */
export function useImageUrl(id: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let revoked = false;
    let created: string | null = null;
    setUrl(null);
    if (!id) return;
    db.images
      .get(id)
      .then((img) => {
        if (!img || revoked) return;
        created = URL.createObjectURL(img.blob);
        setUrl(created);
      })
      .catch(() => undefined);
    return () => {
      revoked = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [id]);
  return url;
}
