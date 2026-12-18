export type ActivityChangePair = {
  before: unknown;
  after: unknown;
};

export type ActivityChangesMap = Record<string, ActivityChangePair>;

export interface ActivityLogItem {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  student_id: string | null;
  student_exists: boolean;
  changes: ActivityChangesMap;
  details: Record<string, unknown>;
  created_at: string;
}

export interface ActivityStudentOption {
  id: string;
  label: string;
}

export interface ActivityHistoryFilters {
  actorId?: string;
  action?: string;
  studentId?: string;
  fromDate?: string; // YYYY-MM-DD (Africa/Tunis)
  toDate?: string; // YYYY-MM-DD (Africa/Tunis)
  limit?: number;
  page?: number;
}

export interface ActivityLookupMaps {
  staffNames: Record<string, string>;
  countryNames: Record<string, string>;
  levelNames: Record<string, string>;
  studyFieldNames?: Record<string, string>;
}

export interface ActivityHistoryResult {
  items: ActivityLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  studentOptions: ActivityStudentOption[];
  staffOptions: ActivityStudentOption[];
  availableActions: string[];
  lookups: ActivityLookupMaps;
}
