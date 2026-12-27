/** A store as the chat page needs it (loaded on the server, passed to the client). */
export interface ChatStore {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  whatsappPhone: string | null;
  responseMinutes: number | null;
  verified: boolean;
}

export const STORE_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
