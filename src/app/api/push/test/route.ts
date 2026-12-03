import { NextRequest, NextResponse } from "next/server";
import type { PushSubscription } from "web-push";
import { getWebPushClient } from "@/lib/webpush";

export async function POST(req: NextRequest) {
  try {
    const wp = getWebPushClient();
    if (!wp) {
      return NextResponse.json(
        { error: "VAPID keys are not configured on the server." },
        { status: 501 }
      );
    }

    const body = await req.json();
    const subscription = body.subscription as PushSubscription | undefined;
    if (!subscription?.endpoint) {
      return NextResponse.json({ error: "Missing push subscription." }, { status: 400 });
    }

    const payload = JSON.stringify({
      title: String(body.title || "SehatScribe Dose Reminder"),
      body: String(body.body || "Time to take your scheduled medicine."),
      tag: String(body.tag || `sehatscribe-test-${Date.now()}`),
      url: "/",
    });

    await wp.sendNotification(subscription, payload);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Push test error:", error);
    return NextResponse.json(
      { error: "Failed to send Web Push notification." },
      { status: 502 }
    );
  }
}
