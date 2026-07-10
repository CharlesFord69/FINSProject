import { publicAnonKey } from "../../../utils/supabase/info";

const BASE_URL = "https://lfqiitvkzcjdjzmsmamu.supabase.co/functions/v1/make-server-d79eeaf3";

const HEADERS = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
};

const DATA_KEYS = [
  "aqua_cages",
  "aqua_water_quality",
  "aqua_fish_health",
  "aqua_feeding",
  "aqua_production",
  "aqua_alerts",
  "aqua_provinces",
  "aqua_municipalities",
  "aqua_farms",
  "aqua_fish_species",
  "aqua_users",
  "aqua_restock_history",
  "aqua_harvest_history",
];

export async function cloudSet(key: string, value: unknown): Promise<void> {
  await fetch(`${BASE_URL}/kv/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ value }),
  });
}

export async function initFromCloud(): Promise<void> {
  const res = await fetch(`${BASE_URL}/kv-bulk-get`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ keys: DATA_KEYS }),
  });

  if (!res.ok) return;

  const data: Record<string, unknown> = await res.json();

  for (const [key, value] of Object.entries(data)) {
    if (value !== null && value !== undefined) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // ignore quota errors
      }
    }
  }
}
