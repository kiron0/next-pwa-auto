'use client';

import usePWAUpdate from 'next-pwa-auto/hooks';

export function UpdateBanner() {
  const { updateAvailable, update } = usePWAUpdate();

  if (!updateAvailable) return null;

  return <button onClick={update}>Update now</button>;
}
