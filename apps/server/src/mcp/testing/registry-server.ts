import { createServer } from "node:http";

const entry = {
  server: {
    name: "fr.exemple/meteo",
    title: "Météo",
    description: "Prévisions à trois jours",
    version: "1.0.0",
    remotes: [{ type: "streamable-http", url: "https://meteo.exemple.fr/mcp" }],
  },
};

/** The public MCP registry, reduced to one page with one server. */
export async function startFakeRegistry(): Promise<{
  url: string;
  close(): Promise<void>;
}> {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ servers: [entry], metadata: {} }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("The test registry has no TCP address.");
  }
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
