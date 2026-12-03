import { DecodedMedication, TimeAnchor } from "@/types/sehat";
import { TIME_ANCHOR_META, formatMealRelation } from "@/lib/exports";

export const DEFAULT_SLOT_TIMES: Record<TimeAnchor, string> = {
  fajr_breakfast: "07:30",
  zuhr_lunch: "13:30",
  maghrib_dinner: "19:30",
  isha_bedtime: "22:30",
};

export function formatTime24To12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch (err) {
    console.warn("Service worker registration failed:", err);
    return null;
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function ensureNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) return "denied";
  await registerServiceWorker();
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return await Notification.requestPermission();
}

export function buildDoseNotificationPayload(
  anchor: TimeAnchor,
  slotMeds: DecodedMedication[],
  time24: string
): { title: string; body: string } {
  const meta = TIME_ANCHOR_META[anchor];
  const displayTime = formatTime24To12(time24);
  const title = `${meta.urduLabel} (${displayTime})`;

  const lines = slotMeds.map((med) => {
    const meal = formatMealRelation(med.mealRelation);
    return `${med.brandName} ${med.strength} — ${med.dosageText} (${meal.en} / ${meal.ur})`;
  });

  return {
    title,
    body: lines.join("\n"),
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getOrCreatePushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return null;
  }
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) return null;

  try {
    const reg = (await navigator.serviceWorker.getRegistration("/")) || (await registerServiceWorker());
    if (!reg) return null;
    await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing) return existing;

    return await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  } catch (err) {
    console.warn("Web Push subscription unavailable:", err);
    return null;
  }
}

export async function syncPushSubscriptionToServer(params: {
  enabled: boolean;
  slotTimes: Record<TimeAnchor, string>;
  meds: DecodedMedication[];
}): Promise<boolean> {
  try {
    if (!params.enabled) {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
      }
      return true;
    }

    const subscription = await getOrCreatePushSubscription();
    if (!subscription) return false;

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        slotTimes: params.slotTimes,
        meds: params.meds,
        tzOffsetMinutes: new Date().getTimezoneOffset(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendWebPushTest(params: {
  title: string;
  body: string;
  tag: string;
}): Promise<boolean> {
  try {
    const subscription = await getOrCreatePushSubscription();
    if (!subscription) return false;
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        ...params,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function showDoseNotification(params: {
  title: string;
  body: string;
  tag: string;
}): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[] } = {
    body: params.body,
    icon: "/brand/app-icon-512.png",
    badge: "/brand/app-icon-512.png",
    tag: params.tag,
    requireInteraction: false,
    vibrate: [150, 80, 150],
    data: { url: "/" },
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration("/")) ||
        (await registerServiceWorker());
      if (reg) {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch (err) {
    console.warn("ServiceWorker showNotification failed, trying fallback:", err);
  }

  try {
    new Notification(params.title, options);
    return true;
  } catch {
    return false;
  }
}
