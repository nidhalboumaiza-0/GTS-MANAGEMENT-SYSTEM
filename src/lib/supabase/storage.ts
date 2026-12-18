import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export const STUDENT_FILES_BUCKET = "student-files";

/**
 * Removes Storage objects only when no remaining `document_files` row still
 * references that `storage_path`, keeping reused copies intact.
 */
export async function removeStorageFilesIfUnreferenced(
  supabase: SupabaseClient<Database>,
  storagePaths: ReadonlyArray<string>,
): Promise<void> {
  const uniquePaths = Array.from(new Set(storagePaths.filter(Boolean)));
  const toDelete: string[] = [];

  for (const storagePath of uniquePaths) {
    const { count } = await supabase
      .from("document_files")
      .select("id", { count: "exact", head: true })
      .eq("storage_path", storagePath);
    if ((count ?? 0) === 0) {
      toDelete.push(storagePath);
    }
  }

  if (toDelete.length > 0) {
    await supabase.storage.from(STUDENT_FILES_BUCKET).remove(toDelete);
  }
}
