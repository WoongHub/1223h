// Supabase REST 호출. 서버에서만 쓴다. (Secret key가 브라우저로 나가면 안 된다)
const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
const secret = process.env.SUPABASE_SECRET_KEY?.trim();

/** 키가 없으면 false. 이때는 제보와 코인을 서버 메모리에 저장한다. */
export const hasDb = Boolean(url && secret);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: secret!, Authorization: `Bearer ${secret}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  const body = await response.text();
  return (body ? JSON.parse(body) : undefined) as T;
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

/** 추가하거나, conflict 열이 같은 줄이 이미 있으면 덮어쓴다. */
export function upsert(table: string, conflict: string, row: Record<string, unknown>) {
  return request<void>(`${table}?${new URLSearchParams({ on_conflict: conflict })}`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
}

/** 조건에 맞는 줄을 지운다. 조건 없이 부르면 전부 지워지므로 막는다. */
export function remove(table: string, params: Record<string, string>) {
  if (Object.keys(params).length === 0) throw new Error("삭제 조건이 필요함");
  return request<void>(`${table}?${new URLSearchParams(params)}`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal" },
  });
}

export function insertDebit(row: {id:string; user_id:string; place_id:string; status:string; amount:number}) {
  return request<void>("coin_entries", {method:"POST", body:JSON.stringify(row)});
}
