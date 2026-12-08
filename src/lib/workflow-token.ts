import { createHash, randomBytes } from "node:crypto";

export function workflowToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: workflowTokenHash(token)! };
}

export function workflowTokenHash(token: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
