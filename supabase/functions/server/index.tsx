import { Hono } from "npm:hono"
import { cors } from "npm:hono/cors"
import { logger } from "npm:hono/logger"
import { createClient } from "jsr:@supabase/supabase-js@2.49.8"
import * as kv from "./kv_store.tsx"
const app = new Hono()
const DEFAULT_UNISMS_SENDER_ID = "Unisoft"

const database = () =>
  createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  )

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

type UserMutation = {
  action?: "create" | "update" | "delete"
  actor?: { id?: string; password?: string }
  logical_role?: "admin" | "validator" | "encoder"
  user?: {
    id?: string
    username?: string
    password?: string
    role?: "admin" | "user"
    assigned_farm_ids?: string[]
    two_factor_secret?: string | null
    two_factor_enabled?: boolean
    created_at?: string
    last_login?: string | null
  }
}

const provinceTokens = (assignments: unknown) =>
  Array.isArray(assignments)
    ? assignments
        .filter(
          (value): value is string =>
            typeof value === "string" && value.startsWith("province:"),
        )
        .map((value) => value.slice("province:".length))
    : []

const municipalityTokens = (assignments: unknown) =>
  Array.isArray(assignments)
    ? assignments
        .filter(
          (value): value is string =>
            typeof value === "string" && value.startsWith("municipality:"),
        )
        .map((value) => value.slice("municipality:".length))
    : []

const logicalRole = (
  user: { role?: string; assigned_farm_ids?: unknown } | null,
): "admin" | "validator" | "encoder" | null => {
  if (!user) return null
  if (user.role === "admin") return "admin"
  if (user.role === "validator" || user.role === "encoder") return user.role
  return provinceTokens(user.assigned_farm_ids).length > 0
    ? "validator"
    : "encoder"
}

const sha256 = async (message: string) => {
  const bytes = new TextEncoder().encode(message)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

const passwordMatches = async (password: string, stored: string) => {
  if (!stored.startsWith("sha256:")) return password === stored
  const [, salt, expected] = stored.split(":")
  return Boolean(
    salt && expected && (await sha256(`${salt}:${password}`)) === expected,
  )
}

const publicUserFields =
  "id, username, role, assigned_farm_ids, two_factor_enabled, created_at, last_login"

const finsDataTables = [
  "fins_provinces",
  "fins_municipalities",
  "fins_farms",
  "fins_fish_species",
  "fins_cages",
  "fins_water_quality",
  "fins_fish_health",
  "fins_feeding_records",
  "fins_production",
  "fins_alerts",
  "fins_restock_history",
  "fins_harvest_history",
] as const

app.post("/make-server-d79eeaf3/data", async (c) => {
  let body: { actor?: { id?: string; password?: string } }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }
  if (!body.actor?.id || !body.actor.password) {
    return c.json({ success: false, error: "Authentication is required" }, 401)
  }

  const db = database()
  const { data: actor, error: actorError } = await db
    .from("fins_users")
    .select("id, password")
    .eq("id", body.actor.id)
    .maybeSingle()
  if (
    actorError ||
    !actor ||
    !body.actor?.password ||
    actor.password !== body.actor.password
  ) {
    return c.json({ success: false, error: "Not authorized to load data" }, 403)
  }

  const [usersResult, ...tableResults] = await Promise.all([
    db.from("fins_users").select(publicUserFields),
    ...finsDataTables.map((table) => db.from(table).select("*")),
  ])

  const failedUserRead = usersResult.error
  const failedTableIndex = tableResults.findIndex((result) => result.error)
  if (failedUserRead || failedTableIndex !== -1) {
    const failedTable =
      failedTableIndex === -1 ? "fins_users" : finsDataTables[failedTableIndex]
    const error =
      failedUserRead || tableResults[failedTableIndex]?.error
    return c.json(
      {
        success: false,
        error: `Could not load ${failedTable}: ${error?.message ?? "Unknown database error"}`,
      },
      500,
    )
  }

  const data: Record<string, unknown[]> = {
    fins_users: usersResult.data ?? [],
  }
  finsDataTables.forEach((table, index) => {
    data[table] = tableResults[index].data ?? []
  })
  return c.json({ success: true, data })
})

app.post("/make-server-d79eeaf3/users/authenticate", async (c) => {
  let body: { username?: string; password?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }

  if (!body.username || !body.password) {
    return c.json(
      { success: false, error: "Username and password are required" },
      400,
    )
  }

  const { data: user, error } = await database()
    .from("fins_users")
    .select("*")
    .eq("username", body.username)
    .maybeSingle()
  if (error) return c.json({ success: false, error: error.message }, 500)
  if (!user || !(await passwordMatches(body.password, user.password))) {
    return c.json(
      { success: false, error: "Invalid username or password" },
      401,
    )
  }

  return c.json({ success: true, user })
})

