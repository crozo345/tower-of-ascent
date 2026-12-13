import type { PlatformAdapter, PlatformTarget } from './PlatformAdapter';
import { StandaloneAdapter } from './StandaloneAdapter';
import { CrazyGamesAdapter } from './CrazyGamesAdapter';
import { PokiAdapter } from './PokiAdapter';

export type { PlatformAdapter, PlatformTarget };

export function resolvePlatformTarget(): PlatformTarget {
  const envTarget = (import.meta.env.VITE_PLATFORM ?? 'standalone')
    .toString()
    .toLowerCase();
  if (envTarget === 'crazygames') return 'crazygames';
  if (envTarget === 'poki') return 'poki';
  return 'standalone';
}

export function createPlatformAdapter(
  target: PlatformTarget = resolvePlatformTarget()
): PlatformAdapter {
  if (target === 'crazygames') {
    return new CrazyGamesAdapter();
  }
  if (target === 'poki') {
    const pokiApproved = Boolean(
      import.meta.env.VITE_POKI_APPROVED_API_URL || import.meta.env.VITE_WORLD_URL
    );
    return new PokiAdapter(pokiApproved);
  }
  return new StandaloneAdapter();
}
