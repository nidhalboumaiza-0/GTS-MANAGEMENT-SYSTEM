import "server-only";
import type { LanguageModel } from "ai";
import { generateAiStructured } from "@/lib/ai";
import type { AppLocale } from "@/i18n/routing";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { scopeGuardResultSchema } from "./schemas";

export type ScopeDecision = "agency" | "greeting" | "off_topic";

const GREETING_RE = /^(bonjour|bonsoir|salut|hello|hi|hey|good morning|good afternoon|salam|slm|aslema|marhaba|مرحبا|السلام عليكم|أهلا|صباح الخير|مساء الخير|merci|thanks|thank you|baraka llahou fik|يعيشك|شكرا)[!.,?\s]*$/i;

const OBVIOUS_OFF_TOPIC_RE = /(recette|gateau|couscous|football|match|meteo|weather|blague|joke|poeme|poem|chanson|song|crypto|bitcoin|bourse action|horoscope|code python|javascript|react app|sql query|write a story|ecris une histoire|translate this poem|طقس|مباراة|وصفة|نكتة|شعر|أغنية|كرة القدم|برمجة)/i;

const AGENCY_KEYWORD_RE = /(etudiant|étudiant|student|dossier|file|universit|facult|ecole|école|campus|visa|bourse|scholarship|candidat|application|refus|accept|entretien|interview|email|mail|message|frais|fee|paiement|payment|passeport|passport|document|pdf|formulaire|form|cerfa|delai|délai|deadline|stat|taux|combien|how many|tunis|france|italie|italy|allemagne|germany|espagne|spain|suisse|roumanie|brouillon|draft|reply|repond|répond|طالب|ملف|جامعة|تأشيرة|فيزا|منحة|ترشح|رفض|قبول|مقابلة|بريد|إيميل|رسوم|وثائق|استمارة|إحصائيات|نسبة|موعد|مكتب|تونس|فرنسا|إيطاليا|ألمانيا|chnowa|kifech|9adech|winou|l'étudiant|dousie)/i;

const DRAFT_INTENT_RE = /(brouillon|draft|ecris un (?:mail|email)|écris un (?:mail|email)|rédige(?:r)? (?:un |une )?(?:mail|email|réponse)|write an email|reply email|اكتب (?:بريد|إيميل|رسالة|رد))/i;

export function isEmailDraftRequest(text: string): boolean {
  return DRAFT_INTENT_RE.test(text);
}

export function getFixedGreetingReply(locale: AppLocale): string {
  if (locale === "ar") return "مرحباً! أنا مساعد الوكالة. يمكنني مساعدتك في ملفات الطلبة، الجامعات، التأشيرات، المنح، البريد الإلكتروني والإحصائيات.";
  if (locale === "en") return "Hello! I am the agency assistant. I can help you with student files, universities, visas, scholarships, agency emails, and statistics.";
  return "Bonjour ! Je suis l’assistant de l’agence. Je peux vous aider sur les dossiers étudiants, les universités, les visas, les bourses, les e-mails de l’agence et les statistiques.";
}

export function getFixedRefusalReply(locale: AppLocale): string {
  if (locale === "ar") return "أستطيع المساعدة فقط في عمل الوكالة: الطلبة، الملفات، الجامعات، الترشحات، التأشيرات، المنح، الرسوم وبريد الوكالة.";
  if (locale === "en") return "I can only help with agency work: students, files, universities, applications, visas, scholarships, fees, and agency emails.";
  return "Je ne peux aider que pour le travail de l’agence : étudiants, dossiers, universités, candidatures, visas, bourses, frais et e-mails de l’agence.";
}

const GUARD_SYSTEM_PROMPT = [
  "Classify whether the user's message is about study-abroad agency work.",
  "Allowed (agency): students, files, documents, applications, universities, visas, scholarships, fees, agency emails, PDF forms, agency statistics, follow-ups referring to previous message.",
  "Greeting: simple hello/thanks with no task.",
  "Off_topic: anything unrelated (cooking, sports, weather, jokes, coding, general trivia, politics, personal life).",
  "Messages may be in French, English, Arabic, or Tunisian dialect. Return JSON { decision }.",
].join("\n");

/**
 * B8: Fast deterministic scope check first; short follow-ups inspect previous user message;
 * ambiguous inputs run a tiny AI_FAST_MODEL check; fails open to "agency" on guard error.
 */
export async function runChatScopeGuard(params: {
  text: string;
  previousUserText?: string | null;
  supabase?: SupabaseClient<Database>;
  userId?: string | null;
  modelOverride?: LanguageModel;
  env?: Record<string, string | undefined>;
  skipModelCheck?: boolean;
}): Promise<{ decision: ScopeDecision; usedModel: boolean; modelId?: string }> {
  const cleaned = params.text.trim();
  if (!cleaned) return { decision: "greeting", usedModel: false };
  if (GREETING_RE.test(cleaned)) return { decision: "greeting", usedModel: false };
  if (OBVIOUS_OFF_TOPIC_RE.test(cleaned) && !AGENCY_KEYWORD_RE.test(cleaned)) {
    return { decision: "off_topic", usedModel: false };
  }
  if (AGENCY_KEYWORD_RE.test(cleaned)) return { decision: "agency", usedModel: false };
  // Short follow-ups (e.g. "et lui ?", "pourquoi ?", "oui", "details") inherit previous agency context.
  if (cleaned.length <= 28 && params.previousUserText && AGENCY_KEYWORD_RE.test(params.previousUserText)) {
    return { decision: "agency", usedModel: false };
  }
  if (params.skipModelCheck) return { decision: "agency", usedModel: false };

  try {
    const contextText = params.previousUserText
      ? `Previous message: ${params.previousUserText.slice(0, 160)}\nCurrent message: ${cleaned.slice(0, 400)}`
      : `Current message: ${cleaned.slice(0, 400)}`;
    const res = await generateAiStructured({
      feature: "chat_scope_guard",
      role: "fast",
      schema: scopeGuardResultSchema,
      system: GUARD_SYSTEM_PROMPT,
      prompt: contextText,
      supabase: params.supabase,
      userId: params.userId,
      modelOverride: params.modelOverride,
      env: params.env,
    });
    return { decision: res.object.decision, usedModel: true, modelId: res.modelId };
  } catch {
    // B8: Fail open to normal agency system rules if guard errors.
    return { decision: "agency", usedModel: false };
  }
}
