export interface AiUsageTotals {
  costUsd: number;
  callsCount: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  offTopicCount: number;
}

export interface AiUsageByDayRow {
  day: string;
  callsCount: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

export interface AiUsageByFeatureRow {
  feature: string;
  callsCount: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

export interface AiUsageByModelRow {
  model: string;
  callsCount: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

export interface AiUsageByUserRow {
  userId: string | null;
  fullName: string | null;
  role: string | null;
  callsCount: number;
  offTopicCount: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costUsd: number;
}

export interface AdminAiUsageData {
  month: string;
  budgetUsd: number;
  percentUsed: number;
  isWarning80: boolean;
  isPaused100: boolean;
  configured: boolean;
  sttConfigured: boolean;
  models: { fast: string | null; strong: string | null; stt: string | null };
  totals: AiUsageTotals;
  byDay: AiUsageByDayRow[];
  byFeature: AiUsageByFeatureRow[];
  byModel: AiUsageByModelRow[];
  byUser: AiUsageByUserRow[];
}
