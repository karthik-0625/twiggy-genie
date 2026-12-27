# Twiggy Genie

<p align="center">
  <strong>Conversational AI for smarter food discovery and ordering</strong><br/>
  An AI-powered food ordering application built as a full-stack project demonstration.
</p>

---

## Overview

**Twiggy Genie** is an AI-powered food discovery and ordering platform that lets users find restaurants and dishes through natural-language conversations. Rather than relying only on manual filters and menu browsing, users can describe what they want — cuisine, budget, dietary preferences, spice level, allergens, and other constraints — and receive relevant recommendations grounded in application data.

The project brings together conversational AI, structured backend tools, authenticated user workflows, restaurant and menu discovery, cart management, checkout, and order tracking. It is a working technical demonstration, not a live food-delivery business.

## Live application

| Component | Link |
| --- | --- |
| Web application | [Open Twiggy Genie](https://twiggy-genie-augi.vercel.app) |
| Backend health check | [Check API status](https://twiggy-genie-pe1l.vercel.app/health) |
| Source code | [GitHub repository](https://github.com/karthik-0625/twiggy-genie) |

## The problem

Traditional food-ordering experiences often require users to browse multiple restaurants, inspect menus, and manually compare options against personal constraints. This can be inconvenient when a request combines several requirements, such as a vegetarian meal within a fixed budget while avoiding a particular allergen.

## The solution

Twiggy Genie provides a conversational interface where users can express food preferences in everyday language. The AI interprets the request and works with structured restaurant, menu, and cart capabilities to support discovery and ordering. Users remain in control of important actions, including confirming additions to the cart and proceeding through checkout.

## Key capabilities

- **Conversational food discovery:** Ask for food recommendations using natural language.
- **Restaurant and menu exploration:** Search restaurants and retrieve their available dishes.
- **Preference-aware recommendations:** Support cuisine, budget, vegetarian, spice, and dietary constraints.
- **Multi-city experience:** Browse restaurants across six supported Indian cities.
- **Authenticated sessions:** User authentication powered by Neon Auth.
- **Cart management:** Add, update, and remove items with a confirmation step for AI-proposed additions.
- **Multi-restaurant checkout:** Support a cart containing items from more than one restaurant.
- **Delivery calculations:** Validate delivery distance and calculate applicable fees.
- **Checkout options:** Demonstrate Cash on Delivery and Razorpay Test Mode.
- **Order lifecycle:** Place demo orders and view order status updates.
- **MCP integration:** Expose structured application capabilities through a Streamable HTTP MCP endpoint.

## Example interaction

A user can ask:

> Find vegetarian restaurants in Hyderabad with a rating above 4.5. Recommend spicy dishes under ₹300, preferably available within 30 minutes. Avoid peanuts.

Twiggy Genie interprets the request, searches the available restaurant and menu data, and presents relevant options. When the user wants to add a recommendation, the application presents a proposal that the user can review and confirm.

## How it works

1. **User request:** The user describes their food preferences in the chat interface.
2. **AI interpretation:** The Groq-hosted language model interprets the request and helps determine the relevant application capabilities.
3. **Structured data access:** Backend services and MCP tools retrieve restaurant, menu, and cart information.
4. **Recommendation:** The application presents options based on the available data and the user's constraints.
5. **User confirmation:** The user reviews and confirms cart changes.
6. **Checkout and tracking:** The application handles the demo checkout workflow and exposes order status information.

## Architecture

```text
                 User
                  |
                  v
        React + TypeScript frontend
          |                 |
          |                 +---- Neon Auth
          |
          v
       Express API (Node.js)
          |
   +------+------+----------------+
   |             |                |
   v             v                v
Groq API     Neon Postgres     MCP endpoint
(AI)         + Prisma          (Streamable HTTP)
   |             |                |
   +-------------+----------------+
                  |
                  v
       Restaurant, menu, cart
         and order workflows
                  |
                  v
        Razorpay Test Mode
```

## MCP tools

The Streamable HTTP MCP server exposes structured tools that let an AI client interact with application capabilities:

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Find restaurants using supported search criteria. |
| `get_restaurant_menu` | Retrieve a restaurant's menu. |
| `get_cart` | Retrieve the authenticated user's cart. |
| `prepare_cart_addition` | Prepare a proposed cart addition for user review. |
| `add_to_cart` | Add an item to the cart. |
| `update_cart_item` | Update an existing cart item's quantity. |
| `remove_cart_item` | Remove an item from the cart. |

The MCP endpoint is available at `/mcp` on the backend deployment. Authenticated application workflows enforce user access through the backend.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Backend | Node.js, Express 5, TypeScript |
| Database | Neon PostgreSQL |
| ORM and migrations | Prisma |
| Authentication | Neon Auth |
| AI inference | Groq API — `openai/gpt-oss-20b` |
| Tool integration | Model Context Protocol (MCP), Streamable HTTP |
| Payment demonstration | Razorpay Test Mode |
| Deployment | Vercel |

## Repository structure

```text
twiggy-genie/
├── backend/       # Express API, database, AI, MCP and order workflows
├── frontend/      # React + TypeScript web application
├── data/          # Restaurant and dish datasets
└── scripts/       # Development and MCP verification scripts
```

## Feature status

| Feature | Status |
| --- | --- |
| Restaurant browsing across six cities | Implemented |
| Menu browsing and conversational AI recommendations | Implemented |
| Authenticated cart operations | Implemented |
| User-confirmed AI cart proposals | Implemented |
| Multi-restaurant checkout and delivery fee calculation | Implemented |
| COD order flow and order tracking | Implemented |
| Razorpay online payment | Test Mode only |
| Live payment collection / production dispatch | Not implemented |

## AI usage log

The deployed chat uses Groq with `openai/gpt-oss-20b`. The model interprets user requests and may invoke `search_restaurants`, `get_restaurant_menu`, `get_cart`, and `prepare_cart_addition`. The latter creates a proposal only. Direct cart mutation is not exposed in the chat tool allow-list; the user confirms the proposed addition in the frontend, which calls the authenticated cart API. The MCP server also registers `add_to_cart`, `update_cart_item`, and `remove_cart_item`.

## API and MCP contracts

The Express API mounts `/api/restaurants`, `/api/cart`, `/api/ai`, `/api/orders`, and `/mcp`. Key routes include `GET /api/restaurants`, `GET /api/restaurants/:id/menu`, `POST /api/ai/chat`, cart item operations, `POST /api/orders/quote`, `POST /api/orders/cod`, `POST /api/orders/razorpay/create`, `POST /api/orders/razorpay/verify`, order history/tracking, and `POST /api/orders/:orderId/demo/advance`. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete route table and data model.

## Test login

No shared test username or password is published. Create an account through the application's Neon Auth sign-up flow using credentials you control. Do not commit personal credentials; if evaluator access needs a shared account, provide it only through the submission platform's private channel.

## Environment templates

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then configure your own values. Never commit real `.env` files or secrets.

## Run locally

### Prerequisites

- Node.js and npm
- A configured Neon PostgreSQL database
- Neon Auth configuration
- Groq API credentials
- Razorpay Test Mode credentials (for testing the payment demonstration)

### 1. Clone the repository

```bash
git clone https://github.com/karthik-0625/twiggy-genie.git
cd twiggy-genie
```

### 2. Configure environment variables

Copy the environment templates described above and configure the required values for your own Neon, Groq, and (optionally) Razorpay Test Mode projects. The backend needs database connectivity, authentication configuration, Groq credentials, and (if testing payments) Razorpay Test Mode credentials. The frontend needs the deployed or local backend API URL and its Neon Auth configuration.

Use the variable names expected by the project configuration. Do not put secret values in source files or commit environment files.

### 3. Install dependencies

Backend:

```bash
cd backend
npm install
```

Frontend (in a separate terminal):

```bash
cd frontend
npm install
```

### 4. Prepare the database

From the backend directory, apply the Prisma migrations and seed the database if required for your local environment. Use the database configuration associated with your own Neon project.

### 5. Start the application

Backend (from `backend/`):

```bash
npm run dev
```

Frontend (from `frontend/`):

```bash
npm run dev
```

### Useful project commands

Backend:

```bash
npm run typecheck
npm run build
npm run db:seed
```

Frontend:

```bash
npm run build
```

## Security and payment notes

- Authentication is handled through Neon Auth, with protected backend routes for authenticated workflows.
- Keep database connection strings, API keys, authentication tokens, and payment credentials private.
- Never commit `.env` files or other secret-bearing configuration.
- **Razorpay is configured in Test Mode for this demonstration.** Payment interactions are test transactions, not real customer payments. Use only Razorpay-provided test credentials and do not use live payment credentials for this showcase.

## Project objective

Twiggy Genie explores how conversational AI can be connected to real application workflows using structured tools, persistent data, and authenticated services. It demonstrates an end-to-end engineering approach — from natural-language food discovery to cart operations, checkout, and order tracking — while keeping consequential actions under user control.

---

<p align="center">
  Built with React, TypeScript, Node.js, PostgreSQL, Groq and MCP.
</p>
