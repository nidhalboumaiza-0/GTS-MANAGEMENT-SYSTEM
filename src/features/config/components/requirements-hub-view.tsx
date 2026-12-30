"use client";

import * as React from "react";
import { Award, FileStack, ListChecks, Stamp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RequirementsHubData } from "../requirements-hub-types";
import { HubCandidatureTab } from "./hub-candidature-tab";
import { HubDocTypesTab } from "./hub-doc-types-tab";
import { HubScholarshipsTab } from "./hub-scholarships-tab";
import { HubVisaTab } from "./hub-visa-tab";

export function RequirementsHubView({ data, initialTab }: { data: RequirementsHubData; initialTab?: string }) {
  const t = useTranslations("config.hub");
  const validTabs = ["candidature", "visa", "scholarships", "types"];
  const startTab = initialTab && validTabs.includes(initialTab) ? initialTab : "candidature";
  const [tab, setTab] = React.useState(startTab);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{t("pageTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("pageDescription")}</p>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="candidature"><ListChecks className="size-4" aria-hidden="true" /><span>{t("tabs.candidature")}</span></TabsTrigger>
          <TabsTrigger value="visa"><Stamp className="size-4" aria-hidden="true" /><span>{t("tabs.visa")}</span></TabsTrigger>
          <TabsTrigger value="scholarships"><Award className="size-4" aria-hidden="true" /><span>{t("tabs.scholarships")}</span></TabsTrigger>
          <TabsTrigger value="types"><FileStack className="size-4" aria-hidden="true" /><span>{t("tabs.types")}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="candidature"><HubCandidatureTab data={data} /></TabsContent>
        <TabsContent value="visa"><HubVisaTab data={data} /></TabsContent>
        <TabsContent value="scholarships"><HubScholarshipsTab data={data} /></TabsContent>
        <TabsContent value="types"><HubDocTypesTab documentTypes={data.documentTypes} /></TabsContent>
      </Tabs>
    </div>
  );
}
