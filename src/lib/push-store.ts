import type { PushSubscription } from "web-push";
import { DecodedMedication, TimeAnchor } from "@/types/sehat";

export interface StoredPushRecord {
  id: string;
  subscription: PushSubscription;
  slotTimes: Record<TimeAnchor, string>;
  meds: Pick<DecodedMedication, "brandName" | "strength" | "dosageText" | "mealRelation" | "slots">[];
  tzOffsetMinutes: number;
  notifiedKeys: Record<string, boolean>;
  updatedAt: string;
}

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL?.trim() || process.env.KV_REST_API_URL?.trim();
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || process.env.KV_REST_API_TOKEN?.trim();

const STORE_KEY = "sehatscribe:push_records:v1";

// Warm in-memory fallback when Upstash/KV is not configured
const memoryRecords = new Map<string, StoredPushRecord>();

export function subscriptionId(endpoint: string): string {
  let hash = 0;
  for (let i = 0; i < endpoint.length; i++) {
    hash = (hash * 31 + endpoint.charCodeAt(i)) | 0;
  }
  return `sub-${Math.abs(hash)}`;
}

async function redisFetch(path: string, body?: unknown) {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  const res = await fetch(`${REDIS_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) return null;
  return res.json();
}

export async function getAllPushRecords(): Promise<StoredPushRecord[]> {
  if (REDIS_URL && REDIS_TOKEN) {
    try {
      const data = await redisFetch(`/hgetall/${encodeURIComponent(STORE_KEY)}`);
      if (Array.isArray(data?.result)) {
        const records: StoredPushRecord[] = [];
        for (let i = 1; i < data.result.length; i += 2) {
          try {
            records.push(JSON.parse(data.result[i]));
          } catch {
            // skip invalid
          }
        }
        return records;
      }
    } catch (e) {
      console.warn("Redis read failed, using memory store:", e);
    }
  }
  return Array.from(memoryRecords.values());
}

export async function savePushRecord(record: StoredPushRecord): Promise<void> {
  memoryRecords.set(record.id, record);
  if (REDIS_URL && REDIS_TOKEN) {
    try {
      await redisFetch("", ["HSET", STORE_KEY, record.id, JSON.stringify(record)]);
    } catch (e) {
      console.warn("Redis save failed:", e);
    }
  }
}

export async function deletePushRecord(id: string): Promise<void> {
  memoryRecords.delete(id);
  if (REDIS_URL && REDIS_TOKEN) {
    try {
      await redisFetch("", ["HDEL", STORE_KEY, id]);
    } catch (e) {
      console.warn("Redis delete failed:", e);
    }
  }
}
