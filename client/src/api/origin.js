export const serverOrigin = import.meta.env.VITE_SERVER_URL?.replace(/\/+$/, '') ||
  (import.meta.env.DEV ? 'http://localhost:8000' : window.location.origin);
