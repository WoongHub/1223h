const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

/** 화면에 그대로 보여줘도 되는 이유 */
export class PushProblem extends Error {}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function applicationServerKey(): Uint8Array<ArrayBuffer> {
  const text = atob(KEY!.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

async function call(method: "POST" | "DELETE", body: unknown) {
  const response = await fetch("/api/push", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new PushProblem("알림 설정 실패");
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** 이 기기에서 알림을 받고 있는지 */
export async function isPushOn(): Promise<boolean> {
  return KEY !== undefined && supported() && Notification.permission === "granted" && (await currentSubscription()) !== null;
}

/** 이 기기에서 알림을 켠다. 버튼을 누른 직후에 불러야 권한을 물을 수 있다. 못 켜면 이유를 담은 오류를 던진다. */
export async function enablePush(): Promise<void> {
  if (!KEY) throw new PushProblem("알림 키가 설정되지 않아 사이트를 열어 둘 때만 알려드려요.");
  if (!supported()) {
    throw new PushProblem(
      /iPhone|iPad/.test(navigator.userAgent)
        ? "아이폰은 사파리의 공유 버튼에서 ‘홈 화면에 추가’한 뒤, 그 아이콘으로 열면 알림을 받을 수 있어요."
        : "이 브라우저에서는 알림을 받을 수 없어요. 크롬으로 열어 주세요.",
    );
  }
  if ((await Notification.requestPermission()) !== "granted") {
    throw new PushProblem("알림이 차단돼 있어요. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요.");
  }
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: applicationServerKey() };
  const subscription = await registration.pushManager.subscribe(options).catch(async () => {
    // 예전 키로 만든 구독이 남아 있으면 지우고 다시 만든다.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    return registration.pushManager.subscribe(options);
  });
  await call("POST", subscription.toJSON());
}

/** 로그인한 사람에 맞춰 이 기기의 등록을 맞춘다. 로그아웃했으면 알림을 끊는다. */
export async function syncPush(member: boolean): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  if (member) {
    await call("POST", subscription.toJSON());
  } else {
    await call("DELETE", { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
}
