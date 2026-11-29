import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Default persistence keeps the access and refresh tokens in localStorage.
// The HttpOnly cookie is only a mirror. Script on the page can still read this copy.
export const supabase = createClient(supabaseUrl, supabaseAnonKey);
