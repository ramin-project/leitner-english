import assert from "node:assert/strict";
import test from "node:test";
import { authParamsFromUrl, isAuthCallbackUrl } from "./auth-callback.ts";

test("reads a PKCE code from the app callback", () => {
  const url = "leitner-english://auth/callback?code=abc123";
  assert.equal(isAuthCallbackUrl(url), true);
  assert.equal(authParamsFromUrl(url).code, "abc123");
});

test("reads implicit tokens from the URL hash", () => {
  const url = "leitner-english://auth/callback#access_token=token&refresh_token=refresh&type=signup";
  const params = authParamsFromUrl(url);
  assert.equal(params.access_token, "token");
  assert.equal(params.refresh_token, "refresh");
  assert.equal(params.type, "signup");
});

test("reads an error when Supabase rejects the redirect", () => {
  const url = "leitner-english://auth/callback?error=access_denied&error_description=redirect+not+allowed";
  const params = authParamsFromUrl(url);
  assert.equal(params.error, "access_denied");
  assert.equal(params.error_description, "redirect not allowed");
});

test("ignores ordinary links", () => {
  assert.equal(isAuthCallbackUrl("https://example.com/article"), false);
  assert.equal(isAuthCallbackUrl(""), false);
});