app.post("/make-server-d79eeaf3/data/upsert", async (c) => {
  let body: {
    table?: string
    records?: Record<string, unknown>[]
    actor?: { id?: string; password?: string }
  }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }

  if (
    !body.table ||
    !finsDataTables.includes(body.table as (typeof finsDataTables)[number]) ||
    !Array.isArray(body.records) ||
    !body.actor?.id ||
    !body.actor.password
  ) {
    return c.json({ success: false, error: "Incomplete data mutation" }, 400)
  }

  const db = database()
  const { data: actor, error: actorError } = await db
    .from("fins_users")
    .select("id, password, role")
    .eq("id", body.actor.id)
    .maybeSingle()
  if (
    actorError ||
    !actor ||
    actor.password !== body.actor.password ||
    !logicalRole(actor)
  ) {
    return c.json({ success: false, error: "Not authorized to save data" }, 403)
  }

  if (body.records.length === 0) {
    return c.json({ success: true })
  }
  const { error } = await db.from(body.table).upsert(body.records)
  if (error) return c.json({ success: false, error: error.message }, 500)
  return c.json({ success: true })
})

app.post("/make-server-d79eeaf3/data/delete", async (c) => {
  let body: {
    table?: string
    id?: string
    actor?: { id?: string; password?: string }
  }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }

  if (
    !["fins_fish_species", "fins_farms", "fins_cages"].includes(
      body.table || "",
    ) ||
    !body.id ||
    !body.actor?.id ||
    !body.actor.password
  ) {
    return c.json({ success: false, error: "Incomplete data deletion" }, 400)
  }

  const db = database()
  const { data: actor, error: actorError } = await db
    .from("fins_users")
    .select("id, password, role, assigned_farm_ids")
    .eq("id", body.actor.id)
    .maybeSingle()
  if (
    actorError ||
    !actor ||
    actor.password !== body.actor.password ||
    logicalRole(actor) !== "encoder"
  ) {
    return c.json({ success: false, error: "Not authorized to delete data" }, 403)
  }

  if (body.table === "fins_farms") {
    const { data: farm, error: farmError } = await db
      .from("fins_farms")
      .select("id, municipality_id")
      .eq("id", body.id)
      .maybeSingle()
    if (farmError) {
      return c.json({ success: false, error: farmError.message }, 500)
    }
    if (!farm) {
      return c.json({ success: false, error: "Farm not found" }, 404)
    }

    const assignedMunicipalities = municipalityTokens(actor.assigned_farm_ids)
    if (
      !assignedMunicipalities.includes(farm.municipality_id) &&
      !actor.assigned_farm_ids?.includes(farm.id)
    ) {
      return c.json(
        { success: false, error: "You cannot delete a farm outside your municipality" },
        403,
      )
    }

    const { data: cages, error: cagesError } = await db
      .from("fins_cages")
      .select("id")
      .eq("farm_id", farm.id)
    if (cagesError) {
      return c.json({ success: false, error: cagesError.message }, 500)
    }
    const cageIds = (cages ?? []).map((cage) => cage.id)
    if (cageIds.length > 0) {
      const childTables = [
        "fins_water_quality",
        "fins_fish_health",
        "fins_feeding_records",
        "fins_production",
        "fins_alerts",
        "fins_restock_history",
      ]
      for (const childTable of childTables) {
        const { error } = await db
          .from(childTable)
          .delete()
          .in("cage_id", cageIds)
        if (error) {
          return c.json({ success: false, error: error.message }, 500)
        }
      }
      const { error: harvestByCageError } = await db
        .from("fins_harvest_history")
        .delete()
        .in("cage_id", cageIds)
      if (harvestByCageError) {
        return c.json(
          { success: false, error: harvestByCageError.message },
          500,
        )
      }
      const { error: cageDeleteError } = await db
        .from("fins_cages")
        .delete()
        .in("id", cageIds)
      if (cageDeleteError) {
        return c.json({ success: false, error: cageDeleteError.message }, 500)
      }
    }
    const { error: harvestByFarmError } = await db
      .from("fins_harvest_history")
      .delete()
      .eq("farm_id", farm.id)
    if (harvestByFarmError) {
      return c.json(
        { success: false, error: harvestByFarmError.message },
        500,
      )
    }
  }

  if (body.table === "fins_cages") {
    const { data: cage, error: cageError } = await db
      .from("fins_cages")
      .select("id, farm_id")
      .eq("id", body.id)
      .maybeSingle()
    if (cageError) {
      return c.json({ success: false, error: cageError.message }, 500)
    }
    if (!cage) {
      return c.json({ success: false, error: "Culture unit not found" }, 404)
    }
    const { data: farm, error: farmError } = await db
      .from("fins_farms")
      .select("id, municipality_id")
      .eq("id", cage.farm_id)
      .maybeSingle()
    if (farmError || !farm) {
      return c.json(
        {
          success: false,
          error: farmError?.message || "The culture unit's farm was not found",
        },
        farmError ? 500 : 404,
      )
    }
    const assignedMunicipalities = municipalityTokens(actor.assigned_farm_ids)
    if (
      !assignedMunicipalities.includes(farm.municipality_id) &&
      !actor.assigned_farm_ids?.includes(farm.id)
    ) {
      return c.json(
        {
          success: false,
          error: "You cannot delete a culture unit outside your municipality",
        },
        403,
      )
    }
    const childTables = [
      "fins_water_quality",
      "fins_fish_health",
      "fins_feeding_records",
      "fins_production",
      "fins_alerts",
      "fins_restock_history",
      "fins_harvest_history",
    ]
    for (const childTable of childTables) {
      const { error } = await db
        .from(childTable)
        .delete()
        .eq("cage_id", cage.id)
      if (error) {
        return c.json({ success: false, error: error.message }, 500)
      }
    }
  }

  const { error } = await db.from(body.table).delete().eq("id", body.id)
  if (error) return c.json({ success: false, error: error.message }, 500)
  return c.json({ success: true })
})

