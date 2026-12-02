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
