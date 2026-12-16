import * as Linking from "expo-linking";
import { authParamsFromUrl, isAuthCallbackUrl } from "../../../shared/src/auth-callback";
import { supabase } from "./supabase";

export function authRedirectUrl(): string {
  return Linking.createURL("auth/callback");
}

export async function completeAuthFromUrl(url: string): Promise<string | null> {
  if (!isAuthCallbackUrl(url)) return null;
  const params = authParamsFromUrl(url);
  const description = params.error_description || params.error;
  if (description && !params.code && !params.access_token) return description;
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    return error ? error.message : null;
  }
  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    return error ? error.message : null;
  }
  return description ?? null;
}
