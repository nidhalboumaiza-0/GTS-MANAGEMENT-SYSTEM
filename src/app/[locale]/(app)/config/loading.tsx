import { Skeleton } from "@/components/ui/skeleton";

export default function ConfigLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
