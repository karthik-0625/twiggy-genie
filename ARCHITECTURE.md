# Twiggy Genie — Architecture

## 1. System overview

Twiggy Genie is a full-stack food discovery and ordering demonstration. The browser application communicates with an Express API. The API validates requests, verifies Neon Auth JWTs for protected routes, coordinates application services, and accesses PostgreSQL through Prisma. Conversational AI uses Groq and calls a restricted set of MCP tools through the authenticated Streamable HTTP endpoint.

## 2. Component diagram

```mermaid
flowchart TD
    U[User] --> FE[React 19 + TypeScript + Vite]
    FE -->|Sign-in/session| NA[Neon Auth]
    FE -->|HTTPS API + bearer JWT| API[Express 5 API]
    API -->|Verify JWT / JWKS| NA
    API -->|Chat completion + tool selection| G[Groq API<br/>openai/gpt-oss-20b]
    API -->|MCP client: Streamable HTTP| MCP[MCP server at /mcp]
    MCP -->|Authenticated identity| AUTH[Neon Auth middleware]
    MCP --> SVC[Restaurant / Cart services]
    API --> SVC
    SVC --> P[Prisma ORM]
    P --> DB[(Neon PostgreSQL)]
    API -->|Create and verify test payment| RP[Razorpay Test Mode]
    API -->|JSON responses| FE
```

## 3. Main request flows

### Conversational discovery

1. The frontend sends `POST /api/ai/chat` with the current message and bounded conversation history.
2. The backend validates the request and calls Groq.
3. The model may request one of the allowed tools: `search_restaurants`, `get_restaurant_menu`, `get_cart`, or `prepare_cart_addition`.
4. The backend calls the MCP server using the current user's bearer token.
5. The MCP server validates the token, resolves the application user, and executes the relevant service/database query.
6. Tool results are returned to the model to formulate a user-facing response.

### Cart confirmation

The AI chat tool allow-list intentionally does not include direct cart mutation. `prepare_cart_addition` produces a proposal. The user confirms the proposal in the frontend, which then calls the authenticated cart API. This keeps the final cart mutation behind an explicit user action.

### Multi-restaurant checkout

The order service groups cart items by restaurant and creates one customer order with separate restaurant fulfilments. It calculates restaurant-specific distance and delivery fees, checks the configured delivery radius, records item price/name snapshots, creates the payment record, and marks the cart checked out within a database transaction.

## 4. Data model

The following is a conceptual summary of the Prisma schema in `backend/prisma/schema.prisma`.

| Model | Responsibility | Important relationships / fields |
| --- | --- | --- |
| `User` | Local application profile linked to Neon Auth identity | Unique `neonAuthUserId`, email, diet, allergens, city, budget |
| `Restaurant` | Restaurant directory and location | City, cuisine, coordinates, rating, open state |
| `Dish` | Restaurant menu item | Restaurant, dietary type, allergens, spice, price, prep time |
| `Cart` | User shopping cart | User, status, cart items |
| `CartItem` | Dish and quantity in a cart | Unique cart/dish pair |
| `Order` | Customer's combined checkout | User, totals, delivery address, status |
| `OrderFulfillment` | Per-restaurant part of a combined order | Order, restaurant, distance, delivery fee, fulfilment status |
| `OrderItem` | Snapshot of a purchased dish | Order, dish, optional fulfilment, name/price snapshot |
| `Payment` | Payment record for an order | Unique order, method, status, amount, provider references |

### Relationship sketch

```text
User 1---* Cart 1---* CartItem *---1 Dish *---1 Restaurant
User 1---* Order 1---* OrderItem *---1 Dish
                  |
                  +---* OrderFulfillment *---1 Restaurant
                  |
                  +---0..1 Payment
```

## 5. API and MCP surface

The Express application mounts:

- `GET /health`
- `/api/restaurants`
- `/api/cart`
- `/api/ai`
- `/api/orders`
- `/mcp`

Important concrete routes include:

| Method | Route |
| --- | --- |
| GET | `/api/restaurants` |
| GET | `/api/restaurants/:id/menu` |
| POST | `/api/ai/chat` |
| GET / POST / DELETE | `/api/cart` |
| POST | `/api/cart/items` |
| PATCH / DELETE | `/api/cart/items/:itemId` |
| POST | `/api/orders/quote` |
| POST | `/api/orders/cod` |
| POST | `/api/orders/razorpay/create` |
| POST | `/api/orders/razorpay/verify` |
| GET | `/api/orders` |
| GET | `/api/orders/:orderId` |
| POST | `/api/orders/:orderId/demo/advance` |
| POST | `/mcp` |

MCP tool names are application contracts and must remain exact:

- `search_restaurants`
- `get_restaurant_menu`
- `get_cart`
- `prepare_cart_addition`
- `add_to_cart`
- `update_cart_item`
- `remove_cart_item`

The Groq chat route currently allows the first four tools, with cart mutations requiring a separate user-confirmed frontend action.

## 6. Security boundaries

- Protected cart, AI, order, and MCP requests require a Neon Auth bearer token.
- The backend verifies the token signature and issuer using the Neon Auth JWKS.
- The backend resolves the authenticated identity to a local user record; cart/order operations use that server-derived user ID.
- Zod schemas validate request payloads and tool arguments.
- The AI tool allow-list prevents the model from directly invoking cart mutation tools in the chat flow.
- API keys and database credentials belong in deployment environment variables, not source control.
- Razorpay is used in Test Mode for the showcase; this project is not configured for live payment collection.

## 7. Engineering trade-offs

| Decision | Rationale | Trade-off |
| --- | --- | --- |
| PostgreSQL with Prisma | Relational integrity for users, menus, carts, orders, fulfilments and payments | Requires schema migrations and database configuration |
| Separate order and fulfilment records | One checkout can include multiple restaurants while retaining per-restaurant delivery details | More complex order creation and tracking than a single-restaurant order |
| MCP tools for structured capabilities | Gives the AI a typed, discoverable interface to application functions | Adds a protocol boundary and another service interaction |
| User-confirmed cart mutation | Prevents an AI suggestion from silently changing the cart | Adds an explicit confirmation step |
| Neon Auth JWT verification | Backend can enforce identity on protected routes | Requires correct issuer/JWKS and client session configuration |
| Razorpay Test Mode | Demonstrates payment-order creation and verification without collecting real money | Does not demonstrate live settlement or production payment operations |
| Vercel deployment | Simplifies hosting of frontend and serverless API | Serverless runtime and environment configuration must be handled carefully |

## 8. Known scope and limitations

- This repository is a project demonstration, not a production food-delivery operation.
- Razorpay is in Test Mode; no real customer payments should be collected.
- Order status advancement is a demonstration workflow, not a live restaurant dispatch integration.
- Restaurant and menu data are the application's configured dataset; recommendations should not be described as live marketplace inventory.
