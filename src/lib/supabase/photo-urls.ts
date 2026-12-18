import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { STUDENT_FILES_BUCKET } from "./storage";

const DEFAULT_PHOTO_TTL_SECONDS = 120;

/**
 * Signs all distinct non-null student photo Storage paths in a single batch API call.
 * Returns a map from storage path -> signed URL. Never issues per-row requests.
 */
export async function signStudentPhotoUrls(
  supabase: SupabaseClient<Database>,
  paths: ReadonlyArray<string | null | undefined>,
  ttlSeconds = DEFAULT_PHOTO_TTL_SECONDS,
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(
      paths.filter((p): p is string => typeof p === "string" && p.trim().length > 0),
    ),
  );
  const urlMap = new Map<string, string>();
  if (uniquePaths.length === 0) return urlMap;

  const { data, error } = await supabase.storage
    .from(STUDENT_FILES_BUCKET)
    .createSignedUrls(uniquePaths, ttlSeconds);

  if (error || !data) return urlMap;
  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) {
      urlMap.set(item.path, item.signedUrl);
    }
  }
  return urlMap;
}
