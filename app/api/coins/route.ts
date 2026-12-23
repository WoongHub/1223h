import { NextResponse } from "next/server";
import { currentUserId } from "../auth/session";
import { getAccount } from "./store";

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return new Response(null, { status: 401 });
  return NextResponse.json(await getAccount(userId), { headers: { "Cache-Control": "private, no-store" } });
}
