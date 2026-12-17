import { Skeleton } from "@/components/ui/skeleton";

export default function StaffDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-9 w-36" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
