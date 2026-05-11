import type { VantaApi } from "../shared/ipc";

declare global {
  interface Window {
    vanta: VantaApi;
  }
}

export {};
