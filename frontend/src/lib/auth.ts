import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

export const authClient = createAuthClient(
  import.meta.env.VITE_NEON_AUTH_URL,
  {
    adapter: BetterAuthReactAdapter({
      // Neon Auth is cross-origin; include the session cookie when
      // retrieving the short-lived JWT for backend API requests.
      fetchOptions: { credentials: "include" },
    }),
  },
);
