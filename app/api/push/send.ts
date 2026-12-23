import { sendNotification, WebPushError } from "web-push";
import { getPlace } from "@/lib/places";
import type { Place } from "@/lib/types";
import { listDevicesFor, removeDevice } from "./store";

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
const HALF_HOUR = 30 * 60;

/** 이 장소의 헛걸음 방지를 켠 사람들과 상황을 요청한 사람들(requesters)의 폰으로 알림을 보낸다. 실패해도 제보에는 영향을 주지 않는다. */
export async function notifyWatchers(place: Place, text: string, reporterId?: string, requesters: string[] = []): Promise<void> {
  if (!publicKey || !privateKey) return;
  try {
    const devices = await listDevicesFor(place.id, reporterId, requesters);
    const payload = JSON.stringify({
      title: place.name,
      body: text,
      tag: place.id,
      url: getPlace(place.id) ? `/place/${place.id}` : "/",
    });
    await Promise.all(
      devices.map(async ({ endpoint, p256dh, auth }) => {
        try {
          await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
            TTL: HALF_HOUR,
            urgency: "high",
            timeout: 8000,
            vapidDetails: { subject: "https://1223h.vercel.app", publicKey, privateKey },
          });
        } catch (error) {
          const status = error instanceof WebPushError ? error.statusCode : 0;
          // 알림을 끄거나 브라우저를 지운 기기
          if (status === 404 || status === 410) await removeDevice(endpoint);
          else console.error("알림 전송 실패", status || error);
        }
      }),
    );
  } catch (error) {
    console.error("알림 준비 실패", error);
  }
}
