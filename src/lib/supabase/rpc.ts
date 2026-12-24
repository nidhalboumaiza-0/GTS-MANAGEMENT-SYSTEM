import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Calls a Postgres RPC whose types are not yet regenerated in database.types.ts.
 * Strictly typed at call sites; avoids editing generated database.types.ts by hand.
 */
export async function callUntypedRpc<T>(
  supabase: SupabaseClient<Database>,
  fnName: string,
  args: Record<string, unknown>,
): Promise<{ data: T | null; error: { message: string } | null }> {
  const fn = supabase.rpc as unknown as (
    name: string,
    params: Record<string, unknown>,
  ) => Promise<{ data: T | null; error: { message: string } | null }>;
  return fn.call(supabase, fnName, args);
}
