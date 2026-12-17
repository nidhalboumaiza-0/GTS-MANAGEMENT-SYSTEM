import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";

export default async function AdminGuardCheckPage() {
  const session = await requireAdmin();
  const t = await getTranslations("home");

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          <CardTitle>{t("adminPageTitle")}</CardTitle>
        </div>
        <CardDescription>{t("adminPageDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-foreground">{session.profile.full_name}</p>
      </CardContent>
    </Card>
  );
}
