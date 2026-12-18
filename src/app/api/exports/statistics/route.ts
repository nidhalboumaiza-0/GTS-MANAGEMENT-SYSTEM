import { hasLocale } from "next-intl";
import { NextRequest, NextResponse } from "next/server";
import { generateStatisticsCsvExport } from "@/features/statistics/export-csv";
import { parseStatisticsSearchParams } from "@/features/statistics/period";
import { routing, type AppLocale } from "@/i18n/routing";
import { AuthError } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const spObj: Record<string, string | undefined> = {};
    request.nextUrl.searchParams.forEach((value, key) => {
      spObj[key] = value;
    });
    const rawLocale = spObj.locale ?? "";
    const locale: AppLocale = hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;
    const filters = parseStatisticsSearchParams(spObj, true);

    const { csv, filename } = await generateStatisticsCsvExport(locale, filters);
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
