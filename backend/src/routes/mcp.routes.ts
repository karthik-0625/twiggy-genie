
import { Router, type Request, type Response } from "express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";

import { requireNeonAuth } from "../middleware/neon-auth.middleware";
import { createTwiggyMcpServer } from "../mcp/server";

const router = Router();

// All MCP requests must have a valid Neon Auth JWT.
router.post("/", requireNeonAuth, async (req: Request, res: Response) => {
  try {
    if (!req.neonAuth) {
      res.status(401).json({
        success: false,
        message: "Authenticated identity is missing.",
      });
      return;
    }

    const server = await createTwiggyMcpServer(req.neonAuth);

    // Stateless Streamable HTTP transport.
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request failed:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "MCP request failed.",
      });
    }
  }
});

export default router;
