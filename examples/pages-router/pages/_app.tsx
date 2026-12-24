import type { AppProps } from 'next/app';
import PWAHead from 'next-pwa-auto/head';
import '../styles.css';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <PWAHead enableUpdateUI />
      <Component {...pageProps} />
    </>
  );
}
