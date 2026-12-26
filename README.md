# Twiggy Genie

**An AI-powered food discovery and ordering demo built for an IndiaAI Open project showcase.**

Twiggy Genie combines conversational food recommendations with restaurant discovery, menu browsing, cart management, checkout, and order tracking. It is a working project demonstration, not a live food-delivery business.

## Live demo
- **Frontend:** https://twiggy-genie-augi.vercel.app
- **Backend health:** https://twiggy-genie-pe1l.vercel.app/health

## Key features
- Conversational food discovery and recommendations using Groq.
- Restaurant search and menu browsing across supported Indian cities.
- Preference-aware discovery, including vegetarian and dietary constraints.
- Authenticated user sessions with Neon Auth.
- Cart management and multi-restaurant checkout.
- Delivery-distance validation and fee calculation.
- Cash on Delivery (COD) demo checkout.
- Razorpay **Test Mode** payment flow with server-side payment verification.
- Order placement, status timeline, and automatic status refresh.
- Streamable HTTP Model Context Protocol (MCP) server exposing restaurant, menu, and cart tools.

## Technology
| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Backend | Node.js, Express 5, TypeScript |
| Database | Neon Postgres, Prisma |
| Authentication | Neon Auth |
| AI | Groq API (openai/gpt-oss-20b) |
| Agent tools | Model Context Protocol (MCP) |
| Payments | Razorpay Test Mode |
| Hosting | Vercel |

## Architecture
```text
Browser (React + Vite)
        |
        | HTTPS / authenticated API requests
        v
Express API (Vercel)
   |       |        |
   |       |        +---- Groq API (AI recommendations)
   |       +------------- Neon Auth (identity)
   +--------------------- Neon Postgres (Prisma)
   |
   +---- Razorpay Test Mode (simulated payment checkout)
   |
   +---- Streamable HTTP MCP endpoint (/mcp)
```

## Demo payment notice
**Payments are simulated.** The deployed project uses Razorpay Test Mode for demonstration and evaluation. Use only test payment details provided by Razorpay. No real customer payment should be collected through this demo. Do not switch to Live Mode or add live payment credentials for a project showcase.

## Repository structure
```text
backend/    Express API, Prisma schema/migrations, AI, MCP and order services
frontend/   React + TypeScript web application
data/       Restaurant and dish datasets used by the project
scripts/    PowerShell scripts for MCP verification
```

## Local development
Requirements: Node.js, npm, and a configured Neon Postgres database.

1. Clone the repository.
2. Install backend dependencies in backend/ and frontend dependencies in frontend/.
3. Configure backend environment variables for the database, Neon Auth, Groq, and the Razorpay Test Mode key pair.
4. Configure frontend environment variables for the backend API URL and Neon Auth.
5. Apply Prisma migrations and seed the database if required by your environment.
6. Start the backend and frontend development servers.

Backend commands (run from backend/):
```bash
npm install
npm run typecheck
npm run build
npm run db:seed
npm run dev
```

Frontend commands (run from frontend/):
```bash
npm install
npm run build
npm run dev
```

Never commit .env files, API keys, database URLs, authentication tokens, or payment secrets. Configure secrets in your local environment or the hosting provider's environment-variable settings.

## Project purpose
Twiggy Genie demonstrates how conversational AI, structured backend tools, authenticated data access, and a complete checkout lifecycle can work together in a practical food-ordering scenario. All payment interactions in the showcase are test transactions.