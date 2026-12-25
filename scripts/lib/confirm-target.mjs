import readline from "node:readline/promises";

/**
 * Extracts the host part of a Supabase URL for clear display before writing.
 * @param {string} rawUrl
 * @returns {string}
 */
export function formatSupabaseHost(rawUrl) {
  try {
    return new URL(rawUrl).host;
  } catch {
    return rawUrl;
  }
}

/**
 * Prints the target Supabase host and asks for interactive confirmation before writing.
 * Pass --yes on the CLI to skip the prompt (e.g. non-interactive scripted runs).
 * @param {{ url: string; actionLabel: string; argv: string[] }} params
 * @returns {Promise<boolean>}
 */
export async function confirmTargetSupabase(params) {
  const host = formatSupabaseHost(params.url);
  console.log(`Target Supabase host: ${host}`);
  console.log(`Action: ${params.actionLabel}`);

  if (params.argv.includes("--yes")) {
    return true;
  }

  if (!process.stdin.isTTY) {
    console.error("Aborted: non-interactive stdin. Re-run with --yes to confirm the target host.");
    return false;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`Continue writing to ${host}? (y/N): `);
    return answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes";
  } finally {
    rl.close();
  }
}
