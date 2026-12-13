import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
import { json } from "./http.ts";

export interface Authed {
  supabase: SupabaseClient;
  user: User;
  token: string;
}

export async function requireUser(req: Request): Promise<Authed | Response> {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return json({ error: "Missing Authorization bearer token." }, 401);
  const token = header.slice("Bearer ".length).trim();
  if (!token) return json({ error: "Missing Authorization bearer token." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) return json({ error: "Supabase environment is not configured." }, 500);

  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return json({ error: "Invalid or expired session." }, 401);
  return { supabase, user: data.user, token };
}

export function isAuthed(value: Authed | Response): value is Authed {
  return !(value instanceof Response);
}
