import type { Plugin } from 'vite';

export function thirdPartyNotices(options: { heading: string; environments?: string[]; include?: string[] }): Plugin;
