import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Injects ONLY the target platform's official SDK script when building for CrazyGames or Poki,
 * and removes external third-party font links on Poki builds to comply with Poki network policy.
 */
function platformSdkHtmlPlugin(platform: string): Plugin {
  return {
    name: 'tower-platform-sdk-html',
    transformIndexHtml(html) {
      let out = html;
      if (platform === 'poki') {
        // Strip external Google Fonts links to guarantee zero unapproved external requests on Poki Inspector
        out = out.replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/gi, '');
        out = out.replace(
          '</head>',
          '    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n  </head>'
        );
      } else if (platform === 'crazygames') {
        out = out.replace(
          '</head>',
          '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  </head>'
        );
      }
      return out;
    },
  };
}

export default defineConfig(() => {
  const platform = (process.env.VITE_PLATFORM || 'standalone').toLowerCase();
  const outDir =
    platform === 'crazygames'
      ? 'dist-crazygames'
      : platform === 'poki'
        ? 'dist-poki'
        : 'dist';

  return {
    base: './', // Strictly relative asset paths for CrazyGames, Poki, and sub-path web hosting!
    plugins: [react(), platformSdkHtmlPlugin(platform)],
    server: {
      port: 5173,
      strictPort: false,
    },
    build: {
      outDir,
      target: 'es2020',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            three: ['three'],
            react: ['react', 'react-dom'],
          },
        },
      },
    },
  };
});
