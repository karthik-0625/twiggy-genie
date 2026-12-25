
import type { ChatCompletionMessageParam } from "groq-sdk/resources/chat/completions";
import { Router } from "express";
import { z } from "zod";

import { requireNeonAuth } from "../middleware/neon-auth.middleware";
import { groq, GROQ_MODEL } from "../lib/groq";
import { callMcpTool } from "../services/mcp-client.service";

const router = Router();

// ==================================================
// VALIDATION
// ==================================================

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(4000),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

const cartProposalSchema = z.object({
  dishId: z.string(),
  dishName: z.string(),
  restaurantName: z.string(),
  quantity: z.number().int().min(1).max(99),
  unitPrice: z.string(),
});

type CartProposal = z.infer<typeof cartProposalSchema>;

// ==================================================
// GROQ TOOL DEFINITIONS
// Only read-only tools and proposal preparation are
// exposed. Direct cart mutation is never exposed.
// ==================================================

const tools = [
  {
    type: "function" as const,
    function: {
      name: "search_restaurants",
      description:
        "Search real restaurants in the Twiggy database. Supports city, cuisine, dietary preference, price, spice, rating and availability filters.",
      parameters: {
        type: "object",
        properties: {
          city: { type: "string" },
          cuisine: { type: "string" },
          q: {
            type: "string",
            description: "Restaurant name or food keyword",
          },
          diet: {
            type: "string",
            enum: ["veg", "jain", "eggetarian", "nonveg"],
          },
          maxPrice: { type: "number" },
          maxSpiceLevel: {
            type: "integer",
            minimum: 0,
            maximum: 5,
          },
          minRating: {
            type: "number",
            minimum: 0,
            maximum: 5,
          },
          isOpen: { type: "boolean" },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 20,
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_restaurant_menu",
      description:
        "Retrieve real dishes and prices from a restaurant. Always use the exact restaurant ID returned by search_restaurants.",
      parameters: {
        type: "object",
        properties: {
          restaurantId: {
            type: "string",
            description: "Exact restaurant ID from search results",
          },
          diet: {
            type: "string",
            enum: ["veg", "jain", "eggetarian", "nonveg"],
          },
          maxPrice: { type: "number" },
          maxSpiceLevel: {
            type: "integer",
            minimum: 0,
            maximum: 5,
          },
          q: {
            type: "string",
            description: "Dish name or keyword",
          },
        },
        required: ["restaurantId"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_cart",
      description:
        "Read the authenticated user's current cart when they ask about their cart.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "prepare_cart_addition",
      description:
        "Prepare a verified cart addition proposal for a dish the user explicitly wants to add. This does not modify the cart. The user must confirm using the frontend button.",
      parameters: {
        type: "object",
        properties: {
          dishId: {
            type: "string",
            description: "Exact dish ID from get_restaurant_menu",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 99,
          },
        },
        required: ["dishId", "quantity"],
      },
    },
  },
];

// ==================================================
// ALLOWED TOOLS
// ==================================================

const allowedTools = new Set([
  "search_restaurants",
  "get_restaurant_menu",
  "get_cart",
  "prepare_cart_addition",
]);

// ==================================================
// GROQ ERROR DETECTION
// ==================================================

function isMalformedToolCallError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : String(error);

  const normalized = message.toLowerCase();

  return (
    normalized.includes("tool_use_failed") ||
    normalized.includes("failed to parse tool call arguments") ||
    normalized.includes("failed_generation") ||
    normalized.includes("invalid_request_error")
  );
}

// ==================================================
// GROQ COMPLETION WITH RETRY
// ==================================================

async function createCompletionWithRetry(
  messages: ChatCompletionMessageParam[]
) {
  const maxRetries = 2;

  for (let retry = 0; retry < maxRetries; retry++) {
    try {
      return await groq.chat.completions.create({
        model: GROQ_MODEL,
        messages,
        tools,
tool_choice: "auto",
parallel_tool_calls: false,
temperature: 0,
        max_completion_tokens: 1400,
      });
    } catch (error) {
      if (
        !isMalformedToolCallError(error) ||
        retry === maxRetries - 1
      ) {
        throw error;
      }

      messages.push({
        role: "system",
        content:
          "The previous tool call failed because its arguments were invalid. Try again with strictly valid JSON. Use double quotes around keys and string values. Numbers must not have quotation marks. Do not add trailing characters or extra quotation marks.",
      });
    }
  }

  throw new Error("Unable to generate a valid AI response.");
}

// ==================================================
// MCP TOOL EXECUTION
// ==================================================

async function executeTool(
  accessToken: string,
  name: string,
  rawArguments: string
): Promise<unknown> {
  if (!allowedTools.has(name)) {
    return {
      success: false,
      message: "This tool is not available to the AI agent.",
    };
  }

  let args: Record<string, unknown>;

  // Parse and validate the tool arguments.
  try {
    const parsed: unknown = JSON.parse(rawArguments);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error("Tool arguments must be a JSON object.");
    }

    args = parsed as Record<string, unknown>;
  } catch {
    return {
      success: false,
      message:
        "Invalid tool arguments. Please retry with valid JSON.",
    };
  }

  try {
    // Normalize dietary values expected by the MCP server.
    if (
      (name === "search_restaurants" ||
        name === "get_restaurant_menu") &&
      args.diet === "eggetarian"
    ) {
      args.diet = "egg";
    }

    // Execute the authenticated MCP tool.
    return await callMcpTool(accessToken, name, args);
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "MCP tool execution failed.",
    };
  }
}

// ==================================================
// AI CHAT ROUTE
// ==================================================

router.post("/chat", requireNeonAuth, async (req, res, next) => {
  try {
    const parsed = chatSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Please provide a valid message.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    // Extract the already-verified Bearer token.
    const authorization = req.header("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Authentication token is missing.",
      });
      return;
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      res.status(401).json({
        success: false,
        message: "Authentication token is invalid.",
      });
      return;
    }

    // ----------------------------------------------
    // SYSTEM PROMPT + CONVERSATION HISTORY
    // ----------------------------------------------

    const messages: ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `You are Twiggy Genie, a friendly AI food ordering assistant for India.

You have access to real Twiggy restaurant, menu and cart data through authenticated MCP tools.

RESTAURANT SEARCH:
- Use search_restaurants for restaurant recommendations.
- Use the city explicitly requested by the user.
- If no city is provided, ask which city they want.
- For vegetarian requests, use diet="veg".
- For Jain requests, use diet="jain".
- For eggetarian requests, use diet="eggetarian".
- For non-vegetarian requests, use diet="nonveg".
- Use maxPrice, maxSpiceLevel and minRating when specified.
- Vegetarian restaurant searches only return restaurants with at least 70% vegetarian dishes.
- Use conversation history to understand follow-up answers.

MENU SEARCH:
- Use get_restaurant_menu for actual dishes and prices.
- Always use the exact restaurant ID from search results.
- If a user asks for restaurants and menus, search first and then retrieve menus.
- Never invent restaurant names, dishes, IDs, prices or ratings.
- Use actual menu records to establish dietary suitability.

CART ASSISTANCE:
- You can help users prepare cart additions.
- Never refuse a valid request to add a dish to the cart.
- When the user explicitly requests adding a dish, identify the restaurant and exact dish.
- Retrieve the real menu using get_restaurant_menu.
- Use the exact dish ID returned by the menu.
- Use the requested quantity, or 1 if unspecified.
- Call prepare_cart_addition to verify the dish and prepare the proposal.
- Explain the dish, restaurant, quantity and unit price.
- The frontend displays a Confirm & Add to Cart button.
- The user must press that button before the cart changes.
- Never claim that the cart has changed before frontend confirmation.
- Never place orders or process payments.
- Never invent a dish ID.
- If the dish cannot be found, explain that clearly.

CART QUESTIONS:
- Use get_cart when the user asks about their current cart.
- Only discuss data returned for the authenticated user.

SECURITY:
- Never attempt to call tools that are not provided.
- You cannot directly add, update or remove cart items.
- Do not claim an order has been placed.
- Never expose authentication tokens or internal implementation details.

RESPONSE:
- Be friendly, concise and helpful.
- Use actual database results.
- Ask a follow-up question when essential information is missing.`,
      },

      ...parsed.data.history.slice(-20).map(
        (entry): ChatCompletionMessageParam => ({
          role: entry.role,
          content: entry.content,
        })
      ),

      {
        role: "user",
        content: parsed.data.message,
      },
    ];

    let reply = "";
    let cartProposal: CartProposal | null = null;

    // ----------------------------------------------
    // GROQ + MCP TOOL-CALL LOOP
    // ----------------------------------------------

    for (let attempt = 0; attempt < 6; attempt++) {
      const completion =
        await createCompletionWithRetry(messages);

      const assistantMessage = completion.choices[0]?.message;

      if (!assistantMessage) {
        throw new Error("Groq returned an empty response.");
      }

      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls ?? [];

      // No more tool calls: use the final AI response.
      if (toolCalls.length === 0) {
        reply =
          typeof assistantMessage.content === "string"
            ? assistantMessage.content
            : "I couldn't generate a response. Please try again.";

        break;
      }

      // Execute each requested tool.
      for (const toolCall of toolCalls) {
        if (toolCall.type !== "function") {
          continue;
        }

        const result = await executeTool(
          accessToken,
          toolCall.function.name,
          toolCall.function.arguments
        );

        // Capture a verified cart proposal.
        if (
          toolCall.function.name === "prepare_cart_addition" &&
          typeof result === "object" &&
          result !== null &&
          "proposal" in result
        ) {
          const parsedProposal = cartProposalSchema.safeParse(
            result.proposal
          );

          if (parsedProposal.success) {
            cartProposal = parsedProposal.data;
          }
        }

        // Return tool output to Groq for its next response.
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      }
    }

    // ----------------------------------------------
    // FRONTEND RESPONSE
    // ----------------------------------------------

    res.json({
      success: true,
      reply:
        reply ||
        (cartProposal
          ? "I've prepared your cart proposal. Please review it and confirm before adding it to your cart."
          : "I couldn't complete that request. Please try again."),
      cartProposal,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
