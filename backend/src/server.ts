import "dotenv/config";
import app from "./app";

const PORT = Number(process.env.PORT) || 4000;

// Keep the local development entrypoint, but do not call listen() when
// Vercel imports the Express app as a serverless function.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Twiggy Genie API running at http://localhost:${PORT}`);
  });
}
