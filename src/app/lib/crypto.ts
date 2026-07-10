async function sha256(message: string): Promise<string> {
  const buffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomUUID().replace(/-/g, "");
  const hash = await sha256(`${salt}:${password}`);
  return `sha256:${salt}:${hash}`;
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  if (!stored.startsWith("sha256:")) {
    // Legacy plain-text fallback during transition
    return password === stored;
  }
  const parts = stored.split(":");
  const salt = parts[1];
  const hash = parts[2];
  const candidate = await sha256(`${salt}:${password}`);
  return candidate === hash;
}

export function isHashed(password: string): boolean {
  return password.startsWith("sha256:");
}
