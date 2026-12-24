'use client';

import * as React from 'react';

export interface PWAUpdateState {
  updateAvailable: boolean;
  update: () => void;
  registration: ServiceWorkerRegistration | null;
}

function usePWAUpdate(): PWAUpdateState {
  const [updateAvailable, setUpdateAvailable] = React.useState(false);
  const [registration, setRegistration] = React.useState<ServiceWorkerRegistration | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const handleUpdate = () => {
      setUpdateAvailable(true);
    };

    window.addEventListener('pwa-update-available', handleUpdate);

    const serviceWorker = navigator.serviceWorker as
      (ServiceWorkerContainer & { ready?: Promise<ServiceWorkerRegistration> }) | undefined;
    const readyPromise = serviceWorker?.ready;
    if (readyPromise && typeof readyPromise.then === 'function') {
      readyPromise.then((reg) => {
        setRegistration(reg);
        if (reg.waiting) setUpdateAvailable(true);
      });
    }

    return () => {
      window.removeEventListener('pwa-update-available', handleUpdate);
    };
  }, []);

  const update = React.useCallback(() => {
    if (!registration) return;
    if (!registration.waiting) {
      window.location.reload();
      return;
    }
    navigator.serviceWorker.addEventListener?.('controllerchange', () => window.location.reload(), {
      once: true,
    });
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }, [registration]);
  return { updateAvailable, update, registration };
}

export default usePWAUpdate;
