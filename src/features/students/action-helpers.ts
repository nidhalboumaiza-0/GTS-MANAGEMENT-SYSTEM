import "server-only";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";

export type StudentActionErrorKey =
  | "invalidInput"
  | "invalidAssignee"
  | "forbiddenEdit"
  | "notFound"
  | "confirmNameMismatch"
  | "storageDeleteFailed"
  | "actionFailed";

export interface StudentActionResult {
  ok?: boolean;
  errorKey?: StudentActionErrorKey;
  studentId?: string;
}

export function revalidateStudentPaths(studentId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/students`);
    revalidatePath(`/${loc}/staff`);
    if (studentId) {
      revalidatePath(`/${loc}/students/${studentId}`);
      revalidatePath(`/${loc}/students/${studentId}/edit`);
    }
  }
}
