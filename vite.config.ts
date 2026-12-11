import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mockMode = process.env.MOCK_MODE === '1';

const mockAlias = (from: string, to: string) => ({
  find: new RegExp(`^${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
  replacement: path.resolve(__dirname, to),
});

const mockAliases = mockMode
  ? [
      mockAlias(
        '~/services/wom-api-service.server',
        './app/mocks/wom-api-service.server.ts',
      ),
      mockAlias(
        '~/services/osrs-wiki-prices-service.server',
        './app/mocks/osrs-wiki-prices-service.server.ts',
      ),
      mockAlias(
        '~/services/temple-api-service.server',
        './app/mocks/temple-api-service.server.ts',
      ),
      mockAlias('~/data/user', './app/mocks/user/index.ts'),
      mockAlias('~/data/nicknames', './app/mocks/nicknames/index.ts'),
      mockAlias('~/data/points-audit', './app/mocks/points-audit/index.ts'),
      mockAlias('~/data/slayer', './app/mocks/slayer/index.ts'),
      mockAlias('~/data/bounties', './app/mocks/bounties/index.ts'),
      mockAlias(
        '~/data/raid-completions',
        './app/mocks/raid-completions/index.ts',
      ),
      mockAlias('~/data/personal-bests', './app/mocks/personal-bests/index.ts'),
      mockAlias(
        '~/data/monthly-winners',
        './app/mocks/monthly-winners/index.ts',
      ),
      mockAlias(
        '~/services/tile-race-service.server',
        './app/mocks/tile-race-service.server.ts',
      ),
      mockAlias(
        '~/services/bingo-service.server',
        './app/mocks/bingo-service.server.ts',
      ),
      mockAlias('~/services/auth.server', './app/mocks/auth.server.ts'),
      mockAlias(
        '~/services/discord-admin-service.server',
        './app/mocks/discord-admin-service.server.ts',
      ),
      mockAlias(
        '~/services/events-admin-service.server',
        './app/mocks/events-admin-service.server.ts',
      ),
    ]
  : [];

export default defineConfig(({ mode }) => ({
  plugins: [
    reactRouter(),
    tsconfigPaths(),
    sentryVitePlugin({
      org: 'alec-caputo',
      project: 'sanguine-web',
      telemetry: mode !== 'development',
    }),
  ],

  resolve: {
    alias: mockAliases,
  },

  build: {
    sourcemap: true,
  },
}));
