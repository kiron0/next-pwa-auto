import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('PWAHead with shared settings', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.resetModules();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });

  async function renderHead(variables: Record<string, string>) {
    vi.resetModules();
    for (const [name, value] of Object.entries(variables)) vi.stubEnv(name, value);
    const { default: PWAHead } = await import('../src/head');
    render(React.createElement(PWAHead));
  }

  it('adds nothing when the plugin is disabled', async () => {
    await renderHead({ NEXT_PWA_AUTO_DISABLED: '1' });
    expect(document.querySelector('link[rel="manifest"]')).toBeNull();
    expect(document.querySelector('meta')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
  });

  it('leaves the manifest link to Next.js when the app has its own', async () => {
    await renderHead({ NEXT_PWA_AUTO_NATIVE_MANIFEST: '1' });
    expect(document.querySelector('link[rel="manifest"]')).toBeNull();
    expect(document.querySelector('meta[name="theme-color"]')).not.toBeNull();
  });

  it('uses the folder and color from the config', async () => {
    await renderHead({ NEXT_PWA_AUTO_DIR: 'pwa-files', NEXT_PWA_AUTO_THEME_COLOR: '#166534' });
    expect(document.querySelector('script')?.getAttribute('src')).toBe('/pwa-files/sw-register.js');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#166534'
    );
  });
});
