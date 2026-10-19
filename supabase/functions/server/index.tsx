import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-d79eeaf3/health", (c) => {
  return c.json({ status: "ok" });
});

// KV: get a single key
app.get("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key");
  const value = await kv.get(key);
  return c.json({ value: value ?? null });
});

// KV: set a single key
app.post("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key");
  const body = await c.req.json();
  await kv.set(key, body.value);
  return c.json({ success: true });
});

// KV: delete a single key
app.delete("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key");
  await kv.del(key);
  return c.json({ success: true });
});

// KV: bulk get by list of keys
app.post("/make-server-d79eeaf3/kv-bulk-get", async (c) => {
  const body = await c.req.json();
  const keys: string[] = body.keys ?? [];
  const results: Record<string, any> = {};
  await Promise.all(
    keys.map(async (k) => {
      results[k] = (await kv.get(k)) ?? null;
    })
  );
  return c.json(results);
});

// KV: bulk set by key-value map
app.post("/make-server-d79eeaf3/kv-bulk-set", async (c) => {
  const body = await c.req.json();
  const entries: Record<string, any> = body.entries ?? {};
  await Promise.all(
    Object.entries(entries).map(([k, v]) => kv.set(k, v))
  );
  return c.json({ success: true });
});

// Semaphore SMS: send confirmation OTP to farm owner
app.post("/make-server-d79eeaf3/send-sms", async (c) => {
  const apiKey = Deno.env.get("SEMAPHORE_API_KEY");
  if (!apiKey) return c.json({ success: false, error: "SEMAPHORE_API_KEY not configured in Supabase secrets" }, 500);

  const { phone, message } = await c.req.json();
  if (!phone || !message) return c.json({ success: false, error: "phone and message required" }, 400);

  let semRes: Response;
  let data: any;
  try {
    semRes = await fetch("https://api.semaphore.co/api/v4/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apikey: apiKey,
        number: phone,
        message,
      }),
    });
    data = await semRes.json();
  } catch (e: any) {
    return c.json({ success: false, error: `Semaphore network error: ${e?.message}` }, 502);
  }

  // Semaphore returns an array of message objects on success
  if (Array.isArray(data) && data.length > 0) {
    return c.json({ success: true, data });
  }

  // On failure it returns { status: 4xx, message: "..." }
  const errMsg = data?.message || data?.error || JSON.stringify(data);
  return c.json({ success: false, error: `Semaphore: ${errMsg}`, data });
});

Deno.serve(app.fetch);