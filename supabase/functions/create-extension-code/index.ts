import { isAuthed, requireUser } from "../_shared/auth.ts";
import { codePepper, serviceClient } from "../_shared/admin.ts";
import { json, preflight } from "../_shared/http.ts";
import {
  CREATE_LIMIT,
  CREATE_WINDOW_MS,
  LINK_CODE_TTL_MS,
  generateLinkCode,
  hashLinkCode,
} from "../_shared/link-code.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const auth = await requireUser(req);
    if (!isAuthed(auth)) return auth;

    const admin = serviceClient();
    const pepper = codePepper();
    if (!pepper) return json({ error: "سرور برای ساخت کد آماده نیست." }, 500);

    const since = new Date(Date.now() - CREATE_WINDOW_MS).toISOString();
    const { count, error: countError } = await admin
      .from("extension_link_attempts")
      .select("id", { count: "exact", head: true })
      .eq("kind", "create")
      .eq("subject", auth.user.id)
      .gte("created_at", since);
    if (countError) return json({ error: countError.message }, 500);
    if ((count ?? 0) >= CREATE_LIMIT) {
      return json({ error: "ساخت کد زیاد تکرار شد. حدود یک ساعت بعد دوباره تلاش کنید." }, 429);
    }

    const now = new Date().toISOString();
    await admin.from("extension_link_codes").delete().lt("expires_at", now);
    await admin.from("extension_link_codes").delete().eq("user_id", auth.user.id);

    let inserted = false;
    let code = "";
    let expiresAt = "";
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      code = generateLinkCode();
      expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS).toISOString();
      const codeHash = await hashLinkCode(code, pepper);
      const { error } = await admin.from("extension_link_codes").insert({
        user_id: auth.user.id,
        code_hash: codeHash,
        expires_at: expiresAt,
      });
      if (!error) inserted = true;
      else if (!/duplicate|unique/i.test(error.message)) return json({ error: error.message }, 500);
    }
    if (!inserted) return json({ error: "ساخت کد ناموفق بود. دوباره تلاش کنید." }, 500);

    await admin.from("extension_link_attempts").insert({ subject: auth.user.id, kind: "create" });
    return json({ code, expiresAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return json({ error: message }, 500);
  }
});
