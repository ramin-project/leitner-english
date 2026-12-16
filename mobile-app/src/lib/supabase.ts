import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const DEFAULT_URL = "https://atqkftzetzekhvmneybg.supabase.co";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0cWtmdHpldHpla2h2bW5leWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDMzOTAsImV4cCI6MjExMjY3OTM5MH0.kMFYa5ZW9cxbaCEP8skgTIq4NCeskH4D8JP_4O--drw";

export const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL).replace(/\/$/, "");
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;
export const isSupabaseConfigured = supabaseUrl.startsWith("https://") && supabaseAnonKey.length > 20;

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : "https://placeholder.supabase.co",
  isSupabaseConfigured ? supabaseAnonKey : "public-anon-key-placeholder",
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  },
);
