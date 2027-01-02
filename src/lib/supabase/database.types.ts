
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activity_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"agency_id": string,"changes": NonNullable<Json>,"created_at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": string,"student_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"agency_id"?: string,"changes"?: NonNullable<Json>,"created_at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: string,"student_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"agency_id"?: string,"changes"?: NonNullable<Json>,"created_at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: string,"student_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_log_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    }
                  ]
                },"agencies": {
                  Row: {
                    "created_at": string,"default_locale": string,"id": string,"is_active": boolean,"logo_path": string | null,"name": string,"onboarding_completed": boolean,"primary_color": string,"saas_name": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name": string,"onboarding_completed"?: boolean,"primary_color"?: string,"saas_name"?: string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name"?: string,"onboarding_completed"?: boolean,"primary_color"?: string,"saas_name"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"agency_hidden_catalog_items": {
                  Row: {
                    "agency_id": string,"created_at": string,"entity_id": string,"entity_type": string,"hidden_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id": string,"created_at"?: string,"entity_id": string,"entity_type": string,"hidden_by"?: string | null
                  }
                  Update: {
                    "agency_id"?: string,"created_at"?: string,"entity_id"?: string,"entity_type"?: string,"hidden_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agency_hidden_catalog_items_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agency_hidden_catalog_items_hidden_by_fkey"
      columns: ["hidden_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_usage": {
                  Row: {
                    "agency_id": string,"cached_tokens": number,"cost_usd": number,"created_at": string,"feature": string,"id": string,"input_tokens": number,"model": string,"off_topic": boolean,"output_tokens": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"cached_tokens"?: number,"cost_usd"?: number,"created_at"?: string,"feature": string,"id"?: string,"input_tokens"?: number,"model": string,"off_topic"?: boolean,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "agency_id"?: string,"cached_tokens"?: number,"cost_usd"?: number,"created_at"?: string,"feature"?: string,"id"?: string,"input_tokens"?: number,"model"?: string,"off_topic"?: boolean,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_settings": {
                  Row: {
                    "agency_id": string,"created_at": string,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"created_at"?: string,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "agency_id"?: string,"created_at"?: string,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_settings_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    }
                  ]
                },"application_documents": {
                  Row: {
                    "application_id": string,"created_at": string,"document_type_id": string,"id": string,"sent_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"document_type_id": string,"id"?: string,"sent_on"?: string,"updated_at"?: string
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"document_type_id"?: string,"id"?: string,"sent_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "application_documents_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_documents_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    }
                  ]
                },"application_fees": {
                  Row: {
                    "amount": number,"application_id": string,"created_at": string,"currency": string,"id": string,"paid_by": string | null,"paid_on": string,"receipt_path": string | null,"recorded_by": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"application_id": string,"created_at"?: string,"currency": string,"id"?: string,"paid_by"?: string | null,"paid_on"?: string,"receipt_path"?: string | null,"recorded_by": string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"application_id"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"paid_by"?: string | null,"paid_on"?: string,"receipt_path"?: string | null,"recorded_by"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "application_fees_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_fees_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_fees_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_fees_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"applications": {
                  Row: {
                    "applied_on": string,"created_at": string,"created_by": string | null,"decided_at": string | null,"expected_fee_amount": number | null,"expected_fee_currency": string | null,"id": string,"is_free": boolean,"note": string | null,"platform_id": string | null,"program_id": string | null,"refusal_reason": string | null,"refusal_reason_category": string | null,"status": string,"status_confirmed_at": string | null,"status_confirmed_by": string | null,"status_set_by_ai": boolean,"student_id": string,"university_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_on"?: string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"expected_fee_amount"?: number | null,"expected_fee_currency"?: string | null,"id"?: string,"is_free"?: boolean,"note"?: string | null,"platform_id"?: string | null,"program_id"?: string | null,"refusal_reason"?: string | null,"refusal_reason_category"?: string | null,"status"?: string,"status_confirmed_at"?: string | null,"status_confirmed_by"?: string | null,"status_set_by_ai"?: boolean,"student_id": string,"university_id": string,"updated_at"?: string
                  }
                  Update: {
                    "applied_on"?: string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"expected_fee_amount"?: number | null,"expected_fee_currency"?: string | null,"id"?: string,"is_free"?: boolean,"note"?: string | null,"platform_id"?: string | null,"program_id"?: string | null,"refusal_reason"?: string | null,"refusal_reason_category"?: string | null,"status"?: string,"status_confirmed_at"?: string | null,"status_confirmed_by"?: string | null,"status_set_by_ai"?: boolean,"student_id"?: string,"university_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "applications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "university_programs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_status_confirmed_by_fkey"
      columns: ["status_confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_rate_limits": {
                  Row: {
                    "attempts": number,"key_hash": string,"locked_until": string | null,"updated_at": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"key_hash": string,"locked_until"?: string | null,"updated_at"?: string,"window_started_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"key_hash"?: string,"locked_until"?: string | null,"updated_at"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"base_requirements": {
                  Row: {
                    "agency_id": string,"created_at": string,"document_type_id": string,"id": string,"level_id": string | null,"needs_translation": boolean,"note": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"created_at"?: string,"document_type_id": string,"id"?: string,"level_id"?: string | null,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string,"created_at"?: string,"document_type_id"?: string,"id"?: string,"level_id"?: string | null,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "base_requirements_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "base_requirements_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "base_requirements_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    }
                  ]
                },"catalog_suggestions": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"entity_id": string,"entity_type": string,"field": string,"id": string,"new_value": NonNullable<Json>,"new_value_hash": string | null,"old_value": Json | null,"source_email_ids": (string)[],"status": string,"times_seen": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"entity_id": string,"entity_type": string,"field": string,"id"?: string,"new_value": NonNullable<Json>,"new_value_hash"?: never,"old_value"?: Json | null,"source_email_ids"?: (string)[],"status"?: string,"times_seen"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"entity_id"?: string,"entity_type"?: string,"field"?: string,"id"?: string,"new_value"?: NonNullable<Json>,"new_value_hash"?: never,"old_value"?: Json | null,"source_email_ids"?: (string)[],"status"?: string,"times_seen"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_suggestions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_messages": {
                  Row: {
                    "card_data": Json | null,"content": string,"created_at": string,"id": string,"is_interrupted": boolean,"role": string,"sources": NonNullable<Json>,"thread_id": string,"tool_calls": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "card_data"?: Json | null,"content"?: string,"created_at"?: string,"id"?: string,"is_interrupted"?: boolean,"role": string,"sources"?: NonNullable<Json>,"thread_id": string,"tool_calls"?: Json | null
                  }
                  Update: {
                    "card_data"?: Json | null,"content"?: string,"created_at"?: string,"id"?: string,"is_interrupted"?: boolean,"role"?: string,"sources"?: NonNullable<Json>,"thread_id"?: string,"tool_calls"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_messages_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "chat_threads"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_threads": {
                  Row: {
                    "agency_id": string,"compacting_started_at": string | null,"context_tokens": number,"created_at": string,"id": string,"is_compacting": boolean,"last_compacted_at": string | null,"pinned": NonNullable<Json>,"student_id": string | null,"summary": string | null,"summary_until_message_id": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"compacting_started_at"?: string | null,"context_tokens"?: number,"created_at"?: string,"id"?: string,"is_compacting"?: boolean,"last_compacted_at"?: string | null,"pinned"?: NonNullable<Json>,"student_id"?: string | null,"summary"?: string | null,"summary_until_message_id"?: string | null,"title"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "agency_id"?: string,"compacting_started_at"?: string | null,"context_tokens"?: number,"created_at"?: string,"id"?: string,"is_compacting"?: boolean,"last_compacted_at"?: string | null,"pinned"?: NonNullable<Json>,"student_id"?: string | null,"summary"?: string | null,"summary_until_message_id"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_threads_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_threads_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_threads_summary_until_message_id_fkey"
      columns: ["summary_until_message_id"]
isOneToOne: false
      referencedRelation: "chat_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_threads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"countries": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name_ar": string,"name_en": string,"name_fr": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar": string,"name_en": string,"name_fr": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"name_en"?: string,"name_fr"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dismissed_university_domains": {
                  Row: {
                    "dismissed_at": string,"dismissed_by": string | null,"domain": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dismissed_at"?: string,"dismissed_by"?: string | null,"domain": string
                  }
                  Update: {
                    "dismissed_at"?: string,"dismissed_by"?: string | null,"domain"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dismissed_university_domains_dismissed_by_fkey"
      columns: ["dismissed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"document_files": {
                  Row: {
                    "created_at": string,"id": string,"kind": Database["public"]['Enums']["document_file_kind"],"mime_type": string,"original_name": string | null,"reused_from_file_id": string | null,"size": number,"storage_path": string,"student_document_id": string,"student_id": string,"uploaded_by": string | null,"uploaded_by_student_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["document_file_kind"],"mime_type": string,"original_name"?: string | null,"reused_from_file_id"?: string | null,"size": number,"storage_path": string,"student_document_id": string,"student_id": string,"uploaded_by"?: string | null,"uploaded_by_student_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["document_file_kind"],"mime_type"?: string,"original_name"?: string | null,"reused_from_file_id"?: string | null,"size"?: number,"storage_path"?: string,"student_document_id"?: string,"student_id"?: string,"uploaded_by"?: string | null,"uploaded_by_student_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_files_reused_from_file_id_fkey"
      columns: ["reused_from_file_id"]
isOneToOne: false
      referencedRelation: "document_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_files_student_document_id_student_id_fkey"
      columns: ["student_document_id","student_id"]
isOneToOne: false
      referencedRelation: "student_documents"
      referencedColumns: ["id","student_id"]
    },{
      foreignKeyName: "document_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_files_uploaded_by_student_id_fkey"
      columns: ["uploaded_by_student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"document_types": {
                  Row: {
                    "agency_id": string | null,"code": string,"created_at": string,"id": string,"is_active": boolean,"is_sensitive": boolean,"name_ar": string,"name_en": string,"name_fr": string,"one_per_year": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string | null,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_sensitive"?: boolean,"name_ar": string,"name_en": string,"name_fr": string,"one_per_year"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_sensitive"?: boolean,"name_ar"?: string,"name_en"?: string,"name_fr"?: string,"one_per_year"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_types_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    }
                  ]
                },"email_ai_changes": {
                  Row: {
                    "after_value": Json | null,"applied_at": string,"applied_by": string,"applied_by_user_id": string | null,"before_value": Json | null,"confidence": number,"created_at": string,"email_id": string,"entity": string,"entity_id": string,"field": string,"id": string,"model": string,"student_id": string | null,"undone_at": string | null,"undone_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "after_value"?: Json | null,"applied_at"?: string,"applied_by"?: string,"applied_by_user_id"?: string | null,"before_value"?: Json | null,"confidence": number,"created_at"?: string,"email_id": string,"entity": string,"entity_id": string,"field": string,"id"?: string,"model": string,"student_id"?: string | null,"undone_at"?: string | null,"undone_by"?: string | null
                  }
                  Update: {
                    "after_value"?: Json | null,"applied_at"?: string,"applied_by"?: string,"applied_by_user_id"?: string | null,"before_value"?: Json | null,"confidence"?: number,"created_at"?: string,"email_id"?: string,"entity"?: string,"entity_id"?: string,"field"?: string,"id"?: string,"model"?: string,"student_id"?: string | null,"undone_at"?: string | null,"undone_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_ai_changes_applied_by_user_id_fkey"
      columns: ["applied_by_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_changes_email_id_fkey"
      columns: ["email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_changes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_changes_undone_by_fkey"
      columns: ["undone_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"email_ai_corrections": {
                  Row: {
                    "action": string,"corrected_by": string | null,"corrected_proposals": NonNullable<Json>,"corrected_type": string | null,"created_at": string,"email_id": string,"id": string,"original_proposals": NonNullable<Json>,"original_type": string | null,"reason": string | null,"student_id": string,"summary_snapshot": string | null,"university_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"corrected_by"?: string | null,"corrected_proposals"?: NonNullable<Json>,"corrected_type"?: string | null,"created_at"?: string,"email_id": string,"id"?: string,"original_proposals"?: NonNullable<Json>,"original_type"?: string | null,"reason"?: string | null,"student_id": string,"summary_snapshot"?: string | null,"university_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"corrected_by"?: string | null,"corrected_proposals"?: NonNullable<Json>,"corrected_type"?: string | null,"created_at"?: string,"email_id"?: string,"id"?: string,"original_proposals"?: NonNullable<Json>,"original_type"?: string | null,"reason"?: string | null,"student_id"?: string,"summary_snapshot"?: string | null,"university_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_ai_corrections_corrected_by_fkey"
      columns: ["corrected_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_corrections_email_id_fkey"
      columns: ["email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_corrections_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_ai_corrections_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"email_reads": {
                  Row: {
                    "created_at": string,"email_id": string,"id": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email_id": string,"id"?: string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email_id"?: string,"id"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_reads_email_id_fkey"
      columns: ["email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"emails": {
                  Row: {
                    "action_required": string | null,"agency_id": string,"ai_attachment_meta": NonNullable<Json>,"ai_attempts": number,"ai_error": string | null,"ai_match_attempts": number,"ai_match_candidates": NonNullable<Json>,"ai_match_error": string | null,"ai_match_status": string,"ai_processed_at": string | null,"ai_status": string,"application_id": string | null,"attachments": NonNullable<Json>,"body_pruned_at": string | null,"body_text": string | null,"category": string | null,"confidence": number | null,"created_at": string,"deadline": string | null,"dismiss_reason": string | null,"extracted": Json | null,"id": string,"imap_uid": number | null,"importance": number | null,"importance_reason": string | null,"is_restricted": boolean,"language": string | null,"last_error": string | null,"matched_by": string | null,"message_id": string,"model_used": string | null,"proposed_changes": NonNullable<Json>,"received_at": string,"refusal_reason": string | null,"refusal_reason_category": string | null,"review_status": string | null,"sender": string,"sender_name": string | null,"student_id": string | null,"subject": string,"summary": string | null,"uid_validity": number | null,"updated_at": string,"urgency": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action_required"?: string | null,"agency_id"?: string,"ai_attachment_meta"?: NonNullable<Json>,"ai_attempts"?: number,"ai_error"?: string | null,"ai_match_attempts"?: number,"ai_match_candidates"?: NonNullable<Json>,"ai_match_error"?: string | null,"ai_match_status"?: string,"ai_processed_at"?: string | null,"ai_status"?: string,"application_id"?: string | null,"attachments"?: NonNullable<Json>,"body_pruned_at"?: string | null,"body_text"?: string | null,"category"?: string | null,"confidence"?: number | null,"created_at"?: string,"deadline"?: string | null,"dismiss_reason"?: string | null,"extracted"?: Json | null,"id"?: string,"imap_uid"?: number | null,"importance"?: number | null,"importance_reason"?: string | null,"is_restricted"?: boolean,"language"?: string | null,"last_error"?: string | null,"matched_by"?: string | null,"message_id": string,"model_used"?: string | null,"proposed_changes"?: NonNullable<Json>,"received_at": string,"refusal_reason"?: string | null,"refusal_reason_category"?: string | null,"review_status"?: string | null,"sender": string,"sender_name"?: string | null,"student_id"?: string | null,"subject"?: string,"summary"?: string | null,"uid_validity"?: number | null,"updated_at"?: string,"urgency"?: string | null
                  }
                  Update: {
                    "action_required"?: string | null,"agency_id"?: string,"ai_attachment_meta"?: NonNullable<Json>,"ai_attempts"?: number,"ai_error"?: string | null,"ai_match_attempts"?: number,"ai_match_candidates"?: NonNullable<Json>,"ai_match_error"?: string | null,"ai_match_status"?: string,"ai_processed_at"?: string | null,"ai_status"?: string,"application_id"?: string | null,"attachments"?: NonNullable<Json>,"body_pruned_at"?: string | null,"body_text"?: string | null,"category"?: string | null,"confidence"?: number | null,"created_at"?: string,"deadline"?: string | null,"dismiss_reason"?: string | null,"extracted"?: Json | null,"id"?: string,"imap_uid"?: number | null,"importance"?: number | null,"importance_reason"?: string | null,"is_restricted"?: boolean,"language"?: string | null,"last_error"?: string | null,"matched_by"?: string | null,"message_id"?: string,"model_used"?: string | null,"proposed_changes"?: NonNullable<Json>,"received_at"?: string,"refusal_reason"?: string | null,"refusal_reason_category"?: string | null,"review_status"?: string | null,"sender"?: string,"sender_name"?: string | null,"student_id"?: string | null,"subject"?: string,"summary"?: string | null,"uid_validity"?: number | null,"updated_at"?: string,"urgency"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "emails_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emails_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emails_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"job_locks": {
                  Row: {
                    "expires_at": string,"job_name": string,"locked_at": string,"owner_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"job_name": string,"locked_at"?: string,"owner_token": string
                  }
                  Update: {
                    "expires_at"?: string,"job_name"?: string,"locked_at"?: string,"owner_token"?: string
                  }
                  Relationships: [
                    
                  ]
                },"levels": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name_ar": string,"name_en": string,"name_fr": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar": string,"name_en": string,"name_fr": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"name_en"?: string,"name_fr"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "agency_id": string,"body": string | null,"created_at": string,"dedupe_key": string | null,"email_id": string | null,"id": string,"is_important": boolean,"link": string,"read_at": string | null,"student_id": string | null,"task_id": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"email_id"?: string | null,"id"?: string,"is_important"?: boolean,"link": string,"read_at"?: string | null,"student_id"?: string | null,"task_id"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "agency_id"?: string,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"email_id"?: string | null,"id"?: string,"is_important"?: boolean,"link"?: string,"read_at"?: string | null,"student_id"?: string | null,"task_id"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_email_id_fkey"
      columns: ["email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "student_tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pdf_form_templates": {
                  Row: {
                    "agency_id": string,"ai_mapped_at": string | null,"ai_model": string | null,"country_id": string | null,"created_at": string,"created_by": string | null,"file_hash": string,"file_size": number,"form_type": string,"id": string,"is_active": boolean,"mapping": NonNullable<Json>,"mapping_edited_by_human": boolean,"mapping_error": string | null,"mapping_status": string,"name": string,"page_count": number,"storage_path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"ai_mapped_at"?: string | null,"ai_model"?: string | null,"country_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_hash": string,"file_size": number,"form_type": string,"id"?: string,"is_active"?: boolean,"mapping"?: NonNullable<Json>,"mapping_edited_by_human"?: boolean,"mapping_error"?: string | null,"mapping_status"?: string,"name": string,"page_count": number,"storage_path": string,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string,"ai_mapped_at"?: string | null,"ai_model"?: string | null,"country_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_hash"?: string,"file_size"?: number,"form_type"?: string,"id"?: string,"is_active"?: boolean,"mapping"?: NonNullable<Json>,"mapping_edited_by_human"?: boolean,"mapping_error"?: string | null,"mapping_status"?: string,"name"?: string,"page_count"?: number,"storage_path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pdf_form_templates_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pdf_form_templates_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pdf_form_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "agency_id": string,"avatar_path": string | null,"created_at": string,"full_name": string,"id": string,"is_active": boolean,"must_change_password": boolean,"role": Database["public"]['Enums']["staff_role"],"theme": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"avatar_path"?: string | null,"created_at"?: string,"full_name": string,"id": string,"is_active"?: boolean,"must_change_password"?: boolean,"role"?: Database["public"]['Enums']["staff_role"],"theme"?: string,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string,"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"must_change_password"?: boolean,"role"?: Database["public"]['Enums']["staff_role"],"theme"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    }
                  ]
                },"reply_templates": {
                  Row: {
                    "agency_id": string,"body": string,"category": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"language": string,"name": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"body": string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"language": string,"name": string,"subject"?: string,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string,"body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"language"?: string,"name"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reply_templates_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reply_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"requirement_list_verifications": {
                  Row: {
                    "agency_id": string,"country_id": string | null,"created_at": string,"edited_by_human": boolean,"id": string,"level_id": string | null,"list_kind": string,"scholarship_id": string | null,"updated_at": string,"verified_at": string | null,"verified_by": string | null,"visa_type_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"country_id"?: string | null,"created_at"?: string,"edited_by_human"?: boolean,"id"?: string,"level_id"?: string | null,"list_kind": string,"scholarship_id"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null,"visa_type_id"?: string | null
                  }
                  Update: {
                    "agency_id"?: string,"country_id"?: string | null,"created_at"?: string,"edited_by_human"?: boolean,"id"?: string,"level_id"?: string | null,"list_kind"?: string,"scholarship_id"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null,"visa_type_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "requirement_list_verifications_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirement_list_verifications_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirement_list_verifications_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirement_list_verifications_scholarship_id_fkey"
      columns: ["scholarship_id"]
isOneToOne: false
      referencedRelation: "scholarships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirement_list_verifications_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirement_list_verifications_visa_type_id_fkey"
      columns: ["visa_type_id"]
isOneToOne: false
      referencedRelation: "visa_types"
      referencedColumns: ["id"]
    }
                  ]
                },"requirements": {
                  Row: {
                    "agency_id": string,"country_id": string,"created_at": string,"document_type_id": string,"id": string,"level_id": string,"needs_translation": boolean,"note": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"country_id": string,"created_at"?: string,"document_type_id": string,"id"?: string,"level_id": string,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string,"country_id"?: string,"created_at"?: string,"document_type_id"?: string,"id"?: string,"level_id"?: string,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requirements_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirements_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirements_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requirements_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    }
                  ]
                },"scholarship_requirements": {
                  Row: {
                    "applies_to": string | null,"created_at": string,"document_type_id": string,"id": string,"legalisation_or_apostille": boolean | null,"needs_translation": boolean,"notes": string | null,"scholarship_id": string,"sort_order": number,"source_label": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to"?: string | null,"created_at"?: string,"document_type_id": string,"id"?: string,"legalisation_or_apostille"?: boolean | null,"needs_translation"?: boolean,"notes"?: string | null,"scholarship_id": string,"sort_order"?: number,"source_label"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "applies_to"?: string | null,"created_at"?: string,"document_type_id"?: string,"id"?: string,"legalisation_or_apostille"?: boolean | null,"needs_translation"?: boolean,"notes"?: string | null,"scholarship_id"?: string,"sort_order"?: number,"source_label"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scholarship_requirements_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scholarship_requirements_scholarship_id_fkey"
      columns: ["scholarship_id"]
isOneToOne: false
      referencedRelation: "scholarships"
      referencedColumns: ["id"]
    }
                  ]
                },"scholarships": {
                  Row: {
                    "amount_text": string | null,"country_id": string | null,"country_label": string | null,"created_at": string,"deadline_text": string | null,"duration_text": string | null,"eligibility_for_tunisians": string | null,"fields": string | null,"how_to_apply": string | null,"id": string,"is_active": boolean,"is_all_fields": boolean,"is_mesrs": boolean,"last_checked_at": string | null,"levels": (string)[],"name": string,"notes": string | null,"provider": string | null,"raw_required_documents": NonNullable<Json>,"source": string | null,"source_urls": NonNullable<Json>,"study_field_ids": (string)[],"university_id": string | null,"university_name_raw": string | null,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_text"?: string | null,"country_id"?: string | null,"country_label"?: string | null,"created_at"?: string,"deadline_text"?: string | null,"duration_text"?: string | null,"eligibility_for_tunisians"?: string | null,"fields"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"is_all_fields"?: boolean,"is_mesrs"?: boolean,"last_checked_at"?: string | null,"levels"?: (string)[],"name": string,"notes"?: string | null,"provider"?: string | null,"raw_required_documents"?: NonNullable<Json>,"source"?: string | null,"source_urls"?: NonNullable<Json>,"study_field_ids"?: (string)[],"university_id"?: string | null,"university_name_raw"?: string | null,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "amount_text"?: string | null,"country_id"?: string | null,"country_label"?: string | null,"created_at"?: string,"deadline_text"?: string | null,"duration_text"?: string | null,"eligibility_for_tunisians"?: string | null,"fields"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"is_all_fields"?: boolean,"is_mesrs"?: boolean,"last_checked_at"?: string | null,"levels"?: (string)[],"name"?: string,"notes"?: string | null,"provider"?: string | null,"raw_required_documents"?: NonNullable<Json>,"source"?: string | null,"source_urls"?: NonNullable<Json>,"study_field_ids"?: (string)[],"university_id"?: string | null,"university_name_raw"?: string | null,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "scholarships_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scholarships_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"student_accounts": {
                  Row: {
                    "agency_id": string,"created_at": string,"created_by": string | null,"is_active": boolean,"last_sign_in_at": string | null,"must_change_password": boolean,"student_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"created_at"?: string,"created_by"?: string | null,"is_active"?: boolean,"last_sign_in_at"?: string | null,"must_change_password"?: boolean,"student_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "agency_id"?: string,"created_at"?: string,"created_by"?: string | null,"is_active"?: boolean,"last_sign_in_at"?: string | null,"must_change_password"?: boolean,"student_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_accounts_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_accounts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_accounts_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_credentials": {
                  Row: {
                    "auth_tag": string,"email": string,"encrypted_password": string,"id": string,"iv": string,"student_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_tag": string,"email": string,"encrypted_password": string,"id"?: string,"iv": string,"student_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "auth_tag"?: string,"email"?: string,"encrypted_password"?: string,"id"?: string,"iv"?: string,"student_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_credentials_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_credentials_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_documents": {
                  Row: {
                    "created_at": string,"document_type_id": string,"excluded_at": string | null,"excluded_by": string | null,"excluded_reason": string | null,"id": string,"is_required": boolean,"manual_override": boolean,"needs_translation": boolean,"note": string | null,"origin": string,"rejection_reason": string | null,"rejection_visible_to_student": boolean,"status": Database["public"]['Enums']["document_status"],"status_changed_at": string,"student_file_id": string,"student_id": string,"updated_at": string,"year_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_type_id": string,"excluded_at"?: string | null,"excluded_by"?: string | null,"excluded_reason"?: string | null,"id"?: string,"is_required"?: boolean,"manual_override"?: boolean,"needs_translation"?: boolean,"note"?: string | null,"origin"?: string,"rejection_reason"?: string | null,"rejection_visible_to_student"?: boolean,"status"?: Database["public"]['Enums']["document_status"],"status_changed_at"?: string,"student_file_id": string,"student_id": string,"updated_at"?: string,"year_label"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"document_type_id"?: string,"excluded_at"?: string | null,"excluded_by"?: string | null,"excluded_reason"?: string | null,"id"?: string,"is_required"?: boolean,"manual_override"?: boolean,"needs_translation"?: boolean,"note"?: string | null,"origin"?: string,"rejection_reason"?: string | null,"rejection_visible_to_student"?: boolean,"status"?: Database["public"]['Enums']["document_status"],"status_changed_at"?: string,"student_file_id"?: string,"student_id"?: string,"updated_at"?: string,"year_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_documents_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_documents_excluded_by_fkey"
      columns: ["excluded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_documents_student_file_id_fkey"
      columns: ["student_file_id"]
isOneToOne: false
      referencedRelation: "student_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_documents_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_files": {
                  Row: {
                    "ai_status_note": string | null,"country_id": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": string,"scholarship_id": string | null,"status": Database["public"]['Enums']["student_file_status"],"student_id": string,"updated_at": string,"visa_type": string | null,"visa_type_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_status_note"?: string | null,"country_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"scholarship_id"?: string | null,"status"?: Database["public"]['Enums']["student_file_status"],"student_id": string,"updated_at"?: string,"visa_type"?: string | null,"visa_type_id"?: string | null
                  }
                  Update: {
                    "ai_status_note"?: string | null,"country_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"scholarship_id"?: string | null,"status"?: Database["public"]['Enums']["student_file_status"],"student_id"?: string,"updated_at"?: string,"visa_type"?: string | null,"visa_type_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_files_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_files_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_files_scholarship_id_fkey"
      columns: ["scholarship_id"]
isOneToOne: false
      referencedRelation: "scholarships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_files_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_files_visa_type_id_fkey"
      columns: ["visa_type_id"]
isOneToOne: false
      referencedRelation: "visa_types"
      referencedColumns: ["id"]
    }
                  ]
                },"student_identity": {
                  Row: {
                    "ai_consent_on": string | null,"birth_country": string | null,"birth_date": string | null,"birth_place": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"father_name": string | null,"marital_status": string | null,"mother_name": string | null,"national_id_number": string | null,"nationality": string | null,"passport_issue_date": string | null,"passport_issuing_authority": string | null,"sex": string | null,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_consent_on"?: string | null,"birth_country"?: string | null,"birth_date"?: string | null,"birth_place"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"father_name"?: string | null,"marital_status"?: string | null,"mother_name"?: string | null,"national_id_number"?: string | null,"nationality"?: string | null,"passport_issue_date"?: string | null,"passport_issuing_authority"?: string | null,"sex"?: string | null,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "ai_consent_on"?: string | null,"birth_country"?: string | null,"birth_date"?: string | null,"birth_place"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"father_name"?: string | null,"marital_status"?: string | null,"mother_name"?: string | null,"national_id_number"?: string | null,"nationality"?: string | null,"passport_issue_date"?: string | null,"passport_issuing_authority"?: string | null,"sex"?: string | null,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_identity_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_identity_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_notes": {
                  Row: {
                    "build_attempts": number,"items": NonNullable<Json>,"last_built_at": string | null,"last_email_activity_at": string | null,"last_email_received_at": string | null,"last_error": string | null,"last_failed_activity_at": string | null,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "build_attempts"?: number,"items"?: NonNullable<Json>,"last_built_at"?: string | null,"last_email_activity_at"?: string | null,"last_email_received_at"?: string | null,"last_error"?: string | null,"last_failed_activity_at"?: string | null,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "build_attempts"?: number,"items"?: NonNullable<Json>,"last_built_at"?: string | null,"last_email_activity_at"?: string | null,"last_email_received_at"?: string | null,"last_error"?: string | null,"last_failed_activity_at"?: string | null,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_notes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_payments": {
                  Row: {
                    "amount": number,"created_at": string,"currency": string,"id": string,"note": string | null,"received_on": string,"recorded_by": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency": string,"id"?: string,"note"?: string | null,"received_on"?: string,"recorded_by": string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"note"?: string | null,"received_on"?: string,"recorded_by"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_payments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_saved_forms": {
                  Row: {
                    "application_id": string | null,"created_at": string,"created_by": string | null,"form_name": string,"id": string,"storage_path": string,"student_id": string,"template_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"form_name": string,"id"?: string,"storage_path": string,"student_id": string,"template_id"?: string | null
                  }
                  Update: {
                    "application_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"form_name"?: string,"id"?: string,"storage_path"?: string,"student_id"?: string,"template_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_saved_forms_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_saved_forms_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_saved_forms_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_saved_forms_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "pdf_form_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"student_tasks": {
                  Row: {
                    "application_id": string | null,"created_at": string,"created_by": string | null,"created_by_ai": boolean,"done_at": string | null,"done_by": string | null,"due_date": string | null,"id": string,"metadata": NonNullable<Json>,"reminder_1d_sent_at": string | null,"reminder_3d_sent_at": string | null,"source_email_id": string | null,"student_id": string,"task_type": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"created_by_ai"?: boolean,"done_at"?: string | null,"done_by"?: string | null,"due_date"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"reminder_1d_sent_at"?: string | null,"reminder_3d_sent_at"?: string | null,"source_email_id"?: string | null,"student_id": string,"task_type"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "application_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"created_by_ai"?: boolean,"done_at"?: string | null,"done_by"?: string | null,"due_date"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"reminder_1d_sent_at"?: string | null,"reminder_3d_sent_at"?: string | null,"source_email_id"?: string | null,"student_id"?: string,"task_type"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_tasks_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_tasks_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_tasks_source_email_id_fkey"
      columns: ["source_email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_tasks_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"students": {
                  Row: {
                    "address": string | null,"agency_id": string,"application_email": string | null,"assigned_to": string,"completed_at": string | null,"country_id": string,"created_at": string,"created_by": string,"desired_study_field_id": string | null,"email": string | null,"first_name": string,"id": string,"last_name": string,"level_id": string,"name_ar": string | null,"note": string | null,"passport_expiry": string | null,"passport_number": string | null,"phone": string | null,"photo_path": string | null,"registered_on": string,"search_text": string | null,"status": Database["public"]['Enums']["student_file_status"],"study_path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"agency_id"?: string,"application_email"?: string | null,"assigned_to": string,"completed_at"?: string | null,"country_id": string,"created_at"?: string,"created_by": string,"desired_study_field_id"?: string | null,"email"?: string | null,"first_name": string,"id"?: string,"last_name": string,"level_id": string,"name_ar"?: string | null,"note"?: string | null,"passport_expiry"?: string | null,"passport_number"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"registered_on"?: string,"search_text"?: never,"status"?: Database["public"]['Enums']["student_file_status"],"study_path"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"agency_id"?: string,"application_email"?: string | null,"assigned_to"?: string,"completed_at"?: string | null,"country_id"?: string,"created_at"?: string,"created_by"?: string,"desired_study_field_id"?: string | null,"email"?: string | null,"first_name"?: string,"id"?: string,"last_name"?: string,"level_id"?: string,"name_ar"?: string | null,"note"?: string | null,"passport_expiry"?: string | null,"passport_number"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"registered_on"?: string,"search_text"?: never,"status"?: Database["public"]['Enums']["student_file_status"],"study_path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_desired_study_field_fkey"
      columns: ["desired_study_field_id"]
isOneToOne: false
      referencedRelation: "study_fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    }
                  ]
                },"study_field_aliases": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"study_field_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"study_field_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"study_field_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "study_field_aliases_study_field_id_fkey"
      columns: ["study_field_id"]
isOneToOne: false
      referencedRelation: "study_fields"
      referencedColumns: ["id"]
    }
                  ]
                },"study_fields": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name_ar": string,"name_en": string,"name_fr": string,"parent_id": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar": string,"name_en": string,"name_fr": string,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"name_en"?: string,"name_fr"?: string,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "study_fields_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "study_fields"
      referencedColumns: ["id"]
    }
                  ]
                },"super_admins": {
                  Row: {
                    "created_at": string,"email": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sync_runs": {
                  Row: {
                    "agency_id": string,"created_at": string,"error": string | null,"failed": number,"fetched": number,"finished_at": string | null,"id": string,"last_uid": number | null,"matched": number,"pruned": number,"restricted": number,"started_at": string,"status": string,"summarised": number,"triggered_by": string | null,"uid_validity": number | null,"unmatched": number
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string,"created_at"?: string,"error"?: string | null,"failed"?: number,"fetched"?: number,"finished_at"?: string | null,"id"?: string,"last_uid"?: number | null,"matched"?: number,"pruned"?: number,"restricted"?: number,"started_at"?: string,"status"?: string,"summarised"?: number,"triggered_by"?: string | null,"uid_validity"?: number | null,"unmatched"?: number
                  }
                  Update: {
                    "agency_id"?: string,"created_at"?: string,"error"?: string | null,"failed"?: number,"fetched"?: number,"finished_at"?: string | null,"id"?: string,"last_uid"?: number | null,"matched"?: number,"pruned"?: number,"restricted"?: number,"started_at"?: string,"status"?: string,"summarised"?: number,"triggered_by"?: string | null,"uid_validity"?: number | null,"unmatched"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sync_runs_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_runs_triggered_by_fkey"
      columns: ["triggered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_center_details": {
                  Row: {
                    "accepts_non_eu": string,"accommodation_help": boolean | null,"age_requirement": string | null,"created_at": string,"edited_by_human": boolean,"entrance_selection": string | null,"language_level": string | null,"last_checked_on": string | null,"minimum_diploma": string | null,"name_en": string | null,"ownership": string | null,"recognition": string | null,"related_university_id": string | null,"source_urls": (string)[],"state_recognised": boolean | null,"student_visa": string,"university_id": string,"updated_at": string,"visa_notes": string | null,"visa_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_non_eu"?: string,"accommodation_help"?: boolean | null,"age_requirement"?: string | null,"created_at"?: string,"edited_by_human"?: boolean,"entrance_selection"?: string | null,"language_level"?: string | null,"last_checked_on"?: string | null,"minimum_diploma"?: string | null,"name_en"?: string | null,"ownership"?: string | null,"recognition"?: string | null,"related_university_id"?: string | null,"source_urls"?: (string)[],"state_recognised"?: boolean | null,"student_visa"?: string,"university_id": string,"updated_at"?: string,"visa_notes"?: string | null,"visa_type"?: string | null
                  }
                  Update: {
                    "accepts_non_eu"?: string,"accommodation_help"?: boolean | null,"age_requirement"?: string | null,"created_at"?: string,"edited_by_human"?: boolean,"entrance_selection"?: string | null,"language_level"?: string | null,"last_checked_on"?: string | null,"minimum_diploma"?: string | null,"name_en"?: string | null,"ownership"?: string | null,"recognition"?: string | null,"related_university_id"?: string | null,"source_urls"?: (string)[],"state_recognised"?: boolean | null,"student_visa"?: string,"university_id"?: string,"updated_at"?: string,"visa_notes"?: string | null,"visa_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_center_details_related_university_id_fkey"
      columns: ["related_university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_center_details_university_id_fkey"
      columns: ["university_id"]
isOneToOne: true
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"universities": {
                  Row: {
                    "accepts_tunisian": boolean,"agency_id": string | null,"application_url": string | null,"city": string | null,"contact_email": string | null,"country_id": string,"created_at": string,"created_by": string | null,"default_fee_amount": number | null,"doctorate_how_to_apply": string | null,"doctorate_language_requirement": string | null,"email_domains": (string)[],"fee_currency": string | null,"how_to_apply": string | null,"id": string,"is_active": boolean,"is_free": boolean,"kind": string,"language_requirement": string | null,"last_checked_at": string | null,"name": string,"notes": string | null,"offers_doctorate": boolean,"phone": string | null,"region": string | null,"required_documents": NonNullable<Json>,"search_text": string,"source": string | null,"source_key": string | null,"teaching_languages": (string)[],"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_tunisian"?: boolean,"agency_id"?: string | null,"application_url"?: string | null,"city"?: string | null,"contact_email"?: string | null,"country_id": string,"created_at"?: string,"created_by"?: string | null,"default_fee_amount"?: number | null,"doctorate_how_to_apply"?: string | null,"doctorate_language_requirement"?: string | null,"email_domains"?: (string)[],"fee_currency"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"is_free"?: boolean,"kind"?: string,"language_requirement"?: string | null,"last_checked_at"?: string | null,"name": string,"notes"?: string | null,"offers_doctorate"?: boolean,"phone"?: string | null,"region"?: string | null,"required_documents"?: NonNullable<Json>,"search_text"?: string,"source"?: string | null,"source_key"?: string | null,"teaching_languages"?: (string)[],"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "accepts_tunisian"?: boolean,"agency_id"?: string | null,"application_url"?: string | null,"city"?: string | null,"contact_email"?: string | null,"country_id"?: string,"created_at"?: string,"created_by"?: string | null,"default_fee_amount"?: number | null,"doctorate_how_to_apply"?: string | null,"doctorate_language_requirement"?: string | null,"email_domains"?: (string)[],"fee_currency"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"is_free"?: boolean,"kind"?: string,"language_requirement"?: string | null,"last_checked_at"?: string | null,"name"?: string,"notes"?: string | null,"offers_doctorate"?: boolean,"phone"?: string | null,"region"?: string | null,"required_documents"?: NonNullable<Json>,"search_text"?: string,"source"?: string | null,"source_key"?: string | null,"teaching_languages"?: (string)[],"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "universities_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "universities_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "universities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"university_contacts": {
                  Row: {
                    "country_id": string | null,"created_at": string,"created_by_ai": boolean,"email": string | null,"email_domain": string | null,"first_seen_at": string,"id": string,"is_active": boolean,"last_seen_at": string,"office": string | null,"person_name": string | null,"phone": string | null,"role": string | null,"scholarship_id": string | null,"source_email_id": string | null,"times_seen": number,"university_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country_id"?: string | null,"created_at"?: string,"created_by_ai"?: boolean,"email"?: string | null,"email_domain"?: string | null,"first_seen_at"?: string,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string,"office"?: string | null,"person_name"?: string | null,"phone"?: string | null,"role"?: string | null,"scholarship_id"?: string | null,"source_email_id"?: string | null,"times_seen"?: number,"university_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "country_id"?: string | null,"created_at"?: string,"created_by_ai"?: boolean,"email"?: string | null,"email_domain"?: string | null,"first_seen_at"?: string,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string,"office"?: string | null,"person_name"?: string | null,"phone"?: string | null,"role"?: string | null,"scholarship_id"?: string | null,"source_email_id"?: string | null,"times_seen"?: number,"university_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_contacts_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_contacts_scholarship_id_fkey"
      columns: ["scholarship_id"]
isOneToOne: false
      referencedRelation: "scholarships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_contacts_source_email_id_fkey"
      columns: ["source_email_id"]
isOneToOne: false
      referencedRelation: "emails"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_contacts_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"university_document_types": {
                  Row: {
                    "document_type_id": string,"id": string,"level_id": string | null,"needs_translation": boolean,"note": string | null,"sort_order": number,"university_id": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "document_type_id": string,"id"?: string,"level_id"?: string | null,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"university_id": string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "document_type_id"?: string,"id"?: string,"level_id"?: string | null,"needs_translation"?: boolean,"note"?: string | null,"sort_order"?: number,"university_id"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_document_types_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_document_types_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_document_types_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_document_types_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"university_favourites": {
                  Row: {
                    "created_at": string,"university_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"university_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"university_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_favourites_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_favourites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"university_levels": {
                  Row: {
                    "level_id": string,"university_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "level_id": string,"university_id": string
                  }
                  Update: {
                    "level_id"?: string,"university_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_levels_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_levels_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"university_programs": {
                  Row: {
                    "agency_id": string | null,"application_deadline_text": string | null,"created_at": string,"diploma_name": string | null,"duration_months": number | null,"eqf_level": number | null,"fee_amount": number | null,"fee_currency": string | null,"id": string,"intake_months": (number)[] | null,"is_active": boolean,"is_apprenticeship": boolean | null,"is_free": boolean,"level_id": string | null,"name": string,"notes": string | null,"source_key": string | null,"study_field_id": string | null,"teaching_language": string | null,"tuition_text": string | null,"university_id": string,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string | null,"application_deadline_text"?: string | null,"created_at"?: string,"diploma_name"?: string | null,"duration_months"?: number | null,"eqf_level"?: number | null,"fee_amount"?: number | null,"fee_currency"?: string | null,"id"?: string,"intake_months"?: (number)[] | null,"is_active"?: boolean,"is_apprenticeship"?: boolean | null,"is_free"?: boolean,"level_id"?: string | null,"name": string,"notes"?: string | null,"source_key"?: string | null,"study_field_id"?: string | null,"teaching_language"?: string | null,"tuition_text"?: string | null,"university_id": string,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "agency_id"?: string | null,"application_deadline_text"?: string | null,"created_at"?: string,"diploma_name"?: string | null,"duration_months"?: number | null,"eqf_level"?: number | null,"fee_amount"?: number | null,"fee_currency"?: string | null,"id"?: string,"intake_months"?: (number)[] | null,"is_active"?: boolean,"is_apprenticeship"?: boolean | null,"is_free"?: boolean,"level_id"?: string | null,"name"?: string,"notes"?: string | null,"source_key"?: string | null,"study_field_id"?: string | null,"teaching_language"?: string | null,"tuition_text"?: string | null,"university_id"?: string,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_programs_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_programs_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "levels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_programs_study_field_id_fkey"
      columns: ["study_field_id"]
isOneToOne: false
      referencedRelation: "study_fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_programs_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"university_reports": {
                  Row: {
                    "created_at": string,"handled_at": string | null,"handled_by": string | null,"id": string,"message": string,"reported_by": string,"status": string,"university_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message": string,"reported_by": string,"status"?: string,"university_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message"?: string,"reported_by"?: string,"status"?: string,"university_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_reports_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_reports_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_reports_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"university_study_fields": {
                  Row: {
                    "id": string,"source_label": string | null,"study_field_id": string,"university_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"source_label"?: string | null,"study_field_id": string,"university_id": string
                  }
                  Update: {
                    "id"?: string,"source_label"?: string | null,"study_field_id"?: string,"university_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_study_fields_study_field_id_fkey"
      columns: ["study_field_id"]
isOneToOne: false
      referencedRelation: "study_fields"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_study_fields_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"university_translations": {
                  Row: {
                    "how_to_apply": string | null,"id": string,"language_requirement": string | null,"locale": string,"model": string | null,"required_documents": (string)[] | null,"source_hash": string,"translated_at": string,"translated_by": string | null,"university_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "how_to_apply"?: string | null,"id"?: string,"language_requirement"?: string | null,"locale": string,"model"?: string | null,"required_documents"?: (string)[] | null,"source_hash": string,"translated_at"?: string,"translated_by"?: string | null,"university_id": string
                  }
                  Update: {
                    "how_to_apply"?: string | null,"id"?: string,"language_requirement"?: string | null,"locale"?: string,"model"?: string | null,"required_documents"?: (string)[] | null,"source_hash"?: string,"translated_at"?: string,"translated_by"?: string | null,"university_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "university_translations_translated_by_fkey"
      columns: ["translated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "university_translations_university_id_fkey"
      columns: ["university_id"]
isOneToOne: false
      referencedRelation: "universities"
      referencedColumns: ["id"]
    }
                  ]
                },"visa_requirements": {
                  Row: {
                    "applies_to": string | null,"applies_to_levels": (string)[] | null,"country_id": string,"created_at": string,"document_type_id": string,"id": string,"last_checked_at": string | null,"legalisation_or_apostille": boolean | null,"needs_translation": boolean,"notes": string | null,"sort_order": number,"source": string | null,"source_label": string | null,"updated_at": string,"visa_type": string,"visa_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to"?: string | null,"applies_to_levels"?: (string)[] | null,"country_id": string,"created_at"?: string,"document_type_id": string,"id"?: string,"last_checked_at"?: string | null,"legalisation_or_apostille"?: boolean | null,"needs_translation"?: boolean,"notes"?: string | null,"sort_order"?: number,"source"?: string | null,"source_label"?: string | null,"updated_at"?: string,"visa_type": string,"visa_type_id": string
                  }
                  Update: {
                    "applies_to"?: string | null,"applies_to_levels"?: (string)[] | null,"country_id"?: string,"created_at"?: string,"document_type_id"?: string,"id"?: string,"last_checked_at"?: string | null,"legalisation_or_apostille"?: boolean | null,"needs_translation"?: boolean,"notes"?: string | null,"sort_order"?: number,"source"?: string | null,"source_label"?: string | null,"updated_at"?: string,"visa_type"?: string,"visa_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visa_requirements_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_requirements_document_type_id_fkey"
      columns: ["document_type_id"]
isOneToOne: false
      referencedRelation: "document_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_requirements_visa_type_id_fkey"
      columns: ["visa_type_id"]
isOneToOne: false
      referencedRelation: "visa_types"
      referencedColumns: ["id"]
    }
                  ]
                },"visa_scholarship_reports": {
                  Row: {
                    "created_at": string,"handled_at": string | null,"handled_by": string | null,"id": string,"message": string,"reported_by": string,"scholarship_id": string | null,"status": string,"updated_at": string,"visa_type_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message": string,"reported_by": string,"scholarship_id"?: string | null,"status"?: string,"updated_at"?: string,"visa_type_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message"?: string,"reported_by"?: string,"scholarship_id"?: string | null,"status"?: string,"updated_at"?: string,"visa_type_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visa_scholarship_reports_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_scholarship_reports_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_scholarship_reports_scholarship_id_fkey"
      columns: ["scholarship_id"]
isOneToOne: false
      referencedRelation: "scholarships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_scholarship_reports_visa_type_id_fkey"
      columns: ["visa_type_id"]
isOneToOne: false
      referencedRelation: "visa_types"
      referencedColumns: ["id"]
    }
                  ]
                },"visa_types": {
                  Row: {
                    "after_arrival": string | null,"country_id": string,"created_at": string,"docs_source_visa_type_id": string | null,"financial_requirement": string | null,"how_to_apply": string | null,"id": string,"is_active": boolean,"last_checked_at": string | null,"notes": string | null,"other_fees": string | null,"processing_time": string | null,"raw_required_documents": NonNullable<Json>,"source": string | null,"source_urls": NonNullable<Json>,"updated_at": string,"visa_fee": string | null,"visa_name": string | null,"visa_type": string,"where_to_apply": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "after_arrival"?: string | null,"country_id": string,"created_at"?: string,"docs_source_visa_type_id"?: string | null,"financial_requirement"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"last_checked_at"?: string | null,"notes"?: string | null,"other_fees"?: string | null,"processing_time"?: string | null,"raw_required_documents"?: NonNullable<Json>,"source"?: string | null,"source_urls"?: NonNullable<Json>,"updated_at"?: string,"visa_fee"?: string | null,"visa_name"?: string | null,"visa_type": string,"where_to_apply"?: string | null
                  }
                  Update: {
                    "after_arrival"?: string | null,"country_id"?: string,"created_at"?: string,"docs_source_visa_type_id"?: string | null,"financial_requirement"?: string | null,"how_to_apply"?: string | null,"id"?: string,"is_active"?: boolean,"last_checked_at"?: string | null,"notes"?: string | null,"other_fees"?: string | null,"processing_time"?: string | null,"raw_required_documents"?: NonNullable<Json>,"source"?: string | null,"source_urls"?: NonNullable<Json>,"updated_at"?: string,"visa_fee"?: string | null,"visa_name"?: string | null,"visa_type"?: string,"where_to_apply"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visa_types_country_id_fkey"
      columns: ["country_id"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visa_types_docs_source_visa_type_id_fkey"
      columns: ["docs_source_visa_type_id"]
isOneToOne: false
      referencedRelation: "visa_types"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_align_sibling_doc_status":
{ Args: { "p_rejection_reason": string,"p_rejection_visible": boolean,"p_source_status": Database["public"]['Enums']["document_status"],"p_target_doc_id": string }; Returns: undefined
                           },
"_build_portal_applications_payload":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"_build_portal_documents_payload":
{ Args: { "p_allow_files": boolean,"p_student_id": string }; Returns: Json
                           },
"_build_portal_home_payload":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"_build_portal_payments_payload":
{ Args: { "p_allow_payments": boolean,"p_student_id": string }; Returns: Json
                           },
"_build_portal_profile_payload":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"_build_portal_visa_payload":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"_check_and_log_ai_budget_thresholds":
{ Args: { "p_actor_id": string }; Returns: undefined
                           },
"_copy_missing_file_links":
{ Args: { "p_source_doc_id": string,"p_target_doc_id": string }; Returns: number
                           },
"_dashboard_core_payload":
{ Args: { "p_only_uid"?: string }; Returns: Json
                           },
"_list_public_tables":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"_match_filtered_student":
{ Args: { "p_app_status"?: string,"p_assigned_to"?: string,"p_country_id"?: string,"p_field_id"?: string,"p_has_scholarship"?: boolean,"p_has_visa"?: boolean,"p_level_id"?: string,"p_missing_docs"?: boolean,"p_month"?: number,"p_owed_days"?: number,"p_owed_only"?: boolean,"p_passport_expiring"?: boolean,"p_q"?: string,"p_scholarship_id"?: string,"p_status"?: Database["public"]['Enums']["student_file_status"],"p_student_id": string,"p_tab"?: string,"p_university_id"?: string,"p_visa_status"?: Database["public"]['Enums']["student_file_status"],"p_year"?: number }; Returns: boolean
                           },
"_notify_student_stakeholders":
{ Args: { "p_body": string,"p_dedupe_prefix": string,"p_exclude_user_id"?: string,"p_is_important": boolean,"p_link": string,"p_student_id": string,"p_title": string,"p_type": string }; Returns: number
                           },
"_portal_agency_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"_portal_bool_setting":
{ Args: { "p_key": string }; Returns: boolean
                           },
"_portal_bool_setting_for_agency":
{ Args: { "p_agency_id": string,"p_key": string }; Returns: boolean
                           },
"_portal_text_setting":
{ Args: { "p_key": string }; Returns: string
                           },
"_portal_text_setting_for_agency":
{ Args: { "p_agency_id": string,"p_key": string }; Returns: string
                           },
"_read_ai_monthly_budget_usd":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"_stats_applications":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_institution_kind"?: string,"p_level_id": string,"p_start": string }; Returns: Json
                           },
"_stats_documents":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_level_id": string,"p_start": string }; Returns: Json
                           },
"_stats_finance":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_level_id": string,"p_start": string }; Returns: Json
                           },
"_stats_overview":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_level_id": string,"p_prev_end": string,"p_prev_start": string,"p_start": string }; Returns: Json
                           },
"_stats_team":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_level_id": string,"p_start": string }; Returns: Json
                           },
"_stats_visa_scholarships":
{ Args: { "p_assigned_to": string,"p_country_id": string,"p_end": string,"p_level_id": string,"p_start": string }; Returns: Json
                           },
"add_manual_student_document":
{ Args: { "p_document_type_id": string,"p_is_required"?: boolean,"p_needs_translation"?: boolean,"p_note"?: string,"p_student_file_id": string,"p_year_label"?: string }; Returns: string
                           },
"add_yearly_student_document":
{ Args: { "p_document_type_id": string,"p_student_file_id": string,"p_year_label": string }; Returns: string
                           },
"ai_apply_application_status":
{ Args: { "p_application_id": string,"p_confidence": number,"p_email_id": string,"p_model": string,"p_new_status": string }; Returns: string
                           },
"apply_scholarship_requirements_to_open_files":
{ Args: { "p_dry_run"?: boolean,"p_scholarship_id": string }; Returns: Json
                           },
"apply_visa_requirements_to_open_files":
{ Args: { "p_dry_run"?: boolean,"p_visa_type_id": string }; Returns: Json
                           },
"assign_visa_type_to_student_file":
{ Args: { "p_student_file_id": string,"p_visa_type_id": string }; Returns: undefined
                           },
"assistant_agency_stats":
{ Args: { "p_country_code"?: string,"p_field_code"?: string,"p_from"?: string,"p_group_by"?: string,"p_level_code"?: string,"p_status"?: string,"p_to"?: string }; Returns: Json
                           },
"assistant_refusal_patterns":
{ Args: { "p_country_code"?: string,"p_from"?: string,"p_to"?: string,"p_university_id"?: string }; Returns: Json
                           },
"assistant_similar_cases":
{ Args: { "p_limit"?: number,"p_student_id": string }; Returns: Json
                           },
"assistant_student_history":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"build_student_search_text":
{ Args: { "p_application_email": string,"p_email": string,"p_first_name": string,"p_last_name": string,"p_name_ar": string,"p_passport_number": string,"p_phone": string }; Returns: string
                           },
"can_edit_student":
{ Args: { "target_student_id": string }; Returns: boolean
                           },
"can_read_student_bucket_object":
{ Args: { "object_name": string }; Returns: boolean
                           },
"can_write_student_bucket_object":
{ Args: { "check_parent"?: boolean,"object_name": string }; Returns: boolean
                           },
"check_and_record_login_attempt":
{ Args: { "p_key_hash": string,"p_lock_seconds"?: number,"p_max_attempts"?: number,"p_window_seconds"?: number }; Returns: Json
                           },
"complete_password_change":
{ Args: { "target_user_id": string }; Returns: undefined
                           },
"copy_requirements":
{ Args: { "p_mode": string,"p_source_country_id": string,"p_source_level_id": string,"p_targets": Json }; Returns: Json
                           },
"create_inline_document_type":
{ Args: { "p_is_sensitive"?: boolean,"p_name_ar": string,"p_name_en": string,"p_name_fr": string,"p_one_per_year"?: boolean }; Returns: string
                           },
"create_scholarship_student_file":
{ Args: { "p_scholarship_id": string,"p_student_id": string }; Returns: string
                           },
"create_visa_student_file":
{ Args: { "p_student_id": string,"p_visa_type_id": string }; Returns: string
                           },
"current_agency_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_manual_student_document":
{ Args: { "p_student_document_id": string }; Returns: undefined
                           },
"effective_requirements":
{ Args: { "p_agency_id"?: string,"p_country_id": string,"p_level_id": string,"p_study_path"?: string }; Returns: {
              "document_code": string,"document_type_id": string,"is_sensitive": boolean,"name_ar": string,"name_en": string,"name_fr": string,"needs_translation": boolean,"note": string,"one_per_year": boolean,"origin": string,"sort_order": number
            }[]
                           },
"export_students_csv":
{ Args: { "p_app_status"?: string,"p_assigned_to"?: string,"p_country_id"?: string,"p_field_id"?: string,"p_has_scholarship"?: boolean,"p_has_visa"?: boolean,"p_level_id"?: string,"p_missing_docs"?: boolean,"p_month"?: number,"p_owed_days"?: number,"p_owed_only"?: boolean,"p_passport_expiring"?: boolean,"p_q"?: string,"p_scholarship_id"?: string,"p_status"?: Database["public"]['Enums']["student_file_status"],"p_study_path"?: string,"p_tab"?: string,"p_university_id"?: string,"p_visa_status"?: Database["public"]['Enums']["student_file_status"],"p_year"?: number }; Returns: {
              "application_email": string,"assigned_to_name": string,"country_code": string,"country_name_ar": string,"country_name_en": string,"country_name_fr": string,"email": string,"field_name_ar": string,"field_name_en": string,"field_name_fr": string,"first_name": string,"id": string,"last_name": string,"level_name_ar": string,"level_name_en": string,"level_name_fr": string,"masked_passport": string,"name_ar": string,"passport_expiry": string,"phone": string,"registered_on": string,"status": Database["public"]['Enums']["student_file_status"],"study_path": string
            }[]
                           },
"extract_phone_digits":
{ Args: { "input": string }; Returns: string
                           },
"find_student_duplicates":
{ Args: { "p_application_email"?: string,"p_email"?: string,"p_exclude_student_id"?: string,"p_first_name"?: string,"p_last_name"?: string,"p_name_ar"?: string,"p_passport_number"?: string,"p_phone"?: string }; Returns: {
              "country_id": string,"first_name": string,"id": string,"last_name": string,"level_id": string,"match_reasons": (string)[],"name_ar": string,"status": Database["public"]['Enums']["student_file_status"]
            }[]
                           },
"get_admin_ai_usage_summary":
{ Args: { "p_month"?: string }; Returns: Json
                           },
"get_admin_dashboard_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_admin_system_health_totals":
{ Args: { "p_end": string,"p_start": string }; Returns: Json
                           },
"get_ai_monthly_spend_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_employee_dashboard_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_passport_warning_months":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_statistics_data":
{ Args: { "p_assigned_to"?: string,"p_country_id"?: string,"p_end"?: string,"p_institution_kind"?: string,"p_level_id"?: string,"p_prev_end"?: string,"p_prev_start"?: string,"p_start"?: string,"p_tab"?: string }; Returns: Json
                           },
"get_student_credential_summary":
{ Args: { "p_student_id": string }; Returns: {
              "email": string,"has_credentials": boolean,"updated_at": string,"updated_by": string,"updated_by_name": string
            }[]
                           },
"get_training_centres_home":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_university_agency_stats":
{ Args: { "p_university_id": string }; Returns: Json
                           },
"is_active_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_sensitive_document_type":
{ Args: { "p_document_type_id": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_valid_fee_receipt_path":
{ Args: { "object_name": string }; Returns: boolean
                           },
"is_valid_student_file_path":
{ Args: { "object_name": string }; Returns: boolean
                           },
"is_valid_student_form_path":
{ Args: { "object_name": string }; Returns: boolean
                           },
"is_valid_student_photo_path":
{ Args: { "object_name": string }; Returns: boolean
                           },
"log_activity":
{ Args: { "p_action": string,"p_details"?: Json,"p_entity": string,"p_entity_id"?: string,"p_student_id"?: string }; Returns: undefined
                           },
"mark_requirement_list_verified":
{ Args: { "p_country_id"?: string,"p_level_id"?: string,"p_list_kind": string,"p_scholarship_id"?: string,"p_verified"?: boolean,"p_visa_type_id"?: string }; Returns: undefined
                           },
"mask_sensitive_text":
{ Args: { "p_val": string }; Returns: string
                           },
"match_students_by_name":
{ Args: { "p_limit"?: number,"p_name": string }; Returns: {
              "first_name": string,"id": string,"last_name": string,"name_ar": string,"passport_number": string
            }[]
                           },
"match_students_by_passport":
{ Args: { "p_limit"?: number,"p_tokens": (string)[] }; Returns: {
              "first_name": string,"id": string,"last_name": string,"name_ar": string,"passport_number": string
            }[]
                           },
"match_students_by_reference":
{ Args: { "p_limit"?: number,"p_tokens": (string)[] }; Returns: {
              "application_id": string,"matched_ref": string,"student_id": string
            }[]
                           },
"merge_universities":
{ Args: { "p_source_id": string,"p_target_id": string }; Returns: undefined
                           },
"mutate_student_note_item":
{ Args: { "p_due_date"?: string,"p_item_id": string,"p_kind"?: string,"p_op": string,"p_student_id": string,"p_text"?: string }; Returns: Json
                           },
"normalize_passport_token":
{ Args: { "input": string }; Returns: string
                           },
"normalize_phone_digits":
{ Args: { "input": string }; Returns: string
                           },
"normalize_search_text":
{ Args: { "input": string }; Returns: string
                           },
"portal_complete_document_upload":
{ Args: { "p_mime_type": string,"p_original_name": string,"p_size": number,"p_storage_path": string,"p_student_document_id": string,"p_user_id": string }; Returns: Json
                           },
"portal_complete_password_change":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"portal_get_applications":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_documents":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_file_access":
{ Args: { "p_file_id": string,"p_user_id": string }; Returns: Json
                           },
"portal_get_home":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_payments":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_profile":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_session":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_get_visa":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_prepare_document_upload":
{ Args: { "p_mime_type": string,"p_size": number,"p_student_document_id": string,"p_user_id": string }; Returns: Json
                           },
"provision_new_agency_defaults":
{ Args: { "p_agency_id": string }; Returns: undefined
                           },
"read_student_credential_encrypted":
{ Args: { "p_student_id": string }; Returns: {
              "auth_tag": string,"email": string,"encrypted_password": string,"iv": string
            }[]
                           },
"recompute_student_file_status":
{ Args: { "target_file_id": string }; Returns: undefined
                           },
"recompute_student_status":
{ Args: { "target_student_id": string }; Returns: undefined
                           },
"record_ai_usage":
{ Args: { "p_cached_tokens"?: number,"p_cost_usd"?: number,"p_feature": string,"p_input_tokens"?: number,"p_model": string,"p_off_topic"?: boolean,"p_output_tokens"?: number,"p_user_id"?: string }; Returns: string
                           },
"record_student_notes_failure":
{ Args: { "p_attempts": number,"p_error": string,"p_failed_activity_at": string,"p_student_id": string }; Returns: undefined
                           },
"release_job_lock":
{ Args: { "p_job_name": string,"p_owner_token": string }; Returns: boolean
                           },
"require_active_portal_student":
{ Args: { "p_allow_must_change"?: boolean }; Returns: string
                           },
"reset_login_attempts":
{ Args: { "p_key_hash": string }; Returns: undefined
                           },
"reuse_student_document_files":
{ Args: { "p_source_student_document_id": string,"p_target_student_document_id": string }; Returns: number
                           },
"safe_delete_document_type":
{ Args: { "p_document_type_id": string }; Returns: undefined
                           },
"save_application_documents":
{ Args: { "p_application_id": string,"p_document_type_ids": (string)[] }; Returns: undefined
                           },
"save_base_requirements":
{ Args: { "p_items": Json }; Returns: Json
                           },
"save_country_level_requirements":
{ Args: { "p_country_id": string,"p_items": Json,"p_level_id": string }; Returns: Json
                           },
"save_scholarship_requirements_list":
{ Args: { "p_items": Json,"p_scholarship_id": string }; Returns: Json
                           },
"save_student_notes_ai_merge":
{ Args: { "p_ai_items": Json,"p_last_email_activity_at": string,"p_last_email_received_at": string,"p_student_id": string }; Returns: number
                           },
"save_university_level_documents":
{ Args: { "p_items": Json,"p_level_id": string,"p_mark_verified"?: boolean,"p_university_id": string }; Returns: Json
                           },
"save_visa_requirements_list":
{ Args: { "p_items": Json,"p_visa_type_id": string }; Returns: Json
                           },
"search_catalog_for_assistant":
{ Args: { "p_country_code"?: string,"p_field_code"?: string,"p_level_code"?: string,"p_limit"?: number,"p_offers_doctorate"?: boolean,"p_program_query"?: string,"p_query"?: string,"p_teaching_language"?: string }; Returns: {
              "agency_accepted": number,"agency_pending": number,"agency_refused": number,"agency_total": number,"agency_withdrawn": number,"application_url": string,"city": string,"country_code": string,"country_name_fr": string,"default_fee_amount": number,"fee_currency": string,"how_to_apply": string,"id": string,"is_free": boolean,"language_requirement": string,"matching_programs": Json,"name": string,"offers_doctorate": boolean,"required_documents": Json,"teaching_languages": (string)[]
            }[]
                           },
"search_emails_fts":
{ Args: { "p_limit"?: number,"p_query": string,"p_student_id"?: string }; Returns: {
              "category": string,"id": string,"importance": number,"received_at": string,"sender": string,"student_id": string,"subject": string,"summary": string
            }[]
                           },
"search_students":
{ Args: { "p_app_status"?: string,"p_assigned_to"?: string,"p_country_id"?: string,"p_field_id"?: string,"p_has_scholarship"?: boolean,"p_has_visa"?: boolean,"p_level_id"?: string,"p_missing_docs"?: boolean,"p_month"?: number,"p_owed_days"?: number,"p_owed_only"?: boolean,"p_page"?: number,"p_page_size"?: number,"p_passport_expiring"?: boolean,"p_q"?: string,"p_scholarship_id"?: string,"p_status"?: Database["public"]['Enums']["student_file_status"],"p_study_path"?: string,"p_tab"?: string,"p_university_id"?: string,"p_visa_status"?: Database["public"]['Enums']["student_file_status"],"p_year"?: number }; Returns: Json
                           },
"search_training_centres":
{ Args: { "p_accepts_non_eu"?: string,"p_apprenticeship"?: boolean,"p_city_or_region"?: string,"p_country_code"?: string,"p_field_code"?: string,"p_ownership"?: string,"p_page"?: number,"p_page_size"?: number,"p_q"?: string,"p_show_inactive"?: boolean,"p_student_visa"?: string,"p_teaching_lang"?: string }; Returns: Json
                           },
"search_training_centres_for_assistant":
{ Args: { "p_accepts_non_eu"?: string,"p_apprenticeship"?: boolean,"p_country_code"?: string,"p_field_code"?: string,"p_limit"?: number,"p_ownership"?: string,"p_query"?: string,"p_student_visa"?: string,"p_teaching_language"?: string }; Returns: {
              "accepts_non_eu": string,"agency_accepted": number,"agency_refused": number,"agency_total": number,"city": string,"country_code": string,"country_name_fr": string,"id": string,"language_level": string,"matching_programs": Json,"minimum_diploma": string,"name": string,"ownership": string,"state_recognised": boolean,"student_visa": string,"website_url": string
            }[]
                           },
"set_student_archive_state":
{ Args: { "p_archived": boolean,"p_student_id": string }; Returns: Database["public"]['Enums']["student_file_status"]
                           },
"set_student_document_excluded":
{ Args: { "p_excluded": boolean,"p_reason"?: string,"p_student_document_id": string }; Returns: undefined
                           },
"split_visa_shared_document_list":
{ Args: { "p_visa_type_id": string }; Returns: Json
                           },
"staff_preview_student_portal":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"sync_application_file_to_effective":
{ Args: { "p_country_id": string,"p_level_id": string,"p_student_file_id": string,"p_student_id": string,"p_study_path"?: string }; Returns: undefined
                           },
"toggle_agency_hidden_catalog_item":
{ Args: { "p_entity_id": string,"p_entity_type": string,"p_hidden": boolean }; Returns: undefined
                           },
"try_acquire_job_lock":
{ Args: { "p_job_name": string,"p_owner_token": string,"p_ttl_seconds"?: number }; Returns: boolean
                           },
"undo_email_ai_change":
{ Args: { "p_change_id": string }; Returns: Json
                           },
"update_student_document_settings":
{ Args: { "p_is_required": boolean,"p_needs_translation": boolean,"p_note"?: string,"p_student_document_id": string }; Returns: undefined
                           },
"upsert_student_credential":
{ Args: { "p_auth_tag": string,"p_email": string,"p_encrypted_password": string,"p_iv": string,"p_student_id": string }; Returns: string
                           },
"visa_requirement_level_mode":
{ Args: { "p_applies_to": string,"p_applies_to_levels": (string)[],"p_level_code": string }; Returns: string
                           }
          }
          Enums: {
            "document_file_kind": "original"|"translation","document_status": "missing"|"received"|"to_translate"|"translated"|"validated"|"rejected","staff_role": "admin"|"employee","student_file_status": "open"|"completed"|"archived"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "document_file_kind": ["original", "translation"],"document_status": ["missing", "received", "to_translate", "translated", "validated", "rejected"],"staff_role": ["admin", "employee"],"student_file_status": ["open", "completed", "archived"]
          }
        }
} as const
