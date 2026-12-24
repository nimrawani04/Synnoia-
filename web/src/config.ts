/// <reference types="vite/client" />

/**
 * API & WebSocket base URL config.
 * - Locally: uses relative `/api` and same-origin `/ws/meeting`.
 * - On Vercel / Android / iOS: set `VITE_API_BASE_URL=https://your-synnio-backend.com`
 */
const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";
export const API_BASE_URL = envBase.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function wsUrl(path: string): string {
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^http/i, "ws");
    return `${wsBase}${path}`;
  }
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}${path}`;
}
