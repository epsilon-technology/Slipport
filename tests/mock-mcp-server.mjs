import readline from "node:readline";

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }

  if (msg.method === "initialize") {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "mock-blender-mcp", version: "1.0.0" },
        },
      }) + "\n"
    );
    return;
  }

  if (msg.method === "tools/list") {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          tools: [
            {
              name: "add_cube",
              description: "Adds a 3D cube in Blender",
              inputSchema: {
                type: "object",
                properties: { size: { type: "number" } },
              },
            },
          ],
        },
      }) + "\n"
    );
    return;
  }

  if (msg.method === "tools/call") {
    const size = msg.params?.arguments?.size ?? 2;
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: `Created cube of size ${size}` }],
        },
      }) + "\n"
    );
  }
});
