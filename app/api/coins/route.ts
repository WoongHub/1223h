import { NextResponse } from "next/server";
import { currentUserId } from "../auth/session";
import { hasDb } from "../db";
import { settleInMemory } from "../requests/store";
import { getAccount } from "./store";

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return new Response(null, { status: 401 });
  if (!hasDb) settleInMemory();
  return NextResponse.json(await getAccount(userId), { headers: { "Cache-Control": "private, no-store" } });
}
