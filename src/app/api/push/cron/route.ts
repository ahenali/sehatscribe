import { NextRequest, NextResponse } from "next/server";
import {
  deletePushRecord,
  getAllPushRecords,
  savePushRecord,
} from "@/lib/push-store";
import { getWebPushClient } from "@/lib/webpush";
import { DEFAULT_SLOT_TIMES, buildDoseNotificationPayload } from "@/lib/notifications";
import { DecodedMedication, TimeAnchor } from "@/types/sehat";

export const maxDuration = 30;

const ANCHORS: TimeAnchor[] = [
  "fajr_breakfast",
  "zuhr_lunch",
  "maghrib_dinner",
  "isha_bedtime",
];

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const wp = getWebPushClient();
  if (!wp) {
    return NextResponse.json({ ok: false, reason: "VAPID keys missing" });
  }

  const records = await getAllPushRecords();
  const utcNow = new Date();
  let sent = 0;

  for (const rec of records) {
    // Convert UTC to user's local time using getTimezoneOffset() (UTC - local in minutes)
    const localMs = utcNow.getTime() - rec.tzOffsetMinutes * 60_000;
    const local = new Date(localMs);
    const todayStr = `${local.getUTCFullYear()}-${String(
      local.getUTCMonth() + 1
    ).padStart(2, "0")}-${String(local.getUTCDate()).padStart(2, "0")}`;
    const nowMinutes = local.getUTCHours() * 60 + local.getUTCMinutes();

    let updated = false;
    for (const anchor of ANCHORS) {
      const key = `${todayStr}-${anchor}`;
      if (rec.notifiedKeys[key]) continue;

      const timeStr = rec.slotTimes?.[anchor] || DEFAULT_SLOT_TIMES[anchor];
      const [hh, mm] = timeStr.split(":").map(Number);
      if (Number.isNaN(hh) || Number.isNaN(mm)) continue;

      const targetMinutes = hh * 60 + mm;
      if (nowMinutes < targetMinutes || nowMinutes > targetMinutes + 20) continue;

      const slotMeds = rec.meds.filter((m) =>
        m.slots.includes(anchor)
      ) as DecodedMedication[];
      if (slotMeds.length === 0) continue;

      const payload = buildDoseNotificationPayload(anchor, slotMeds, timeStr);
      try {
        await wp.sendNotification(
          rec.subscription,
          JSON.stringify({
            ...payload,
            tag: key,
            url: "/",
          })
        );
        rec.notifiedKeys[key] = true;
        updated = true;
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await deletePushRecord(rec.id);
          updated = false;
          break;
        }
      }
    }

    if (updated) {
      await savePushRecord(rec);
    }
  }

  return NextResponse.json({ ok: true, checked: records.length, sent });
}
