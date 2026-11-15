import { projectId, publicAnonKey } from "../../../utils/supabase/info"

const EDGE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-d79eeaf3`

const HEADERS = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
}

export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

// Normalize Philippine mobile numbers to the E.164 format UniSMS accepts.
function normalizePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "")
  // +639XXXXXXXXX
  if (digits.startsWith("639") && digits.length === 12) {
    return `+${digits}`
  }
  // 9XXXXXXXXX
  if (digits.length === 10 && digits.startsWith("9")) {
    return `+63${digits}`
  }
  // 09XXXXXXXXX
  if (digits.length === 11 && digits.startsWith("09")) {
    return `+63${digits.slice(1)}`
  }
  return null
}

export interface SMSResult {
  success: boolean
  error?: string
  status?: "pending" | "retrying" | "sent"
  referenceId?: string
}

async function verifySMSBackend(): Promise<SMSResult> {
  try {
    const response = await fetch(`${EDGE_URL}/sms-health`, {
      headers: {
        Authorization: `Bearer ${publicAnonKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    })

    if (response.status === 404) {
      return {
        success: false,
        error:
          "The deployed Supabase Edge Function is outdated. Deploy the latest make-server-d79eeaf3 function before sending SMS.",
      }
    }

    const data = await response.json().catch(() => null)
    if (!response.ok) {
      return {
        success: false,
        error:
          data?.error ||
          `SMS backend health check failed (HTTP ${response.status}).`,
      }
    }
    if (data?.provider !== "UniSMS" || data?.version !== 6) {
      return {
        success: false,
        error:
          "The deployed SMS backend is not the current UniSMS version. Redeploy the Supabase Edge Function.",
      }
    }
    if (!data?.configured) {
      return {
        success: false,
        error:
          "UNISMS_SECRET_KEY is not available to the deployed Edge Function.",
      }
    }
    if (!data?.senderConfigured) {
      return {
        success: false,
        error:
          "UNISMS_SENDER_ID is not configured. Add the restricted/default Sender ID shown in your UniSMS dashboard.",
      }
    }

    return { success: true }
  } catch (e: any) {
    const error =
      e?.name === "TimeoutError"
        ? "The SMS backend health check timed out."
        : e?.message === "Failed to fetch"
          ? "The request was blocked before reaching Supabase. Allow the project Supabase domain under Figma Admin → Settings → AI → Internet access → Write, then retry."
          : e?.message || "Could not reach the SMS backend."
    return { success: false, error }
  }
}

export async function sendOwnerConfirmationSMS(
  phone: string,
  otp: string,
  dataType: string,
  farmName: string,
): Promise<SMSResult> {
  const normalizedPhone = normalizePhone(phone)
  if (!normalizedPhone) {
    return {
      success: false,
      error:
        "Invalid Philippine mobile number. Use 09XXXXXXXXX or +639XXXXXXXXX.",
    }
  }
  const message =
    `Your FINS OTP code is ${otp}. ` +
    `Use it to confirm the ${dataType} request for ${farmName}. ` +
    `Do not share this code with anyone except the authorized LGU staff handling this request. ` +
    `Expires in 10 minutes.`

  const backendStatus = await verifySMSBackend()
  if (!backendStatus.success) return backendStatus

  try {
    const res = await fetch(`${EDGE_URL}/send-sms`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ phone: normalizedPhone, message }),
      signal: AbortSignal.timeout(30_000),
    })

    let data: any = {}
    try {
      data = await res.json()
    } catch {
      // non-JSON response
    }

    if (data.success === true) {
      return {
        success: true,
        status: data.status,
        referenceId: data.referenceId,
      }
    }

    // Surface the actual reason for failure
    const reason =
      data.error ||
      (data.data && (data.data.message || JSON.stringify(data.data))) ||
      (res.ok ? "Unexpected response from SMS gateway" : `HTTP ${res.status}`)

    return { success: false, error: reason }
  } catch (e: any) {
    const error =
      e?.name === "TimeoutError"
        ? "The SMS gateway timed out. Please try again."
        : e?.message === "Failed to fetch"
          ? "The request was blocked before reaching Supabase. Allow the project Supabase domain under Figma Admin → Settings → AI → Internet access → Write, then retry."
          : e?.message || "Network error reaching SMS gateway"
    return { success: false, error }
  }
}
