import { getPlace } from "@/lib/places";
import type { Place } from "@/lib/types";
import { remove, select, upsert } from "../db";

export type Favorite = { placeId: string; place: Place | null };

export async function setFavorite(userId: string, place: Place, enabled: boolean): Promise<void> {
  if (enabled) {
    await upsert("favorites", "user_id,place_id", {
      user_id: userId, place_id: place.id, place: getPlace(place.id) ? null : place,
    });
  } else await remove("favorites", { user_id: `eq.${userId}`, place_id: `eq.${place.id}` });
}

/** 내 즐겨찾기. place 는 우리 목록에 없는 카카오 장소일 때만 있다. */
export async function listFavorites(userId: string): Promise<Favorite[]> {
  const rows = await select<{ place_id: string; place: Place | null }>("favorites", {
    select: "place_id,place", user_id: `eq.${userId}`,
  });
  return rows.map((row) => ({ placeId: row.place_id, place: row.place }));
}
