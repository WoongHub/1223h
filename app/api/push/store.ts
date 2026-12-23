import { hasDb, remove, select, upsert } from "../db";

export type Device = { endpoint: string; userId: string; p256dh: string; auth: string };
type DeviceRow = { endpoint: string; user_id: string; p256dh: string; auth: string };

// Supabase 키가 없을 때만 쓰는 메모리 저장. 서버를 끄면 사라진다.
const shared = globalThis as typeof globalThis & {
  pushMemory?: { watches: Map<string, Set<string>>; devices: Map<string, Device> };
};
const memory = (shared.pushMemory ??= { watches: new Map(), devices: new Map() });

export async function setWatch(userId: string, placeId: string, enabled: boolean): Promise<void> {
  if (hasDb) {
    if (enabled) await upsert("watches", "user_id,place_id", { user_id: userId, place_id: placeId });
    else await remove("watches", { user_id: `eq.${userId}`, place_id: `eq.${placeId}` });
    return;
  }
  const places = memory.watches.get(userId) ?? new Set<string>();
  if (enabled) places.add(placeId);
  else places.delete(placeId);
  memory.watches.set(userId, places);
}

/** 내가 헛걸음 방지를 켠 장소들 */
export async function listWatches(userId: string): Promise<string[]> {
  if (!hasDb) return [...(memory.watches.get(userId) ?? [])];
  const rows = await select<{ place_id: string }>("watches", { select: "place_id", user_id: `eq.${userId}` });
  return rows.map((row) => row.place_id);
}

export async function saveDevice({ endpoint, userId, p256dh, auth }: Device): Promise<void> {
  if (hasDb) await upsert("push_devices", "endpoint", { endpoint, user_id: userId, p256dh, auth });
  else memory.devices.set(endpoint, { endpoint, userId, p256dh, auth });
}

export async function removeDevice(endpoint: string): Promise<void> {
  if (hasDb) await remove("push_devices", { endpoint: `eq.${endpoint}` });
  else memory.devices.delete(endpoint);
}

/** 이 장소의 알림을 켰거나 상황을 요청한(requesters) 사람들의 기기. 제보한 본인은 뺀다. */
export async function listDevicesFor(placeId: string, exceptUserId?: string, requesters: string[] = []): Promise<Device[]> {
  if (!hasDb) {
    return [...memory.devices.values()].filter(
      (device) => device.userId !== exceptUserId && (memory.watches.get(device.userId)?.has(placeId) || requesters.includes(device.userId)),
    );
  }
  const watchers = await select<{ user_id: string }>("watches", { select: "user_id", place_id: `eq.${placeId}` });
  const userIds = [...new Set([...watchers.map((row) => row.user_id), ...requesters])].filter((id) => id !== exceptUserId);
  if (userIds.length === 0) return [];
  const rows = await select<DeviceRow>("push_devices", {
    select: "endpoint,user_id,p256dh,auth",
    user_id: `in.(${userIds.join(",")})`,
  });
  return rows.map((row) => ({ endpoint: row.endpoint, userId: row.user_id, p256dh: row.p256dh, auth: row.auth }));
}
