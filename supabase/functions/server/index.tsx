import { Hono } from "npm:hono"
import { cors } from "npm:hono/cors"
import { logger } from "npm:hono/logger"
import * as kv from "./kv_store.tsx"
const app = new Hono()
const DEFAULT_UNISMS_SENDER_ID = "Unisoft"

// Enable logger
app.use("*", logger(console.log))

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization", "apikey"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
)

// Health check endpoint
app.get("/make-server-d79eeaf3/health", (c) => {
  return c.json({ status: "ok" })
})

// Safe SMS diagnostics. Never return the secret itself.
app.get("/make-server-d79eeaf3/sms-health", (c) => {
  return c.json({
    status: "ok",
    provider: "UniSMS",
    configured: Boolean(Deno.env.get("UNISMS_SECRET_KEY")),
    senderConfigured: true,
    senderId:
      Deno.env.get("UNISMS_SENDER_ID")?.trim() || DEFAULT_UNISMS_SENDER_ID,
    version: 6,
  })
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

// UniSMS: send confirmation OTP to farm owner
app.post("/make-server-d79eeaf3/send-sms", async (c) => {
  const secretKey = Deno.env.get("UNISMS_SECRET_KEY")
  const senderId =
    Deno.env.get("UNISMS_SENDER_ID")?.trim() || DEFAULT_UNISMS_SENDER_ID
  if (!secretKey)
    return c.json(
      {
        success: false,
        error: "UNISMS_SECRET_KEY not configured in Supabase secrets",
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
  if (!/^\+639\d{9}$/.test(phone)) {
    return c.json(
      {
        success: false,
        error: "A valid Philippine mobile number is required (+639XXXXXXXXX)",
      },
      400,
    )
  }

  let uniSmsResponse: Response
  let responseText = ""
  try {
    uniSmsResponse = await fetch("https://unismsapi.com/api/sms", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Basic ${btoa(`${secretKey}:`)}`,
      },
      body: JSON.stringify({
        recipient: phone,
        content: message,
        sender_id: senderId,
      }),
      signal: AbortSignal.timeout(15_000),
    })
    responseText = await uniSmsResponse.text()
  } catch (e: any) {
    const detail = e?.name === "TimeoutError" ? "request timed out" : e?.message
    return c.json(
      {
        success: false,
        error: `UniSMS network error: ${detail || "unknown error"}`,
      },
      502,
    )
  }

  let data: any = null
  try {
    data = responseText ? JSON.parse(responseText) : null
  } catch {
    // Preserve plain-text errors returned by UniSMS or its upstream gateway.
  }

  const initialMessage = data?.message
  const providerRejected =
    data?.success === false ||
    data?.error ||
    data?.errors ||
    ["failed", "rejected", "error"].includes(
      String(initialMessage?.status ?? data?.status ?? "").toLowerCase(),
    )

  if (uniSmsResponse.ok && !providerRejected) {
    let deliveryMessage = initialMessage
    const referenceId = deliveryMessage?.reference_id

    if (referenceId) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const status = String(deliveryMessage?.status ?? "").toLowerCase()
        if (status === "sent" || status === "failed") break

        await new Promise((resolve) => setTimeout(resolve, 2_000))
        try {
          const statusResponse = await fetch(
            `https://unismsapi.com/api/sms/${encodeURIComponent(referenceId)}`,
            {
              headers: {
                Accept: "application/json",
                Authorization: `Basic ${btoa(`${secretKey}:`)}`,
              },
              signal: AbortSignal.timeout(10_000),
            },
          )
          if (!statusResponse.ok) break
          const statusData = await statusResponse.json()
          deliveryMessage = statusData?.message ?? deliveryMessage
        } catch {
          break
        }
      }
    }

    const deliveryStatus = String(
      deliveryMessage?.status ?? "pending",
    ).toLowerCase()
    if (deliveryStatus === "failed") {
      return c.json(
        {
          success: false,
          error:
            deliveryMessage?.fail_reason ||
            "UniSMS accepted the request but carrier delivery failed.",
          status: deliveryStatus,
          referenceId,
        },
        502,
      )
    }

    return c.json({
      success: true,
      status: deliveryStatus,
      referenceId,
    })
  }

  const errMsg =
    data?.message ||
    data?.error ||
    responseText ||
    (data ? JSON.stringify(data) : `HTTP ${uniSmsResponse.status}`)
  return c.json(
    {
      success: false,
      error: `UniSMS (${uniSmsResponse.status}): ${errMsg}`,
      data,
    },
    502,
  )
})

Deno.serve(app.fetch)
