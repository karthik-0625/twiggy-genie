import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

function getMcpUrl(): URL {
  const configuredUrl = process.env.MCP_SERVER_URL;

  if (configuredUrl) {
    return new URL(configuredUrl);
  }

  if (process.env.VERCEL_URL) {
    return new URL(`https://${process.env.VERCEL_URL}/mcp`);
  }

  return new URL("http://localhost:4000/mcp");
}

export async function callMcpTool(
  accessToken: string,
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  const client = new Client({
    name: "twiggy-genie-ai-agent",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(getMcpUrl(), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  try {
    await client.connect(transport);

    const result = await client.callTool({
      name: toolName,
      arguments: args,
    });

    const textContent = result.content
      .filter((item) => item.type === "text")
      .map((item) => item.text)
      .join("\n");

    if (result.isError) {
      throw new Error(textContent || `MCP tool '${toolName}' failed.`);
    }

    if (!textContent) {
      throw new Error(`MCP tool '${toolName}' returned no data.`);
    }

    try {
      return JSON.parse(textContent) as unknown;
    } catch {
      throw new Error(`MCP tool '${toolName}' returned invalid JSON.`);
    }
  } finally {
    await client.close();
  }
}
