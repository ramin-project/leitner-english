// Public Supabase values for this project. The anon key is meant to ship in clients.
// scripts/build.mjs replaces the __LEITNER_* identifiers. SUPABASE_URL and
// SUPABASE_ANON_KEY env vars override these defaults at build time.
declare const __LEITNER_SUPABASE_URL__: string;
declare const __LEITNER_SUPABASE_ANON_KEY__: string;

const DEFAULT_URL = "https://atqkftzetzekhvmneybg.supabase.co";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0cWtmdHpldHpla2h2bW5leWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDMzOTAsImV4cCI6MjExMjY3OTM5MH0.kMFYa5ZW9cxbaCEP8skgTIq4NCeskH4D8JP_4O--drw";

export const SUPABASE_URL = __LEITNER_SUPABASE_URL__ || DEFAULT_URL;
export const SUPABASE_ANON_KEY = __LEITNER_SUPABASE_ANON_KEY__ || DEFAULT_ANON_KEY;
