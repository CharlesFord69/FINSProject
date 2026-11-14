import { projectId, publicAnonKey } from "../../../utils/supabase/info"

const EDGE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-d79eeaf3`

const HEADERS = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
  apikey: publicAnonKey,
}

export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

// Normalize a Philippine mobile number to the format Semaphore accepts: 09XXXXXXXXX
function normalizePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "")
  // +639XXXXXXXXX → 09XXXXXXXXX
  if (digits.startsWith("639") && digits.length === 12) {
    return "0" + digits.slice(2)
  }
  // 9XXXXXXXXX (10 digits) → 09XXXXXXXXX
  if (digits.length === 10 && digits.startsWith("9")) {
    return "0" + digits
  }
  // Already 09XXXXXXXXX
  if (digits.length === 11 && digits.startsWith("09")) {
    return digits
  }
  return null
}

export interface SMSResult {
  success: boolean
  error?: string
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
    `[FINS] ${dataType} data has been recorded for ${farmName} by LGU staff. ` +
    `Your confirmation code is: ${otp}. ` +
    `Share this code with the LGU staff to confirm the data is correct.`

  try {
    const res = await fetch(`${EDGE_URL}/send-sms`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ phone: normalizedPhone, message }),
      signal: AbortSignal.timeout(20_000),
    })

    let data: any = {}
    try {
      data = await res.json()
    } catch {
      // non-JSON response
    }

    if (data.success === true) {
      return { success: true }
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
        : e?.message || "Network error reaching SMS gateway"
    return { success: false, error }
  }
}
