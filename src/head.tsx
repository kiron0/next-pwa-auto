'use client';

import { useEffect, useMemo, useState } from 'react';
import usePWAUpdate from './hooks';

export interface PWAHeadProps {
  manifest?: string;
  themeColor?: string;
  swRegisterPath?: string;
  enableSW?: boolean;
  enableUpdateUI?: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const BASE_PATH = process.env.NEXT_PWA_AUTO_BASE_PATH || '';
const PWA_DIR = process.env.NEXT_PWA_AUTO_DIR || '_pwa';
const THEME_COLOR = process.env.NEXT_PWA_AUTO_THEME_COLOR || '#000000';
const IS_DISABLED = process.env.NEXT_PWA_AUTO_DISABLED === '1';
const DEFAULT_MANIFEST =
  process.env.NEXT_PWA_AUTO_NATIVE_MANIFEST === '1' ? null : `${BASE_PATH}/manifest.webmanifest`;
const DEFAULT_SW_PATH = `${BASE_PATH}/sw.js`;

function isOwnServiceWorker({ active, waiting, installing }: ServiceWorkerRegistration): boolean {
  const scriptURL = (active ?? waiting ?? installing)?.scriptURL;
  if (!scriptURL) return false;
  const { pathname } = new URL(scriptURL, window.location.href);
  return pathname === DEFAULT_SW_PATH || pathname === readStoredPath();
}

function readStoredPath(): string | null {
  try {
    return localStorage.getItem('next-pwa-auto:sw');
  } catch {
    return null;
  }
}

function PWAHead({
  manifest,
  themeColor = THEME_COLOR,
  swRegisterPath = `${BASE_PATH}/${PWA_DIR}/sw-register.js`,
  enableSW,
  enableUpdateUI = false,
}: PWAHeadProps = {}) {
  const isDev = process.env.NODE_ENV === 'development';
  const shouldEnableSW =
    !IS_DISABLED && (enableSW ?? (!isDev || process.env.NEXT_PWA_AUTO_DEV === '1'));
  const manifestHref = manifest ?? DEFAULT_MANIFEST;
  const { updateAvailable, update } = usePWAUpdate();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!shouldEnableSW) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          const stale = registrations.filter(isOwnServiceWorker);
          for (const registration of stale) {
            registration.unregister();
          }
          if (stale.length > 0) {
            console.log(
              '[next-pwa-auto] ' +
                String.fromCodePoint(0x1f9f9) +
                ' Unregistered stale service workers'
            );
          }
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = swRegisterPath;
    script.async = true;
    document.body.appendChild(script);

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };
  }, [shouldEnableSW, swRegisterPath]);

  useEffect(() => {
    if (IS_DISABLED || !manifestHref) return;
    if (document.head.querySelector('link[rel="manifest"]')) return;
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = manifestHref;
    document.head.appendChild(link);
    return () => link.remove();
  }, [manifestHref]);

  useEffect(() => {
    if (!enableUpdateUI) {
      return;
    }

    const onBeforeInstallPrompt = (event: Event) => {
      const installEvent = event as BeforeInstallPromptEvent;
      if (!installEvent || typeof installEvent.prompt !== 'function') {
        return;
      }
      event.preventDefault();
      setInstallPrompt(installEvent);
      setDismissed(false);
    };

    const onAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt as EventListener);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt as EventListener);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [enableUpdateUI]);

  const showUpdateUI = useMemo(() => {
    if (!enableUpdateUI || dismissed) {
      return false;
    }
    return updateAvailable || Boolean(installPrompt);
  }, [dismissed, enableUpdateUI, installPrompt, updateAvailable]);

  const onInstallClick = async () => {
    if (!installPrompt) {
      return;
    }

    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  if (IS_DISABLED) return null;

  return (
    <>
      {manifestHref ? <link rel="manifest" href={manifestHref} /> : null}
      <meta name="theme-color" content={themeColor} />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="mobile-web-app-capable" content="yes" />
      {showUpdateUI ? (
        <div
          data-pwa-update-ui
          style={{
            position: 'fixed',
            left: 16,
            right: 16,
            bottom: 16,
            zIndex: 9999,
            background: '#111827',
            color: '#ffffff',
            borderRadius: 10,
            padding: '12px 14px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>
            {updateAvailable
              ? 'A new version is available.'
              : 'Install this app for a better offline experience.'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {installPrompt ? (
              <button
                type="button"
                onClick={onInstallClick}
                style={{
                  border: 0,
                  borderRadius: 6,
                  padding: '7px 10px',
                  cursor: 'pointer',
                  background: '#2563eb',
                  color: '#ffffff',
                }}
              >
                Install
              </button>
            ) : null}
            {updateAvailable ? (
              <button
                type="button"
                onClick={update}
                style={{
                  border: 0,
                  borderRadius: 6,
                  padding: '7px 10px',
                  cursor: 'pointer',
                  background: '#16a34a',
                  color: '#ffffff',
                }}
              >
                Update
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setDismissed(true)}
              style={{
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 6,
                padding: '7px 10px',
                cursor: 'pointer',
                background: 'transparent',
                color: '#ffffff',
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default PWAHead;
