import cors from "cors";
import express from "express";
import helmet from "helmet";
import cartRoutes from "./routes/cart.routes";
import restaurantRoutes from "./routes/restaurant.routes";
import aiRoutes from "./routes/ai.routes";
import mcpRoutes from "./routes/mcp.routes";
import orderRoutes from "./routes/order.routes";


const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/ai", aiRoutes);
app.use("/mcp", mcpRoutes);
app.use("/api/orders", orderRoutes);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: number }).statusCode) || 500
      : 500;
  const message = err instanceof Error ? err.message : "Internal server error";

  res.status(status).json({
    success: false,
    message,
  });
});

export { app };
export default app;