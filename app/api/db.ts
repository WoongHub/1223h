// Supabase REST 호출. 서버에서만 쓴다. (Secret key가 브라우저로 나가면 안 된다)
const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
const secret = process.env.SUPABASE_SECRET_KEY?.trim();

/** 키가 없으면 false. 이때는 제보와 코인을 서버 메모리에 저장한다. */
export const hasDb = Boolean(url && secret);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: secret!, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function select<T>(table: string, params: Record<string, string>): Promise<T[]> {
  return request<T[]>(`${table}?${new URLSearchParams(params)}`);
}

export function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  return request<T>(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
}

export function updateExpiry(id: string, expiresAt: string) {
  return request<void>("reports?" + new URLSearchParams({id: "eq." + id}), {
    method: "PATCH", body: JSON.stringify({expires_at: expiresAt}),
  });
}

export function insertDebit(row: {id:string; user_id:string; place_id:string; status:string; amount:number}) {
  return request<void>("coin_entries", {method:"POST", body:JSON.stringify(row)});
}
