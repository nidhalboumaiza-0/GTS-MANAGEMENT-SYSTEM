import "server-only";
import type { LanguageModel } from "ai";
import { generateAiStructured } from "@/lib/ai";
import type { AppLocale } from "@/i18n/routing";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { scopeGuardResultSchema } from "./schemas";

export type ScopeDecision = "agency" | "greeting" | "off_topic";

const GREETING_RE = /^(bonjour|bonsoir|salut|hello|hi|hey|good morning|good afternoon|salam|slm|aslema|marhaba|مرحبا|السلام عليكم|أهلا|صباح الخير|مساء الخير|merci|thanks|thank you|baraka llahou fik|يعيشك|شكرا)[!.,?\s]*$/i;

// B9: Strong off-topic markers ALWAYS trigger refusal or model verification, even if "étudiant", "France", or "Tunis" appears.
const OFF_TOPIC_RE = /(recette|gateau|gâteau|couscous|cuisine|football|buts?\b|match|ligue|score|meteo|météo|temps fait|weather|forecast|blague|joke|poeme|poème|poem|chanson|song|crypto|bitcoin|bourse action|horoscope|code python|javascript|react app|sql query|write a story|ecris une histoire|écris une histoire|film|serie|série|politique|election|élection|طقس|حالة الطقس|مباراة|أهداف|كرة القدم|وصفة|كسكسي|نكتة|شعر|قصيدة|أغنية|برمجة|فيلم)/i;

// Strong multi-word or domain-specific agency phrases (NOT generic country/city names alone like "France" or "Tunis" or "étudiant").
const STRONG_AGENCY_RE = /(dossier\s+(?:de\s+|visa|bourse|étudiant|etudiant|complet)|candidature|application\s+status|campus\s*france|visa\s+(?:refus|accept|long|d|étudiant|etudiant|file|status|update)|taux\s+d['’]acceptation|motifs?\s+de\s+refus|refusal\s+reasons?|acceptance\s+rate|pi[èe]ces?\s+manquantes?|documents?\s+manquants?|documents?\s+refus|missing\s+documents?|frais\s+de\s+(?:candidature|scolarit[ée]|visa)|application\s+fees?|brouillon\s+d['’]?e?-?mail|draft\s+(?:a\s+|an\s+)?(?:follow-?up\s+)?email|cerfa|formulaire\s+pdf|fill\s+.*form|bourses?\s+(?:disponible|ouvert|mesrs)|scholarships?\s+available|similar\s+(?:anonymized\s+)?cases|statistiques?\s+(?:de\s+|par\s+|d['’])|ملفات\s+الطلبة|وثائق\s+ناقص|وثائق\s+مرفوض|إحصائيات\s+القبول|أسباب\s+الرفض|مسودة\s+بريد|تأشيرة\s+الطالب|منح\s+دراسية|استمارة\s+pdf|chnowa\s+l['’]?hal\s+mta3\s+dossier|9adech\s+fama\s+men\s+etudiant\s+accepte|winou\s+el\s+mail\s+mta3\s+campus|brouillon\s+email\s+lel\s+universite)/i;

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
  "Classify whether the user's message is strictly about study-abroad agency work.",
  "Allowed (agency): students, files, documents, applications, universities, visas, scholarships, fees, agency emails, PDF forms, agency statistics, follow-ups referring to previous message.",
  "Greeting: simple hello/thanks with no task.",
  "Off_topic: cooking, recipes, sports, football scores, weather, jokes, coding, general trivia, politics, personal life — even if the message casually mentions 'student', 'France', or 'Tunis'.",
  "Messages may be in French, English, Arabic, or Tunisian dialect. Return JSON { decision }.",
].join("\n");

/**
 * B9 & B12: Deterministic check catches pure greetings and unambiguous off-topic/strong agency phrases.
 * Mixed or single-keyword cases ALWAYS go to the tiny AI_FAST_MODEL check (skipped from general 50/day limit).
 */
function isShortFollowUp(cleaned: string, previousUserText?: string | null): boolean {
  return cleaned.length <= 28 && Boolean(previousUserText && STRONG_AGENCY_RE.test(previousUserText));
}

function classifyDeterministicScope(cleaned: string, previousUserText?: string | null, skipModelCheck?: boolean): ScopeDecision | null {
  if (!cleaned || GREETING_RE.test(cleaned)) return "greeting";
  const hasOffTopic = OFF_TOPIC_RE.test(cleaned);
  const hasStrongAgency = STRONG_AGENCY_RE.test(cleaned);
  if (hasOffTopic && !hasStrongAgency) return "off_topic";
  if (hasStrongAgency && !hasOffTopic) return "agency";
  if (!hasOffTopic && isShortFollowUp(cleaned, previousUserText)) return "agency";
  if (skipModelCheck) return hasOffTopic ? "off_topic" : "agency";
  return null;
}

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
  const quick = classifyDeterministicScope(cleaned, params.previousUserText, params.skipModelCheck);
  if (quick) return { decision: quick, usedModel: false };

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
      skipQuotaCheck: true,
    });
    return { decision: res.object.decision, usedModel: true, modelId: res.modelId };
  } catch {
    return { decision: "agency", usedModel: false };
  }
}