// User writes use the service role because the browser's anonymous client is
// intentionally blocked by RLS. The FINS credential is revalidated server-side.
app.post("/make-server-d79eeaf3/users/mutate", async (c) => {
  let body: UserMutation
  try {
    body = await c.req.json()
  } catch {
    return c.json({ success: false, error: "Invalid JSON request body" }, 400)
  }

  if (
    !body.action ||
    !body.actor?.id ||
    !body.actor.password ||
    !body.user?.id ||
    !body.logical_role
  ) {
    return c.json({ success: false, error: "Incomplete user mutation" }, 400)
  }

  const db = database()
  const { data: actor, error: actorError } = await db
    .from("fins_users")
    .select("id, password, role, assigned_farm_ids")
    .eq("id", body.actor.id)
    .maybeSingle()

  const actorRole = logicalRole(actor)
  if (
    actorError ||
    !actor ||
    actor.password !== body.actor.password ||
    !actorRole ||
    !["admin", "validator"].includes(actorRole)
  ) {
    return c.json({ success: false, error: "Not authorized to manage users" }, 403)
  }

  const { data: existing, error: existingError } = await db
    .from("fins_users")
    .select("*")
    .eq("id", body.user.id)
    .maybeSingle()
  if (existingError) {
    return c.json({ success: false, error: existingError.message }, 500)
  }
  if (body.action === "update" && !existing) {
    return c.json({ success: false, error: "User not found" }, 404)
  }

  const target = body.action === "delete" ? existing : body.user
  const targetRole =
    body.action === "delete" ? logicalRole(existing) : body.logical_role
  const existingRole = logicalRole(existing)
  if (!target || !targetRole || targetRole === "admin") {
    return c.json(
      { success: false, error: "Admin accounts cannot be changed here" },
      403,
    )
  }
  if (existing && existingRole !== targetRole) {
    return c.json(
      { success: false, error: "User roles cannot be changed here" },
      403,
    )
  }

  if (actorRole === "admin") {
    if (body.action === "create" && targetRole !== "validator") {
      return c.json(
        { success: false, error: "Admins can create Validator accounts only" },
        403,
      )
    }
  } else {
    if (targetRole !== "encoder" || (existing && existingRole !== "encoder")) {
      return c.json(
        { success: false, error: "Validators can manage Encoder accounts only" },
        403,
      )
    }

    const assignedProvinces = provinceTokens(actor.assigned_farm_ids)
    const municipalityIds = [
      ...new Set([
        ...municipalityTokens(target.assigned_farm_ids),
        ...municipalityTokens(existing?.assigned_farm_ids),
      ]),
    ]
    const { data: municipalities, error: municipalityError } = await db
      .from("fins_municipalities")
      .select("id, province_id")
      .in("id", municipalityIds)

    if (
      municipalityError ||
      municipalityIds.length === 0 ||
      municipalities?.length !== municipalityIds.length ||
      municipalities.some(
        (municipality) =>
          !assignedProvinces.includes(municipality.province_id),
      )
    ) {
      return c.json(
        {
          success: false,
          error: "The Encoder must be within your assigned province",
        },
        403,
      )
    }
  }

  if (body.action === "delete") {
    const { error } = await db.from("fins_users").delete().eq("id", body.user.id)
    if (error) return c.json({ success: false, error: error.message }, 500)
  } else {
    const userToSave =
      body.action === "update" && existing
        ? {
            ...body.user,
            role: "user",
            password: body.user.password || existing.password,
            created_at: body.user.created_at || existing.created_at,
          }
        : { ...body.user, role: "user" }
    if (!userToSave.password) {
      return c.json(
        { success: false, error: "A password is required for new users" },
        400,
      )
    }
    const { error } = await db.from("fins_users").upsert(userToSave)
    if (error) return c.json({ success: false, error: error.message }, 500)
  }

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
  let body: { phone?: string; message?: string }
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
