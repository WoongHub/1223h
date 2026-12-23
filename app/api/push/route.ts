import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "../auth/session";
import { removeDevice, saveDevice } from "./store";

// 브라우저 회사들의 알림 서버 주소만 받는다. 아무 주소나 받으면 우리 서버가 엉뚱한 곳에 요청하게 된다.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const isKey = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length >= 16 && value.length <= max && /^[\w-]+=*$/.test(value);

const sameOrigin = (req: NextRequest) =>
  req.headers.get("origin") === (process.env.KAKAO_ORIGIN || "http://localhost:3000") &&
  req.headers.get("content-type")?.split(";")[0] === "application/json";

/** 이 기기에서 알림 받기 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const userId = await currentUserId();
  if (!userId) return new Response(null, { status: 401 });
  const input = await req.json().catch(() => null);
  if (!isPushEndpoint(input?.endpoint) || !isKey(input.keys?.p256dh, 200) || !isKey(input.keys?.auth, 100))
    return new Response(null, { status: 400 });
  await saveDevice({ endpoint: input.endpoint, userId, p256dh: input.keys.p256dh, auth: input.keys.auth });
  return NextResponse.json({ ok: true });
}

/** 이 기기의 알림 끄기. 로그아웃한 뒤에도 부를 수 있어야 해서, 그 기기만 아는 endpoint 로 확인한다. */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (!isPushEndpoint(input?.endpoint)) return new Response(null, { status: 400 });
  await removeDevice(input.endpoint);
  return NextResponse.json({ ok: true });
}
