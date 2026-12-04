import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

const OFFICIAL_API_BASE_URL = 'https://api.kariri.app.br/api';

function isLegacyKaririApiUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'kariri.app.br' || parsed.hostname === 'www.kariri.app.br';
  } catch {
    return url.includes('kariri-api-core');
  }
}

export default defineConfig(({mode}) => {
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const rawProcessApiUrl = (process.env.VITE_API_BASE_URL || '').trim();
  const rawFileApiUrl = (fileEnv.VITE_API_BASE_URL || '').trim();

  const resolvedApiBaseUrl =
    rawProcessApiUrl && !isLegacyKaririApiUrl(rawProcessApiUrl)
      ? rawProcessApiUrl.replace(/\/+$/, '')
      : rawFileApiUrl && !isLegacyKaririApiUrl(rawFileApiUrl)
        ? rawFileApiUrl.replace(/\/+$/, '')
        : OFFICIAL_API_BASE_URL;

  const resolvedUseMockData =
    (process.env.VITE_USE_MOCK_DATA || fileEnv.VITE_USE_MOCK_DATA || 'false').trim() === 'true'
      ? 'true'
      : 'false';

  process.env.VITE_API_BASE_URL = resolvedApiBaseUrl;
  process.env.VITE_USE_MOCK_DATA = resolvedUseMockData;

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(resolvedApiBaseUrl),
      'import.meta.env.VITE_USE_MOCK_DATA': JSON.stringify(resolvedUseMockData),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
