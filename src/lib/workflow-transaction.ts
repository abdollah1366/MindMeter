import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// Prisma's SQLite engine can block an open interactive transaction when another
// interactive transaction starts on the same client. Keep these writes queued locally.
let pending: Promise<unknown> = Promise.resolve();

export function workflowTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const operation = pending.then(() => db.$transaction(work, { timeout: 15_000 }));
  pending = operation.catch(() => undefined);
  return operation;
}
