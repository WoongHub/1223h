import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { key, lifetime, seal, sessionName } from "../../session";

const defaultOrigin = process.env.VERCEL_ENV === "production"
  ? "https://1223h.vercel.app"
  : "http://localhost:3000";
const origin = new URL(process.env.KAKAO_ORIGIN || defaultOrigin).origin;
const redirect_uri = origin + "/api/auth/kakao/callback";
const client_id = process.env.KAKAO_REST_API_KEY;
const client_secret = process.env.KAKAO_CLIENT_SECRET;
const options = {httpOnly:true, sameSite:"lax" as const, secure:origin.startsWith("https:"), path:"/"};
const stateCookie = "campus_oauth_state";

function redirect(path: string) {
  const response = NextResponse.redirect(new URL(path, origin), 303);
  response.headers.set("Cache-Control","no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  response.cookies.set(stateCookie, "", {...options, maxAge:0});
  return response;
}

export async function GET(req: NextRequest, ctx: RouteContext<"/api/auth/kakao/[action]">) {
  const {action} = await ctx.params;
  if (action !== "start" && action !== "callback") return new Response(null,{status:404});
  if (!client_id || key.length !== 32) return redirect("/login?error=setup");
  if (action === "start") {
    const state = randomBytes(32).toString("hex");
    const params = new URLSearchParams({client_id, redirect_uri, state, response_type:"code"});
    const response = redirect("https://kauth.kakao.com/oauth/authorize?" + params);
    response.cookies.set(stateCookie, state, {...options, maxAge:600});
    return response;
  }

  const query = req.nextUrl.searchParams;
  const state = req.cookies.get(stateCookie)?.value;
  if (!state || query.get("state") !== state) return redirect("/login?error=failed");
  if (query.get("error") === "access_denied") return redirect("/login?error=cancelled");
  const code = query.get("code");
  if (!code) return redirect("/login?error=failed");

  try {
    const body = new URLSearchParams({grant_type:"authorization_code", client_id, redirect_uri, code});
    if (client_secret) body.set("client_secret", client_secret);
    const token = await fetch("https://kauth.kakao.com/oauth/token", {
      method:"POST", body, cache:"no-store", signal:AbortSignal.timeout(8000),
    });
    if (!token.ok) return redirect("/login?error=failed");
    const {access_token} = await token.json();
    if (!access_token) return redirect("/login?error=failed");
    const profile = await fetch("https://kapi.kakao.com/v2/user/me", {
      headers:{Authorization:"Bearer " + access_token}, cache:"no-store", signal:AbortSignal.timeout(8000),
    });
    if (!profile.ok) return redirect("/login?error=failed");
    const user = await profile.json();
    if (!user.id) return redirect("/login?error=failed");
    const response = redirect("/");
    response.cookies.set(sessionName, seal(String(user.id)), {...options, maxAge:lifetime});
    return response;
  } catch {
    return redirect("/login?error=failed");
  }
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/auth/kakao/[action]">) {
  if ((await ctx.params).action !== "logout" || req.headers.get("origin") !== origin)
    return new Response(null,{status:403});
  const response = redirect("/");
  response.cookies.set(sessionName, "", {...options, maxAge:0});
  return response;
}
