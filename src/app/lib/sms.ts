import { projectId, publicAnonKey } from "../../../utils/supabase/info";

const EDGE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-d79eeaf3`;

const HEADERS = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
};

export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendOwnerConfirmationSMS(
  phone: string,
  otp: string,
  dataType: string,
  farmName: string
): Promise<boolean> {
  const message =
    `[FINS] ${dataType} data has been recorded for ${farmName} by LGU staff. ` +
    `Your confirmation code is: ${otp}. ` +
    `Share this code with the LGU staff to confirm the data is correct.`;

  try {
    const res = await fetch(`${EDGE_URL}/send-sms`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ phone, message }),
    });
    const data = await res.json();
    return data.success === true;
  } catch {
    return false;
  }
}
