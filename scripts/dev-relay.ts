// Local ConversationRelay WebSocket server (Vercel's upgradeWebSocket only runs on Vercel).
// Run: pnpm dev:relay, expose it with a tunnel, and set RELAY_WS_URL=wss://<tunnel>/ in .env.local
import { WebSocketServer } from "ws";
import { handleRelaySocket } from "../src/lib/relay-session";

const port = Number(process.env.RELAY_PORT || 8081);
const wss = new WebSocketServer({ port });
wss.on("connection", (ws) => {
  console.log("ConversationRelay connected");
  handleRelaySocket(ws);
});
console.log(`Dev relay listening on ws://localhost:${port}`);
