export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      action_items: {
        Row: {
          acknowledged_at: string | null
          assignee_email: string
          assignee_member_id: string
          assignee_name: string
          body: string
          completed_at: string | null
          completion_note: string | null
          context_label: string | null
          created_at: string
          due_date: string | null
          due_date_source: string | null
          id: string
          linked_object_id: string | null
          linked_object_type: Database["public"]["Enums"]["object_type"] | null
          message_id: string
          project_id: string
          raised_by: string | null
          raised_by_name: string
          response: string | null
          response_message_id: string | null
          status: Database["public"]["Enums"]["action_item_status"]
        }
        Insert: {
          acknowledged_at?: string | null
          assignee_email: string
          assignee_member_id: string
          assignee_name: string
          body: string
          completed_at?: string | null
          completion_note?: string | null
          context_label?: string | null
          created_at?: string
          due_date?: string | null
          due_date_source?: string | null
          id?: string
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          message_id: string
          project_id: string
          raised_by?: string | null
          raised_by_name: string
          response?: string | null
          response_message_id?: string | null
          status?: Database["public"]["Enums"]["action_item_status"]
        }
        Update: {
          acknowledged_at?: string | null
          assignee_email?: string
          assignee_member_id?: string
          assignee_name?: string
          body?: string
          completed_at?: string | null
          completion_note?: string | null
          context_label?: string | null
          created_at?: string
          due_date?: string | null
          due_date_source?: string | null
          id?: string
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          message_id?: string
          project_id?: string
          raised_by?: string | null
          raised_by_name?: string
          response?: string | null
          response_message_id?: string | null
          status?: Database["public"]["Enums"]["action_item_status"]
        }
        Relationships: [
          {
            foreignKeyName: "action_items_assignee_member_id_fkey"
            columns: ["assignee_member_id"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_items_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_items_response_message_id_fkey"
            columns: ["response_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      action_permissions: {
        Row: {
          action_key: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          action_key: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          action_key?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: []
      }
      agent_notes: {
        Row: {
          audience: string
          body: string
          created_at: string
          dedupe_key: string | null
          id: string
          kind: string
          object_id: string | null
          object_number: string | null
          object_type: Database["public"]["Enums"]["object_type"] | null
          project_id: string
          proposals: Json
          refs: Json
          source_event_id: string | null
          suggestion: string | null
          title: string
        }
        Insert: {
          audience?: string
          body: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind: string
          object_id?: string | null
          object_number?: string | null
          object_type?: Database["public"]["Enums"]["object_type"] | null
          project_id: string
          proposals?: Json
          refs?: Json
          source_event_id?: string | null
          suggestion?: string | null
          title: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind?: string
          object_id?: string | null
          object_number?: string | null
          object_type?: Database["public"]["Enums"]["object_type"] | null
          project_id?: string
          proposals?: Json
          refs?: Json
          source_event_id?: string | null
          suggestion?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_notes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_notes_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "world_model_events"
            referencedColumns: ["id"]
          },
        ]
      }
      aircraft_flights: {
        Row: {
          air_minutes: number | null
          arrival: string
          block_minutes: number
          block_off: string
          block_on: string
          client_id: string | null
          created_at: string
          departure: string
          flight_date: string
          id: string
          landing_at: string | null
          landings: number
          notes: string | null
          pic_name: string | null
          project_id: string
          recorded_by: string | null
          recorded_by_name: string | null
          takeoff_at: string | null
          vessel_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by_name: string | null
        }
        Insert: {
          air_minutes?: number | null
          arrival: string
          block_minutes: number
          block_off: string
          block_on: string
          client_id?: string | null
          created_at?: string
          departure: string
          flight_date: string
          id?: string
          landing_at?: string | null
          landings?: number
          notes?: string | null
          pic_name?: string | null
          project_id: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          takeoff_at?: string | null
          vessel_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Update: {
          air_minutes?: number | null
          arrival?: string
          block_minutes?: number
          block_off?: string
          block_on?: string
          client_id?: string | null
          created_at?: string
          departure?: string
          flight_date?: string
          id?: string
          landing_at?: string | null
          landings?: number
          notes?: string | null
          pic_name?: string | null
          project_id?: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          takeoff_at?: string | null
          vessel_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aircraft_flights_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aircraft_flights_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      change_orders: {
        Row: {
          approval_id: string | null
          co_number: string
          cost_delta: number
          created_at: string | null
          defect_record_id: string | null
          description: string | null
          id: string
          project_id: string
          raised_by: string
          raised_date: string
          schedule_delta_days: number
          status: Database["public"]["Enums"]["change_order_status"]
          title: string
          trigger_type: Database["public"]["Enums"]["change_order_trigger"]
        }
        Insert: {
          approval_id?: string | null
          co_number: string
          cost_delta?: number
          created_at?: string | null
          defect_record_id?: string | null
          description?: string | null
          id?: string
          project_id: string
          raised_by: string
          raised_date?: string
          schedule_delta_days?: number
          status?: Database["public"]["Enums"]["change_order_status"]
          title: string
          trigger_type: Database["public"]["Enums"]["change_order_trigger"]
        }
        Update: {
          approval_id?: string | null
          co_number?: string
          cost_delta?: number
          created_at?: string | null
          defect_record_id?: string | null
          description?: string | null
          id?: string
          project_id?: string
          raised_by?: string
          raised_date?: string
          schedule_delta_days?: number
          status?: Database["public"]["Enums"]["change_order_status"]
          title?: string
          trigger_type?: Database["public"]["Enums"]["change_order_trigger"]
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "owner_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_defect_record_id_fkey"
            columns: ["defect_record_id"]
            isOneToOne: false
            referencedRelation: "defect_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_inquiries: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          phone: string | null
          project_type: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          phone?: string | null
          project_type: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          phone?: string | null
          project_type?: string
        }
        Relationships: []
      }
      crew: {
        Row: {
          created_at: string
          created_by_name: string | null
          department: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string
          flights_allocated: number | null
          holidays_allocated: number | null
          id: string
          joined_on: string | null
          last_name: string
          left_on: string | null
          member_id: string | null
          notes: string | null
          phone: string | null
          position: string
          project_id: string
          updated_at: string | null
          vessel_id: string
        }
        Insert: {
          created_at?: string
          created_by_name?: string | null
          department?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name: string
          flights_allocated?: number | null
          holidays_allocated?: number | null
          id?: string
          joined_on?: string | null
          last_name?: string
          left_on?: string | null
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          position: string
          project_id: string
          updated_at?: string | null
          vessel_id: string
        }
        Update: {
          created_at?: string
          created_by_name?: string | null
          department?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string
          flights_allocated?: number | null
          holidays_allocated?: number | null
          id?: string
          joined_on?: string | null
          last_name?: string
          left_on?: string | null
          member_id?: string | null
          notes?: string | null
          phone?: string | null
          position?: string
          project_id?: string
          updated_at?: string | null
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_certificates: {
        Row: {
          created_at: string
          created_by_name: string | null
          crew_id: string
          document_id: string | null
          expires_on: string | null
          id: string
          issued_by: string | null
          issued_on: string | null
          notes: string | null
          number: string | null
          project_id: string
          retired_at: string | null
          retired_by_name: string | null
          retired_reason: string | null
          title: string
          updated_at: string | null
          updated_by_name: string | null
          vessel_id: string
        }
        Insert: {
          created_at?: string
          created_by_name?: string | null
          crew_id: string
          document_id?: string | null
          expires_on?: string | null
          id?: string
          issued_by?: string | null
          issued_on?: string | null
          notes?: string | null
          number?: string | null
          project_id: string
          retired_at?: string | null
          retired_by_name?: string | null
          retired_reason?: string | null
          title: string
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id: string
        }
        Update: {
          created_at?: string
          created_by_name?: string | null
          crew_id?: string
          document_id?: string | null
          expires_on?: string | null
          id?: string
          issued_by?: string | null
          issued_on?: string | null
          notes?: string | null
          number?: string | null
          project_id?: string
          retired_at?: string | null
          retired_by_name?: string | null
          retired_reason?: string | null
          title?: string
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_certificates_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crew"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_certificates_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_certificates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_certificates_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      defect_records: {
        Row: {
          change_order_id: string | null
          class_item_ref: string | null
          closed_date: string | null
          cost_impact: number | null
          created_at: string | null
          description: string | null
          discovered_by: string | null
          discovered_date: string
          disposition: Database["public"]["Enums"]["disposition"]
          id: string
          inspection_event_id: string | null
          is_class_defect: boolean | null
          location_on_vessel: string | null
          ncr_number: string
          project_id: string
          root_cause: Database["public"]["Enums"]["root_cause"]
          schedule_impact_days: number | null
          severity: Database["public"]["Enums"]["defect_severity"]
          status: Database["public"]["Enums"]["defect_status"]
          title: string
          work_package_id: string | null
        }
        Insert: {
          change_order_id?: string | null
          class_item_ref?: string | null
          closed_date?: string | null
          cost_impact?: number | null
          created_at?: string | null
          description?: string | null
          discovered_by?: string | null
          discovered_date?: string
          disposition?: Database["public"]["Enums"]["disposition"]
          id?: string
          inspection_event_id?: string | null
          is_class_defect?: boolean | null
          location_on_vessel?: string | null
          ncr_number: string
          project_id: string
          root_cause?: Database["public"]["Enums"]["root_cause"]
          schedule_impact_days?: number | null
          severity: Database["public"]["Enums"]["defect_severity"]
          status?: Database["public"]["Enums"]["defect_status"]
          title: string
          work_package_id?: string | null
        }
        Update: {
          change_order_id?: string | null
          class_item_ref?: string | null
          closed_date?: string | null
          cost_impact?: number | null
          created_at?: string | null
          description?: string | null
          discovered_by?: string | null
          discovered_date?: string
          disposition?: Database["public"]["Enums"]["disposition"]
          id?: string
          inspection_event_id?: string | null
          is_class_defect?: boolean | null
          location_on_vessel?: string | null
          ncr_number?: string
          project_id?: string
          root_cause?: Database["public"]["Enums"]["root_cause"]
          schedule_impact_days?: number | null
          severity?: Database["public"]["Enums"]["defect_severity"]
          status?: Database["public"]["Enums"]["defect_status"]
          title?: string
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "defect_records_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_records_inspection_event_id_fkey"
            columns: ["inspection_event_id"]
            isOneToOne: false
            referencedRelation: "inspection_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_records_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_sessions: {
        Row: {
          agent_turns: number
          created_at: string
          email: string
          expires_at: string
          project_id: string
          user_id: string
          vessel_id: string
        }
        Insert: {
          agent_turns?: number
          created_at?: string
          email: string
          expires_at?: string
          project_id: string
          user_id: string
          vessel_id: string
        }
        Update: {
          agent_turns?: number
          created_at?: string
          email?: string
          expires_at?: string
          project_id?: string
          user_id?: string
          vessel_id?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string | null
          doc_number: string
          doc_type: Database["public"]["Enums"]["doc_type"]
          file_size: number | null
          file_url: string | null
          id: string
          is_class_document: boolean | null
          linked_object_id: string | null
          linked_object_type: Database["public"]["Enums"]["object_type"] | null
          mime_type: string | null
          project_id: string
          revision: string
          status: Database["public"]["Enums"]["document_status"]
          storage_path: string | null
          supersedes_id: string | null
          title: string
          uploaded_by: string
          uploaded_date: string
        }
        Insert: {
          created_at?: string | null
          doc_number: string
          doc_type: Database["public"]["Enums"]["doc_type"]
          file_size?: number | null
          file_url?: string | null
          id?: string
          is_class_document?: boolean | null
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          mime_type?: string | null
          project_id: string
          revision?: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string | null
          supersedes_id?: string | null
          title: string
          uploaded_by: string
          uploaded_date?: string
        }
        Update: {
          created_at?: string | null
          doc_number?: string
          doc_type?: Database["public"]["Enums"]["doc_type"]
          file_size?: number | null
          file_url?: string | null
          id?: string
          is_class_document?: boolean | null
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          mime_type?: string | null
          project_id?: string
          revision?: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string | null
          supersedes_id?: string | null
          title?: string
          uploaded_by?: string
          uploaded_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_accounts: {
        Row: {
          closed_at: string | null
          closed_reason: string | null
          connection_id: string | null
          created_at: string
          created_by_name: string | null
          currency: string
          external_id: string | null
          id: string
          name: string
          project_id: string
          provider: string
          vessel_id: string | null
        }
        Insert: {
          closed_at?: string | null
          closed_reason?: string | null
          connection_id?: string | null
          created_at?: string
          created_by_name?: string | null
          currency: string
          external_id?: string | null
          id?: string
          name: string
          project_id: string
          provider: string
          vessel_id?: string | null
        }
        Update: {
          closed_at?: string | null
          closed_reason?: string | null
          connection_id?: string | null
          created_at?: string
          created_by_name?: string | null
          currency?: string
          external_id?: string | null
          id?: string
          name?: string
          project_id?: string
          provider?: string
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_accounts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "finance_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_accounts_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_allocations: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          note: string | null
          object_id: string | null
          object_type: Database["public"]["Enums"]["object_type"] | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          transaction_id: string
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          note?: string | null
          object_id?: string | null
          object_type?: Database["public"]["Enums"]["object_type"] | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          transaction_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          note?: string | null
          object_id?: string | null
          object_type?: Database["public"]["Enums"]["object_type"] | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_allocations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "finance_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_connection_secrets: {
        Row: {
          connection_id: string
          kind: string
          secret_id: string
          updated_at: string
        }
        Insert: {
          connection_id: string
          kind: string
          secret_id: string
          updated_at?: string
        }
        Update: {
          connection_id?: string
          kind?: string
          secret_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_connection_secrets_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "finance_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_connections: {
        Row: {
          certificate_pem: string
          client_id: string | null
          connected_at: string | null
          connected_by_name: string | null
          created_at: string
          created_by_name: string | null
          disconnected_at: string | null
          disconnected_by_name: string | null
          disconnected_reason: string | null
          environment: string
          id: string
          last_error: string | null
          last_error_at: string | null
          last_sync_result: Json | null
          last_synced_at: string | null
          project_id: string
          provider: string
          redirect_uri: string
          status: string
          vessel_id: string | null
          webhook_id: string | null
        }
        Insert: {
          certificate_pem: string
          client_id?: string | null
          connected_at?: string | null
          connected_by_name?: string | null
          created_at?: string
          created_by_name?: string | null
          disconnected_at?: string | null
          disconnected_by_name?: string | null
          disconnected_reason?: string | null
          environment: string
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          last_sync_result?: Json | null
          last_synced_at?: string | null
          project_id: string
          provider?: string
          redirect_uri: string
          status?: string
          vessel_id?: string | null
          webhook_id?: string | null
        }
        Update: {
          certificate_pem?: string
          client_id?: string | null
          connected_at?: string | null
          connected_by_name?: string | null
          created_at?: string
          created_by_name?: string | null
          disconnected_at?: string | null
          disconnected_by_name?: string | null
          disconnected_reason?: string | null
          environment?: string
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          last_sync_result?: Json | null
          last_synced_at?: string | null
          project_id?: string
          provider?: string
          redirect_uri?: string
          status?: string
          vessel_id?: string | null
          webhook_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_connections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_connections_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_events: {
        Row: {
          after_state: Json | null
          before_state: Json | null
          event_type: string
          id: string
          object_id: string
          object_type: Database["public"]["Enums"]["object_type"]
          project_id: string
          triggered_at: string
          triggered_by: string | null
          triggered_by_name: string | null
          vessel_id: string | null
        }
        Insert: {
          after_state?: Json | null
          before_state?: Json | null
          event_type: string
          id?: string
          object_id: string
          object_type: Database["public"]["Enums"]["object_type"]
          project_id: string
          triggered_at?: string
          triggered_by?: string | null
          triggered_by_name?: string | null
          vessel_id?: string | null
        }
        Update: {
          after_state?: Json | null
          before_state?: Json | null
          event_type?: string
          id?: string
          object_id?: string
          object_type?: Database["public"]["Enums"]["object_type"]
          project_id?: string
          triggered_at?: string
          triggered_by?: string | null
          triggered_by_name?: string | null
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_events_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_imports: {
        Row: {
          account_id: string
          changed_count: number
          created_at: string
          file_name: string | null
          id: string
          imported_by_name: string | null
          new_count: number
          project_id: string
          row_count: number
          source: string
          unchanged_count: number
        }
        Insert: {
          account_id: string
          changed_count?: number
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by_name?: string | null
          new_count?: number
          project_id: string
          row_count?: number
          source: string
          unchanged_count?: number
        }
        Update: {
          account_id?: string
          changed_count?: number
          created_at?: string
          file_name?: string | null
          id?: string
          imported_by_name?: string | null
          new_count?: number
          project_id?: string
          row_count?: number
          source?: string
          unchanged_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "finance_imports_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "finance_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_imports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_receipts: {
        Row: {
          created_at: string
          created_by_name: string | null
          file_name: string
          id: string
          mime_type: string | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          sha256: string
          size_bytes: number | null
          storage_path: string
          transaction_id: string
        }
        Insert: {
          created_at?: string
          created_by_name?: string | null
          file_name: string
          id?: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          sha256: string
          size_bytes?: number | null
          storage_path: string
          transaction_id: string
        }
        Update: {
          created_at?: string
          created_by_name?: string | null
          file_name?: string
          id?: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          sha256?: string
          size_bytes?: number | null
          storage_path?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_receipts_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "finance_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_transactions: {
        Row: {
          account_id: string
          amount: number
          bank_category: string | null
          booked_at: string
          counterparty: string | null
          created_at: string
          currency: string
          description: string | null
          external_id: string
          fee: number | null
          id: string
          import_id: string | null
          original_amount: number | null
          original_currency: string | null
          project_id: string
          raw: Json
          reference: string | null
          source: string
          state: string
          updated_at: string | null
          vessel_id: string | null
        }
        Insert: {
          account_id: string
          amount: number
          bank_category?: string | null
          booked_at: string
          counterparty?: string | null
          created_at?: string
          currency: string
          description?: string | null
          external_id: string
          fee?: number | null
          id?: string
          import_id?: string | null
          original_amount?: number | null
          original_currency?: string | null
          project_id: string
          raw: Json
          reference?: string | null
          source: string
          state: string
          updated_at?: string | null
          vessel_id?: string | null
        }
        Update: {
          account_id?: string
          amount?: number
          bank_category?: string | null
          booked_at?: string
          counterparty?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_id?: string
          fee?: number | null
          id?: string
          import_id?: string | null
          original_amount?: number | null
          original_currency?: string | null
          project_id?: string
          raw?: Json
          reference?: string | null
          source?: string
          state?: string
          updated_at?: string | null
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "finance_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_transactions_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "finance_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_transactions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_transactions_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_events: {
        Row: {
          actual_date: string | null
          class_item_ref: string | null
          created_at: string | null
          defect_count: number | null
          id: string
          inspection_number: string
          inspector_name: string | null
          inspector_role: string
          is_class_inspection: boolean | null
          notes: string | null
          project_id: string
          result: Database["public"]["Enums"]["inspection_result"]
          scheduled_date: string | null
          title: string
          work_package_id: string | null
        }
        Insert: {
          actual_date?: string | null
          class_item_ref?: string | null
          created_at?: string | null
          defect_count?: number | null
          id?: string
          inspection_number: string
          inspector_name?: string | null
          inspector_role: string
          is_class_inspection?: boolean | null
          notes?: string | null
          project_id: string
          result?: Database["public"]["Enums"]["inspection_result"]
          scheduled_date?: string | null
          title: string
          work_package_id?: string | null
        }
        Update: {
          actual_date?: string | null
          class_item_ref?: string | null
          created_at?: string | null
          defect_count?: number | null
          id?: string
          inspection_number?: string
          inspector_name?: string | null
          inspector_role?: string
          is_class_inspection?: boolean | null
          notes?: string | null
          project_id?: string
          result?: Database["public"]["Enums"]["inspection_result"]
          scheduled_date?: string | null
          title?: string
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inspection_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_events_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      log_day_crew: {
        Row: {
          attendance: Database["public"]["Enums"]["attendance_status"]
          crew_id: string
          log_day_id: string
        }
        Insert: {
          attendance: Database["public"]["Enums"]["attendance_status"]
          crew_id: string
          log_day_id: string
        }
        Update: {
          attendance?: Database["public"]["Enums"]["attendance_status"]
          crew_id?: string
          log_day_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "log_day_crew_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crew"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_day_crew_log_day_id_fkey"
            columns: ["log_day_id"]
            isOneToOne: false
            referencedRelation: "log_days"
            referencedColumns: ["id"]
          },
        ]
      }
      log_days: {
        Row: {
          created_at: string
          created_by_name: string | null
          id: string
          log_date: string
          nautical_miles: number
          notes: string | null
          port_from: string | null
          port_to: string | null
          position: string | null
          project_id: string
          refit_project_id: string | null
          status: Database["public"]["Enums"]["log_status"]
          updated_at: string | null
          updated_by_name: string | null
          vessel_id: string
          watchkeeping: boolean
        }
        Insert: {
          created_at?: string
          created_by_name?: string | null
          id?: string
          log_date: string
          nautical_miles?: number
          notes?: string | null
          port_from?: string | null
          port_to?: string | null
          position?: string | null
          project_id: string
          refit_project_id?: string | null
          status: Database["public"]["Enums"]["log_status"]
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id: string
          watchkeeping?: boolean
        }
        Update: {
          created_at?: string
          created_by_name?: string | null
          id?: string
          log_date?: string
          nautical_miles?: number
          notes?: string | null
          port_from?: string | null
          port_to?: string | null
          position?: string | null
          project_id?: string
          refit_project_id?: string | null
          status?: Database["public"]["Enums"]["log_status"]
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id?: string
          watchkeeping?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "log_days_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_days_refit_project_id_fkey"
            columns: ["refit_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_days_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      log_entries: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          client_id: string | null
          created_at: string
          defect_id: string | null
          id: string
          kind: Database["public"]["Enums"]["log_entry_kind"]
          occurred_at: string
          part_id: string | null
          project_id: string
          vessel_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by_name: string | null
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          client_id?: string | null
          created_at?: string
          defect_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["log_entry_kind"]
          occurred_at: string
          part_id?: string | null
          project_id: string
          vessel_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          client_id?: string | null
          created_at?: string
          defect_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["log_entry_kind"]
          occurred_at?: string
          part_id?: string | null
          project_id?: string
          vessel_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "log_entries_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_entries_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "log_entries_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string | null
          author_name: string
          author_role: Database["public"]["Enums"]["user_role"] | null
          body: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["message_kind"]
          linked_object_id: string | null
          linked_object_type: Database["public"]["Enums"]["object_type"] | null
          meeting_ref: string | null
          mentions: string[]
          project_id: string
          source: Database["public"]["Enums"]["message_source"]
        }
        Insert: {
          author_id?: string | null
          author_name: string
          author_role?: Database["public"]["Enums"]["user_role"] | null
          body: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["message_kind"]
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          meeting_ref?: string | null
          mentions?: string[]
          project_id: string
          source?: Database["public"]["Enums"]["message_source"]
        }
        Update: {
          author_id?: string | null
          author_name?: string
          author_role?: Database["public"]["Enums"]["user_role"] | null
          body?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["message_kind"]
          linked_object_id?: string | null
          linked_object_type?: Database["public"]["Enums"]["object_type"] | null
          meeting_ref?: string | null
          mentions?: string[]
          project_id?: string
          source?: Database["public"]["Enums"]["message_source"]
        }
        Relationships: []
      }
      ontology_actions: {
        Row: {
          cascades: string[]
          description: string
          is_agent_usable: boolean
          key: string
          label: string
          parameters: Json
          target_type: Database["public"]["Enums"]["object_type"]
        }
        Insert: {
          cascades?: string[]
          description: string
          is_agent_usable?: boolean
          key: string
          label: string
          parameters?: Json
          target_type: Database["public"]["Enums"]["object_type"]
        }
        Update: {
          cascades?: string[]
          description?: string
          is_agent_usable?: boolean
          key?: string
          label?: string
          parameters?: Json
          target_type?: Database["public"]["Enums"]["object_type"]
        }
        Relationships: [
          {
            foreignKeyName: "ontology_actions_target_type_fkey"
            columns: ["target_type"]
            isOneToOne: false
            referencedRelation: "ontology_object_types"
            referencedColumns: ["key"]
          },
        ]
      }
      ontology_links: {
        Row: {
          cardinality: string
          from_type: Database["public"]["Enums"]["object_type"]
          id: string
          label: string
          to_type: Database["public"]["Enums"]["object_type"]
          via_column: string
        }
        Insert: {
          cardinality: string
          from_type: Database["public"]["Enums"]["object_type"]
          id?: string
          label: string
          to_type: Database["public"]["Enums"]["object_type"]
          via_column: string
        }
        Update: {
          cardinality?: string
          from_type?: Database["public"]["Enums"]["object_type"]
          id?: string
          label?: string
          to_type?: Database["public"]["Enums"]["object_type"]
          via_column?: string
        }
        Relationships: [
          {
            foreignKeyName: "ontology_links_from_type_fkey"
            columns: ["from_type"]
            isOneToOne: false
            referencedRelation: "ontology_object_types"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "ontology_links_to_type_fkey"
            columns: ["to_type"]
            isOneToOne: false
            referencedRelation: "ontology_object_types"
            referencedColumns: ["key"]
          },
        ]
      }
      ontology_object_types: {
        Row: {
          description: string
          display_order: number
          key: Database["public"]["Enums"]["object_type"]
          label: string
          table_name: string
        }
        Insert: {
          description: string
          display_order: number
          key: Database["public"]["Enums"]["object_type"]
          label: string
          table_name: string
        }
        Update: {
          description?: string
          display_order?: number
          key?: Database["public"]["Enums"]["object_type"]
          label?: string
          table_name?: string
        }
        Relationships: []
      }
      ontology_vocabulary: {
        Row: {
          applies_to: Database["public"]["Enums"]["project_type"] | null
          created_at: string
          display_order: number
          id: string
          kind: string
          value: string
        }
        Insert: {
          applies_to?: Database["public"]["Enums"]["project_type"] | null
          created_at?: string
          display_order?: number
          id?: string
          kind: string
          value: string
        }
        Update: {
          applies_to?: Database["public"]["Enums"]["project_type"] | null
          created_at?: string
          display_order?: number
          id?: string
          kind?: string
          value?: string
        }
        Relationships: []
      }
      orb_entries: {
        Row: {
          client_id: string | null
          code: string
          corrects_id: string | null
          created_at: string
          entry_no: number
          id: string
          lines: Json
          master_signed_at: string | null
          master_signed_by_name: string | null
          occurred_at: string
          part_id: string | null
          position: string | null
          project_id: string
          quantity: number | null
          recorded_by: string | null
          recorded_by_name: string
          recorded_by_role: string | null
          struck_at: string | null
          struck_by_name: string | null
          struck_reason: string | null
          tank: string | null
          unit: string | null
          vessel_id: string
        }
        Insert: {
          client_id?: string | null
          code: string
          corrects_id?: string | null
          created_at?: string
          entry_no: number
          id?: string
          lines: Json
          master_signed_at?: string | null
          master_signed_by_name?: string | null
          occurred_at: string
          part_id?: string | null
          position?: string | null
          project_id: string
          quantity?: number | null
          recorded_by?: string | null
          recorded_by_name: string
          recorded_by_role?: string | null
          struck_at?: string | null
          struck_by_name?: string | null
          struck_reason?: string | null
          tank?: string | null
          unit?: string | null
          vessel_id: string
        }
        Update: {
          client_id?: string | null
          code?: string
          corrects_id?: string | null
          created_at?: string
          entry_no?: number
          id?: string
          lines?: Json
          master_signed_at?: string | null
          master_signed_by_name?: string | null
          occurred_at?: string
          part_id?: string | null
          position?: string | null
          project_id?: string
          quantity?: number | null
          recorded_by?: string | null
          recorded_by_name?: string
          recorded_by_role?: string | null
          struck_at?: string | null
          struck_by_name?: string | null
          struck_reason?: string | null
          tank?: string | null
          unit?: string | null
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orb_entries_corrects_id_fkey"
            columns: ["corrects_id"]
            isOneToOne: false
            referencedRelation: "orb_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orb_entries_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orb_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orb_entries_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_approvals: {
        Row: {
          approval_number: string
          approver_name: string | null
          change_order_id: string | null
          cost_amount: number
          created_at: string | null
          deadline: string | null
          decision_date: string | null
          decision_notes: string | null
          description: string | null
          id: string
          project_id: string
          requested_by: string
          requested_date: string
          status: Database["public"]["Enums"]["approval_status"]
          tier: Database["public"]["Enums"]["approval_tier"]
          title: string
        }
        Insert: {
          approval_number: string
          approver_name?: string | null
          change_order_id?: string | null
          cost_amount?: number
          created_at?: string | null
          deadline?: string | null
          decision_date?: string | null
          decision_notes?: string | null
          description?: string | null
          id?: string
          project_id: string
          requested_by: string
          requested_date?: string
          status?: Database["public"]["Enums"]["approval_status"]
          tier: Database["public"]["Enums"]["approval_tier"]
          title: string
        }
        Update: {
          approval_number?: string
          approver_name?: string | null
          change_order_id?: string | null
          cost_amount?: number
          created_at?: string | null
          deadline?: string | null
          decision_date?: string | null
          decision_notes?: string | null
          description?: string | null
          id?: string
          project_id?: string
          requested_by?: string
          requested_date?: string
          status?: Database["public"]["Enums"]["approval_status"]
          tier?: Database["public"]["Enums"]["approval_tier"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_approvals_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_approvals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      part_connections: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          from_part_id: string
          id: string
          kind: string
          label: string | null
          project_id: string | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          source_document_id: string | null
          source_page: number | null
          to_part_id: string
          vessel_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          from_part_id: string
          id?: string
          kind: string
          label?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          source_document_id?: string | null
          source_page?: number | null
          to_part_id: string
          vessel_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          from_part_id?: string
          id?: string
          kind?: string
          label?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          source_document_id?: string | null
          source_page?: number | null
          to_part_id?: string
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_connections_from_part_id_fkey"
            columns: ["from_part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_connections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_connections_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_connections_to_part_id_fkey"
            columns: ["to_part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_connections_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      part_imports: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          decided_at: string | null
          decided_by_name: string | null
          document_ids: string[]
          id: string
          project_id: string
          proposal: Json
          result: Json | null
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          decided_at?: string | null
          decided_by_name?: string | null
          document_ids?: string[]
          id?: string
          project_id: string
          proposal: Json
          result?: Json | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          decided_at?: string | null
          decided_by_name?: string | null
          document_ids?: string[]
          id?: string
          project_id?: string
          proposal?: Json
          result?: Json | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_imports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      part_links: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          object_id: string
          object_type: string
          part_id: string
          project_id: string
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          object_id: string
          object_type: string
          part_id: string
          project_id: string
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          object_id?: string
          object_type?: string
          part_id?: string
          project_id?: string
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_links_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      part_orders: {
        Row: {
          cancelled_at: string | null
          cancelled_by_name: string | null
          cancelled_reason: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          expected_on: string | null
          id: string
          notes: string | null
          ordered_on: string | null
          part_id: string
          project_id: string
          received_on: string | null
          reference: string | null
          supplier: string | null
          updated_at: string | null
          work_package_id: string | null
        }
        Insert: {
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          expected_on?: string | null
          id?: string
          notes?: string | null
          ordered_on?: string | null
          part_id: string
          project_id: string
          received_on?: string | null
          reference?: string | null
          supplier?: string | null
          updated_at?: string | null
          work_package_id?: string | null
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          expected_on?: string | null
          id?: string
          notes?: string | null
          ordered_on?: string | null
          part_id?: string
          project_id?: string
          received_on?: string | null
          reference?: string | null
          supplier?: string | null
          updated_at?: string | null
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_orders_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_orders_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      part_readings: {
        Row: {
          client_id: string | null
          created_at: string
          flight_id: string | null
          id: string
          kind: string
          log_entry_id: string | null
          note: string | null
          part_id: string
          project_id: string
          read_at: string
          recorded_by: string | null
          recorded_by_name: string | null
          reset_reason: string | null
          unit: string
          value: number
          vessel_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by_name: string | null
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          flight_id?: string | null
          id?: string
          kind?: string
          log_entry_id?: string | null
          note?: string | null
          part_id: string
          project_id: string
          read_at: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          reset_reason?: string | null
          unit: string
          value: number
          vessel_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          flight_id?: string | null
          id?: string
          kind?: string
          log_entry_id?: string | null
          note?: string | null
          part_id?: string
          project_id?: string
          read_at?: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          reset_reason?: string | null
          unit?: string
          value?: number
          vessel_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_readings_flight_id_fkey"
            columns: ["flight_id"]
            isOneToOne: false
            referencedRelation: "aircraft_flights"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_readings_log_entry_id_fkey"
            columns: ["log_entry_id"]
            isOneToOne: false
            referencedRelation: "log_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_readings_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_readings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_readings_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      part_references: {
        Row: {
          bbox: number[] | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          document_id: string
          grid: string | null
          id: string
          note: string | null
          page: number
          part_id: string
          project_id: string
          sheet: string | null
        }
        Insert: {
          bbox?: number[] | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          document_id: string
          grid?: string | null
          id?: string
          note?: string | null
          page: number
          part_id: string
          project_id: string
          sheet?: string | null
        }
        Update: {
          bbox?: number[] | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          document_id?: string
          grid?: string | null
          id?: string
          note?: string | null
          page?: number
          part_id?: string
          project_id?: string
          sheet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_references_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_references_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_references_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      parts: {
        Row: {
          category: Database["public"]["Enums"]["discipline"] | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          designation: string | null
          id: string
          installed_on: string | null
          kind: string | null
          location: string | null
          manufacturer: string | null
          model: string | null
          model_position: Json | null
          model_size: Json | null
          name: string
          notes: string | null
          parent_id: string | null
          project_id: string | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          safety_critical: boolean
          serial_number: string | null
          space_id: string | null
          updated_at: string | null
          vessel_id: string | null
        }
        Insert: {
          category?: Database["public"]["Enums"]["discipline"] | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          designation?: string | null
          id?: string
          installed_on?: string | null
          kind?: string | null
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          model_position?: Json | null
          model_size?: Json | null
          name: string
          notes?: string | null
          parent_id?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          safety_critical?: boolean
          serial_number?: string | null
          space_id?: string | null
          updated_at?: string | null
          vessel_id?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["discipline"] | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          designation?: string | null
          id?: string
          installed_on?: string | null
          kind?: string | null
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          model_position?: Json | null
          model_size?: Json | null
          name?: string
          notes?: string | null
          parent_id?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          safety_critical?: boolean
          serial_number?: string | null
          space_id?: string | null
          updated_at?: string | null
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_agreements: {
        Row: {
          account_id: string | null
          activated_at: string | null
          activated_by_name: string | null
          approval_rule: string
          cancelled_at: string | null
          cancelled_by_name: string | null
          cancelled_reason: string | null
          created_at: string
          created_by_name: string | null
          currency: string
          holder: string
          id: string
          payee: string
          project_id: string
          status: string
          title: string
          vessel_id: string | null
        }
        Insert: {
          account_id?: string | null
          activated_at?: string | null
          activated_by_name?: string | null
          approval_rule?: string
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by_name?: string | null
          currency: string
          holder?: string
          id?: string
          payee: string
          project_id: string
          status?: string
          title: string
          vessel_id?: string | null
        }
        Update: {
          account_id?: string | null
          activated_at?: string | null
          activated_by_name?: string | null
          approval_rule?: string
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          created_at?: string
          created_by_name?: string | null
          currency?: string
          holder?: string
          id?: string
          payee?: string
          project_id?: string
          status?: string
          title?: string
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_agreements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "finance_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_agreements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_agreements_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_milestones: {
        Row: {
          agreement_id: string
          amount: number
          approvals: Json
          approved_at: string | null
          approved_conditions: Json | null
          cancelled_at: string | null
          cancelled_by_name: string | null
          cancelled_reason: string | null
          conditions: Json
          created_at: string
          due_date: string | null
          id: string
          paid_at: string | null
          paid_recorded_by_name: string | null
          paid_transaction_id: string | null
          rejected_at: string | null
          rejected_by_name: string | null
          rejected_reason: string | null
          request_note: string | null
          requested_at: string | null
          requested_by_name: string | null
          seq: number
          status: string
          title: string
        }
        Insert: {
          agreement_id: string
          amount: number
          approvals?: Json
          approved_at?: string | null
          approved_conditions?: Json | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          conditions?: Json
          created_at?: string
          due_date?: string | null
          id?: string
          paid_at?: string | null
          paid_recorded_by_name?: string | null
          paid_transaction_id?: string | null
          rejected_at?: string | null
          rejected_by_name?: string | null
          rejected_reason?: string | null
          request_note?: string | null
          requested_at?: string | null
          requested_by_name?: string | null
          seq: number
          status?: string
          title: string
        }
        Update: {
          agreement_id?: string
          amount?: number
          approvals?: Json
          approved_at?: string | null
          approved_conditions?: Json | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cancelled_reason?: string | null
          conditions?: Json
          created_at?: string
          due_date?: string | null
          id?: string
          paid_at?: string | null
          paid_recorded_by_name?: string | null
          paid_transaction_id?: string | null
          rejected_at?: string | null
          rejected_by_name?: string | null
          rejected_reason?: string | null
          request_note?: string | null
          requested_at?: string | null
          requested_by_name?: string | null
          seq?: number
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_milestones_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "payment_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_milestones_paid_transaction_id_fkey"
            columns: ["paid_transaction_id"]
            isOneToOne: false
            referencedRelation: "finance_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          agent_brief_email: boolean
          company: string | null
          created_at: string | null
          email: string
          first_seen_at: string | null
          id: string
          invited_at: string | null
          invited_by: string | null
          invited_by_name: string | null
          last_seen_at: string | null
          left_at: string | null
          left_reason: string | null
          name: string
          project_id: string
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["membership_status"]
          user_id: string | null
        }
        Insert: {
          agent_brief_email?: boolean
          company?: string | null
          created_at?: string | null
          email: string
          first_seen_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          invited_by_name?: string | null
          last_seen_at?: string | null
          left_at?: string | null
          left_reason?: string | null
          name: string
          project_id: string
          role: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          user_id?: string | null
        }
        Update: {
          agent_brief_email?: boolean
          company?: string | null
          created_at?: string | null
          email?: string
          first_seen_at?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          invited_by_name?: string | null
          last_seen_at?: string | null
          left_at?: string | null
          left_reason?: string | null
          name?: string
          project_id?: string
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          actual_delivery: string | null
          actual_start: string | null
          budget_contingency: number | null
          budget_locked: number | null
          budget_spent: number | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          id: string
          name: string
          phase: Database["public"]["Enums"]["project_phase"]
          planned_delivery: string | null
          planned_start: string | null
          project_type: Database["public"]["Enums"]["project_type"]
          survey_due_date: string | null
          vessel_id: string | null
          yard_location: string | null
          yard_name: string | null
        }
        Insert: {
          actual_delivery?: string | null
          actual_start?: string | null
          budget_contingency?: number | null
          budget_locked?: number | null
          budget_spent?: number | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          id?: string
          name: string
          phase?: Database["public"]["Enums"]["project_phase"]
          planned_delivery?: string | null
          planned_start?: string | null
          project_type: Database["public"]["Enums"]["project_type"]
          survey_due_date?: string | null
          vessel_id?: string | null
          yard_location?: string | null
          yard_name?: string | null
        }
        Update: {
          actual_delivery?: string | null
          actual_start?: string | null
          budget_contingency?: number | null
          budget_locked?: number | null
          budget_spent?: number | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          id?: string
          name?: string
          phase?: Database["public"]["Enums"]["project_phase"]
          planned_delivery?: string | null
          planned_start?: string | null
          project_type?: Database["public"]["Enums"]["project_type"]
          survey_due_date?: string | null
          vessel_id?: string | null
          yard_location?: string | null
          yard_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      rest_record_versions: {
        Row: {
          breaches: Json
          id: string
          reason: string | null
          replaced_at: string
          replaced_by_name: string | null
          rest_record_id: string
          schedule: Json
        }
        Insert: {
          breaches: Json
          id?: string
          reason?: string | null
          replaced_at?: string
          replaced_by_name?: string | null
          rest_record_id: string
          schedule: Json
        }
        Update: {
          breaches?: Json
          id?: string
          reason?: string | null
          replaced_at?: string
          replaced_by_name?: string | null
          rest_record_id?: string
          schedule?: Json
        }
        Relationships: [
          {
            foreignKeyName: "rest_record_versions_rest_record_id_fkey"
            columns: ["rest_record_id"]
            isOneToOne: false
            referencedRelation: "rest_records"
            referencedColumns: ["id"]
          },
        ]
      }
      rest_records: {
        Row: {
          breach_days: number
          breaches: Json
          created_at: string
          crew_id: string
          id: string
          month: number
          project_id: string
          schedule: Json
          updated_at: string | null
          updated_by_name: string | null
          vessel_id: string
          year: number
        }
        Insert: {
          breach_days?: number
          breaches?: Json
          created_at?: string
          crew_id: string
          id?: string
          month: number
          project_id: string
          schedule?: Json
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id: string
          year: number
        }
        Update: {
          breach_days?: number
          breaches?: Json
          created_at?: string
          crew_id?: string
          id?: string
          month?: number
          project_id?: string
          schedule?: Json
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "rest_records_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crew"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rest_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rest_records_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      service_intervals: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          every_days: number | null
          every_hours: number | null
          id: string
          notes: string | null
          part_id: string
          project_id: string
          retired_at: string | null
          retired_by_name: string | null
          retired_reason: string | null
          title: string
          updated_at: string | null
          updated_by_name: string | null
          vessel_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          every_days?: number | null
          every_hours?: number | null
          id?: string
          notes?: string | null
          part_id: string
          project_id: string
          retired_at?: string | null
          retired_by_name?: string | null
          retired_reason?: string | null
          title: string
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          every_days?: number | null
          every_hours?: number | null
          id?: string
          notes?: string | null
          part_id?: string
          project_id?: string
          retired_at?: string | null
          retired_by_name?: string | null
          retired_reason?: string | null
          title?: string
          updated_at?: string | null
          updated_by_name?: string | null
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_intervals_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_intervals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_intervals_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      service_records: {
        Row: {
          client_id: string | null
          created_at: string
          done_on: string
          hours_at: number | null
          id: string
          interval_id: string | null
          is_baseline: boolean
          log_entry_id: string | null
          note: string | null
          part_id: string
          project_id: string
          recorded_by: string | null
          recorded_by_name: string | null
          vessel_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by_name: string | null
          work_package_id: string | null
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          done_on: string
          hours_at?: number | null
          id?: string
          interval_id?: string | null
          is_baseline?: boolean
          log_entry_id?: string | null
          note?: string | null
          part_id: string
          project_id: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          vessel_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
          work_package_id?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          done_on?: string
          hours_at?: number | null
          id?: string
          interval_id?: string | null
          is_baseline?: boolean
          log_entry_id?: string | null
          note?: string | null
          part_id?: string
          project_id?: string
          recorded_by?: string | null
          recorded_by_name?: string | null
          vessel_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by_name?: string | null
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_records_interval_id_fkey"
            columns: ["interval_id"]
            isOneToOne: false
            referencedRelation: "service_intervals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_log_entry_id_fkey"
            columns: ["log_entry_id"]
            isOneToOne: false
            referencedRelation: "log_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          model_box: Json | null
          name: string
          notes: string | null
          parent_id: string | null
          project_id: string | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          vessel_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          model_box?: Json | null
          name: string
          notes?: string | null
          parent_id?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          vessel_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          model_box?: Json | null
          name?: string
          notes?: string | null
          parent_id?: string | null
          project_id?: string | null
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          vessel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spaces_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spaces_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spaces_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      vessels: {
        Row: {
          asset_kind: string
          beam: number | null
          build_yard: string | null
          class_number: string | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          details: Json
          draft: number | null
          flag_state: string | null
          gross_tonnage: number | null
          hull_id: string | null
          id: string
          loa: number | null
          model_file: Json | null
          model_transform: Json | null
          name: string
          vessel_type: string | null
          year_built: number | null
        }
        Insert: {
          asset_kind?: string
          beam?: number | null
          build_yard?: string | null
          class_number?: string | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          details?: Json
          draft?: number | null
          flag_state?: string | null
          gross_tonnage?: number | null
          hull_id?: string | null
          id?: string
          loa?: number | null
          model_file?: Json | null
          model_transform?: Json | null
          name: string
          vessel_type?: string | null
          year_built?: number | null
        }
        Update: {
          asset_kind?: string
          beam?: number | null
          build_yard?: string | null
          class_number?: string | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          details?: Json
          draft?: number | null
          flag_state?: string | null
          gross_tonnage?: number | null
          hull_id?: string | null
          id?: string
          loa?: number | null
          model_file?: Json | null
          model_transform?: Json | null
          name?: string
          vessel_type?: string | null
          year_built?: number | null
        }
        Relationships: []
      }
      work_package_dependencies: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          kind: string
          lag_days: number
          predecessor_id: string
          project_id: string
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          successor_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          kind?: string
          lag_days?: number
          predecessor_id: string
          project_id: string
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          successor_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          kind?: string
          lag_days?: number
          predecessor_id?: string
          project_id?: string
          removed_at?: string | null
          removed_by_name?: string | null
          removed_reason?: string | null
          successor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_package_dependencies_predecessor_id_fkey"
            columns: ["predecessor_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_package_dependencies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_package_dependencies_successor_id_fkey"
            columns: ["successor_id"]
            isOneToOne: false
            referencedRelation: "work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      work_packages: {
        Row: {
          actual_cost: number | null
          actual_end: string | null
          actual_hours: number | null
          actual_start: string | null
          baseline_end: string | null
          baseline_start: string | null
          class_item_ref: string | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          description: string | null
          discipline: Database["public"]["Enums"]["discipline"]
          id: string
          is_class_item: boolean | null
          planned_cost: number | null
          planned_end: string | null
          planned_hours: number | null
          planned_start: string | null
          project_id: string
          status: Database["public"]["Enums"]["work_package_status"]
          title: string
          trade_contractor: string | null
          wp_number: string
        }
        Insert: {
          actual_cost?: number | null
          actual_end?: string | null
          actual_hours?: number | null
          actual_start?: string | null
          baseline_end?: string | null
          baseline_start?: string | null
          class_item_ref?: string | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          description?: string | null
          discipline: Database["public"]["Enums"]["discipline"]
          id?: string
          is_class_item?: boolean | null
          planned_cost?: number | null
          planned_end?: string | null
          planned_hours?: number | null
          planned_start?: string | null
          project_id: string
          status?: Database["public"]["Enums"]["work_package_status"]
          title: string
          trade_contractor?: string | null
          wp_number: string
        }
        Update: {
          actual_cost?: number | null
          actual_end?: string | null
          actual_hours?: number | null
          actual_start?: string | null
          baseline_end?: string | null
          baseline_start?: string | null
          class_item_ref?: string | null
          class_society?: Database["public"]["Enums"]["class_society"] | null
          created_at?: string | null
          description?: string | null
          discipline?: Database["public"]["Enums"]["discipline"]
          id?: string
          is_class_item?: boolean | null
          planned_cost?: number | null
          planned_end?: string | null
          planned_hours?: number | null
          planned_start?: string | null
          project_id?: string
          status?: Database["public"]["Enums"]["work_package_status"]
          title?: string
          trade_contractor?: string | null
          wp_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_packages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      world_model_events: {
        Row: {
          after_state: Json
          before_state: Json | null
          cascade_from_event_id: string | null
          event_type: string
          id: string
          object_id: string
          object_type: Database["public"]["Enums"]["object_type"]
          project_id: string
          triggered_at: string | null
          triggered_by: string | null
          triggered_by_name: string | null
        }
        Insert: {
          after_state: Json
          before_state?: Json | null
          cascade_from_event_id?: string | null
          event_type: string
          id?: string
          object_id: string
          object_type: Database["public"]["Enums"]["object_type"]
          project_id: string
          triggered_at?: string | null
          triggered_by?: string | null
          triggered_by_name?: string | null
        }
        Update: {
          after_state?: Json
          before_state?: Json | null
          cascade_from_event_id?: string | null
          event_type?: string
          id?: string
          object_id?: string
          object_type?: Database["public"]["Enums"]["object_type"]
          project_id?: string
          triggered_at?: string | null
          triggered_by?: string | null
          triggered_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "world_model_events_cascade_from_event_id_fkey"
            columns: ["cascade_from_event_id"]
            isOneToOne: false
            referencedRelation: "world_model_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_model_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      action_acknowledge_item: {
        Args: { p_item_id: string; p_project_id: string; p_response: string }
        Returns: Json
      }
      action_activate_payment_agreement: {
        Args: { p_agreement_id: string; p_project_id: string }
        Returns: Json
      }
      action_add_log_entry: {
        Args: {
          p_body: string
          p_client_id?: string
          p_kind?: string
          p_occurred_at?: string
          p_part_id?: string
          p_project_id: string
        }
        Returns: Json
      }
      action_add_log_entry_superseded_038: {
        Args: {
          p_body: string
          p_kind?: string
          p_occurred_at?: string
          p_part_id?: string
          p_project_id: string
        }
        Returns: Json
      }
      action_add_orb_entry: {
        Args: {
          p_client_id?: string
          p_code: string
          p_corrects_id?: string
          p_lines: Json
          p_occurred_at?: string
          p_part_id?: string
          p_position?: string
          p_project_id: string
          p_quantity?: number
          p_tank?: string
          p_unit?: string
        }
        Returns: Json
      }
      action_add_payment_milestone: {
        Args: {
          p_agreement_id: string
          p_amount: number
          p_conditions?: Json
          p_due_date?: string
          p_project_id: string
          p_title: string
        }
        Returns: Json
      }
      action_advance_project_phase: {
        Args: { p_project_id?: string }
        Returns: Json
      }
      action_allocate_transaction: {
        Args: {
          p_amount: number
          p_category: string
          p_note?: string
          p_object_id?: string
          p_object_type?: string
          p_project_id: string
          p_transaction_id: string
        }
        Returns: Json
      }
      action_amend_defect_impact: {
        Args: {
          p_cost_impact?: number
          p_defect_id: string
          p_description?: string
          p_reason: string
          p_root_cause?: string
          p_schedule_impact_days?: number
        }
        Returns: Json
      }
      action_apply_part_import: {
        Args: { p_import_id: string; p_project_id?: string; p_proposal?: Json }
        Returns: Json
      }
      action_approve_release: {
        Args: {
          p_milestone_id: string
          p_note?: string
          p_override_reason?: string
          p_project_id: string
        }
        Returns: Json
      }
      action_attach_receipt: {
        Args: {
          p_file_name: string
          p_mime_type: string
          p_project_id: string
          p_sha256: string
          p_size_bytes: number
          p_storage_path: string
          p_transaction_id: string
        }
        Returns: Json
      }
      action_cancel_payment_milestone: {
        Args: { p_milestone_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_change_member_role: {
        Args: {
          p_member_id: string
          p_project_id: string
          p_reason?: string
          p_role: string
        }
        Returns: Json
      }
      action_complete_item: {
        Args: { p_item_id: string; p_note?: string; p_project_id: string }
        Returns: Json
      }
      action_connect_parts: {
        Args: {
          p_from_part_id: string
          p_kind: string
          p_label?: string
          p_project_id?: string
          p_to_part_id: string
        }
        Returns: Json
      }
      action_create_finance_account: {
        Args: {
          p_currency: string
          p_external_id?: string
          p_name: string
          p_project_id: string
          p_provider: string
        }
        Returns: Json
      }
      action_create_part: {
        Args: {
          p_category?: string
          p_installed_on?: string
          p_location?: string
          p_manufacturer?: string
          p_model?: string
          p_name?: string
          p_notes?: string
          p_parent_id?: string
          p_project_id?: string
          p_serial_number?: string
        }
        Returns: Json
      }
      action_create_payment_agreement: {
        Args: {
          p_account_id?: string
          p_approval_rule?: string
          p_currency: string
          p_holder?: string
          p_payee: string
          p_project_id: string
          p_title: string
        }
        Returns: Json
      }
      action_create_project: {
        Args: {
          p_budget_locked?: number
          p_class_society?: string
          p_name: string
          p_planned_delivery?: string
          p_planned_start?: string
          p_project_type?: string
          p_yard_location?: string
          p_yard_name?: string
        }
        Returns: Json
      }
      action_create_space: {
        Args: {
          p_name?: string
          p_notes?: string
          p_parent_id?: string
          p_project_id?: string
        }
        Returns: Json
      }
      action_create_work_package: {
        Args: {
          p_class_item_ref?: string
          p_description?: string
          p_discipline: string
          p_is_class_item?: boolean
          p_planned_cost?: number
          p_planned_end?: string
          p_planned_hours?: number
          p_planned_start?: string
          p_project_id?: string
          p_title: string
          p_trade_contractor?: string
        }
        Returns: Json
      }
      action_decide_approval: {
        Args: { p_approval_id: string; p_decision: string; p_notes?: string }
        Returns: Json
      }
      action_decline_item: {
        Args: { p_item_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_discard_part_import: {
        Args: { p_import_id: string; p_project_id?: string }
        Returns: Json
      }
      action_disconnect_parts: {
        Args: {
          p_connection_id: string
          p_project_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      action_import_transactions: {
        Args: {
          p_account_id: string
          p_file_name?: string
          p_project_id: string
          p_rows: Json
          p_source: string
        }
        Returns: Json
      }
      action_invite_member: {
        Args: {
          p_company?: string
          p_email: string
          p_name?: string
          p_project_id: string
          p_role: string
        }
        Returns: Json
      }
      action_link_defect_to_work_package: {
        Args: { p_defect_id: string; p_work_package_id?: string }
        Returns: Json
      }
      action_link_part: {
        Args: { p_object_id: string; p_object_type: string; p_part_id: string }
        Returns: Json
      }
      action_link_work_packages: {
        Args: {
          p_kind?: string
          p_lag_days?: number
          p_predecessor_id: string
          p_successor_id: string
        }
        Returns: Json
      }
      action_master_sign_orb: {
        Args: { p_project_id: string; p_through?: string }
        Returns: Json
      }
      action_open_in_use: {
        Args: { p_building_name?: string; p_from_project_id?: string }
        Returns: Json
      }
      action_open_logbook: {
        Args: { p_from_project_id?: string; p_vessel_name?: string }
        Returns: Json
      }
      action_open_tech_log: {
        Args: { p_from_project_id: string }
        Returns: Json
      }
      action_place_part: {
        Args: {
          p_clear?: boolean
          p_part_id: string
          p_position?: Json
          p_project_id?: string
        }
        Returns: Json
      }
      action_place_space: {
        Args: {
          p_box?: Json
          p_clear?: boolean
          p_project_id?: string
          p_space_id: string
        }
        Returns: Json
      }
      action_post_message: {
        Args: {
          p_body: string
          p_kind?: string
          p_linked_object_id?: string
          p_linked_object_type?: string
          p_meeting_ref?: string
          p_mentions?: string[]
          p_project_id?: string
          p_source?: string
        }
        Returns: Json
      }
      action_raise_defect: {
        Args: {
          p_class_item_ref?: string
          p_client_id?: string
          p_cost_impact?: number
          p_description: string
          p_discovered_date?: string
          p_disposition: string
          p_inspection_event_id?: string
          p_is_class_defect?: boolean
          p_location_on_vessel: string
          p_project_id?: string
          p_root_cause: string
          p_schedule_impact_days?: number
          p_severity: string
          p_title: string
          p_work_package_id?: string
        }
        Returns: Json
      }
      action_raise_ncr_from_entry: {
        Args: {
          p_entry_id: string
          p_project_id: string
          p_severity?: string
          p_title?: string
        }
        Returns: Json
      }
      action_record_flight: {
        Args: {
          p_arrival: string
          p_block_off: string
          p_block_on: string
          p_client_id?: string
          p_departure: string
          p_flight_date: string
          p_landing_at?: string
          p_landings?: number
          p_notes?: string
          p_pic_name?: string
          p_project_id: string
          p_takeoff_at?: string
        }
        Returns: Json
      }
      action_record_inspection_result: {
        Args: {
          p_actual_date?: string
          p_client_id?: string
          p_inspection_id: string
          p_notes?: string
          p_result: string
        }
        Returns: Json
      }
      action_record_log_day: {
        Args: {
          p_attendance?: Json
          p_log_date: string
          p_nautical_miles?: number
          p_notes?: string
          p_port_from?: string
          p_port_to?: string
          p_position?: string
          p_project_id: string
          p_reason?: string
          p_status: string
          p_watchkeeping?: boolean
        }
        Returns: Json
      }
      action_record_milestone_payment: {
        Args: {
          p_milestone_id: string
          p_project_id: string
          p_transaction_id: string
        }
        Returns: Json
      }
      action_record_project_access: {
        Args: { p_project_id: string }
        Returns: Json
      }
      action_record_reading: {
        Args: {
          p_client_id?: string
          p_kind?: string
          p_note?: string
          p_part_id: string
          p_project_id: string
          p_read_at?: string
          p_reset_reason?: string
          p_unit?: string
          p_value: number
        }
        Returns: Json
      }
      action_record_rest: {
        Args: {
          p_crew_id: string
          p_month: number
          p_project_id: string
          p_reason?: string
          p_schedule: Json
          p_year: number
        }
        Returns: Json
      }
      action_record_service: {
        Args: {
          p_client_id?: string
          p_done_on?: string
          p_hours_at?: number
          p_interval_id?: string
          p_note?: string
          p_part_id: string
          p_project_id: string
          p_work_package_id?: string
        }
        Returns: Json
      }
      action_record_part_order: {
        Args: {
          p_expected_on?: string
          p_notes?: string
          p_ordered_on?: string
          p_part_id: string
          p_project_id?: string
          p_reference?: string
          p_supplier?: string
          p_work_package_id?: string
        }
        Returns: Json
      }
      action_register_document: {
        Args: {
          p_doc_type: string
          p_file_size?: number
          p_file_url?: string
          p_is_class_document?: boolean
          p_linked_object_id?: string
          p_linked_object_type?: string
          p_mime_type?: string
          p_project_id?: string
          p_storage_path?: string
          p_title: string
        }
        Returns: Json
      }
      action_register_document_revision: {
        Args: {
          p_document_id: string
          p_file_size?: number
          p_file_url?: string
          p_mime_type?: string
          p_note?: string
          p_revision?: string
          p_storage_path?: string
        }
        Returns: Json
      }
      action_reject_release: {
        Args: { p_milestone_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_remove_allocation: {
        Args: {
          p_allocation_id: string
          p_project_id: string
          p_reason: string
        }
        Returns: Json
      }
      action_remove_member: {
        Args: { p_member_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_remove_part: {
        Args: { p_part_id: string; p_project_id?: string; p_reason: string }
        Returns: Json
      }
      action_request_release: {
        Args: { p_milestone_id: string; p_note?: string; p_project_id: string }
        Returns: Json
      }
      action_reschedule_work_package: {
        Args: {
          p_planned_end?: string
          p_planned_start?: string
          p_reason?: string
          p_work_package_id: string
        }
        Returns: Json
      }
      action_retire_crew_certificate: {
        Args: {
          p_certificate_id: string
          p_project_id: string
          p_reason: string
        }
        Returns: Json
      }
      action_retire_service_interval: {
        Args: { p_interval_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_save_part_import: {
        Args: {
          p_document_ids?: string[]
          p_import_id?: string
          p_project_id?: string
          p_proposal?: Json
        }
        Returns: Json
      }
      action_schedule_inspection: {
        Args: {
          p_class_item_ref?: string
          p_inspector_name?: string
          p_inspector_role: string
          p_is_class_inspection?: boolean
          p_project_id?: string
          p_scheduled_date?: string
          p_title: string
          p_work_package_id?: string
        }
        Returns: Json
      }
      action_set_crew: {
        Args: {
          p_crew_id?: string
          p_department?: string
          p_email?: string
          p_emergency_contact_name?: string
          p_emergency_contact_phone?: string
          p_first_name?: string
          p_flights_allocated?: number
          p_holidays_allocated?: number
          p_invite?: boolean
          p_joined_on?: string
          p_last_name?: string
          p_left_on?: string
          p_member_role?: string
          p_notes?: string
          p_phone?: string
          p_position?: string
          p_project_id: string
        }
        Returns: Json
      }
      action_set_crew_certificate: {
        Args: {
          p_certificate_id?: string
          p_crew_id: string
          p_expires_on?: string
          p_issued_by?: string
          p_issued_on?: string
          p_notes?: string
          p_number?: string
          p_project_id: string
          p_reason?: string
          p_title: string
        }
        Returns: Json
      }
      action_set_part_details: {
        Args: {
          p_clear?: string[]
          p_designation?: string
          p_kind?: string
          p_part_id: string
          p_project_id?: string
          p_reason?: string
          p_safety_critical?: boolean
          p_space_id?: string
        }
        Returns: Json
      }
      action_set_project_asset: {
        Args: {
          p_details?: Json
          p_name?: string
          p_project_id?: string
          p_year_built?: number
        }
        Returns: Json
      }
      action_set_project_vessel: {
        Args: {
          p_beam?: number
          p_build_yard?: string
          p_class_number?: string
          p_class_society?: string
          p_draft?: number
          p_flag_state?: string
          p_gross_tonnage?: number
          p_hull_id?: string
          p_loa?: number
          p_name?: string
          p_project_id?: string
          p_vessel_type?: string
          p_year_built?: number
        }
        Returns: Json
      }
      action_set_schedule_baseline: {
        Args: { p_project_id?: string; p_reason?: string }
        Returns: Json
      }
      action_set_service_interval: {
        Args: {
          p_every_days?: number
          p_every_hours?: number
          p_interval_id?: string
          p_last_done_hours?: number
          p_last_done_on?: string
          p_notes?: string
          p_part_id: string
          p_project_id: string
          p_reason?: string
          p_title: string
        }
        Returns: Json
      }
      action_set_vessel_model: {
        Args: {
          p_bytes?: number
          p_clear?: boolean
          p_format?: string
          p_name?: string
          p_path?: string
          p_project_id?: string
          p_transform?: Json
        }
        Returns: Json
      }
      action_size_part: {
        Args: { p_part_id: string; p_project_id?: string; p_size?: Json }
        Returns: Json
      }
      action_strike_orb_entry: {
        Args: { p_entry_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_unlink_part: {
        Args: {
          p_object_id: string
          p_object_type: string
          p_part_id: string
          p_reason?: string
        }
        Returns: Json
      }
      action_unlink_work_packages: {
        Args: {
          p_predecessor_id: string
          p_reason?: string
          p_successor_id: string
        }
        Returns: Json
      }
      action_update_defect_status: {
        Args: {
          p_client_id?: string
          p_closed_date?: string
          p_defect_id: string
          p_notes?: string
          p_status: string
        }
        Returns: Json
      }
      action_update_part: {
        Args: {
          p_category?: string
          p_clear?: string[]
          p_installed_on?: string
          p_location?: string
          p_manufacturer?: string
          p_model?: string
          p_name?: string
          p_notes?: string
          p_parent_id?: string
          p_part_id: string
          p_project_id?: string
          p_reason?: string
          p_serial_number?: string
        }
        Returns: Json
      }
      action_update_part_order: {
        Args: {
          p_cancel?: boolean
          p_expected_on?: string
          p_order_id: string
          p_received_on?: string
          p_reason?: string
          p_reference?: string
          p_supplier?: string
        }
        Returns: Json
      }
      action_update_work_package: {
        Args: {
          p_actual_cost?: number
          p_actual_end?: string
          p_actual_hours?: number
          p_actual_start?: string
          p_planned_cost?: number
          p_planned_end?: string
          p_planned_hours?: number
          p_planned_start?: string
          p_status?: string
          p_trade_contractor?: string
          p_work_package_id: string
        }
        Returns: Json
      }
      action_void_flight: {
        Args: { p_flight_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_void_log_entry: {
        Args: { p_entry_id: string; p_project_id: string; p_reason: string }
        Returns: Json
      }
      action_void_reading: {
        Args: { p_project_id: string; p_reading_id: string; p_reason: string }
        Returns: Json
      }
      action_void_service_record: {
        Args: { p_project_id: string; p_reason: string; p_record_id: string }
        Returns: Json
      }
      agent_watch_call: { Args: { p_payload: Json }; Returns: undefined }
      agent_watch_secret: { Args: never; Returns: string }
      aircraft_rerecord_hours: {
        Args: {
          p_from: string
          p_project_id: string
          p_reason: string
          p_vessel_id: string
        }
        Returns: number
      }
      aircraft_totals: { Args: { p_project_id: string }; Returns: Json }
      aircraft_totals_for: { Args: { p_vessel_id: string }; Returns: Json }
      approval_days_for_tier: {
        Args: { p_tier: Database["public"]["Enums"]["approval_tier"] }
        Returns: number
      }
      approval_tier_for_cost: {
        Args: { p_cost: number }
        Returns: Database["public"]["Enums"]["approval_tier"]
      }
      assert_not_demo: { Args: { p_what?: string }; Returns: undefined }
      asset_details_spec: { Args: { p_kind: string }; Returns: Json }
      can_keep_crew_record: {
        Args: { p_crew_id: string; p_project_id: string }
        Returns: boolean
      }
      can_perform: {
        Args: { p_action_key: string; p_project_id: string }
        Returns: boolean
      }
      can_read_finance: {
        Args: { p_project_id: string; p_vessel_id: string }
        Returns: boolean
      }
      can_read_part: {
        Args: { p_project_id: string; p_vessel_id: string }
        Returns: boolean
      }
      can_read_rest: {
        Args: { p_crew_id: string; p_project_id: string }
        Returns: boolean
      }
      clean_asset_details: {
        Args: { p_details: Json; p_kind: string }
        Returns: Json
      }
      clean_text: { Args: { p: string }; Returns: string }
      current_actor_id: { Args: never; Returns: string }
      current_actor_name: { Args: never; Returns: string }
      current_actor_role: {
        Args: { p_project_id: string }
        Returns: Database["public"]["Enums"]["user_role"]
      }
      demo_create_sandbox: {
        Args: { p_email: string; p_user_id: string }
        Returns: string
      }
      demo_purge: { Args: { p_user_id: string }; Returns: undefined }
      demo_take_agent_turn: { Args: never; Returns: boolean }
      discipline_abbrev: {
        Args: { p_discipline: Database["public"]["Enums"]["discipline"] }
        Returns: string
      }
      finance_actor_name: { Args: never; Returns: string }
      finance_api_account: {
        Args: {
          p_actor_name: string
          p_connection_id: string
          p_currency: string
          p_external_id: string
          p_name: string
        }
        Returns: {
          closed_at: string | null
          closed_reason: string | null
          connection_id: string | null
          created_at: string
          created_by_name: string | null
          currency: string
          external_id: string | null
          id: string
          name: string
          project_id: string
          provider: string
          vessel_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "finance_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finance_api_import: {
        Args: { p_account_id: string; p_actor_name: string; p_rows: Json }
        Returns: {
          account_id: string
          changed_count: number
          created_at: string
          file_name: string | null
          id: string
          imported_by_name: string | null
          new_count: number
          project_id: string
          row_count: number
          source: string
          unchanged_count: number
        }
        SetofOptions: {
          from: "*"
          to: "finance_imports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finance_by_object: {
        Args: { p_project_id: string }
        Returns: {
          currency: string
          object_id: string
          object_type: Database["public"]["Enums"]["object_type"]
          received: number
          spent: number
          transactions: number
        }[]
      }
      finance_connect_check: { Args: { p_project_id: string }; Returns: Json }
      finance_connection_check: {
        Args: { p_connection_id: string; p_manage: boolean }
        Returns: Json
      }
      finance_connection_create: {
        Args: {
          p_actor_name: string
          p_certificate_pem: string
          p_environment: string
          p_private_key: string
          p_project_id: string
          p_redirect_uri: string
        }
        Returns: {
          certificate_pem: string
          client_id: string | null
          connected_at: string | null
          connected_by_name: string | null
          created_at: string
          created_by_name: string | null
          disconnected_at: string | null
          disconnected_by_name: string | null
          disconnected_reason: string | null
          environment: string
          id: string
          last_error: string | null
          last_error_at: string | null
          last_sync_result: Json | null
          last_synced_at: string | null
          project_id: string
          provider: string
          redirect_uri: string
          status: string
          vessel_id: string | null
          webhook_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "finance_connections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finance_connection_update: {
        Args: {
          p_actor_name: string
          p_connection_id: string
          p_event: string
          p_patch: Json
        }
        Returns: {
          certificate_pem: string
          client_id: string | null
          connected_at: string | null
          connected_by_name: string | null
          created_at: string
          created_by_name: string | null
          disconnected_at: string | null
          disconnected_by_name: string | null
          disconnected_reason: string | null
          environment: string
          id: string
          last_error: string | null
          last_error_at: string | null
          last_sync_result: Json | null
          last_synced_at: string | null
          project_id: string
          provider: string
          redirect_uri: string
          status: string
          vessel_id: string | null
          webhook_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "finance_connections"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finance_event: {
        Args: {
          p_after: Json
          p_before: Json
          p_object_id: string
          p_object_type: Database["public"]["Enums"]["object_type"]
          p_project_id: string
          p_type: string
        }
        Returns: undefined
      }
      finance_import_rows: {
        Args: {
          p_account_id: string
          p_file_name?: string
          p_rows: Json
          p_source: string
        }
        Returns: {
          account_id: string
          changed_count: number
          created_at: string
          file_name: string | null
          id: string
          imported_by_name: string | null
          new_count: number
          project_id: string
          row_count: number
          source: string
          unchanged_count: number
        }
        SetofOptions: {
          from: "*"
          to: "finance_imports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finance_object_scope: {
        Args: { p_object_id: string; p_object_type: string }
        Returns: Record<string, unknown>
      }
      finance_secret_get: {
        Args: { p_connection_id: string; p_kind: string }
        Returns: string
      }
      finance_secret_put: {
        Args: { p_connection_id: string; p_kind: string; p_value: string }
        Returns: undefined
      }
      finance_secrets_revoke: {
        Args: { p_connection_id: string }
        Returns: number
      }
      finance_summary: {
        Args: { p_from: string; p_project_id: string; p_to: string }
        Returns: {
          amount: number
          category: string
          currency: string
          month: string
        }[]
      }
      flight_hours: {
        Args: { f: Database["public"]["Tables"]["aircraft_flights"]["Row"] }
        Returns: number
      }
      is_demo_user: { Args: never; Returns: boolean }
      is_project_member: { Args: { p_project_id: string }; Returns: boolean }
      log_alongside: {
        Args: {
          p_body: string
          p_kind: Database["public"]["Enums"]["log_entry_kind"]
          p_part_id: string
          p_project_id: string
          p_when: string
        }
        Returns: string
      }
      mention_context: {
        Args: {
          p_id: string
          p_type: Database["public"]["Enums"]["object_type"]
        }
        Returns: Record<string, unknown>
      }
      model_vector_ok: { Args: { p: Json; p_keys: string[] }; Returns: boolean }
      operations_project: {
        Args: { p_project_id: string }
        Returns: {
          actual_delivery: string | null
          actual_start: string | null
          budget_contingency: number | null
          budget_locked: number | null
          budget_spent: number | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          id: string
          name: string
          phase: Database["public"]["Enums"]["project_phase"]
          planned_delivery: string | null
          planned_start: string | null
          project_type: Database["public"]["Enums"]["project_type"]
          survey_due_date: string | null
          vessel_id: string | null
          yard_location: string | null
          yard_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      parse_discipline: {
        Args: { p: string }
        Returns: Database["public"]["Enums"]["discipline"]
      }
      part_is_on_project: {
        Args: {
          p_part: Database["public"]["Tables"]["parts"]["Row"]
          p_project_id: string
        }
        Returns: boolean
      }
      payment_can_read: { Args: { p_project_id: string }; Returns: boolean }
      payment_condition: {
        Args: { p_c: Json; p_project_id: string }
        Returns: Json
      }
      payment_status: { Args: { p_project_id: string }; Returns: Json }
      project_asset_kind: {
        Args: { p_type: Database["public"]["Enums"]["project_type"] }
        Returns: string
      }
      project_of_object: {
        Args: { p_object_id: string; p_object_type: string }
        Returns: string
      }
      project_phases: {
        Args: { p_project_type: Database["public"]["Enums"]["project_type"] }
        Returns: string[]
      }
      refit_for_day: {
        Args: { p_day: string; p_vessel_id: string }
        Returns: string
      }
      require_approval_authority: {
        Args: { p_approval_id: string }
        Returns: undefined
      }
      require_finance: {
        Args: { p_project_id: string }
        Returns: {
          actual_delivery: string | null
          actual_start: string | null
          budget_contingency: number | null
          budget_locked: number | null
          budget_spent: number | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          id: string
          name: string
          phase: Database["public"]["Enums"]["project_phase"]
          planned_delivery: string | null
          planned_start: string | null
          project_type: Database["public"]["Enums"]["project_type"]
          survey_due_date: string | null
          vessel_id: string | null
          yard_location: string | null
          yard_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_payment_side: {
        Args: { p_project_id: string }
        Returns: {
          actual_delivery: string | null
          actual_start: string | null
          budget_contingency: number | null
          budget_locked: number | null
          budget_spent: number | null
          class_society: Database["public"]["Enums"]["class_society"] | null
          created_at: string | null
          id: string
          name: string
          phase: Database["public"]["Enums"]["project_phase"]
          planned_delivery: string | null
          planned_start: string | null
          project_type: Database["public"]["Enums"]["project_type"]
          survey_due_date: string | null
          vessel_id: string | null
          yard_location: string | null
          yard_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_permission: {
        Args: { p_action_key: string; p_project_id: string }
        Returns: undefined
      }
      require_permission_for_object: {
        Args: {
          p_action_key: string
          p_object_id: string
          p_object_type: string
        }
        Returns: undefined
      }
      require_vessel_kind: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      resolve_project: { Args: { p_explicit: string }; Returns: string }
      rest_breaches: {
        Args: { p_days: number; p_schedule: Json }
        Returns: Json
      }
      rest_summary: {
        Args: { p_month: number; p_project_id: string; p_year: number }
        Returns: Json
      }
      sea_time: {
        Args: { p_from?: string; p_project_id: string; p_to?: string }
        Returns: {
          crew_id: string
          days_aboard: number
          first_day: string
          last_day: string
          nautical_miles: number
          sea_service_days: number
          standby_days: number
          watchkeeping_days: number
          yard_days: number
        }[]
      }
      service_due: {
        Args: { p_project_id: string }
        Returns: {
          days_left: number
          due_hours: number
          due_on: string
          every_days: number
          every_hours: number
          hours_left: number
          hours_now: number
          hours_read_at: string
          hours_since: number
          interval_id: string
          last_done_on: string
          last_hours: number
          last_is_baseline: boolean
          part_id: string
          part_name: string
          status: string
          title: string
        }[]
      }
      service_due_superseded_036: {
        Args: { p_project_id: string }
        Returns: {
          days_left: number
          due_hours: number
          due_on: string
          every_days: number
          every_hours: number
          hours_left: number
          hours_now: number
          hours_read_at: string
          interval_id: string
          last_done_on: string
          last_hours: number
          last_is_baseline: boolean
          part_id: string
          part_name: string
          status: string
          title: string
        }[]
      }
      set_agent_brief_email: {
        Args: { p_on: boolean; p_project_id: string }
        Returns: boolean
      }
      space_is_on_project: {
        Args: {
          p_project_id: string
          p_space: Database["public"]["Tables"]["spaces"]["Row"]
        }
        Returns: boolean
      }
      vessel_part: {
        Args: { p_part_id: string; p_project_id: string }
        Returns: {
          category: Database["public"]["Enums"]["discipline"] | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          designation: string | null
          id: string
          installed_on: string | null
          kind: string | null
          location: string | null
          manufacturer: string | null
          model: string | null
          model_position: Json | null
          model_size: Json | null
          name: string
          notes: string | null
          parent_id: string | null
          project_id: string | null
          removed_at: string | null
          removed_by_name: string | null
          removed_reason: string | null
          safety_critical: boolean
          serial_number: string | null
          space_id: string | null
          updated_at: string | null
          vessel_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "parts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      yard_days: {
        Args: { p_project_id: string }
        Returns: {
          crew_aboard: number
          log_date: string
          port: string
          recorded_by_name: string
        }[]
      }
    }
    Enums: {
      action_item_status: "OPEN" | "ACKNOWLEDGED" | "DONE" | "DECLINED"
      approval_status: "PENDING" | "APPROVED" | "REJECTED" | "ESCALATED"
      approval_tier: "TIER_1" | "TIER_2" | "TIER_3"
      attendance_status: "PRESENT" | "HOLIDAY" | "ABSENT"
      change_order_status:
        | "DRAFT"
        | "PENDING_APPROVAL"
        | "APPROVED"
        | "REJECTED"
        | "IMPLEMENTED"
      change_order_trigger:
        | "CLASS_REQUIREMENT"
        | "OWNER_REQUEST"
        | "DEFECT_DISCOVERY"
        | "SCOPE_GROWTH"
        | "REGULATORY"
      class_society: "LLOYDS" | "BV" | "RINA" | "DNV" | "ABS" | "OTHER"
      defect_severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
      defect_status:
        | "OPEN"
        | "IN_PROGRESS"
        | "PENDING_APPROVAL"
        | "CLOSED"
        | "DISPUTED"
      discipline:
        | "STRUCTURAL"
        | "HULL"
        | "MECHANICAL"
        | "ELECTRICAL"
        | "RIGGING"
        | "INTERIOR"
        | "PAINT"
        | "CLASS"
        | "SAFETY"
        | "PLANNING"
        | "CADASTRAL"
        | "ENERGY"
        | "LANDSCAPE"
        | "AIRFRAME"
        | "POWERPLANT"
        | "AVIONICS"
      disposition: "REPAIR" | "REPLACE" | "MONITOR" | "ACCEPT_AS_IS" | "PENDING"
      doc_type:
        | "SURVEY_REPORT"
        | "CLASS_CERTIFICATE"
        | "DRAWING"
        | "SPECIFICATION"
        | "NCR"
        | "CHANGE_ORDER"
        | "APPROVAL"
        | "CORRESPONDENCE"
        | "PHOTO"
        | "OTHER"
        | "VISURA_CATASTALE"
        | "PLANIMETRIA_CATASTALE"
        | "BUILDING_PERMIT"
        | "AMNESTY"
        | "HABITABILITY"
        | "ENERGY_CERTIFICATE"
        | "DEED"
        | "COMPLIANCE_DECLARATION"
        | "LANDSCAPE_CLEARANCE"
        | "CRS"
        | "AIRWORTHINESS_REVIEW"
        | "TECH_LOG"
      document_status: "DRAFT" | "UNDER_REVIEW" | "APPROVED" | "SUPERSEDED"
      inspection_result: "PASS" | "CONDITIONAL_PASS" | "FAIL" | "PENDING"
      log_entry_kind:
        | "NOTE"
        | "NAVIGATION"
        | "ENGINE"
        | "DEFECT"
        | "SAFETY"
        | "BUNKERING"
        | "WEATHER"
        | "MAINTENANCE"
      log_status: "SEA_SERVICE" | "STANDBY" | "YARD"
      membership_status: "INVITED" | "ACTIVE" | "LEFT"
      message_kind:
        | "NOTE"
        | "DECISION"
        | "UNPLANNED_WORK"
        | "MEETING_NOTE"
        | "HANDOVER"
      message_source: "APP" | "MEETING" | "EMAIL"
      object_type:
        | "VESSEL"
        | "PROJECT"
        | "WORK_PACKAGE"
        | "CHANGE_ORDER"
        | "INSPECTION_EVENT"
        | "DEFECT_RECORD"
        | "OWNER_APPROVAL"
        | "DOCUMENT"
        | "SUBCONTRACTOR"
        | "MESSAGE"
        | "PROJECT_MEMBER"
        | "ACTION_ITEM"
        | "PART"
        | "SPACE"
        | "CREW"
        | "LOG_DAY"
        | "LOG_ENTRY"
        | "REST_RECORD"
        | "READING"
        | "SERVICE_INTERVAL"
        | "SERVICE_RECORD"
        | "CREW_CERTIFICATE"
        | "ORB_ENTRY"
        | "FINANCE_ACCOUNT"
        | "FINANCE_TRANSACTION"
        | "FINANCE_ALLOCATION"
        | "FINANCE_IMPORT"
        | "FINANCE_RECEIPT"
        | "FINANCE_CONNECTION"
        | "PAYMENT_AGREEMENT"
        | "PAYMENT_MILESTONE"
        | "FLIGHT"
      project_phase:
        | "PRE_SURVEY"
        | "HAUL_OUT"
        | "STRUCTURAL"
        | "SYSTEMS"
        | "INTERIOR"
        | "SEA_TRIALS"
        | "DELIVERED"
        | "DOCUMENT_GATHERING"
        | "SURVEY"
        | "COMPLIANCE_REVIEW"
        | "REMEDIATION"
        | "CERTIFICATION"
        | "IN_SERVICE"
        | "INDUCTION"
        | "FUNCTIONAL_TESTS"
        | "RETURN_TO_SERVICE"
      project_type:
        | "FIVE_YEAR_SURVEY"
        | "REFIT"
        | "NEWBUILD"
        | "ANNUAL_SURVEY"
        | "DAMAGE_REPAIR"
        | "PROPERTY"
        | "OPERATIONS"
        | "AIRCRAFT_CHECK"
        | "AIRCRAFT_REFURB"
      root_cause:
        | "WEAR"
        | "CORROSION"
        | "IMPACT"
        | "FATIGUE"
        | "INSTALLATION_ERROR"
        | "DESIGN_DEFICIENCY"
        | "MOISTURE_INGRESS"
        | "OTHER"
        | "UNPERMITTED_WORKS"
        | "CADASTRAL_MISMATCH"
        | "MISSING_CERTIFICATE"
        | "EXPIRED_PERMIT"
      user_role:
        | "OWNERS_REP"
        | "OWNER"
        | "CAPTAIN"
        | "YARD_PM"
        | "CLASS_SURVEYOR"
        | "SUBCONTRACTOR"
        | "NAVAL_ARCHITECT"
        | "CREW"
      work_package_status:
        | "DRAFT"
        | "SCOPED"
        | "ACTIVE"
        | "EXPANDED"
        | "ON_HOLD"
        | "COMPLETE"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      action_item_status: ["OPEN", "ACKNOWLEDGED", "DONE", "DECLINED"],
      approval_status: ["PENDING", "APPROVED", "REJECTED", "ESCALATED"],
      approval_tier: ["TIER_1", "TIER_2", "TIER_3"],
      attendance_status: ["PRESENT", "HOLIDAY", "ABSENT"],
      change_order_status: [
        "DRAFT",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
        "IMPLEMENTED",
      ],
      change_order_trigger: [
        "CLASS_REQUIREMENT",
        "OWNER_REQUEST",
        "DEFECT_DISCOVERY",
        "SCOPE_GROWTH",
        "REGULATORY",
      ],
      class_society: ["LLOYDS", "BV", "RINA", "DNV", "ABS", "OTHER"],
      defect_severity: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      defect_status: [
        "OPEN",
        "IN_PROGRESS",
        "PENDING_APPROVAL",
        "CLOSED",
        "DISPUTED",
      ],
      discipline: [
        "STRUCTURAL",
        "HULL",
        "MECHANICAL",
        "ELECTRICAL",
        "RIGGING",
        "INTERIOR",
        "PAINT",
        "CLASS",
        "SAFETY",
        "PLANNING",
        "CADASTRAL",
        "ENERGY",
        "LANDSCAPE",
        "AIRFRAME",
        "POWERPLANT",
        "AVIONICS",
      ],
      disposition: ["REPAIR", "REPLACE", "MONITOR", "ACCEPT_AS_IS", "PENDING"],
      doc_type: [
        "SURVEY_REPORT",
        "CLASS_CERTIFICATE",
        "DRAWING",
        "SPECIFICATION",
        "NCR",
        "CHANGE_ORDER",
        "APPROVAL",
        "CORRESPONDENCE",
        "PHOTO",
        "OTHER",
        "VISURA_CATASTALE",
        "PLANIMETRIA_CATASTALE",
        "BUILDING_PERMIT",
        "AMNESTY",
        "HABITABILITY",
        "ENERGY_CERTIFICATE",
        "DEED",
        "COMPLIANCE_DECLARATION",
        "LANDSCAPE_CLEARANCE",
        "CRS",
        "AIRWORTHINESS_REVIEW",
        "TECH_LOG",
      ],
      document_status: ["DRAFT", "UNDER_REVIEW", "APPROVED", "SUPERSEDED"],
      inspection_result: ["PASS", "CONDITIONAL_PASS", "FAIL", "PENDING"],
      log_entry_kind: [
        "NOTE",
        "NAVIGATION",
        "ENGINE",
        "DEFECT",
        "SAFETY",
        "BUNKERING",
        "WEATHER",
        "MAINTENANCE",
      ],
      log_status: ["SEA_SERVICE", "STANDBY", "YARD"],
      membership_status: ["INVITED", "ACTIVE", "LEFT"],
      message_kind: [
        "NOTE",
        "DECISION",
        "UNPLANNED_WORK",
        "MEETING_NOTE",
        "HANDOVER",
      ],
      message_source: ["APP", "MEETING", "EMAIL"],
      object_type: [
        "VESSEL",
        "PROJECT",
        "WORK_PACKAGE",
        "CHANGE_ORDER",
        "INSPECTION_EVENT",
        "DEFECT_RECORD",
        "OWNER_APPROVAL",
        "DOCUMENT",
        "SUBCONTRACTOR",
        "MESSAGE",
        "PROJECT_MEMBER",
        "ACTION_ITEM",
        "PART",
        "SPACE",
        "CREW",
        "LOG_DAY",
        "LOG_ENTRY",
        "REST_RECORD",
        "READING",
        "SERVICE_INTERVAL",
        "SERVICE_RECORD",
        "CREW_CERTIFICATE",
        "ORB_ENTRY",
        "FINANCE_ACCOUNT",
        "FINANCE_TRANSACTION",
        "FINANCE_ALLOCATION",
        "FINANCE_IMPORT",
        "FINANCE_RECEIPT",
        "FINANCE_CONNECTION",
        "PAYMENT_AGREEMENT",
        "PAYMENT_MILESTONE",
        "FLIGHT",
      ],
      project_phase: [
        "PRE_SURVEY",
        "HAUL_OUT",
        "STRUCTURAL",
        "SYSTEMS",
        "INTERIOR",
        "SEA_TRIALS",
        "DELIVERED",
        "DOCUMENT_GATHERING",
        "SURVEY",
        "COMPLIANCE_REVIEW",
        "REMEDIATION",
        "CERTIFICATION",
        "IN_SERVICE",
        "INDUCTION",
        "FUNCTIONAL_TESTS",
        "RETURN_TO_SERVICE",
      ],
      project_type: [
        "FIVE_YEAR_SURVEY",
        "REFIT",
        "NEWBUILD",
        "ANNUAL_SURVEY",
        "DAMAGE_REPAIR",
        "PROPERTY",
        "OPERATIONS",
        "AIRCRAFT_CHECK",
        "AIRCRAFT_REFURB",
      ],
      root_cause: [
        "WEAR",
        "CORROSION",
        "IMPACT",
        "FATIGUE",
        "INSTALLATION_ERROR",
        "DESIGN_DEFICIENCY",
        "MOISTURE_INGRESS",
        "OTHER",
        "UNPERMITTED_WORKS",
        "CADASTRAL_MISMATCH",
        "MISSING_CERTIFICATE",
        "EXPIRED_PERMIT",
      ],
      user_role: [
        "OWNERS_REP",
        "OWNER",
        "CAPTAIN",
        "YARD_PM",
        "CLASS_SURVEYOR",
        "SUBCONTRACTOR",
        "NAVAL_ARCHITECT",
        "CREW",
      ],
      work_package_status: [
        "DRAFT",
        "SCOPED",
        "ACTIVE",
        "EXPANDED",
        "ON_HOLD",
        "COMPLETE",
      ],
    },
  },
} as const
