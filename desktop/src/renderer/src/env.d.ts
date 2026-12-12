import type { FreeboxApi } from '../../shared/types';

declare global {
  interface Window {
    freebox: FreeboxApi;
  }
}

declare module '*.css';

export {};
