// Cloud entry point. Run exactly one active worker per Photon project.
import { Spectrum } from "spectrum-ts";
import { imessage } from "spectrum-ts/providers/imessage";
import { handleMessage } from "../bridge.ts";

// Deployment can be verified before cutting over from the local consumer.
if (process.env.MARCO_WORKER_ENABLED !== "true") {
  console.info("[marco] Cloud worker staged; enable only after stopping the local worker");
  await new Promise<void>(() => { setInterval(() => {}, 60_000); });
}

const projectId = process.env.PROJECT_ID || process.env.SPECTRUM_PROJECT_ID;
const projectSecret = process.env.PROJECT_SECRET || process.env.SPECTRUM_PROJECT_SECRET;
const bridgeKeyEnv = process.env.MARCO_IMESSAGE_BRIDGE_KEY;

if (!projectId) throw new Error("Missing required configuration: PROJECT_ID");
if (!projectSecret) throw new Error("Missing required configuration: PROJECT_SECRET");
if (!bridgeKeyEnv) throw new Error("Missing required configuration: MARCO_IMESSAGE_BRIDGE_KEY");

// Self-healing watchdog: Spectrum's internal resumable stream catches
// AuthenticationError (`code: 'tokenExpired'` / gRPC UNAUTHENTICATED) inside
// an infinite retry loop without exiting the process. If repeated auth/token
// expiry errors occur, exit non-zero so Render restarts cleanly with a fresh
// Photon session token instead of sitting in a zombie state.
let authErrorTimestamps: number[] = [];
const watchConsole = (method: "warn" | "error") => {
  const orig = console[method].bind(console);
  console[method] = (...args: unknown[]) => {
    orig(...args);
    const text = args
      .map((a) => {
        if (typeof a === "string") return a;
        if (a && typeof a === "object") {
          const rec = a as Record<string, unknown>;
          return `${rec.code ?? ""} ${rec.message ?? ""} ${JSON.stringify(a).slice(0, 300)}`;
        }
        return String(a);
      })
      .join(" ");
    if (/tokenExpired|UNAUTHENTICATED|Authentication failed/i.test(text)) {
      const now = Date.now();
      authErrorTimestamps = authErrorTimestamps.filter((t) => now - t < 120_000);
      authErrorTimestamps.push(now);
      if (authErrorTimestamps.length >= 3) {
        orig("[marco] Repeated Photon auth/tokenExpired errors detected — exiting so Render restarts with a fresh token.");
        process.exit(1);
      }
    }
  };
};
watchConsole("warn");
watchConsole("error");

// Spectrum bridges a single agent loop to many messaging interfaces.
// Docs: https://photon.codes/docs/spectrum-ts
const app = await Spectrum({
  projectId,
  projectSecret,
  providers: [
    imessage.config(),
  ],
});

console.info("[marco] Spectrum iMessage worker connected and listening", { projectId: projectId.slice(0, 8) });

// `app.messages` is an async iterable. Each tick yields a `space` (the
// conversation) and an inbound `message`. Reply by awaiting `space.send(...)`.
for await (const [space, message] of app.messages) {
  console.info("[marco] Incoming event", {
    direction: message.direction,
    chatType: "type" in space ? space.type : "unknown",
    contentType: message.content.type,
    hasSender: Boolean(message.sender?.id),
  });
  if (message.direction !== "inbound" || !message.sender?.id || !("type" in space) || (space.type !== "dm" && space.type !== "group")) continue;
  const text = message.content.type === "text" ? message.content.text : message.content.type === "richlink" ? message.content.url : null;
  const reaction = message.content.type === "reaction" && ["❤️", "❤"].includes(message.content.emoji) && space.type === "group"
    ? { emoji: message.content.emoji, targetId: message.content.target.id } : undefined;
  if (!text && !reaction) continue;
  try {
    const reply = await handleMessage(message.id, message.sender.id, text || "", { type: space.type, id: space.id }, reaction);
    if (reply) await space.send(reply);
    console.info("[marco] Message processed", { replied: Boolean(reply) });
  } catch (err) {
    console.error("[marco] Message processing failed; no message contents logged", {
      reason: err instanceof Error ? err.message : "unknown",
    });
    try { await space.send("Marco is temporarily unavailable. Please try again in a moment."); } catch { /* Keep receiving if delivery fails. */ }
  }
}

console.error("[marco] Spectrum message stream ended unexpectedly — exiting for restart.");
process.exit(1);
