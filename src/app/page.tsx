import { createClient } from "@/lib/supabase/server";

async function checkSupabaseConnection() {
  const supabase = await createClient();
  const { error: claimsError } = await supabase.auth.getClaims();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let healthOk = false;

  if (url && key) {
    try {
      const response = await fetch(`${url}/auth/v1/health`, {
        headers: { apikey: key },
        cache: "no-store",
      });
      healthOk = response.ok;
    } catch {
      healthOk = false;
    }
  }

  return {
    claimsOk: !claimsError,
    healthOk,
  };
}

export default async function Home() {
  const status = await checkSupabaseConnection();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-foreground">
      <h1 className="text-2xl font-semibold">GTS Management</h1>
      <p className="text-sm text-muted-foreground">
        Module 0 setup verification
      </p>
      <ul className="space-y-1 text-sm">
        <li>
          Server client claims check: {status.claimsOk ? "OK" : "Error"}
        </li>
        <li>
          Development Supabase health check: {status.healthOk ? "OK" : "Error"}
        </li>
      </ul>
    </main>
  );
}
