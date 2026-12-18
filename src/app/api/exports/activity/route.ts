import { hasLocale } from "next-intl";
import { NextRequest, NextResponse } from "next/server";
import { generateActivityCsvExport } from "@/features/activity/export-csv";
import { routing, type AppLocale } from "@/i18n/routing";
import { AuthError } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawLocale = sp.get("locale") ?? "";
    const locale: AppLocale = hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;

    const { csv, filename } = await generateActivityCsvExport(locale, {
      actorId: sp.get("actorId") || undefined,
      action: sp.get("action") || undefined,
      studentId: sp.get("studentId") || undefined,
      fromDate: sp.get("from") || undefined,
      toDate: sp.get("to") || undefined,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "EXPORT_FAILED" }, { status: 500 });
  }
}
