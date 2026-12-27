import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

export const authClient = createAuthClient(
  import.meta.env.VITE_NEON_AUTH_URL,
  {
    adapter: BetterAuthReactAdapter(),
    // The frontend and Neon Auth run on different origins. Include the
    // session cookie so token() can mint the JWT used by the API and MCP.
    fetchOptions: { credentials: "include" },
  },
);
