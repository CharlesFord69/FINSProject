import { Hono } from "npm:hono"
import { cors } from "npm:hono/cors"
import { logger } from "npm:hono/logger"
import * as kv from "./kv_store.tsx"
const app = new Hono()

// Enable logger
app.use("*", logger(console.log))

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
)

// Health check endpoint
app.get("/make-server-d79eeaf3/health", (c) => {
  return c.json({ status: "ok" })
})

// KV: get a single key
app.get("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key")
  const value = await kv.get(key)
  return c.json({ value: value ?? null })
})

// KV: set a single key
app.post("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key")
  const body = await c.req.json()
  await kv.set(key, body.value)
  return c.json({ success: true })
})

// KV: delete a single key
app.delete("/make-server-d79eeaf3/kv/:key", async (c) => {
  const key = c.req.param("key")
  await kv.del(key)
  return c.json({ success: true })
})

// KV: bulk get by list of keys
app.post("/make-server-d79eeaf3/kv-bulk-get", async (c) => {
  const body = await c.req.json()
  const keys: string[] = body.keys ?? []
  const results: Record<string, any> = {}
  await Promise.all(
    keys.map(async (k) => {
      results[k] = (await kv.get(k)) ?? null
    }),
  )
  return c.json(results)
})

// KV: bulk set by key-value map
app.post("/make-server-d79eeaf3/kv-bulk-set", async (c) => {
  const body = await c.req.json()
  const entries: Record<string, any> = body.entries ?? {}
  await Promise.all(Object.entries(entries).map(([k, v]) => kv.set(k, v)))
  return c.json({ success: true })
})

// Semaphore SMS: send confirmation OTP to farm owner
app.post("/make-server-d79eeaf3/send-sms", async (c) => {
  const apiKey = Deno.env.get("SEMAPHORE_API_KEY")
  if (!apiKey)
    return c.json(
      {
        success: false,
        error: "SEMAPHORE_API_KEY not configured in Supabase secrets",
      },
      500,
    )

  let body: { phone?: string message?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }

  const phone = body.phone?.trim()
  const message = body.message?.trim()
  if (!phone || !message)
    return c.json({ success: false, error: "phone and message required" }, 400)
  if (!/^09\d{9}$/.test(phone)) {
    return c.json(
      {
        success: false,
        error: "A valid Philippine mobile number is required (09XXXXXXXXX)",
      },
      400,
    )
  }

  let semRes: Response
  let responseText = ""
  try {
    const form = new URLSearchParams({
      apikey: apiKey,
      number: phone,
      message,
    })

    semRes = await fetch("https://api.semaphore.co/api/v4/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    })
    responseText = await semRes.text()
  } catch (e: any) {
    const detail = e?.name === "TimeoutError" ? "request timed out" : e?.message
    return c.json(
      {
        success: false,
        error: `Semaphore network error: ${detail || "unknown error"}`,
      },
      502,
    )
  }

  let data: any = null
  try {
    data = responseText ? JSON.parse(responseText) : null
  } catch {
    // Semaphore and its upstream gateway can return plain-text errors.
  }

  // Semaphore returns an array of message objects on success
  if (semRes.ok && Array.isArray(data) && data.length > 0) {
    return c.json({ success: true, data })
  }

  const errMsg =
    data?.message ||
    data?.error ||
    responseText ||
    (data ? JSON.stringify(data) : `HTTP ${semRes.status}`)
  return c.json(
    { success: false, error: `Semaphore (${semRes.status}): ${errMsg}`, data },
    502,
  )
})

Deno.serve(app.fetch)
