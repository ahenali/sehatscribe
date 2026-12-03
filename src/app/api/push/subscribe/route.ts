import { NextRequest, NextResponse } from "next/server";
import type { PushSubscription } from "web-push";
import { deletePushRecord, savePushRecord, subscriptionId } from "@/lib/push-store";
import { DecodedMedication, TimeAnchor } from "@/types/sehat";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const subscription = body.subscription as PushSubscription | undefined;
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
    }

    const slotTimes = (body.slotTimes || {}) as Record<TimeAnchor, string>;
    const rawMeds = Array.isArray(body.meds) ? body.meds : [];
    const meds = rawMeds
      .filter((m: unknown): m is DecodedMedication => Boolean(m && typeof m === "object"))
      .slice(0, 40)
      .map((m: DecodedMedication) => ({
        brandName: String(m.brandName || ""),
        strength: String(m.strength || ""),
        dosageText: String(m.dosageText || "1 tablet"),
        mealRelation: m.mealRelation || "after_meal",
        slots: Array.isArray(m.slots) ? m.slots : [],
      }));

    const tzOffsetMinutes =
      typeof body.tzOffsetMinutes === "number" ? body.tzOffsetMinutes : -300; // default PKT UTC+5

    const id = subscriptionId(subscription.endpoint);
    await savePushRecord({
      id,
      subscription,
      slotTimes,
      meds,
      tzOffsetMinutes,
      notifiedKeys: {},
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    console.error("Push subscribe error:", error);
    return NextResponse.json({ error: "Failed to save subscription." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const endpoint = String(body.endpoint || "");
    if (endpoint) {
      await deletePushRecord(subscriptionId(endpoint));
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
