import { createClient } from "npm:@supabase/supabase-js@2";
import { clientIp, codePepper, serviceClient } from "../_shared/admin.ts";
import { json, preflight } from "../_shared/http.ts";
import { REDEEM_LIMIT, REDEEM_WINDOW_MS, hashLinkCode, normalizeLinkCode, sha256Hex } from "../_shared/link-code.ts";

const INVALID = "کد نامعتبر یا منقضی است. از اپ گوشی یک کد تازه بگیرید.";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const admin = serviceClient();
    const pepper = codePepper();
    if (!pepper) return json({ error: "سرور برای اتصال افزونه آماده نیست." }, 500);

    const ipHash = (await sha256Hex(clientIp(req))).slice(0, 64);
    const since = new Date(Date.now() - REDEEM_WINDOW_MS).toISOString();
    const { count, error: countError } = await admin
      .from("extension_link_attempts")
      .select("id", { count: "exact", head: true })
      .eq("kind", "redeem_fail")
      .eq("subject", ipHash)
      .gte("created_at", since);
    if (countError) return json({ error: countError.message }, 500);
    if ((count ?? 0) >= REDEEM_LIMIT) {
      return json({ error: "تلاش زیاد بود. چند دقیقه صبر کنید و از اپ کد تازه بگیرید." }, 429);
    }

    const body = await req.json().catch(() => null);
    const code = normalizeLinkCode(typeof body?.code === "string" ? body.code : "");
    if (!code) {
      await recordFailure(admin, ipHash);
      return json({ error: INVALID }, 400);
    }

    const codeHash = await hashLinkCode(code, pepper);
    const now = new Date().toISOString();
    const { data: consumed, error: consumeError } = await admin
      .from("extension_link_codes")
      .delete()
      .eq("code_hash", codeHash)
      .gt("expires_at", now)
      .select("user_id, expires_at");
    if (consumeError) return json({ error: consumeError.message }, 500);
    const consumedRow = consumed?.[0] as { user_id?: string; expires_at?: string } | undefined;
    const userId = consumedRow?.user_id;
    if (!userId) {
      await recordFailure(admin, ipHash);
      await admin.from("extension_link_codes").delete().lt("expires_at", now);
      return json({ error: INVALID }, 400);
    }

    let session: Awaited<ReturnType<typeof mintSession>>;
    try {
      session = await mintSession(userId);
    } catch (mintError) {
      if (consumedRow.expires_at && new Date(consumedRow.expires_at).getTime() > Date.now()) {
        await admin.from("extension_link_codes").insert({
          user_id: userId,
          code_hash: codeHash,
          expires_at: consumedRow.expires_at,
        });
      }
      const message = mintError instanceof Error ? mintError.message : "نشست افزونه ساخته نشد.";
      return json({ error: message }, 500);
    }
    await admin.from("extension_link_attempts").delete().lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    return json({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      email: session.user.email ?? "",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return json({ error: message }, 500);
  }
});

async function recordFailure(admin: ReturnType<typeof serviceClient>, ipHash: string): Promise<void> {
  await admin.from("extension_link_attempts").insert({ subject: ipHash, kind: "redeem_fail" });
}

async function mintSession(userId: string): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  user: { email?: string };
}> {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) throw new Error("Supabase environment is not configured.");

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId);
  const email = userData.user?.email;
  if (userError || !email) throw new Error("این حساب ایمیل ندارد و افزونه نمی‌تواند وصل شود.");

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  const verificationType = link.data?.properties?.verification_type;
  if (link.error || !tokenHash) throw new Error(link.error?.message || "ساخت نشست ناموفق بود.");

  const otpType = verificationType === "signup" || verificationType === "invite" || verificationType === "recovery" || verificationType === "email"
    ? verificationType
    : "magiclink";
  const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const verified = await anon.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
  const session = verified.data.session;
  if (verified.error || !session?.access_token || !session.refresh_token) {
    throw new Error(verified.error?.message || "نشست افزونه ساخته نشد.");
  }
  return session;
}
