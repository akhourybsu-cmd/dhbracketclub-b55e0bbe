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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activity_feed: {
        Row: {
          actor_user_id: string
          club_id: string
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          club_id?: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          actor_user_id?: string
          club_id?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_feed_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_feed_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      admin_logs: {
        Row: {
          action_payload: Json | null
          action_type: string
          actor_user_id: string
          created_at: string
          id: string
          pool_id: string
        }
        ComputedFields: never
        Insert: {
          action_payload?: Json | null
          action_type: string
          actor_user_id: string
          created_at?: string
          id?: string
          pool_id: string
        }
        Update: {
          action_payload?: Json | null
          action_type?: string
          actor_user_id?: string
          created_at?: string
          id?: string
          pool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_logs_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_notes: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          subject_id: string | null
          subject_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          subject_id?: string | null
          subject_type: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          subject_id?: string | null
          subject_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_rate_limits: {
        Row: {
          count: number
          function_name: string
          updated_at: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          function_name: string
          updated_at?: string
          user_id: string
          window_start: string
        }
        Update: {
          count?: number
          function_name?: string
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      ai_usage_log: {
        Row: {
          club_id: string | null
          completion_tokens: number
          created_at: string
          error_status: number | null
          feature: string | null
          function_name: string
          id: string
          model: string
          prompt_tokens: number
          success: boolean
          total_tokens: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          completion_tokens?: number
          created_at?: string
          error_status?: number | null
          feature?: string | null
          function_name: string
          id?: string
          model: string
          prompt_tokens?: number
          success?: boolean
          total_tokens?: number
          user_id?: string | null
        }
        Update: {
          club_id?: string | null
          completion_tokens?: number
          created_at?: string
          error_status?: number | null
          feature?: string | null
          function_name?: string
          id?: string
          model?: string
          prompt_tokens?: number
          success?: boolean
          total_tokens?: number
          user_id?: string | null
        }
        Relationships: []
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          published_at: string | null
          severity: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          published_at?: string | null
          severity?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          published_at?: string | null
          severity?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_change_requests: {
        Row: {
          app_name: string
          app_slug: string
          author_id: string
          category: string
          club_id: string
          created_at: string
          details: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          app_name: string
          app_slug: string
          author_id: string
          category: string
          club_id: string
          created_at?: string
          details: string
          id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          app_name?: string
          app_slug?: string
          author_id?: string
          category?: string
          club_id?: string
          created_at?: string
          details?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_change_requests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      app_feature_flags: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          key: string
          rollout: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          key: string
          rollout?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          key?: string
          rollout?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      arcade_chain_shots: {
        Row: {
          command: NonNullable<Json>
          run_id: string
          shot_index: number
          tee_hole: number | null
        }
        ComputedFields: never
        Insert: {
          command: NonNullable<Json>
          run_id: string
          shot_index: number
          tee_hole?: number | null
        }
        Update: {
          command?: NonNullable<Json>
          run_id?: string
          shot_index?: number
          tee_hole?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "arcade_chain_shots_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "arcade_run_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      arcade_daily_courses: {
        Row: {
          club_id: string
          course_date: string
          game_key: string
          id: string
          ruleset_version: string
          seed: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          course_date: string
          game_key: string
          id?: string
          ruleset_version: string
          seed?: string
        }
        Update: {
          club_id?: string
          course_date?: string
          game_key?: string
          id?: string
          ruleset_version?: string
          seed?: string
        }
        Relationships: [
          {
            foreignKeyName: "arcade_daily_courses_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arcade_daily_courses_game_key_ruleset_version_fkey"
            columns: ["game_key", "ruleset_version"]
            isOneToOne: false
            referencedRelation: "arcade_rulesets"
            referencedColumns: ["game_key", "ruleset_version"]
          },
        ]
      }
      arcade_rulesets: {
        Row: {
          asset_slug: string
          game_key: string
          is_current: boolean
          max_ticks: number
          ruleset_version: string
          tick_rate: number
        }
        ComputedFields: never
        Insert: {
          asset_slug: string
          game_key: string
          is_current?: boolean
          max_ticks: number
          ruleset_version: string
          tick_rate: number
        }
        Update: {
          asset_slug?: string
          game_key?: string
          is_current?: boolean
          max_ticks?: number
          ruleset_version?: string
          tick_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "arcade_rulesets_asset_slug_fkey"
            columns: ["asset_slug"]
            isOneToOne: false
            referencedRelation: "platform_assets"
            referencedColumns: ["slug"]
          },
        ]
      }
      arcade_run_sessions: {
        Row: {
          challenge_id: string | null
          client_build: string | null
          club_id: string
          created_at: string
          expires_at: string
          game_key: string
          id: string
          lease_until: string | null
          receipt: Json | null
          rejection_code: string | null
          replay_encoding_version: number | null
          replay_hash: string | null
          request_id: string
          ruleset_version: string
          seed: string
          shot_checkpoint: Json | null
          shot_count: number
          started_at: string
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
          verified_at: string | null
          arcade_envelope: Json | null
          arcade_period_envelope: Json | null
        }
        ComputedFields: "arcade_envelope" | "arcade_period_envelope"
        Insert: {
          challenge_id?: string | null
          client_build?: string | null
          club_id: string
          created_at?: string
          expires_at: string
          game_key: string
          id?: string
          lease_until?: string | null
          receipt?: Json | null
          rejection_code?: string | null
          replay_encoding_version?: number | null
          replay_hash?: string | null
          request_id: string
          ruleset_version: string
          seed: string
          shot_checkpoint?: Json | null
          shot_count?: number
          started_at?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          challenge_id?: string | null
          client_build?: string | null
          club_id?: string
          created_at?: string
          expires_at?: string
          game_key?: string
          id?: string
          lease_until?: string | null
          receipt?: Json | null
          rejection_code?: string | null
          replay_encoding_version?: number | null
          replay_hash?: string | null
          request_id?: string
          ruleset_version?: string
          seed?: string
          shot_checkpoint?: Json | null
          shot_count?: number
          started_at?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arcade_run_sessions_challenge_id_club_id_game_key_ruleset__fkey"
            columns: ["challenge_id", "club_id", "game_key", "ruleset_version"]
            isOneToOne: false
            referencedRelation: "arcade_daily_courses"
            referencedColumns: ["id", "club_id", "game_key", "ruleset_version"]
          },
          {
            foreignKeyName: "arcade_run_sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arcade_run_sessions_game_key_ruleset_version_fkey"
            columns: ["game_key", "ruleset_version"]
            isOneToOne: false
            referencedRelation: "arcade_rulesets"
            referencedColumns: ["game_key", "ruleset_version"]
          },
        ]
      }
      arcade_scores: {
        Row: {
          aces: number | null
          achieved_at: string
          challenge_id: string | null
          club_id: string
          created_at: string
          game_key: string
          id: string
          kills: number | null
          ruleset_version: string
          run_id: string
          score: number
          simulation_ticks: number | null
          summary: NonNullable<Json>
          user_id: string
          wave: number | null
        }
        ComputedFields: never
        Insert: {
          aces?: number | null
          achieved_at: string
          challenge_id?: string | null
          club_id: string
          created_at?: string
          game_key: string
          id?: string
          kills?: number | null
          ruleset_version: string
          run_id: string
          score: number
          simulation_ticks?: number | null
          summary: NonNullable<Json>
          user_id: string
          wave?: number | null
        }
        Update: {
          aces?: number | null
          achieved_at?: string
          challenge_id?: string | null
          club_id?: string
          created_at?: string
          game_key?: string
          id?: string
          kills?: number | null
          ruleset_version?: string
          run_id?: string
          score?: number
          simulation_ticks?: number | null
          summary?: NonNullable<Json>
          user_id?: string
          wave?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "arcade_scores_challenge_id_club_id_game_key_ruleset_versio_fkey"
            columns: ["challenge_id", "club_id", "game_key", "ruleset_version"]
            isOneToOne: false
            referencedRelation: "arcade_daily_courses"
            referencedColumns: ["id", "club_id", "game_key", "ruleset_version"]
          },
          {
            foreignKeyName: "arcade_scores_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arcade_scores_game_key_ruleset_version_fkey"
            columns: ["game_key", "ruleset_version"]
            isOneToOne: false
            referencedRelation: "arcade_rulesets"
            referencedColumns: ["game_key", "ruleset_version"]
          },
          {
            foreignKeyName: "arcade_scores_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "arcade_run_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      bellwake_batches: {
        Row: {
          digest: string
          run_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          digest: string
          run_id: string
          seq: number
        }
        Update: {
          digest?: string
          run_id?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "bellwake_batches_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "arcade_run_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      bellwake_checkpoints: {
        Row: {
          next_seq: number
          run_id: string
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          next_seq?: number
          run_id: string
          state: NonNullable<Json>
        }
        Update: {
          next_seq?: number
          run_id?: string
          state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "bellwake_checkpoints_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "arcade_run_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      bracket_picks: {
        Row: {
          bracket_id: string
          club_id: string
          created_at: string
          game_id: string
          id: string
          picked_in_round: number
          picked_team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bracket_id: string
          club_id?: string
          created_at?: string
          game_id: string
          id?: string
          picked_in_round: number
          picked_team_id: string
          updated_at?: string
        }
        Update: {
          bracket_id?: string
          club_id?: string
          created_at?: string
          game_id?: string
          id?: string
          picked_in_round?: number
          picked_team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bracket_picks_bracket_id_fkey"
            columns: ["bracket_id"]
            isOneToOne: false
            referencedRelation: "brackets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bracket_picks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bracket_picks_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bracket_picks_picked_team_id_fkey"
            columns: ["picked_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      brackets: {
        Row: {
          club_id: string
          created_at: string
          id: string
          pool_id: string
          status: string | null
          submitted_at: string | null
          tiebreaker_score: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          id?: string
          pool_id: string
          status?: string | null
          submitted_at?: string | null
          tiebreaker_score?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          pool_id?: string
          status?: string | null
          submitted_at?: string | null
          tiebreaker_score?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brackets_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brackets_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brackets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_categories: {
        Row: {
          club_id: string
          created_at: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "channel_categories_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_notification_prefs: {
        Row: {
          channel_id: string
          created_at: string
          id: string
          mode: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          created_at?: string
          id?: string
          mode?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel_id?: string
          created_at?: string
          id?: string
          mode?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_notification_prefs_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_read_states: {
        Row: {
          channel_id: string
          club_id: string
          id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          club_id?: string
          id?: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          channel_id?: string
          club_id?: string
          id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_read_states_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_read_states_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          archived_at: string | null
          category_id: string | null
          channel_type: string
          club_id: string
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_default: boolean
          name: string
          position: number
          post_permission: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category_id?: string | null
          channel_type?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_default?: boolean
          name: string
          position?: number
          post_permission?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category_id?: string | null
          channel_type?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_default?: boolean
          name?: string
          position?: number
          post_permission?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "channels_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "channel_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channels_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_attachment_references: {
        Row: {
          message_id: string
          object_path: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          object_path: string
        }
        Update: {
          message_id?: string
          object_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_attachment_references_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      club_ai_settings: {
        Row: {
          ai_enabled: boolean
          club_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          club_id: string
          updated_at?: string
        }
        Update: {
          ai_enabled?: boolean
          club_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      club_celebration_settings: {
        Row: {
          admins_can_manage_all: boolean
          allow_members_to_add_birthdays: boolean
          allow_members_to_create_milestones: boolean
          auto_generate_connect_prompts: boolean
          club_id: string
          created_at: string
          day_of_reminder: boolean
          reminder_days_before: number
          show_in_connect: boolean
          show_on_home: boolean
          show_on_profiles: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admins_can_manage_all?: boolean
          allow_members_to_add_birthdays?: boolean
          allow_members_to_create_milestones?: boolean
          auto_generate_connect_prompts?: boolean
          club_id: string
          created_at?: string
          day_of_reminder?: boolean
          reminder_days_before?: number
          show_in_connect?: boolean
          show_on_home?: boolean
          show_on_profiles?: boolean
          updated_at?: string
        }
        Update: {
          admins_can_manage_all?: boolean
          allow_members_to_add_birthdays?: boolean
          allow_members_to_create_milestones?: boolean
          auto_generate_connect_prompts?: boolean
          club_id?: string
          created_at?: string
          day_of_reminder?: boolean
          reminder_days_before?: number
          show_in_connect?: boolean
          show_on_home?: boolean
          show_on_profiles?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_celebration_settings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_installed_assets: {
        Row: {
          asset_id: string
          club_id: string
          configuration_json: NonNullable<Json>
          created_at: string
          enabled: boolean
          id: string
          installed_at: string
          installed_by: string | null
          sort_order: number
          updated_at: string
          visible_to_members: boolean
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          club_id: string
          configuration_json?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          installed_at?: string
          installed_by?: string | null
          sort_order?: number
          updated_at?: string
          visible_to_members?: boolean
        }
        Update: {
          asset_id?: string
          club_id?: string
          configuration_json?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          installed_at?: string
          installed_by?: string | null
          sort_order?: number
          updated_at?: string
          visible_to_members?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "club_installed_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "platform_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_installed_assets_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_members: {
        Row: {
          club_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          club_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_members_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_milestones: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          milestone_date: string
          recurrence: string
          title: string
          type: string
          updated_at: string
          user_id: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          milestone_date: string
          recurrence?: string
          title: string
          type?: string
          updated_at?: string
          user_id?: string | null
          visibility?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          milestone_date?: string
          recurrence?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_milestones_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_milestones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_milestones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_requests: {
        Row: {
          created_at: string
          id: string
          proposed_name: string
          reason: string | null
          requested_by: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_note: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          proposed_name: string
          reason?: string | null
          requested_by: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_note?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          proposed_name?: string
          reason?: string | null
          requested_by?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          accent_color: string
          banner_url: string | null
          created_at: string
          description: string | null
          id: string
          join_password: string | null
          logo_url: string | null
          name: string
          owner_admin_id: string | null
          password_visible: boolean
          settings: NonNullable<Json>
          slug: string
          status: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          banner_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          join_password?: string | null
          logo_url?: string | null
          name: string
          owner_admin_id?: string | null
          password_visible?: boolean
          settings?: NonNullable<Json>
          slug: string
          status?: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          accent_color?: string
          banner_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          join_password?: string | null
          logo_url?: string | null
          name?: string
          owner_admin_id?: string | null
          password_visible?: boolean
          settings?: NonNullable<Json>
          slug?: string
          status?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_owner_admin_id_fkey"
            columns: ["owner_admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          status: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          status?: string
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_audit: {
        Row: {
          action: string
          actor: string | null
          at: string
          fixture_id: string | null
          id: number
          reason: string
          season_id: string
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          fixture_id?: string | null
          id?: never
          reason: string
          season_id: string
          team_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          fixture_id?: string | null
          id?: never
          reason?: string
          season_id?: string
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csf_audit_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_audit_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_audit_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_audit_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_bookmarks: {
        Row: {
          fixture_id: string
          sequence: number
          spoiler_safe: boolean
          viewer: string
        }
        ComputedFields: never
        Insert: {
          fixture_id: string
          sequence: number
          spoiler_safe: boolean
          viewer: string
        }
        Update: {
          fixture_id?: string
          sequence?: number
          spoiler_safe?: boolean
          viewer?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_bookmarks_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_bookmarks_viewer_fkey"
            columns: ["viewer"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_bye_reports: {
        Row: {
          data: NonNullable<Json>
          season_id: string
          team_id: string
          week: number
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          season_id: string
          team_id: string
          week: number
        }
        Update: {
          data?: NonNullable<Json>
          season_id?: string
          team_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_bye_reports_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
          {
            foreignKeyName: "csf_bye_reports_season_id_week_fkey"
            columns: ["season_id", "week"]
            isOneToOne: false
            referencedRelation: "csf_weeks"
            referencedColumns: ["season_id", "week"]
          },
        ]
      }
      csf_claims: {
        Row: {
          candidate_id: string
          created_at: string
          season_id: string
          slot_id: string
          status: string
          team_id: string
          week: number
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          season_id: string
          slot_id: string
          status: string
          team_id: string
          week: number
        }
        Update: {
          candidate_id?: string
          created_at?: string
          season_id?: string
          slot_id?: string
          status?: string
          team_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_claims_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "csf_free_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_claims_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_claims_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
        ]
      }
      csf_crest_uploads: {
        Row: {
          club_id: string
          created_at: string
          id: string
          published: boolean
          season_id: string
          team_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          published?: boolean
          season_id: string
          team_id: string
          uploaded_by: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          published?: boolean
          season_id?: string
          team_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_crest_uploads_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_crest_uploads_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_crest_uploads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_entries: {
        Row: {
          archived_desk: Json | null
          caretaker: boolean
          coach_id: string | null
          condition: NonNullable<Json>
          cpu: boolean
          draw_no: string
          identity: NonNullable<Json>
          last_plan: NonNullable<Json>
          public_depth: NonNullable<Json>
          season_id: string
          seed_rank: number | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          archived_desk?: Json | null
          caretaker?: boolean
          coach_id?: string | null
          condition?: NonNullable<Json>
          cpu?: boolean
          draw_no: string
          identity: NonNullable<Json>
          last_plan?: NonNullable<Json>
          public_depth?: NonNullable<Json>
          season_id: string
          seed_rank?: number | null
          team_id: string
        }
        Update: {
          archived_desk?: Json | null
          caretaker?: boolean
          coach_id?: string | null
          condition?: NonNullable<Json>
          cpu?: boolean
          draw_no?: string
          identity?: NonNullable<Json>
          last_plan?: NonNullable<Json>
          public_depth?: NonNullable<Json>
          season_id?: string
          seed_rank?: number | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_entries_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_entries_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_film_chunks: {
        Row: {
          away_trace: NonNullable<Json>
          chunk: number
          events: NonNullable<Json>
          first_seq: number
          fixture_id: string
          home_trace: NonNullable<Json>
          last_seq: number
        }
        ComputedFields: never
        Insert: {
          away_trace: NonNullable<Json>
          chunk: number
          events: NonNullable<Json>
          first_seq: number
          fixture_id: string
          home_trace: NonNullable<Json>
          last_seq: number
        }
        Update: {
          away_trace?: NonNullable<Json>
          chunk?: number
          events?: NonNullable<Json>
          first_seq?: number
          fixture_id?: string
          home_trace?: NonNullable<Json>
          last_seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_film_chunks_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_fixtures: {
        Row: {
          away_id: string
          away_score: number | null
          final_at: string | null
          forfeit: boolean
          home_id: string
          home_score: number | null
          id: string
          rules_version: number
          season_id: string
          stage: string
          status: string
          summary: Json | null
          week: number
          wind: number
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          away_id: string
          away_score?: number | null
          final_at?: string | null
          forfeit?: boolean
          home_id: string
          home_score?: number | null
          id?: string
          rules_version?: number
          season_id: string
          stage: string
          status?: string
          summary?: Json | null
          week: number
          wind?: number
          winner_id?: string | null
        }
        Update: {
          away_id?: string
          away_score?: number | null
          final_at?: string | null
          forfeit?: boolean
          home_id?: string
          home_score?: number | null
          id?: string
          rules_version?: number
          season_id?: string
          stage?: string
          status?: string
          summary?: Json | null
          week?: number
          wind?: number
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csf_fixtures_season_id_away_id_fkey"
            columns: ["season_id", "away_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
          {
            foreignKeyName: "csf_fixtures_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_fixtures_season_id_home_id_fkey"
            columns: ["season_id", "home_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
        ]
      }
      csf_franchises: {
        Row: {
          book: NonNullable<Json>
          book_revision: number
          club_id: string
          id: string
          identity: NonNullable<Json>
          legacy_desk_before_reset: boolean
          manual_setup: boolean
          owner_id: string | null
          roster: NonNullable<Json>
          roster_reset_at: string | null
          roster_revision: number
        }
        ComputedFields: never
        Insert: {
          book?: NonNullable<Json>
          book_revision?: number
          club_id: string
          id?: string
          identity: NonNullable<Json>
          legacy_desk_before_reset?: boolean
          manual_setup?: boolean
          owner_id?: string | null
          roster?: NonNullable<Json>
          roster_reset_at?: string | null
          roster_revision?: number
        }
        Update: {
          book?: NonNullable<Json>
          book_revision?: number
          club_id?: string
          id?: string
          identity?: NonNullable<Json>
          legacy_desk_before_reset?: boolean
          manual_setup?: boolean
          owner_id?: string | null
          roster?: NonNullable<Json>
          roster_reset_at?: string | null
          roster_revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_franchises_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_franchises_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_free_agents: {
        Row: {
          claimed_by: string | null
          id: string
          name: string
          number: number
          position: string
          ratings: NonNullable<Json>
          season_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          id?: string
          name: string
          number: number
          position: string
          ratings: NonNullable<Json>
          season_id: string
        }
        Update: {
          claimed_by?: string | null
          id?: string
          name?: string
          number?: number
          position?: string
          ratings?: NonNullable<Json>
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_free_agents_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_free_agents_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_jobs: {
        Row: {
          checkpoint: Json | null
          failures: number
          film_names: Json | null
          fixture_id: string
          last_error: string | null
          lease: string | null
          leased_until: string | null
          next_chunk: number
          ready_at: string
          seed: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          checkpoint?: Json | null
          failures?: number
          film_names?: Json | null
          fixture_id: string
          last_error?: string | null
          lease?: string | null
          leased_until?: string | null
          next_chunk?: number
          ready_at?: string
          seed: string
          snapshot: NonNullable<Json>
        }
        Update: {
          checkpoint?: Json | null
          failures?: number
          film_names?: Json | null
          fixture_id?: string
          last_error?: string | null
          lease?: string | null
          leased_until?: string | null
          next_chunk?: number
          ready_at?: string
          seed?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "csf_jobs_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: true
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_notice_outbox: {
        Row: {
          consumed_at: string | null
          created_at: string
          fixture_id: string | null
          kind: string
          recipient: string
          season_id: string
          team_id: string
          week: number
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          fixture_id?: string | null
          kind: string
          recipient: string
          season_id: string
          team_id: string
          week: number
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          fixture_id?: string | null
          kind?: string
          recipient?: string
          season_id?: string
          team_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_notice_outbox_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_notice_outbox_recipient_fkey"
            columns: ["recipient"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_notice_outbox_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_notice_outbox_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
        ]
      }
      csf_plans: {
        Row: {
          data: NonNullable<Json>
          fixture_id: string
          frozen: Json | null
          locked: boolean
          revision: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          fixture_id: string
          frozen?: Json | null
          locked?: boolean
          revision?: number
          team_id: string
        }
        Update: {
          data?: NonNullable<Json>
          fixture_id?: string
          frozen?: Json | null
          locked?: boolean
          revision?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_plans_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_plans_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_player_appearances: {
        Row: {
          athlete_id: string
          first_fixture_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          first_fixture_id: string
          team_id: string
        }
        Update: {
          athlete_id?: string
          first_fixture_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_player_appearances_first_fixture_id_fkey"
            columns: ["first_fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_player_appearances_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_reports: {
        Row: {
          data: NonNullable<Json>
          fixture_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          fixture_id: string
          team_id: string
        }
        Update: {
          data?: NonNullable<Json>
          fixture_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_reports_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_reports_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_saved_clips: {
        Row: {
          caption: string | null
          created_at: string
          fixture_id: string
          sequence: number
          viewer: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          fixture_id: string
          sequence: number
          viewer: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          fixture_id?: string
          sequence?: number
          viewer?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_saved_clips_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "csf_fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_saved_clips_viewer_fkey"
            columns: ["viewer"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_season_players: {
        Row: {
          athlete_id: string
          name: string
          number: number
          position: string
          season_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          name: string
          number: number
          position: string
          season_id: string
          team_id: string
        }
        Update: {
          athlete_id?: string
          name?: string
          number?: number
          position?: string
          season_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_season_players_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
        ]
      }
      csf_seasons: {
        Row: {
          archived_at: string | null
          champion_id: string | null
          club_id: string
          created_at: string
          deadline_hours: number
          draw_seed: string
          due_at: string | null
          id: string
          name: string
          number: number
          regular_weeks: number
          rules_version: number
          status: string
          week: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          champion_id?: string | null
          club_id: string
          created_at?: string
          deadline_hours?: number
          draw_seed?: string
          due_at?: string | null
          id?: string
          name: string
          number: number
          regular_weeks?: number
          rules_version?: number
          status?: string
          week?: number
        }
        Update: {
          archived_at?: string | null
          champion_id?: string | null
          club_id?: string
          created_at?: string
          deadline_hours?: number
          draw_seed?: string
          due_at?: string | null
          id?: string
          name?: string
          number?: number
          regular_weeks?: number
          rules_version?: number
          status?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_seasons_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_templates: {
        Row: {
          club_id: string
          created_at: string
          id: string
          name: string
          play: NonNullable<Json>
          team_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          name: string
          play: NonNullable<Json>
          team_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          name?: string
          play?: NonNullable<Json>
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csf_templates_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csf_templates_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "csf_franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_training_ledger: {
        Row: {
          condition: NonNullable<Json>
          periods: NonNullable<Json>
          season_id: string
          source: string
          team_id: string
          week: number
        }
        ComputedFields: never
        Insert: {
          condition: NonNullable<Json>
          periods: NonNullable<Json>
          season_id: string
          source: string
          team_id: string
          week: number
        }
        Update: {
          condition?: NonNullable<Json>
          periods?: NonNullable<Json>
          season_id?: string
          source?: string
          team_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_training_ledger_season_id_team_id_fkey"
            columns: ["season_id", "team_id"]
            isOneToOne: false
            referencedRelation: "csf_entries"
            referencedColumns: ["season_id", "team_id"]
          },
          {
            foreignKeyName: "csf_training_ledger_season_id_week_fkey"
            columns: ["season_id", "week"]
            isOneToOne: false
            referencedRelation: "csf_weeks"
            referencedColumns: ["season_id", "week"]
          },
        ]
      }
      csf_weeks: {
        Row: {
          digest: NonNullable<Json>
          season_id: string
          settled_at: string
          week: number
        }
        ComputedFields: never
        Insert: {
          digest: NonNullable<Json>
          season_id: string
          settled_at?: string
          week: number
        }
        Update: {
          digest?: NonNullable<Json>
          season_id?: string
          settled_at?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "csf_weeks_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "csf_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      csf_worker_wake: {
        Row: {
          expires_at: string
          singleton: boolean
          ticket: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          singleton?: boolean
          ticket: string
        }
        Update: {
          expires_at?: string
          singleton?: boolean
          ticket?: string
        }
        Relationships: []
      }
      daily_find_comments: {
        Row: {
          body: string
          created_at: string
          find_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          find_id: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          find_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_find_comments_find_id_fkey"
            columns: ["find_id"]
            isOneToOne: false
            referencedRelation: "daily_finds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_find_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_find_reactions: {
        Row: {
          created_at: string
          emoji: string
          find_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          find_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          find_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_find_reactions_find_id_fkey"
            columns: ["find_id"]
            isOneToOne: false
            referencedRelation: "daily_finds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_find_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_finds: {
        Row: {
          club_id: string
          created_at: string
          find_date: string
          id: string
          image_path: string | null
          kind: string
          note: string | null
          tags: string[]
          title: string
          updated_at: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          find_date?: string
          id?: string
          image_path?: string | null
          kind?: string
          note?: string | null
          tags?: string[]
          title: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          find_date?: string
          id?: string
          image_path?: string | null
          kind?: string
          note?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_finds_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_finds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_candidates: {
        Row: {
          company_id: string
          hired_at: string | null
          hired_worker_id: string | null
          id: string
          operating_day: string
          position: number
          profile: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          hired_at?: string | null
          hired_worker_id?: string | null
          id?: string
          operating_day: string
          position: number
          profile: NonNullable<Json>
        }
        Update: {
          company_id?: string
          hired_at?: string | null
          hired_worker_id?: string | null
          id?: string
          operating_day?: string
          position?: number
          profile?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_candidates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_candidates_hired_worker_id_fkey"
            columns: ["hired_worker_id"]
            isOneToOne: true
            referencedRelation: "dc_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_chunks: {
        Row: {
          chunk_x: number
          chunk_y: number
          company_id: string
          seed: string
          world_version: number
        }
        ComputedFields: never
        Insert: {
          chunk_x: number
          chunk_y: number
          company_id: string
          seed: string
          world_version: number
        }
        Update: {
          chunk_x?: number
          chunk_y?: number
          company_id?: string
          seed?: string
          world_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_chunks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_club_claims: {
        Row: {
          claimed_at: string
          club_id: string
          company_id: string
          project_key: string
          request_id: string
          reward: number
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          club_id: string
          company_id: string
          project_key: string
          request_id: string
          reward: number
        }
        Update: {
          claimed_at?: string
          club_id?: string
          company_id?: string
          project_key?: string
          request_id?: string
          reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_club_claims_club_id_project_key_fkey"
            columns: ["club_id", "project_key"]
            isOneToOne: false
            referencedRelation: "dc_club_projects"
            referencedColumns: ["club_id", "project_key"]
          },
          {
            foreignKeyName: "dc_club_claims_company_id_club_id_fkey"
            columns: ["company_id", "club_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id", "club_id"]
          },
          {
            foreignKeyName: "dc_club_claims_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "dc_requests"
            referencedColumns: ["request_id"]
          },
        ]
      }
      dc_club_contributions: {
        Row: {
          club_id: string
          company_id: string
          created_at: string
          frozen_value: number
          project_key: string
          request_id: string
          resources: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          company_id: string
          created_at?: string
          frozen_value: number
          project_key: string
          request_id: string
          resources: NonNullable<Json>
        }
        Update: {
          club_id?: string
          company_id?: string
          created_at?: string
          frozen_value?: number
          project_key?: string
          request_id?: string
          resources?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_club_contributions_club_id_project_key_fkey"
            columns: ["club_id", "project_key"]
            isOneToOne: false
            referencedRelation: "dc_club_projects"
            referencedColumns: ["club_id", "project_key"]
          },
          {
            foreignKeyName: "dc_club_contributions_company_id_club_id_fkey"
            columns: ["company_id", "club_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id", "club_id"]
          },
          {
            foreignKeyName: "dc_club_contributions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "dc_requests"
            referencedColumns: ["request_id"]
          },
        ]
      }
      dc_club_projects: {
        Row: {
          club_id: string
          completed_at: string | null
          created_at: string
          definition_snapshot: NonNullable<Json>
          frozen_cap_percent: number
          frozen_member_count: number
          progress: NonNullable<Json>
          project_key: string
          reward_pool: number
          total_value: number
          unit_values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          completed_at?: string | null
          created_at?: string
          definition_snapshot: NonNullable<Json>
          frozen_cap_percent: number
          frozen_member_count: number
          progress?: NonNullable<Json>
          project_key: string
          reward_pool: number
          total_value: number
          unit_values: NonNullable<Json>
        }
        Update: {
          club_id?: string
          completed_at?: string | null
          created_at?: string
          definition_snapshot?: NonNullable<Json>
          frozen_cap_percent?: number
          frozen_member_count?: number
          progress?: NonNullable<Json>
          project_key?: string
          reward_pool?: number
          total_value?: number
          unit_values?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_club_projects_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_companies: {
        Row: {
          cash: number
          club_id: string
          created_at: string
          energy_day: string
          energy_reset_at: string
          gem_workshop_level: number
          id: string
          name: string
          office_level: number
          quarters_level: number
          research_office_level: number
          revision: number
          rules_version: number
          shaft_level: number
          smeltery_level: number
          timezone: string
          tool_level: number
          trading_post_level: number
          tutorial_used: boolean
          user_id: string
          warehouse_level: number
          dc_buildings_v2: Json | null
          dc_buildings_v2_phase2_base: Json | null
          dc_buildings_v3: Json | null
          dc_buildings_v4: Json | null
          dc_buildings_v7: Json | null
          dc_buildings_v7_before_office4: Json | null
          dc_recipes_view_v2: Json | null
          dc_recipes_view_v4: Json | null
        }
        ComputedFields:
          | "dc_buildings_v2"
          | "dc_buildings_v2_phase2_base"
          | "dc_buildings_v3"
          | "dc_buildings_v4"
          | "dc_buildings_v7"
          | "dc_buildings_v7_before_office4"
          | "dc_recipes_view_v2"
          | "dc_recipes_view_v4"
        Insert: {
          cash?: number
          club_id: string
          created_at?: string
          energy_day: string
          energy_reset_at: string
          gem_workshop_level?: number
          id?: string
          name: string
          office_level?: number
          quarters_level?: number
          research_office_level?: number
          revision?: number
          rules_version?: number
          shaft_level?: number
          smeltery_level?: number
          timezone: string
          tool_level?: number
          trading_post_level?: number
          tutorial_used?: boolean
          user_id: string
          warehouse_level?: number
        }
        Update: {
          cash?: number
          club_id?: string
          created_at?: string
          energy_day?: string
          energy_reset_at?: string
          gem_workshop_level?: number
          id?: string
          name?: string
          office_level?: number
          quarters_level?: number
          research_office_level?: number
          revision?: number
          rules_version?: number
          shaft_level?: number
          smeltery_level?: number
          timezone?: string
          tool_level?: number
          trading_post_level?: number
          tutorial_used?: boolean
          user_id?: string
          warehouse_level?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_companies_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_companies_rules_version_fkey"
            columns: ["rules_version"]
            isOneToOne: false
            referencedRelation: "dc_rules"
            referencedColumns: ["version"]
          },
          {
            foreignKeyName: "dc_companies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_company_contracts: {
        Row: {
          company_id: string
          completed_at: string | null
          contract_key: string
          definition_snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          completed_at?: string | null
          contract_key: string
          definition_snapshot: NonNullable<Json>
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          contract_key?: string
          definition_snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_company_contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_discoveries: {
        Row: {
          company_id: string
          detail: string
          discovered_at: string | null
          id: string
          job_id: string
          kind: string
          name: string
          quality: string
          resolved_at: string | null
          sale_value: number
          salvage: NonNullable<Json>
          status: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          detail: string
          discovered_at?: string | null
          id?: string
          job_id: string
          kind: string
          name: string
          quality: string
          resolved_at?: string | null
          sale_value: number
          salvage: NonNullable<Json>
          status?: string
          x: number
          y: number
        }
        Update: {
          company_id?: string
          detail?: string
          discovered_at?: string | null
          id?: string
          job_id?: string
          kind?: string
          name?: string
          quality?: string
          resolved_at?: string | null
          sale_value?: number
          salvage?: NonNullable<Json>
          status?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_discoveries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_discoveries_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_equipment: {
        Row: {
          company_id: string
          created_at: string
          definition_key: string
          definition_snapshot: NonNullable<Json>
          definition_version: number
          durability: number
          id: string
          max_durability: number
          production_job_id: string | null
          retired_at: string | null
          slot: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          definition_key: string
          definition_snapshot: NonNullable<Json>
          definition_version?: number
          durability: number
          id?: string
          max_durability: number
          production_job_id?: string | null
          retired_at?: string | null
          slot: string
          worker_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          definition_key?: string
          definition_snapshot?: NonNullable<Json>
          definition_version?: number
          durability?: number
          id?: string
          max_durability?: number
          production_job_id?: string | null
          retired_at?: string | null
          slot?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dc_equipment_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_equipment_definition_key_definition_version_fkey"
            columns: ["definition_key", "definition_version"]
            isOneToOne: false
            referencedRelation: "dc_equipment_catalog"
            referencedColumns: ["definition_key", "version"]
          },
          {
            foreignKeyName: "dc_equipment_production_job_id_fkey"
            columns: ["production_job_id"]
            isOneToOne: false
            referencedRelation: "dc_production_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_equipment_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "dc_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_equipment_catalog: {
        Row: {
          definition: NonNullable<Json>
          definition_key: string
          version: number
        }
        ComputedFields: never
        Insert: {
          definition: NonNullable<Json>
          definition_key: string
          version: number
        }
        Update: {
          definition?: NonNullable<Json>
          definition_key?: string
          version?: number
        }
        Relationships: []
      }
      dc_expedition_workers: {
        Row: {
          job_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          job_id: string
          worker_id: string
        }
        Update: {
          job_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_expedition_workers_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_expedition_workers_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "dc_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_expeditions: {
        Row: {
          cargo: NonNullable<Json>
          collected_at: string | null
          company_id: string
          completes_at: string
          config_version: number
          deep_modifiers: Json | null
          duration_minutes: number
          duration_seconds: number
          energy_per_worker: number
          id: string
          mode: string
          path: NonNullable<Json>
          stages: NonNullable<Json>
          started_at: string
          status: string
          target_x: number
          target_y: number
          tutorial: boolean
          wages: number
        }
        ComputedFields: never
        Insert: {
          cargo?: NonNullable<Json>
          collected_at?: string | null
          company_id: string
          completes_at: string
          config_version: number
          deep_modifiers?: Json | null
          duration_minutes: number
          duration_seconds: number
          energy_per_worker: number
          id?: string
          mode: string
          path: NonNullable<Json>
          stages: NonNullable<Json>
          started_at: string
          status?: string
          target_x: number
          target_y: number
          tutorial: boolean
          wages: number
        }
        Update: {
          cargo?: NonNullable<Json>
          collected_at?: string | null
          company_id?: string
          completes_at?: string
          config_version?: number
          deep_modifiers?: Json | null
          duration_minutes?: number
          duration_seconds?: number
          energy_per_worker?: number
          id?: string
          mode?: string
          path?: NonNullable<Json>
          stages?: NonNullable<Json>
          started_at?: string
          status?: string
          target_x?: number
          target_y?: number
          tutorial?: boolean
          wages?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_expeditions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_expeditions_config_version_fkey"
            columns: ["config_version"]
            isOneToOne: false
            referencedRelation: "dc_rules"
            referencedColumns: ["version"]
          },
        ]
      }
      dc_field_events: {
        Row: {
          applied_at: string | null
          company_id: string
          due_at: string
          event_key: string
          id: string
          job_id: string
          kind: string
          payload: NonNullable<Json>
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          company_id: string
          due_at: string
          event_key: string
          id?: string
          job_id: string
          kind: string
          payload: NonNullable<Json>
          result?: NonNullable<Json>
        }
        Update: {
          applied_at?: string | null
          company_id?: string
          due_at?: string
          event_key?: string
          id?: string
          job_id?: string
          kind?: string
          payload?: NonNullable<Json>
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_field_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_field_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_infrastructure: {
        Row: {
          company_id: string
          grade: number
          id: string
          installed_at: string | null
          job_id: string
          key: string
          radius: number
          status: string
          strength: number
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          grade: number
          id?: string
          installed_at?: string | null
          job_id: string
          key: string
          radius: number
          status?: string
          strength: number
          x: number
          y: number
        }
        Update: {
          company_id?: string
          grade?: number
          id?: string
          installed_at?: string | null
          job_id?: string
          key?: string
          radius?: number
          status?: string
          strength?: number
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_infrastructure_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_infrastructure_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_inventory: {
        Row: {
          company_id: string
          quantity: number
          resource_key: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          quantity?: number
          resource_key: string
        }
        Update: {
          company_id?: string
          quantity?: number
          resource_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_inventory_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_job_equipment: {
        Row: {
          applied_at: string | null
          initial_durability: number
          item_id: string
          job_id: string
          wear_amount: number
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          initial_durability: number
          item_id: string
          job_id: string
          wear_amount: number
        }
        Update: {
          applied_at?: string | null
          initial_durability?: number
          item_id?: string
          job_id?: string
          wear_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_job_equipment_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "dc_equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_job_equipment_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_logs: {
        Row: {
          company_id: string
          created_at: string
          id: string
          kind: string
          title: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          kind: string
          title: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          kind?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_managers: {
        Row: {
          company_id: string
          cursor: number
          level: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          cursor?: number
          level?: number
        }
        Update: {
          company_id?: string
          cursor?: number
          level?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_managers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_milestone_receipts: {
        Row: {
          claimed_at: string
          company_id: string
          definition_snapshot: NonNullable<Json>
          milestone_key: string
          request_id: string
          reward: number
        }
        ComputedFields: never
        Insert: {
          claimed_at: string
          company_id: string
          definition_snapshot: NonNullable<Json>
          milestone_key: string
          request_id: string
          reward: number
        }
        Update: {
          claimed_at?: string
          company_id?: string
          definition_snapshot?: NonNullable<Json>
          milestone_key?: string
          request_id?: string
          reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_milestone_receipts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_milestone_receipts_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "dc_requests"
            referencedColumns: ["request_id"]
          },
        ]
      }
      dc_milestones: {
        Row: {
          applied_at: string | null
          company_id: string
          due_at: string
          job_id: string
          kind: string
          payload: NonNullable<Json>
          sequence: number
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          company_id: string
          due_at: string
          job_id: string
          kind: string
          payload: NonNullable<Json>
          sequence: number
        }
        Update: {
          applied_at?: string | null
          company_id?: string
          due_at?: string
          job_id?: string
          kind?: string
          payload?: NonNullable<Json>
          sequence?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_milestones_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_milestones_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_notification_events: {
        Row: {
          company_id: string
          consumed_at: string | null
          event_key: string
          kind: string
          notification_id: string | null
          occurred_at: string
          project_key: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          consumed_at?: string | null
          event_key: string
          kind: string
          notification_id?: string | null
          occurred_at: string
          project_key?: string | null
        }
        Update: {
          company_id?: string
          consumed_at?: string | null
          event_key?: string
          kind?: string
          notification_id?: string | null
          occurred_at?: string
          project_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dc_notification_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_notification_events_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_notification_state: {
        Row: {
          company_id: string
          eligible_after: string
          last_sent_at: string | null
          last_sent_day: string | null
          sent_count: number
          suppressed_through: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          eligible_after?: string
          last_sent_at?: string | null
          last_sent_day?: string | null
          sent_count?: number
          suppressed_through?: string | null
        }
        Update: {
          company_id?: string
          eligible_after?: string
          last_sent_at?: string | null
          last_sent_day?: string | null
          sent_count?: number
          suppressed_through?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dc_notification_state_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_plans: {
        Row: {
          content: NonNullable<Json>
          job_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          job_id: string
        }
        Update: {
          content?: NonNullable<Json>
          job_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_plans_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_production_jobs: {
        Row: {
          batches: number
          cash_cost: number
          collected_at: string | null
          company_id: string
          completes_at: string
          config_version: number
          duration_seconds: number
          equipment_collected: boolean
          equipment_outputs: NonNullable<Json>
          equipment_snapshot: Json | null
          id: string
          inputs: NonNullable<Json>
          outputs: NonNullable<Json>
          recipe_key: string
          recipe_snapshot: NonNullable<Json>
          recipe_version: number
          research_speed_percent: number
          started_at: string
          station: string
          status: string
        }
        ComputedFields: never
        Insert: {
          batches: number
          cash_cost: number
          collected_at?: string | null
          company_id: string
          completes_at: string
          config_version?: number
          duration_seconds: number
          equipment_collected?: boolean
          equipment_outputs: NonNullable<Json>
          equipment_snapshot?: Json | null
          id?: string
          inputs: NonNullable<Json>
          outputs: NonNullable<Json>
          recipe_key: string
          recipe_snapshot: NonNullable<Json>
          recipe_version: number
          research_speed_percent?: number
          started_at: string
          station: string
          status?: string
        }
        Update: {
          batches?: number
          cash_cost?: number
          collected_at?: string | null
          company_id?: string
          completes_at?: string
          config_version?: number
          duration_seconds?: number
          equipment_collected?: boolean
          equipment_outputs?: NonNullable<Json>
          equipment_snapshot?: Json | null
          id?: string
          inputs?: NonNullable<Json>
          outputs?: NonNullable<Json>
          recipe_key?: string
          recipe_snapshot?: NonNullable<Json>
          recipe_version?: number
          research_speed_percent?: number
          started_at?: string
          station?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_production_jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_production_jobs_config_version_fkey"
            columns: ["config_version"]
            isOneToOne: false
            referencedRelation: "dc_rules"
            referencedColumns: ["version"]
          },
          {
            foreignKeyName: "dc_production_jobs_recipe_key_recipe_version_fkey"
            columns: ["recipe_key", "recipe_version"]
            isOneToOne: false
            referencedRelation: "dc_recipes"
            referencedColumns: ["recipe_key", "version"]
          },
        ]
      }
      dc_recipes: {
        Row: {
          definition: NonNullable<Json>
          recipe_key: string
          version: number
        }
        ComputedFields: never
        Insert: {
          definition: NonNullable<Json>
          recipe_key: string
          version: number
        }
        Update: {
          definition?: NonNullable<Json>
          recipe_key?: string
          version?: number
        }
        Relationships: []
      }
      dc_requests: {
        Row: {
          club_id: string
          company_id: string
          created_at: string
          operation: string
          payload: NonNullable<Json>
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          company_id: string
          created_at?: string
          operation: string
          payload: NonNullable<Json>
          request_id: string
          user_id: string
        }
        Update: {
          club_id?: string
          company_id?: string
          created_at?: string
          operation?: string
          payload?: NonNullable<Json>
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_requests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_research_orders: {
        Row: {
          cash_cost: number
          company_id: string
          completed_at: string | null
          completes_at: string
          definition_snapshot: NonNullable<Json>
          inputs: NonNullable<Json>
          research_key: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          cash_cost: number
          company_id: string
          completed_at?: string | null
          completes_at: string
          definition_snapshot: NonNullable<Json>
          inputs: NonNullable<Json>
          research_key: string
          started_at: string
        }
        Update: {
          cash_cost?: number
          company_id?: string
          completed_at?: string | null
          completes_at?: string
          definition_snapshot?: NonNullable<Json>
          inputs?: NonNullable<Json>
          research_key?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_research_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_reservations: {
        Row: {
          company_id: string
          job_id: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          job_id: string
          x: number
          y: number
        }
        Update: {
          company_id?: string
          job_id?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_reservations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_reservations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_rules: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          version: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          version?: number
        }
        Relationships: []
      }
      dc_shift_events: {
        Row: {
          applied_at: string
          at: string
          company_id: string
          detail: NonNullable<Json>
          job_id: string | null
          kind: string
          order_id: string | null
          seq: number
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          at: string
          company_id: string
          detail: NonNullable<Json>
          job_id?: string | null
          kind: string
          order_id?: string | null
          seq?: never
        }
        Update: {
          applied_at?: string
          at?: string
          company_id?: string
          detail?: NonNullable<Json>
          job_id?: string | null
          kind?: string
          order_id?: string | null
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_shift_events_company_id_order_id_fkey"
            columns: ["company_id", "order_id"]
            isOneToOne: false
            referencedRelation: "dc_shift_orders"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      dc_shift_flags: {
        Row: {
          art: boolean
          automation: boolean
          office4: boolean
          purchases: boolean
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          art?: boolean
          automation?: boolean
          office4?: boolean
          purchases?: boolean
          singleton?: boolean
        }
        Update: {
          art?: boolean
          automation?: boolean
          office4?: boolean
          purchases?: boolean
          singleton?: boolean
        }
        Relationships: []
      }
      dc_shift_grants: {
        Row: {
          company_id: string
          job_id: string
          order_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          job_id: string
          order_id?: string | null
        }
        Update: {
          company_id?: string
          job_id?: string
          order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_grants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_shift_grants_company_id_order_id_fkey"
            columns: ["company_id", "order_id"]
            isOneToOne: false
            referencedRelation: "dc_shift_orders"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      dc_shift_legs: {
        Row: {
          company_id: string
          crew: number
          fee: number
          job_id: string
          order_id: string
          ordinal: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          crew: number
          fee: number
          job_id: string
          order_id: string
          ordinal: number
        }
        Update: {
          company_id?: string
          crew?: number
          fee?: number
          job_id?: string
          order_id?: string
          ordinal?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_legs_company_id_order_id_fkey"
            columns: ["company_id", "order_id"]
            isOneToOne: false
            referencedRelation: "dc_shift_orders"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "dc_shift_legs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_shift_manual_tags: {
        Row: {
          job_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          job_id: string
          team_id: string
        }
        Update: {
          job_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_manual_tags_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_shift_offers: {
        Row: {
          company_id: string
          hired_at: string | null
          hired_worker_id: string | null
          id: string
          operating_day: string
          profile: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          hired_at?: string | null
          hired_worker_id?: string | null
          id?: string
          operating_day: string
          profile: NonNullable<Json>
        }
        Update: {
          company_id?: string
          hired_at?: string | null
          hired_worker_id?: string | null
          id?: string
          operating_day?: string
          profile?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_offers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_shift_offers_company_id_hired_worker_id_fkey"
            columns: ["company_id", "hired_worker_id"]
            isOneToOne: false
            referencedRelation: "dc_workers"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      dc_shift_orders: {
        Row: {
          company_id: string
          ends_at: string
          gear: NonNullable<Json>
          held: number[]
          id: string
          policy: NonNullable<Json>
          reason: string | null
          spent: number
          started_at: string
          status: string
          store_enabled: boolean
          stored: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          company_id: string
          ends_at: string
          gear: NonNullable<Json>
          held?: number[]
          id?: string
          policy: NonNullable<Json>
          reason?: string | null
          spent?: number
          started_at: string
          status: string
          store_enabled: boolean
          stored?: NonNullable<Json>
        }
        Update: {
          company_id?: string
          ends_at?: string
          gear?: NonNullable<Json>
          held?: number[]
          id?: string
          policy?: NonNullable<Json>
          reason?: string | null
          spent?: number
          started_at?: string
          status?: string
          store_enabled?: boolean
          stored?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_shift_patches: {
        Row: {
          company_id: string
          job_id: string
          kind: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          job_id: string
          kind: string
          team_id: string
        }
        Update: {
          company_id?: string
          job_id?: string
          kind?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_shift_patches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_shift_patches_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_social_preferences: {
        Row: {
          company_id: string
          featured_discovery_ids: string[]
          showcase_enabled: boolean
          standings_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          featured_discovery_ids?: string[]
          showcase_enabled?: boolean
          standings_enabled?: boolean
          updated_at?: string
        }
        Update: {
          company_id?: string
          featured_discovery_ids?: string[]
          showcase_enabled?: boolean
          standings_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_social_preferences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_teams: {
        Row: {
          badge: string
          company_id: string
          created_at: string
          id: string
          mode: string | null
          name: string
          updated_at: string
          version: number
          worker_ids: string[]
        }
        ComputedFields: never
        Insert: {
          badge: string
          company_id: string
          created_at?: string
          id?: string
          mode?: string | null
          name: string
          updated_at?: string
          version?: number
          worker_ids: string[]
        }
        Update: {
          badge?: string
          company_id?: string
          created_at?: string
          id?: string
          mode?: string | null
          name?: string
          updated_at?: string
          version?: number
          worker_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "dc_teams_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_tiles: {
        Row: {
          company_id: string
          formation: string | null
          initial_amount: number
          material: string | null
          remaining: number
          revealed_at: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          formation?: string | null
          initial_amount: number
          material?: string | null
          remaining: number
          revealed_at?: string
          x: number
          y: number
        }
        Update: {
          company_id?: string
          formation?: string | null
          initial_amount?: number
          material?: string | null
          remaining?: number
          revealed_at?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_tiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_training: {
        Row: {
          cash_cost: number
          created_at: string
          new_value: number
          old_value: number
          operating_day: string
          request_id: string
          stat: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          cash_cost: number
          created_at?: string
          new_value: number
          old_value: number
          operating_day: string
          request_id: string
          stat: string
          worker_id: string
        }
        Update: {
          cash_cost?: number
          created_at?: string
          new_value?: number
          old_value?: number
          operating_day?: string
          request_id?: string
          stat?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_training_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "dc_requests"
            referencedColumns: ["request_id"]
          },
          {
            foreignKeyName: "dc_training_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "dc_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_tutorial_progress: {
        Row: {
          active_lesson_id: string | null
          active_step_id: string | null
          campaign_status: string
          commentary_enabled: boolean
          company_id: string
          completed_steps: string[]
          created_at: string
          practiced_lessons: string[]
          reviewed_lessons: string[]
          revision: number
          seen_dialogue: string[]
          skipped_lessons: string[]
          updated_at: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          active_lesson_id?: string | null
          active_step_id?: string | null
          campaign_status?: string
          commentary_enabled?: boolean
          company_id: string
          completed_steps?: string[]
          created_at?: string
          practiced_lessons?: string[]
          reviewed_lessons?: string[]
          revision?: number
          seen_dialogue?: string[]
          skipped_lessons?: string[]
          updated_at?: string | null
          version?: number
        }
        Update: {
          active_lesson_id?: string | null
          active_step_id?: string | null
          campaign_status?: string
          commentary_enabled?: boolean
          company_id?: string
          completed_steps?: string[]
          created_at?: string
          practiced_lessons?: string[]
          reviewed_lessons?: string[]
          revision?: number
          seen_dialogue?: string[]
          skipped_lessons?: string[]
          updated_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_tutorial_progress_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_tutorial_requests: {
        Row: {
          company_id: string
          created_at: string
          payload: NonNullable<Json>
          request_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          payload: NonNullable<Json>
          request_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          payload?: NonNullable<Json>
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dc_tutorial_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_tutorial_progress"
            referencedColumns: ["company_id"]
          },
        ]
      }
      dc_workers: {
        Row: {
          assigned_job_id: string | null
          company_id: string
          energy: number
          id: string
          name: string
          specialty: string
          stats: NonNullable<Json>
          template_key: string
          traits: string[]
          wage: number
          xp: number
          dc_stats_v1: Json | null
          dc_stats_v1_phase3_base: Json | null
        }
        ComputedFields: "dc_stats_v1" | "dc_stats_v1_phase3_base"
        Insert: {
          assigned_job_id?: string | null
          company_id: string
          energy?: number
          id?: string
          name: string
          specialty: string
          stats: NonNullable<Json>
          template_key: string
          traits: string[]
          wage: number
          xp?: number
        }
        Update: {
          assigned_job_id?: string | null
          company_id?: string
          energy?: number
          id?: string
          name?: string
          specialty?: string
          stats?: NonNullable<Json>
          template_key?: string
          traits?: string[]
          wage?: number
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_worker_assignment"
            columns: ["assigned_job_id"]
            isOneToOne: false
            referencedRelation: "dc_expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dc_workers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dc_worlds: {
        Row: {
          company_id: string
          seed: string
          version: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          seed?: string
          version?: number
        }
        Update: {
          company_id?: string
          seed?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dc_worlds_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "dc_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      dh_feat_accounts: {
        Row: {
          dirty: boolean
          evaluated_at: string | null
          pinned: string[]
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dirty?: boolean
          evaluated_at?: string | null
          pinned?: string[]
          seen_at?: string
          user_id: string
        }
        Update: {
          dirty?: boolean
          evaluated_at?: string | null
          pinned?: string[]
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dh_feat_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dh_feat_catalog: {
        Row: {
          category: string
          description: string
          key: string
          kind: string
          points: number[]
          sort_order: number
          thresholds: number[]
          title: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          category: string
          description: string
          key: string
          kind: string
          points: number[]
          sort_order: number
          thresholds: number[]
          title: string
          unit: string
        }
        Update: {
          category?: string
          description?: string
          key?: string
          kind?: string
          points?: number[]
          sort_order?: number
          thresholds?: number[]
          title?: string
          unit?: string
        }
        Relationships: []
      }
      dh_feat_chat_messages: {
        Row: {
          appreciated: boolean
          club_id: string
          message_id: string
          sent_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appreciated?: boolean
          club_id: string
          message_id: string
          sent_on: string
          user_id: string
        }
        Update: {
          appreciated?: boolean
          club_id?: string
          message_id?: string
          sent_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dh_feat_chat_messages_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dh_feat_chat_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dh_feat_chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dh_feat_coaching: {
        Row: {
          fixture_id: string
          locked_at: string | null
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fixture_id: string
          locked_at?: string | null
          team_id: string
          user_id: string
        }
        Update: {
          fixture_id?: string
          locked_at?: string | null
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dh_feat_coaching_fixture_id_team_id_fkey"
            columns: ["fixture_id", "team_id"]
            isOneToOne: true
            referencedRelation: "csf_plans"
            referencedColumns: ["fixture_id", "team_id"]
          },
          {
            foreignKeyName: "dh_feat_coaching_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dh_feat_progress: {
        Row: {
          feat_key: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          feat_key: string
          user_id: string
          value?: number
        }
        Update: {
          feat_key?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "dh_feat_progress_feat_key_fkey"
            columns: ["feat_key"]
            isOneToOne: false
            referencedRelation: "dh_feat_catalog"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "dh_feat_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dh_feat_accounts"
            referencedColumns: ["user_id"]
          },
        ]
      }
      dh_feat_unlocks: {
        Row: {
          earned_at: string
          feat_key: string
          historical: boolean
          points: number
          target: number
          tier: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          earned_at?: string
          feat_key: string
          historical?: boolean
          points: number
          target: number
          tier: number
          user_id: string
        }
        Update: {
          earned_at?: string
          feat_key?: string
          historical?: boolean
          points?: number
          target?: number
          tier?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dh_feat_unlocks_feat_key_fkey"
            columns: ["feat_key"]
            isOneToOne: false
            referencedRelation: "dh_feat_catalog"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "dh_feat_unlocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dh_feat_accounts"
            referencedColumns: ["user_id"]
          },
        ]
      }
      dh_private_accounts: {
        Row: {
          created_at: string
          display_metadata_snapshot: NonNullable<Json>
          membership_snapshot: NonNullable<Json>
          profile_snapshot: NonNullable<Json>
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_metadata_snapshot?: NonNullable<Json>
          membership_snapshot: NonNullable<Json>
          profile_snapshot: NonNullable<Json>
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          display_metadata_snapshot?: NonNullable<Json>
          membership_snapshot?: NonNullable<Json>
          profile_snapshot?: NonNullable<Json>
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dh_private_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dh_private_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_commissioner_adjustments: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          delta: number
          id: string
          reason: string
          revocation_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          season_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          delta: number
          id?: string
          reason: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          season_id: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          delta?: number
          id?: string
          reason?: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          season_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_commissioner_adjustments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_adjustments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_adjustments_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_adjustments_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_adjustments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_commissioner_audit: {
        Row: {
          action: string
          actor_user_id: string
          after_data: Json | null
          before_data: Json | null
          club_id: string
          created_at: string
          id: string
          reason: string
          request_id: string
          request_payload: NonNullable<Json>
          season_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          after_data?: Json | null
          before_data?: Json | null
          club_id: string
          created_at?: string
          id?: string
          reason: string
          request_id: string
          request_payload?: NonNullable<Json>
          season_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string
          after_data?: Json | null
          before_data?: Json | null
          club_id?: string
          created_at?: string
          id?: string
          reason?: string
          request_id?: string
          request_payload?: NonNullable<Json>
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_commissioner_audit_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_audit_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_audit_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_commissioner_plans: {
        Row: {
          ai_context: string
          club_id: string
          created_at: string
          created_by: string
          draft_id: string | null
          due_at: string | null
          id: string
          is_live: boolean
          live_settings: NonNullable<Json>
          notes: string
          num_rounds: number
          preset_id: string | null
          scheduled_at: string | null
          season_id: string
          status: string
          topic: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          ai_context?: string
          club_id: string
          created_at?: string
          created_by: string
          draft_id?: string | null
          due_at?: string | null
          id?: string
          is_live?: boolean
          live_settings?: NonNullable<Json>
          notes?: string
          num_rounds?: number
          preset_id?: string | null
          scheduled_at?: string | null
          season_id: string
          status?: string
          topic: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          ai_context?: string
          club_id?: string
          created_at?: string
          created_by?: string
          draft_id?: string | null
          due_at?: string | null
          id?: string
          is_live?: boolean
          live_settings?: NonNullable<Json>
          notes?: string
          num_rounds?: number
          preset_id?: string | null
          scheduled_at?: string | null
          season_id?: string
          status?: string
          topic?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "draft_commissioner_plans_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_plans_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_plans_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "draft_commissioner_presets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_plans_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_commissioner_presets: {
        Row: {
          club_id: string
          config: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          name: string
          season_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          club_id: string
          config: NonNullable<Json>
          created_at?: string
          created_by: string
          id?: string
          name: string
          season_id: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          club_id?: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          season_id?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "draft_commissioner_presets_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_presets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_presets_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_presets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_commissioner_reminders: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          draft_id: string | null
          id: string
          kind: string
          match_id: string | null
          notification_id: string | null
          plan_id: string | null
          season_id: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          draft_id?: string | null
          id?: string
          kind: string
          match_id?: string | null
          notification_id?: string | null
          plan_id?: string | null
          season_id: string
          target_user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          draft_id?: string | null
          id?: string
          kind?: string
          match_id?: string | null
          notification_id?: string | null
          plan_id?: string | null
          season_id?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_commissioner_reminders_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "draft_playoff_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "draft_commissioner_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_commissioner_reminders_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_desk_items: {
        Row: {
          created_at: string
          draft_id: string
          id: string
          is_favorite: boolean
          is_on_deck: boolean
          notes: string | null
          position: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_id: string
          id?: string
          is_favorite?: boolean
          is_on_deck?: boolean
          notes?: string | null
          position?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          draft_id?: string
          id?: string
          is_favorite?: boolean
          is_on_deck?: boolean
          notes?: string | null
          position?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_desk_items_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_desk_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_grading_jobs: {
        Row: {
          attempt_count: number
          completed_at: string | null
          draft_id: string
          last_error: string | null
          request_id: string
          started_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          completed_at?: string | null
          draft_id: string
          last_error?: string | null
          request_id: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          completed_at?: string | null
          draft_id?: string
          last_error?: string | null
          request_id?: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_grading_jobs_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: true
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_lineup_receipts: {
        Row: {
          action: string
          actor_user_id: string
          club_id: string
          created_at: string
          draft_id: string
          request_id: string
          request_payload: NonNullable<Json>
          response: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          club_id: string
          created_at?: string
          draft_id: string
          request_id: string
          request_payload: NonNullable<Json>
          response: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_user_id?: string
          club_id?: string
          created_at?: string
          draft_id?: string
          request_id?: string
          request_payload?: NonNullable<Json>
          response?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "draft_lineup_receipts_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_lineup_receipts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_lineup_receipts_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_participants: {
        Row: {
          club_id: string
          draft_id: string
          id: string
          pick_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          draft_id: string
          id?: string
          pick_order: number
          user_id: string
        }
        Update: {
          club_id?: string
          draft_id?: string
          id?: string
          pick_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_participants_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_participants_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_pick_disputes: {
        Row: {
          club_id: string
          commissioner_rationale: string | null
          created_at: string
          draft_id: string
          id: string
          pick_id: string
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          commissioner_rationale?: string | null
          created_at?: string
          draft_id: string
          id?: string
          pick_id: string
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          club_id?: string
          commissioner_rationale?: string | null
          created_at?: string
          draft_id?: string
          id?: string
          pick_id?: string
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_pick_disputes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_picks: {
        Row: {
          club_id: string
          draft_id: string
          id: string
          lineup_slot_id: string | null
          pick_number: number
          pick_text: string
          picked_at: string
          round: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          draft_id: string
          id?: string
          lineup_slot_id?: string | null
          pick_number: number
          pick_text: string
          picked_at?: string
          round: number
          user_id: string
        }
        Update: {
          club_id?: string
          draft_id?: string
          id?: string
          lineup_slot_id?: string | null
          pick_number?: number
          pick_text?: string
          picked_at?: string
          round?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_picks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_playoff_matches: {
        Row: {
          club_id: string
          created_at: string
          draft_id: string | null
          id: string
          match_number: number
          round: string
          season_id: string
          seed_a: number
          seed_b: number
          status: string
          topic_picker_user_id: string | null
          updated_at: string
          user_a: string | null
          user_b: string | null
          winner_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          draft_id?: string | null
          id?: string
          match_number?: number
          round: string
          season_id: string
          seed_a: number
          seed_b: number
          status?: string
          topic_picker_user_id?: string | null
          updated_at?: string
          user_a?: string | null
          user_b?: string | null
          winner_user_id?: string | null
        }
        Update: {
          club_id?: string
          created_at?: string
          draft_id?: string | null
          id?: string
          match_number?: number
          round?: string
          season_id?: string
          seed_a?: number
          seed_b?: number
          status?: string
          topic_picker_user_id?: string | null
          updated_at?: string
          user_a?: string | null
          user_b?: string | null
          winner_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_playoff_matches_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_playoff_matches_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_playoff_matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_results: {
        Row: {
          club_id: string
          created_at: string
          draft_id: string
          id: string
          pick_ratings: NonNullable<Json>
          points_awarded: number
          rank: number
          summary: string | null
          total_score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          draft_id: string
          id?: string
          pick_ratings?: NonNullable<Json>
          points_awarded?: number
          rank: number
          summary?: string | null
          total_score?: number
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          draft_id?: string
          id?: string
          pick_ratings?: NonNullable<Json>
          points_awarded?: number
          rank?: number
          summary?: string | null
          total_score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_results_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_results_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_season_acknowledgements: {
        Row: {
          acknowledged_at: string
          club_id: string
          created_at: string
          id: string
          season_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          club_id: string
          created_at?: string
          id?: string
          season_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          club_id?: string
          created_at?: string
          id?: string
          season_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_season_acknowledgements_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_acknowledgements_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_season_entries: {
        Row: {
          club_id: string
          created_at: string
          draft_id: string
          id: string
          is_playoff: boolean
          season_id: string
          season_points_awarded: NonNullable<Json>
          week_number: number
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          draft_id: string
          id?: string
          is_playoff?: boolean
          season_id: string
          season_points_awarded?: NonNullable<Json>
          week_number: number
        }
        Update: {
          club_id?: string
          created_at?: string
          draft_id?: string
          id?: string
          is_playoff?: boolean
          season_id?: string
          season_points_awarded?: NonNullable<Json>
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "draft_season_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_entries_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: true
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_season_intros: {
        Row: {
          ai_judging_notes: NonNullable<Json>
          call_to_action_label: string
          changes: NonNullable<Json>
          club_id: string
          commissioner_message: string | null
          created_at: string
          dispute_notes: NonNullable<Json>
          hero_summary: string | null
          id: string
          important_dates: NonNullable<Json>
          is_active: boolean
          scoring_notes: NonNullable<Json>
          season_format: NonNullable<Json>
          season_id: string
          season_subtitle: string | null
          season_theme: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_judging_notes?: NonNullable<Json>
          call_to_action_label?: string
          changes?: NonNullable<Json>
          club_id: string
          commissioner_message?: string | null
          created_at?: string
          dispute_notes?: NonNullable<Json>
          hero_summary?: string | null
          id?: string
          important_dates?: NonNullable<Json>
          is_active?: boolean
          scoring_notes?: NonNullable<Json>
          season_format?: NonNullable<Json>
          season_id: string
          season_subtitle?: string | null
          season_theme?: string | null
          updated_at?: string
        }
        Update: {
          ai_judging_notes?: NonNullable<Json>
          call_to_action_label?: string
          changes?: NonNullable<Json>
          club_id?: string
          commissioner_message?: string | null
          created_at?: string
          dispute_notes?: NonNullable<Json>
          hero_summary?: string | null
          id?: string
          important_dates?: NonNullable<Json>
          is_active?: boolean
          scoring_notes?: NonNullable<Json>
          season_format?: NonNullable<Json>
          season_id?: string
          season_subtitle?: string | null
          season_theme?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_season_intros_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_intros_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_season_standings: {
        Row: {
          avg_finish: number
          avg_score: number
          best_score: number
          club_id: string
          consistency: number
          drafts_played: number
          id: string
          is_eliminated: boolean
          playoff_seed: number | null
          podiums: number
          rank: number | null
          season_id: string
          season_points: number
          updated_at: string
          user_id: string
          wins: number
          worst_score: number
        }
        ComputedFields: never
        Insert: {
          avg_finish?: number
          avg_score?: number
          best_score?: number
          club_id?: string
          consistency?: number
          drafts_played?: number
          id?: string
          is_eliminated?: boolean
          playoff_seed?: number | null
          podiums?: number
          rank?: number | null
          season_id: string
          season_points?: number
          updated_at?: string
          user_id: string
          wins?: number
          worst_score?: number
        }
        Update: {
          avg_finish?: number
          avg_score?: number
          best_score?: number
          club_id?: string
          consistency?: number
          drafts_played?: number
          id?: string
          is_eliminated?: boolean
          playoff_seed?: number | null
          podiums?: number
          rank?: number | null
          season_id?: string
          season_points?: number
          updated_at?: string
          user_id?: string
          wins?: number
          worst_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "draft_season_standings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "draft_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_season_standings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_seasons: {
        Row: {
          archived_at: string | null
          best_of: number
          champion_user_id: string | null
          club_id: string
          commissioner_user_id: string | null
          created_at: string
          ends_at: string
          id: string
          name: string
          playoff_weeks: number
          regular_season_champion_user_id: string | null
          regular_season_drafts: number
          regular_season_weeks: number
          runner_up_user_id: string | null
          season_label: string | null
          season_number: number | null
          starts_at: string
          status: string
          subtitle: string | null
          summary: Json | null
          third_place_user_id: string | null
          updated_at: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          best_of?: number
          champion_user_id?: string | null
          club_id?: string
          commissioner_user_id?: string | null
          created_at?: string
          ends_at: string
          id?: string
          name: string
          playoff_weeks?: number
          regular_season_champion_user_id?: string | null
          regular_season_drafts?: number
          regular_season_weeks?: number
          runner_up_user_id?: string | null
          season_label?: string | null
          season_number?: number | null
          starts_at: string
          status?: string
          subtitle?: string | null
          summary?: Json | null
          third_place_user_id?: string | null
          updated_at?: string
          year?: number | null
        }
        Update: {
          archived_at?: string | null
          best_of?: number
          champion_user_id?: string | null
          club_id?: string
          commissioner_user_id?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          name?: string
          playoff_weeks?: number
          regular_season_champion_user_id?: string | null
          regular_season_drafts?: number
          regular_season_weeks?: number
          runner_up_user_id?: string | null
          season_label?: string | null
          season_number?: number | null
          starts_at?: string
          status?: string
          subtitle?: string | null
          summary?: Json | null
          third_place_user_id?: string | null
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_seasons_champion_user_id_fkey"
            columns: ["champion_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_seasons_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_seasons_commissioner_user_id_fkey"
            columns: ["commissioner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_seasons_regular_season_champion_user_id_fkey"
            columns: ["regular_season_champion_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_seasons_runner_up_user_id_fkey"
            columns: ["runner_up_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_seasons_third_place_user_id_fkey"
            columns: ["third_place_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_skips: {
        Row: {
          club_id: string
          created_at: string
          draft_id: string
          id: string
          pick_number: number
          round: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          draft_id: string
          id?: string
          pick_number: number
          round: number
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          draft_id?: string
          id?: string
          pick_number?: number
          round?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_skips_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_skips_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_skips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      drafts: {
        Row: {
          ai_context: string | null
          ai_context_override: string | null
          ai_context_updated_at: string | null
          ai_context_updated_by: string | null
          category: string | null
          ceremony_enabled: boolean
          ceremony_reveal_index: number
          ceremony_started_at: string | null
          ceremony_status: string
          clock_paused_at: string | null
          clock_started_at: string | null
          club_id: string
          competition_id: string
          created_at: string
          created_by: string
          current_pick_number: number
          current_pick_user_id: string | null
          current_round: number
          draft_format: string
          id: string
          is_live: boolean
          kiosk_code: string | null
          lineup_config: Json | null
          live_settings: NonNullable<Json>
          missed_picks: Json | null
          missed_picks_generated_at: string | null
          num_rounds: number
          pick_deadline_at: string | null
          status: string
          timer_seconds: number | null
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_context?: string | null
          ai_context_override?: string | null
          ai_context_updated_at?: string | null
          ai_context_updated_by?: string | null
          category?: string | null
          ceremony_enabled?: boolean
          ceremony_reveal_index?: number
          ceremony_started_at?: string | null
          ceremony_status?: string
          clock_paused_at?: string | null
          clock_started_at?: string | null
          club_id?: string
          competition_id: string
          created_at?: string
          created_by: string
          current_pick_number?: number
          current_pick_user_id?: string | null
          current_round?: number
          draft_format?: string
          id?: string
          is_live?: boolean
          kiosk_code?: string | null
          lineup_config?: Json | null
          live_settings?: NonNullable<Json>
          missed_picks?: Json | null
          missed_picks_generated_at?: string | null
          num_rounds?: number
          pick_deadline_at?: string | null
          status?: string
          timer_seconds?: number | null
          topic: string
          updated_at?: string
        }
        Update: {
          ai_context?: string | null
          ai_context_override?: string | null
          ai_context_updated_at?: string | null
          ai_context_updated_by?: string | null
          category?: string | null
          ceremony_enabled?: boolean
          ceremony_reveal_index?: number
          ceremony_started_at?: string | null
          ceremony_status?: string
          clock_paused_at?: string | null
          clock_started_at?: string | null
          club_id?: string
          competition_id?: string
          created_at?: string
          created_by?: string
          current_pick_number?: number
          current_pick_user_id?: string | null
          current_round?: number
          draft_format?: string
          id?: string
          is_live?: boolean
          kiosk_code?: string | null
          lineup_config?: Json | null
          live_settings?: NonNullable<Json>
          missed_picks?: Json | null
          missed_picks_generated_at?: string | null
          num_rounds?: number
          pick_deadline_at?: string | null
          status?: string
          timer_seconds?: number | null
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drafts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_current_pick_user_id_fkey"
            columns: ["current_pick_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_comments: {
        Row: {
          club_id: string
          content: string
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          content: string
          created_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          club_id?: string
          content?: string
          created_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_comments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_comments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          club_id: string
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          event_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          description: string | null
          ends_at: string | null
          id: string
          linked_poll_id: string | null
          location: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          created_by: string
          description?: string | null
          ends_at?: string | null
          id?: string
          linked_poll_id?: string | null
          location?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          linked_poll_id?: string | null
          location?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_linked_poll_id_fkey"
            columns: ["linked_poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      fp_beats: {
        Row: {
          audience: string[]
          campaign_id: string
          complete: boolean
          detail: string | null
          item: string | null
          kind: string
          moment: number | null
          place: string
          rationale: string | null
          scene_no: number
          seq: number
          source_seq: number | null
          who: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string[]
          campaign_id: string
          complete?: boolean
          detail?: string | null
          item?: string | null
          kind: string
          moment?: number | null
          place: string
          rationale?: string | null
          scene_no: number
          seq: number
          source_seq?: number | null
          who?: string | null
        }
        Update: {
          audience?: string[]
          campaign_id?: string
          complete?: boolean
          detail?: string | null
          item?: string | null
          kind?: string
          moment?: number | null
          place?: string
          rationale?: string | null
          scene_no?: number
          seq?: number
          source_seq?: number | null
          who?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fp_beats_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
        ]
      }
      fp_edit_limits: {
        Row: {
          calls: number
          campaign_id: string
          membership: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          calls: number
          campaign_id: string
          membership: string
          window_start: string
        }
        Update: {
          calls?: number
          campaign_id?: string
          membership?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "fp_edit_limits_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "fp_edit_limits_membership_fkey"
            columns: ["membership"]
            isOneToOne: false
            referencedRelation: "club_members"
            referencedColumns: ["id"]
          },
        ]
      }
      fp_editions: {
        Row: {
          manuscript: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          manuscript: NonNullable<Json>
          version: number
        }
        Update: {
          manuscript?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      fp_illustrations: {
        Row: {
          edition: number
          front: string | null
          reverse_text: string | null
          still: string
          webp: string
        }
        ComputedFields: never
        Insert: {
          edition: number
          front?: string | null
          reverse_text?: string | null
          still: string
          webp: string
        }
        Update: {
          edition?: number
          front?: string | null
          reverse_text?: string | null
          still?: string
          webp?: string
        }
        Relationships: [
          {
            foreignKeyName: "fp_illustrations_edition_fkey"
            columns: ["edition"]
            isOneToOne: false
            referencedRelation: "fp_editions"
            referencedColumns: ["version"]
          },
        ]
      }
      fp_npc_limits: {
        Row: {
          calls: number
          campaign_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          calls: number
          campaign_id: string
          window_start: string
        }
        Update: {
          calls?: number
          campaign_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "fp_npc_limits_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
        ]
      }
      fp_portraits: {
        Row: {
          actor: string
          edition: number
          webp: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          edition: number
          webp: string
        }
        Update: {
          actor?: string
          edition?: number
          webp?: string
        }
        Relationships: [
          {
            foreignKeyName: "fp_portraits_edition_fkey"
            columns: ["edition"]
            isOneToOne: false
            referencedRelation: "fp_editions"
            referencedColumns: ["version"]
          },
        ]
      }
      fp_read_marks: {
        Row: {
          campaign_id: string
          membership: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          membership: string
          revision: number
        }
        Update: {
          campaign_id?: string
          membership?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "fp_read_marks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "fp_read_marks_membership_fkey"
            columns: ["membership"]
            isOneToOne: false
            referencedRelation: "club_members"
            referencedColumns: ["id"]
          },
        ]
      }
      fp_receipts: {
        Row: {
          actor: string
          campaign_id: string
          claimed: string | null
          request_id: string
          revision: number
          saved_action: Json | null
        }
        ComputedFields: never
        Insert: {
          actor: string
          campaign_id: string
          claimed?: string | null
          request_id: string
          revision: number
          saved_action?: Json | null
        }
        Update: {
          actor?: string
          campaign_id?: string
          claimed?: string | null
          request_id?: string
          revision?: number
          saved_action?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "fp_receipts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
        ]
      }
      fp_seats: {
        Row: {
          campaign_id: string
          character_id: string | null
          membership: string
          part: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id?: string | null
          membership: string
          part: string
        }
        Update: {
          campaign_id?: string
          character_id?: string | null
          membership?: string
          part?: string
        }
        Relationships: [
          {
            foreignKeyName: "fp_seats_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "fp_tables"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "fp_seats_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "narrative_characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fp_seats_membership_fkey"
            columns: ["membership"]
            isOneToOne: false
            referencedRelation: "club_members"
            referencedColumns: ["id"]
          },
        ]
      }
      fp_tables: {
        Row: {
          campaign_id: string
          club_id: string
          edition: number
          reveals: string[]
          revision: number
          scene: NonNullable<Json>
          through_turn: number
          fp_contacts: Json | null
        }
        ComputedFields: "fp_contacts"
        Insert: {
          campaign_id: string
          club_id: string
          edition: number
          reveals?: string[]
          revision?: number
          scene: NonNullable<Json>
          through_turn?: number
        }
        Update: {
          campaign_id?: string
          club_id?: string
          edition?: number
          reveals?: string[]
          revision?: number
          scene?: NonNullable<Json>
          through_turn?: number
        }
        Relationships: [
          {
            foreignKeyName: "fp_tables_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fp_tables_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fp_tables_edition_fkey"
            columns: ["edition"]
            isOneToOne: false
            referencedRelation: "fp_editions"
            referencedColumns: ["version"]
          },
        ]
      }
      game_external_mappings: {
        Row: {
          created_at: string
          external_game_id: string
          external_region: string | null
          external_round_name: string | null
          game_id: string
          id: string
          provider_name: string
          tournament_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_game_id: string
          external_region?: string | null
          external_round_name?: string | null
          game_id: string
          id?: string
          provider_name: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_game_id?: string
          external_region?: string | null
          external_round_name?: string | null
          game_id?: string
          id?: string
          provider_name?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_external_mappings_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_external_mappings_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      game_state_history: {
        Row: {
          changed_at: string
          changed_by_source: string
          game_id: string
          id: string
          new_score: Json | null
          new_status: string | null
          new_winner_team_id: string | null
          previous_score: Json | null
          previous_status: string | null
          previous_winner_team_id: string | null
          sync_run_id: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by_source: string
          game_id: string
          id?: string
          new_score?: Json | null
          new_status?: string | null
          new_winner_team_id?: string | null
          previous_score?: Json | null
          previous_status?: string | null
          previous_winner_team_id?: string | null
          sync_run_id?: string | null
        }
        Update: {
          changed_at?: string
          changed_by_source?: string
          game_id?: string
          id?: string
          new_score?: Json | null
          new_status?: string | null
          new_winner_team_id?: string | null
          previous_score?: Json | null
          previous_status?: string | null
          previous_winner_team_id?: string | null
          sync_run_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_state_history_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_state_history_new_winner_team_id_fkey"
            columns: ["new_winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_state_history_previous_winner_team_id_fkey"
            columns: ["previous_winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_state_history_sync_run_id_fkey"
            columns: ["sync_run_id"]
            isOneToOne: false
            referencedRelation: "sync_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          created_at: string
          game_slot: number
          id: string
          is_result_final: boolean
          live_clock: string | null
          live_period: string | null
          region: string
          round_name: string
          round_number: number
          scheduled_at: string | null
          source_last_updated_at: string | null
          source_payload: Json | null
          status: string | null
          team1_id: string | null
          team1_score: number | null
          team2_id: string | null
          team2_score: number | null
          tournament_id: string
          updated_at: string
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_slot: number
          id?: string
          is_result_final?: boolean
          live_clock?: string | null
          live_period?: string | null
          region: string
          round_name: string
          round_number: number
          scheduled_at?: string | null
          source_last_updated_at?: string | null
          source_payload?: Json | null
          status?: string | null
          team1_id?: string | null
          team1_score?: number | null
          team2_id?: string | null
          team2_score?: number | null
          tournament_id: string
          updated_at?: string
          winner_team_id?: string | null
        }
        Update: {
          created_at?: string
          game_slot?: number
          id?: string
          is_result_final?: boolean
          live_clock?: string | null
          live_period?: string | null
          region?: string
          round_name?: string
          round_number?: number
          scheduled_at?: string | null
          source_last_updated_at?: string | null
          source_payload?: Json | null
          status?: string | null
          team1_id?: string | null
          team1_score?: number | null
          team2_id?: string | null
          team2_score?: number | null
          tournament_id?: string
          updated_at?: string
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_team1_id_fkey"
            columns: ["team1_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_team2_id_fkey"
            columns: ["team2_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_codes: {
        Row: {
          club_id: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          club_id?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invite_codes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      item_enrichments: {
        Row: {
          category: string | null
          confidence: number | null
          created_at: string
          id: string
          image_url: string | null
          item_id: string
          item_type: string
          matched_name: string | null
          metadata: Json | null
          normalized_name: string | null
          source_provider: string | null
          status: string
          thumbnail_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          image_url?: string | null
          item_id: string
          item_type?: string
          matched_name?: string | null
          metadata?: Json | null
          normalized_name?: string | null
          source_provider?: string | null
          status?: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          image_url?: string | null
          item_id?: string
          item_type?: string
          matched_name?: string | null
          metadata?: Json | null
          normalized_name?: string | null
          source_provider?: string | null
          status?: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      journey_acts: {
        Row: {
          act_key: string
          author_notes: string | null
          campaign_id: string
          created_at: string
          display_order: number
          id: string
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          act_key: string
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          display_order?: number
          id?: string
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          act_key?: string
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          display_order?: number
          id?: string
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_acts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_campaign_releases: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          package: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          package: NonNullable<Json>
          version: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          package?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "journey_campaign_releases_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_campaign_runs: {
        Row: {
          campaign_id: string
          campaign_version: number
          character_id: string | null
          completed_at: string | null
          created_at: string
          current_chapter_key: string | null
          current_scene_key: string | null
          ending_key: string | null
          id: string
          is_test_run: boolean
          last_played_at: string
          playtime_seconds: number
          run_number: number
          started_at: string
          state: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          campaign_version?: number
          character_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_chapter_key?: string | null
          current_scene_key?: string | null
          ending_key?: string | null
          id?: string
          is_test_run?: boolean
          last_played_at?: string
          playtime_seconds?: number
          run_number?: number
          started_at?: string
          state?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          campaign_version?: number
          character_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_chapter_key?: string | null
          current_scene_key?: string | null
          ending_key?: string | null
          id?: string
          is_test_run?: boolean
          last_played_at?: string
          playtime_seconds?: number
          run_number?: number
          started_at?: string
          state?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_campaign_runs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_campaign_runs_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "journey_characters"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_campaign_variables: {
        Row: {
          author_notes: string | null
          campaign_id: string
          created_at: string
          default_value: Json | null
          enum_values: string[] | null
          id: string
          label: string | null
          updated_at: string
          value_type: string
          variable_key: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          default_value?: Json | null
          enum_values?: string[] | null
          id?: string
          label?: string | null
          updated_at?: string
          value_type?: string
          variable_key: string
        }
        Update: {
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          default_value?: Json | null
          enum_values?: string[] | null
          id?: string
          label?: string | null
          updated_at?: string
          value_type?: string
          variable_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_campaign_variables_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_campaigns: {
        Row: {
          author: string | null
          author_notes: string | null
          config: NonNullable<Json>
          content_notes: string | null
          cover_image: string | null
          created_at: string
          created_by: string | null
          description: string | null
          estimated_length: string | null
          hero_image: string | null
          id: string
          minimum_level: number
          published_at: string | null
          recommended_level: number
          slug: string
          starting_scene_key: string | null
          status: string
          subtitle: string | null
          tags: string[]
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          author_notes?: string | null
          config?: NonNullable<Json>
          content_notes?: string | null
          cover_image?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          estimated_length?: string | null
          hero_image?: string | null
          id?: string
          minimum_level?: number
          published_at?: string | null
          recommended_level?: number
          slug: string
          starting_scene_key?: string | null
          status?: string
          subtitle?: string | null
          tags?: string[]
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          author?: string | null
          author_notes?: string | null
          config?: NonNullable<Json>
          content_notes?: string | null
          cover_image?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          estimated_length?: string | null
          hero_image?: string | null
          id?: string
          minimum_level?: number
          published_at?: string | null
          recommended_level?: number
          slug?: string
          starting_scene_key?: string | null
          status?: string
          subtitle?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      journey_chapters: {
        Row: {
          act_id: string | null
          artwork: string | null
          author_notes: string | null
          campaign_id: string
          chapter_key: string
          created_at: string
          display_order: number
          id: string
          intro_text: string | null
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          act_id?: string | null
          artwork?: string | null
          author_notes?: string | null
          campaign_id: string
          chapter_key: string
          created_at?: string
          display_order?: number
          id?: string
          intro_text?: string | null
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          act_id?: string | null
          artwork?: string | null
          author_notes?: string | null
          campaign_id?: string
          chapter_key?: string
          created_at?: string
          display_order?: number
          id?: string
          intro_text?: string | null
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_chapters_act_id_fkey"
            columns: ["act_id"]
            isOneToOne: false
            referencedRelation: "journey_acts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_chapters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_characters: {
        Row: {
          abilities: string[]
          background: string | null
          created_at: string
          currency: number
          equipment: NonNullable<Json>
          health: number
          id: string
          level: number
          max_health: number
          name: string
          origin: string | null
          portrait: string | null
          pronouns: string | null
          stats: NonNullable<Json>
          traits: string[]
          updated_at: string
          user_id: string
          xp: number
          journey_default_state: Json | null
        }
        ComputedFields: "journey_default_state"
        Insert: {
          abilities?: string[]
          background?: string | null
          created_at?: string
          currency?: number
          equipment?: NonNullable<Json>
          health?: number
          id?: string
          level?: number
          max_health?: number
          name: string
          origin?: string | null
          portrait?: string | null
          pronouns?: string | null
          stats?: NonNullable<Json>
          traits?: string[]
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          abilities?: string[]
          background?: string | null
          created_at?: string
          currency?: number
          equipment?: NonNullable<Json>
          health?: number
          id?: string
          level?: number
          max_health?: number
          name?: string
          origin?: string | null
          portrait?: string | null
          pronouns?: string | null
          stats?: NonNullable<Json>
          traits?: string[]
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      journey_choices: {
        Row: {
          author_notes: string | null
          campaign_id: string
          choice_key: string
          choice_style: string
          choice_text: string
          confirmation_required: boolean
          created_at: string
          description: string | null
          display_order: number
          effects: NonNullable<Json>
          hidden_when_unavailable: boolean
          id: string
          locked_hint: string | null
          major_decision: boolean
          next_scene_key: string | null
          once_only: boolean
          requirements: Json | null
          scene_id: string
          short_label: string | null
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          campaign_id: string
          choice_key: string
          choice_style?: string
          choice_text: string
          confirmation_required?: boolean
          created_at?: string
          description?: string | null
          display_order?: number
          effects?: NonNullable<Json>
          hidden_when_unavailable?: boolean
          id?: string
          locked_hint?: string | null
          major_decision?: boolean
          next_scene_key?: string | null
          once_only?: boolean
          requirements?: Json | null
          scene_id: string
          short_label?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          author_notes?: string | null
          campaign_id?: string
          choice_key?: string
          choice_style?: string
          choice_text?: string
          confirmation_required?: boolean
          created_at?: string
          description?: string | null
          display_order?: number
          effects?: NonNullable<Json>
          hidden_when_unavailable?: boolean
          id?: string
          locked_hint?: string | null
          major_decision?: boolean
          next_scene_key?: string | null
          once_only?: boolean
          requirements?: Json | null
          scene_id?: string
          short_label?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_choices_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_choices_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "journey_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_codex_entries: {
        Row: {
          author_notes: string | null
          body: string | null
          campaign_id: string
          category: string
          codex_key: string
          created_at: string
          display_order: number
          id: string
          image: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          body?: string | null
          campaign_id: string
          category?: string
          codex_key: string
          created_at?: string
          display_order?: number
          id?: string
          image?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          author_notes?: string | null
          body?: string | null
          campaign_id?: string
          category?: string
          codex_key?: string
          created_at?: string
          display_order?: number
          id?: string
          image?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_codex_entries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_combat_sessions: {
        Row: {
          created_at: string
          enemies: NonNullable<Json>
          id: string
          log: NonNullable<Json>
          player_state: NonNullable<Json>
          round: number
          run_id: string
          scene_key: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enemies?: NonNullable<Json>
          id?: string
          log?: NonNullable<Json>
          player_state?: NonNullable<Json>
          round?: number
          run_id: string
          scene_key: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enemies?: NonNullable<Json>
          id?: string
          log?: NonNullable<Json>
          player_state?: NonNullable<Json>
          round?: number
          run_id?: string
          scene_key?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_combat_sessions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "journey_campaign_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_endings: {
        Row: {
          artwork: string | null
          author_notes: string | null
          campaign_id: string
          created_at: string
          description: string | null
          ending_key: string
          epilogue_blocks: NonNullable<Json>
          id: string
          name: string
          priority: number
          requirements: Json | null
          spoiler_safe_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artwork?: string | null
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          ending_key: string
          epilogue_blocks?: NonNullable<Json>
          id?: string
          name: string
          priority?: number
          requirements?: Json | null
          spoiler_safe_label?: string | null
          updated_at?: string
        }
        Update: {
          artwork?: string | null
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          ending_key?: string
          epilogue_blocks?: NonNullable<Json>
          id?: string
          name?: string
          priority?: number
          requirements?: Json | null
          spoiler_safe_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_endings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_enemies: {
        Row: {
          abilities: NonNullable<Json>
          armor: number
          attack: number
          author_notes: string | null
          campaign_id: string
          created_at: string
          description: string | null
          enemy_key: string
          id: string
          max_health: number
          metadata: NonNullable<Json>
          name: string
          portrait: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abilities?: NonNullable<Json>
          armor?: number
          attack?: number
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          enemy_key: string
          id?: string
          max_health?: number
          metadata?: NonNullable<Json>
          name: string
          portrait?: string | null
          updated_at?: string
        }
        Update: {
          abilities?: NonNullable<Json>
          armor?: number
          attack?: number
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          enemy_key?: string
          id?: string
          max_health?: number
          metadata?: NonNullable<Json>
          name?: string
          portrait?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_enemies_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_factions: {
        Row: {
          author_notes: string | null
          campaign_id: string
          created_at: string
          description: string | null
          faction_key: string
          id: string
          image: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          faction_key: string
          id?: string
          image?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          faction_key?: string
          id?: string
          image?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_factions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_items: {
        Row: {
          author_notes: string | null
          campaign_id: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          image: string | null
          item_key: string
          item_type: string
          max_stack: number
          metadata: NonNullable<Json>
          name: string
          quest_item: boolean
          rarity: string
          stackable: boolean
          updated_at: string
          usable: boolean
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          image?: string | null
          item_key: string
          item_type?: string
          max_stack?: number
          metadata?: NonNullable<Json>
          name: string
          quest_item?: boolean
          rarity?: string
          stackable?: boolean
          updated_at?: string
          usable?: boolean
        }
        Update: {
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          image?: string | null
          item_key?: string
          item_type?: string
          max_stack?: number
          metadata?: NonNullable<Json>
          name?: string
          quest_item?: boolean
          rarity?: string
          stackable?: boolean
          updated_at?: string
          usable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "journey_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_locations: {
        Row: {
          ambient_audio: string | null
          author_notes: string | null
          campaign_id: string
          codex_key: string | null
          created_at: string
          description: string | null
          id: string
          image: string | null
          location_key: string
          map_position: Json | null
          metadata: NonNullable<Json>
          name: string
          region: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambient_audio?: string | null
          author_notes?: string | null
          campaign_id: string
          codex_key?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          location_key: string
          map_position?: Json | null
          metadata?: NonNullable<Json>
          name: string
          region?: string | null
          updated_at?: string
        }
        Update: {
          ambient_audio?: string | null
          author_notes?: string | null
          campaign_id?: string
          codex_key?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          location_key?: string
          map_position?: Json | null
          metadata?: NonNullable<Json>
          name?: string
          region?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_locations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_npcs: {
        Row: {
          author_notes: string | null
          biography: string | null
          campaign_id: string
          codex_key: string | null
          created_at: string
          description: string | null
          faction_key: string | null
          id: string
          metadata: NonNullable<Json>
          name: string
          npc_key: string
          portrait: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          biography?: string | null
          campaign_id: string
          codex_key?: string | null
          created_at?: string
          description?: string | null
          faction_key?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name: string
          npc_key: string
          portrait?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_notes?: string | null
          biography?: string | null
          campaign_id?: string
          codex_key?: string | null
          created_at?: string
          description?: string | null
          faction_key?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          npc_key?: string
          portrait?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_npcs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_quests: {
        Row: {
          author_notes: string | null
          campaign_id: string
          created_at: string
          description: string | null
          hidden_until_discovered: boolean
          id: string
          objectives: NonNullable<Json>
          quest_key: string
          quest_type: string
          rewards: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_notes?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          hidden_until_discovered?: boolean
          id?: string
          objectives?: NonNullable<Json>
          quest_key: string
          quest_type?: string
          rewards?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          author_notes?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          hidden_until_discovered?: boolean
          id?: string
          objectives?: NonNullable<Json>
          quest_key?: string
          quest_type?: string
          rewards?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_quests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_run_choice_history: {
        Row: {
          campaign_version: number
          choice_key: string | null
          choice_text_snapshot: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          run_id: string
          scene_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_version?: number
          choice_key?: string | null
          choice_text_snapshot?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          run_id: string
          scene_key: string
          user_id: string
        }
        Update: {
          campaign_version?: number
          choice_key?: string | null
          choice_text_snapshot?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          run_id?: string
          scene_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_run_choice_history_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "journey_campaign_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_scene_blocks: {
        Row: {
          block_type: string
          campaign_id: string
          conditions: Json | null
          content: string | null
          created_at: string
          display_order: number
          id: string
          metadata: NonNullable<Json>
          scene_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_type: string
          campaign_id: string
          conditions?: Json | null
          content?: string | null
          created_at?: string
          display_order?: number
          id?: string
          metadata?: NonNullable<Json>
          scene_id: string
          updated_at?: string
        }
        Update: {
          block_type?: string
          campaign_id?: string
          conditions?: Json | null
          content?: string | null
          created_at?: string
          display_order?: number
          id?: string
          metadata?: NonNullable<Json>
          scene_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_scene_blocks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_scene_blocks_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "journey_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_scenes: {
        Row: {
          ambient_audio: string | null
          author_notes: string | null
          auto_next_scene_key: string | null
          background_asset: string | null
          campaign_id: string
          chapter_id: string | null
          created_at: string
          display_order: number
          ending_key: string | null
          entry_conditions: Json | null
          entry_effects: NonNullable<Json>
          id: string
          is_routing_node: boolean
          is_terminal: boolean
          location_key: string | null
          music_track: string | null
          scene_key: string
          scene_type: string
          subtitle: string | null
          tags: string[]
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambient_audio?: string | null
          author_notes?: string | null
          auto_next_scene_key?: string | null
          background_asset?: string | null
          campaign_id: string
          chapter_id?: string | null
          created_at?: string
          display_order?: number
          ending_key?: string | null
          entry_conditions?: Json | null
          entry_effects?: NonNullable<Json>
          id?: string
          is_routing_node?: boolean
          is_terminal?: boolean
          location_key?: string | null
          music_track?: string | null
          scene_key: string
          scene_type?: string
          subtitle?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
        }
        Update: {
          ambient_audio?: string | null
          author_notes?: string | null
          auto_next_scene_key?: string | null
          background_asset?: string | null
          campaign_id?: string
          chapter_id?: string | null
          created_at?: string
          display_order?: number
          ending_key?: string | null
          entry_conditions?: Json | null
          entry_effects?: NonNullable<Json>
          id?: string
          is_routing_node?: boolean
          is_terminal?: boolean
          location_key?: string | null
          music_track?: string | null
          scene_key?: string
          scene_type?: string
          subtitle?: string | null
          tags?: string[]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_scenes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "journey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_scenes_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "journey_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      landfall_receipts: {
        Row: {
          action: NonNullable<Json>
          club_id: string
          created_at: string
          member_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          action: NonNullable<Json>
          club_id: string
          created_at?: string
          member_id: string
          request_id: string
        }
        Update: {
          action?: NonNullable<Json>
          club_id?: string
          created_at?: string
          member_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "landfall_receipts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "landfall_worlds"
            referencedColumns: ["club_id"]
          },
        ]
      }
      landfall_signals: {
        Row: {
          club_id: string
          rev: number
        }
        ComputedFields: never
        Insert: {
          club_id: string
          rev: number
        }
        Update: {
          club_id?: string
          rev?: number
        }
        Relationships: [
          {
            foreignKeyName: "landfall_signals_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "landfall_worlds"
            referencedColumns: ["club_id"]
          },
        ]
      }
      landfall_worlds: {
        Row: {
          club_id: string
          rev: number
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          rev?: number
          state: NonNullable<Json>
        }
        Update: {
          club_id?: string
          rev?: number
          state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "landfall_worlds_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_adventure_books: {
        Row: {
          best: number[]
          club_id: string
          daily_count: number
          daily_stars: number
          last_daily: string | null
          member_id: string
          relics: number[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          best?: number[]
          club_id: string
          daily_count?: number
          daily_stars?: number
          last_daily?: string | null
          member_id: string
          relics?: number[]
          updated_at?: string
        }
        Update: {
          best?: number[]
          club_id?: string
          daily_count?: number
          daily_stars?: number
          last_daily?: string | null
          member_id?: string
          relics?: number[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_adventure_books_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_attempts: {
        Row: {
          attacker_id: string
          club_id: string
          id: string
          is_solved: boolean
          lock_id: string
          phase: string
          solved_at: string | null
          started_at: string
          total_attempts: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attacker_id: string
          club_id?: string
          id?: string
          is_solved?: boolean
          lock_id: string
          phase?: string
          solved_at?: string | null
          started_at?: string
          total_attempts?: number
          updated_at?: string
        }
        Update: {
          attacker_id?: string
          club_id?: string
          id?: string
          is_solved?: boolean
          lock_id?: string
          phase?: string
          solved_at?: string | null
          started_at?: string
          total_attempts?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_attempts_attacker_id_fkey"
            columns: ["attacker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_attempts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_attempts_lock_id_fkey"
            columns: ["lock_id"]
            isOneToOne: false
            referencedRelation: "lockbox_locks"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_edition_one: {
        Row: {
          id: number
          plates: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id: number
          plates: NonNullable<Json>
        }
        Update: {
          id?: number
          plates?: NonNullable<Json>
        }
        Relationships: []
      }
      lockbox_guesses: {
        Row: {
          attempt_id: string
          club_id: string
          correct_position: number
          correct_value: number
          created_at: string
          guess_value: string
          id: string
          is_correct: boolean
          mine_index: number | null
          phase: string
          turn_no: number | null
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          club_id?: string
          correct_position?: number
          correct_value?: number
          created_at?: string
          guess_value: string
          id?: string
          is_correct?: boolean
          mine_index?: number | null
          phase: string
          turn_no?: number | null
        }
        Update: {
          attempt_id?: string
          club_id?: string
          correct_position?: number
          correct_value?: number
          created_at?: string
          guess_value?: string
          id?: string
          is_correct?: boolean
          mine_index?: number | null
          phase?: string
          turn_no?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_guesses_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "lockbox_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_guesses_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_locks: {
        Row: {
          club_id: string
          color_code: string
          created_at: string
          id: string
          is_cracked: boolean
          maze_grid: Json | null
          maze_id: number | null
          number_code: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          color_code: string
          created_at?: string
          id?: string
          is_cracked?: boolean
          maze_grid?: Json | null
          maze_id?: number | null
          number_code: string
          user_id: string
          week_id: string
        }
        Update: {
          club_id?: string
          color_code?: string
          created_at?: string
          id?: string
          is_cracked?: boolean
          maze_grid?: Json | null
          maze_id?: number | null
          number_code?: string
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_locks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_locks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_locks_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "lockbox_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_scores: {
        Row: {
          club_id: string
          crack_points: number
          created_at: string
          defense_points: number
          id: string
          rank: number | null
          total_points: number
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          crack_points?: number
          created_at?: string
          defense_points?: number
          id?: string
          rank?: number | null
          total_points?: number
          user_id: string
          week_id: string
        }
        Update: {
          club_id?: string
          crack_points?: number
          created_at?: string
          defense_points?: number
          id?: string
          rank?: number | null
          total_points?: number
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_scores_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_scores_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_scores_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "lockbox_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      lockbox_weeks: {
        Row: {
          club_id: string
          created_at: string
          ends_at: string
          id: string
          starts_at: string
          status: string
          week_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          ends_at: string
          id?: string
          starts_at: string
          status?: string
          week_number: number
          year: number
        }
        Update: {
          club_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          starts_at?: string
          status?: string
          week_number?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_weeks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      lore_contributions: {
        Row: {
          club_id: string
          content: string
          created_at: string
          id: string
          lore_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          content: string
          created_at?: string
          id?: string
          lore_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          content?: string
          created_at?: string
          id?: string
          lore_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lore_contributions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lore_contributions_lore_id_fkey"
            columns: ["lore_id"]
            isOneToOne: false
            referencedRelation: "lore_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lore_contributions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lore_entries: {
        Row: {
          club_id: string
          context: string
          created_at: string
          created_by: string
          era: string | null
          id: string
          image_url: string | null
          people_involved: string[] | null
          source_message_id: string | null
          status: string
          tags: string[] | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          context: string
          created_at?: string
          created_by: string
          era?: string | null
          id?: string
          image_url?: string | null
          people_involved?: string[] | null
          source_message_id?: string | null
          status?: string
          tags?: string[] | null
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          context?: string
          created_at?: string
          created_by?: string
          era?: string | null
          id?: string
          image_url?: string | null
          people_involved?: string[] | null
          source_message_id?: string | null
          status?: string
          tags?: string[] | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lore_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lore_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lore_reactions: {
        Row: {
          club_id: string
          created_at: string
          id: string
          lore_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          id?: string
          lore_id: string
          reaction: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          lore_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lore_reactions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lore_reactions_lore_id_fkey"
            columns: ["lore_id"]
            isOneToOne: false
            referencedRelation: "lore_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lore_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_lists_catalog: {
        Row: {
          artwork: string
          category: string
          external_id: string
          subtitle: string
          title: string
          url: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          artwork: string
          category: string
          external_id: string
          subtitle?: string
          title: string
          url: string
          verified_at?: string
        }
        Update: {
          artwork?: string
          category?: string
          external_id?: string
          subtitle?: string
          title?: string
          url?: string
          verified_at?: string
        }
        Relationships: []
      }
      media_lists_ratings: {
        Row: {
          category: string
          club_id: string
          created_at: string
          entry_id: string
          external_id: string
          review: string
          score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          club_id: string
          created_at?: string
          entry_id?: string
          external_id: string
          review?: string
          score: number
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          club_id?: string
          created_at?: string
          entry_id?: string
          external_id?: string
          review?: string
          score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_lists_ratings_category_external_id_fkey"
            columns: ["category", "external_id"]
            isOneToOne: false
            referencedRelation: "media_lists_catalog"
            referencedColumns: ["category", "external_id"]
          },
          {
            foreignKeyName: "media_lists_ratings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      member_birthdays: {
        Row: {
          birth_day: number
          birth_month: number
          birth_year: number | null
          club_id: string
          created_at: string
          id: string
          reminder_opt_in: boolean
          show_age: boolean
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          birth_day: number
          birth_month: number
          birth_year?: number | null
          club_id: string
          created_at?: string
          id?: string
          reminder_opt_in?: boolean
          show_age?: boolean
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          birth_day?: number
          birth_month?: number
          birth_year?: number | null
          club_id?: string
          created_at?: string
          id?: string
          reminder_opt_in?: boolean
          show_age?: boolean
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_birthdays_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_birthdays_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mesomon_save_slots: {
        Row: {
          created_at: string
          id: string
          last_request_id: string
          playtime_seconds: number
          revision: number
          schema_version: number
          slot: number
          state: Json | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_request_id: string
          playtime_seconds?: number
          revision?: number
          schema_version?: number
          slot: number
          state?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_request_id?: string
          playtime_seconds?: number
          revision?: number
          schema_version?: number
          slot?: number
          state?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_link_previews: {
        Row: {
          club_id: string
          content_type: string
          created_at: string
          description: string | null
          embed_id: string | null
          embed_type: string | null
          fetched_at: string | null
          id: string
          image_url: string | null
          message_id: string
          site_name: string | null
          title: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          content_type?: string
          created_at?: string
          description?: string | null
          embed_id?: string | null
          embed_type?: string | null
          fetched_at?: string | null
          id?: string
          image_url?: string | null
          message_id: string
          site_name?: string | null
          title?: string | null
          url: string
        }
        Update: {
          club_id?: string
          content_type?: string
          created_at?: string
          description?: string | null
          embed_id?: string | null
          embed_type?: string | null
          fetched_at?: string | null
          id?: string
          image_url?: string | null
          message_id?: string
          site_name?: string | null
          title?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_link_previews_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_link_previews_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          club_id: string
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason: string
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          channel_id: string
          club_id: string
          content: string
          created_at: string
          edited_at: string | null
          id: string
          is_pinned: boolean
          parent_message_id: string | null
          reply_to_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          club_id?: string
          content: string
          created_at?: string
          edited_at?: string | null
          id?: string
          is_pinned?: boolean
          parent_message_id?: string | null
          reply_to_id?: string | null
          user_id: string
        }
        Update: {
          channel_id?: string
          club_id?: string
          content?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          is_pinned?: boolean
          parent_message_id?: string | null
          reply_to_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_parent_message_id_fkey"
            columns: ["parent_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_ai_suggestions: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          prompt_context: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          scene_id: string | null
          status: string
          suggested_content: string | null
          suggested_state_updates: NonNullable<Json>
          suggestion_type: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          prompt_context?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scene_id?: string | null
          status?: string
          suggested_content?: string | null
          suggested_state_updates?: NonNullable<Json>
          suggestion_type: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          prompt_context?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scene_id?: string | null
          status?: string
          suggested_content?: string | null
          suggested_state_updates?: NonNullable<Json>
          suggestion_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_ai_suggestions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_ai_suggestions_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_approval_events: {
        Row: {
          actor_id: string | null
          campaign_id: string
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          notes: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          campaign_id: string
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          notes?: string | null
          to_status?: string | null
        }
        Update: {
          actor_id?: string | null
          campaign_id?: string
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          notes?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "narrative_approval_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_campaign_members: {
        Row: {
          campaign_id: string
          id: string
          invited_by: string | null
          joined_at: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_campaign_members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_campaigns: {
        Row: {
          approval_notes: string | null
          approved_at: string | null
          approved_by: string | null
          canon_locks: NonNullable<Json>
          club_id: string
          content_notes: string | null
          created_at: string
          created_by: string
          current_chapter_id: string | null
          current_scene_id: string | null
          description: string | null
          gm_id: string | null
          id: string
          live_session_id: string | null
          live_started_at: string | null
          memory_summary: string | null
          opening_premise: string | null
          pitch: string | null
          play_mode: string
          player_limit: number | null
          proposed_gm_id: string | null
          schedule_note: string | null
          slug: string | null
          spectators_allowed: boolean
          status: string
          submitted_at: string | null
          template_key: string
          title: string
          tone_profile: string | null
          updated_at: string
          visibility: string
          waiting_on_state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          approval_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canon_locks?: NonNullable<Json>
          club_id: string
          content_notes?: string | null
          created_at?: string
          created_by: string
          current_chapter_id?: string | null
          current_scene_id?: string | null
          description?: string | null
          gm_id?: string | null
          id?: string
          live_session_id?: string | null
          live_started_at?: string | null
          memory_summary?: string | null
          opening_premise?: string | null
          pitch?: string | null
          play_mode?: string
          player_limit?: number | null
          proposed_gm_id?: string | null
          schedule_note?: string | null
          slug?: string | null
          spectators_allowed?: boolean
          status?: string
          submitted_at?: string | null
          template_key?: string
          title: string
          tone_profile?: string | null
          updated_at?: string
          visibility?: string
          waiting_on_state?: NonNullable<Json>
        }
        Update: {
          approval_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canon_locks?: NonNullable<Json>
          club_id?: string
          content_notes?: string | null
          created_at?: string
          created_by?: string
          current_chapter_id?: string | null
          current_scene_id?: string | null
          description?: string | null
          gm_id?: string | null
          id?: string
          live_session_id?: string | null
          live_started_at?: string | null
          memory_summary?: string | null
          opening_premise?: string | null
          pitch?: string | null
          play_mode?: string
          player_limit?: number | null
          proposed_gm_id?: string | null
          schedule_note?: string | null
          slug?: string | null
          spectators_allowed?: boolean
          status?: string
          submitted_at?: string | null
          template_key?: string
          title?: string
          tone_profile?: string | null
          updated_at?: string
          visibility?: string
          waiting_on_state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "narrative_campaigns_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_chapters: {
        Row: {
          campaign_id: string
          created_at: string
          description: string | null
          id: string
          position: number
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          status?: string
          title: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_chapters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_characters: {
        Row: {
          archetype: string | null
          avatar_url: string | null
          backstory: string | null
          campaign_id: string
          conditions: NonNullable<Json>
          created_at: string
          flaw: string | null
          goal: string | null
          id: string
          inventory: NonNullable<Json>
          is_retired: boolean
          name: string
          notes_private: string | null
          notes_public: string | null
          owner_id: string
          personality: string | null
          pronouns: string | null
          signature_move: string | null
          stat_chaos: number
          stat_charm: number
          stat_cunning: number
          stat_focus: number
          stat_grit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archetype?: string | null
          avatar_url?: string | null
          backstory?: string | null
          campaign_id: string
          conditions?: NonNullable<Json>
          created_at?: string
          flaw?: string | null
          goal?: string | null
          id?: string
          inventory?: NonNullable<Json>
          is_retired?: boolean
          name: string
          notes_private?: string | null
          notes_public?: string | null
          owner_id: string
          personality?: string | null
          pronouns?: string | null
          signature_move?: string | null
          stat_chaos?: number
          stat_charm?: number
          stat_cunning?: number
          stat_focus?: number
          stat_grit?: number
          updated_at?: string
        }
        Update: {
          archetype?: string | null
          avatar_url?: string | null
          backstory?: string | null
          campaign_id?: string
          conditions?: NonNullable<Json>
          created_at?: string
          flaw?: string | null
          goal?: string | null
          id?: string
          inventory?: NonNullable<Json>
          is_retired?: boolean
          name?: string
          notes_private?: string | null
          notes_public?: string | null
          owner_id?: string
          personality?: string | null
          pronouns?: string | null
          signature_move?: string | null
          stat_chaos?: number
          stat_charm?: number
          stat_cunning?: number
          stat_focus?: number
          stat_grit?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_characters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_clocks: {
        Row: {
          campaign_id: string
          clock_type: string
          created_at: string
          created_by: string | null
          current_value: number
          description: string | null
          history: NonNullable<Json>
          id: string
          max_value: number
          name: string
          related_faction_id: string | null
          related_location_id: string | null
          related_npc_id: string | null
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          clock_type?: string
          created_at?: string
          created_by?: string | null
          current_value?: number
          description?: string | null
          history?: NonNullable<Json>
          id?: string
          max_value?: number
          name: string
          related_faction_id?: string | null
          related_location_id?: string | null
          related_npc_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          campaign_id?: string
          clock_type?: string
          created_at?: string
          created_by?: string | null
          current_value?: number
          description?: string | null
          history?: NonNullable<Json>
          id?: string
          max_value?: number
          name?: string
          related_faction_id?: string | null
          related_location_id?: string | null
          related_npc_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_clocks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_clocks_related_faction_id_fkey"
            columns: ["related_faction_id"]
            isOneToOne: false
            referencedRelation: "narrative_factions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_clocks_related_location_id_fkey"
            columns: ["related_location_id"]
            isOneToOne: false
            referencedRelation: "narrative_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_clocks_related_npc_id_fkey"
            columns: ["related_npc_id"]
            isOneToOne: false
            referencedRelation: "narrative_npcs"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_clues: {
        Row: {
          campaign_id: string
          created_at: string
          description: string | null
          discovered_by: string | null
          id: string
          importance: string
          metadata: NonNullable<Json>
          name: string
          related_faction_id: string | null
          related_npc_id: string | null
          status: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string | null
          discovered_by?: string | null
          id?: string
          importance?: string
          metadata?: NonNullable<Json>
          name: string
          related_faction_id?: string | null
          related_npc_id?: string | null
          status?: string
          visibility?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string | null
          discovered_by?: string | null
          id?: string
          importance?: string
          metadata?: NonNullable<Json>
          name?: string
          related_faction_id?: string | null
          related_npc_id?: string | null
          status?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_clues_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_clues_related_faction_fkey"
            columns: ["related_faction_id"]
            isOneToOne: false
            referencedRelation: "narrative_factions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_clues_related_npc_id_fkey"
            columns: ["related_npc_id"]
            isOneToOne: false
            referencedRelation: "narrative_npcs"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_factions: {
        Row: {
          attitude: string | null
          campaign_id: string
          created_at: string
          description: string | null
          gm_notes: string | null
          id: string
          metadata: NonNullable<Json>
          name: string
          public_notes: string | null
          relationship_score: number
          suspicion_score: number
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attitude?: string | null
          campaign_id: string
          created_at?: string
          description?: string | null
          gm_notes?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name: string
          public_notes?: string | null
          relationship_score?: number
          suspicion_score?: number
          updated_at?: string
          visibility?: string
        }
        Update: {
          attitude?: string | null
          campaign_id?: string
          created_at?: string
          description?: string | null
          gm_notes?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          public_notes?: string | null
          relationship_score?: number
          suspicion_score?: number
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_factions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_gm_notes: {
        Row: {
          author_id: string | null
          body: string
          campaign_id: string
          created_at: string
          id: string
          pinned: boolean
          scene_id: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          campaign_id: string
          created_at?: string
          id?: string
          pinned?: boolean
          scene_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          campaign_id?: string
          created_at?: string
          id?: string
          pinned?: boolean
          scene_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_gm_notes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_gm_notes_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_items: {
        Row: {
          campaign_id: string
          created_at: string
          description: string | null
          id: string
          metadata: NonNullable<Json>
          name: string
          owner_character_id: string | null
          related_scene_id: string | null
          use_notes: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name: string
          owner_character_id?: string | null
          related_scene_id?: string | null
          use_notes?: string | null
          visibility?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          owner_character_id?: string | null
          related_scene_id?: string | null
          use_notes?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_items_owner_character_id_fkey"
            columns: ["owner_character_id"]
            isOneToOne: false
            referencedRelation: "narrative_characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_items_related_scene_id_fkey"
            columns: ["related_scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_locations: {
        Row: {
          campaign_id: string
          created_at: string
          description: string | null
          id: string
          metadata: NonNullable<Json>
          name: string
          region: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name: string
          region?: string | null
          visibility?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          region?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_locations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_memory: {
        Row: {
          active_characters: NonNullable<Json>
          active_npcs: NonNullable<Json>
          campaign_id: string
          canon_locks: NonNullable<Json>
          current_location: string | null
          current_objective: string | null
          current_state: string | null
          gm_only_notes: string | null
          important_quotes: NonNullable<Json>
          major_decisions: NonNullable<Json>
          running_jokes: NonNullable<Json>
          tone_guide: string | null
          unresolved: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_characters?: NonNullable<Json>
          active_npcs?: NonNullable<Json>
          campaign_id: string
          canon_locks?: NonNullable<Json>
          current_location?: string | null
          current_objective?: string | null
          current_state?: string | null
          gm_only_notes?: string | null
          important_quotes?: NonNullable<Json>
          major_decisions?: NonNullable<Json>
          running_jokes?: NonNullable<Json>
          tone_guide?: string | null
          unresolved?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_characters?: NonNullable<Json>
          active_npcs?: NonNullable<Json>
          campaign_id?: string
          canon_locks?: NonNullable<Json>
          current_location?: string | null
          current_objective?: string | null
          current_state?: string | null
          gm_only_notes?: string | null
          important_quotes?: NonNullable<Json>
          major_decisions?: NonNullable<Json>
          running_jokes?: NonNullable<Json>
          tone_guide?: string | null
          unresolved?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "narrative_memory_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_messages: {
        Row: {
          body: string | null
          campaign_id: string
          character_id: string | null
          created_at: string
          edited_at: string | null
          id: string
          message_type: string
          metadata: NonNullable<Json>
          npc_id: string | null
          scene_id: string | null
          sender_id: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          campaign_id: string
          character_id?: string | null
          created_at?: string
          edited_at?: string | null
          id?: string
          message_type?: string
          metadata?: NonNullable<Json>
          npc_id?: string | null
          scene_id?: string | null
          sender_id?: string | null
          visibility?: string
        }
        Update: {
          body?: string | null
          campaign_id?: string
          character_id?: string | null
          created_at?: string
          edited_at?: string | null
          id?: string
          message_type?: string
          metadata?: NonNullable<Json>
          npc_id?: string | null
          scene_id?: string | null
          sender_id?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_messages_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "narrative_characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_messages_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_npcs: {
        Row: {
          campaign_id: string
          created_at: string
          description: string | null
          id: string
          location: string | null
          metadata: NonNullable<Json>
          motives: string | null
          name: string
          relationship: string | null
          role: string | null
          secrets: string | null
          updated_at: string
          visibility: string
          voice_notes: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          metadata?: NonNullable<Json>
          motives?: string | null
          name: string
          relationship?: string | null
          role?: string | null
          secrets?: string | null
          updated_at?: string
          visibility?: string
          voice_notes?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          metadata?: NonNullable<Json>
          motives?: string | null
          name?: string
          relationship?: string | null
          role?: string | null
          secrets?: string | null
          updated_at?: string
          visibility?: string
          voice_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "narrative_npcs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_rolls: {
        Row: {
          advantage: string
          campaign_id: string
          character_id: string | null
          created_at: string
          d20: number
          difficulty: number
          id: string
          message_id: string | null
          modifier: number
          outcome: string
          reason: string | null
          resolution: string | null
          roller_id: string | null
          scene_id: string | null
          stat: string
          total: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          advantage?: string
          campaign_id: string
          character_id?: string | null
          created_at?: string
          d20: number
          difficulty?: number
          id?: string
          message_id?: string | null
          modifier?: number
          outcome: string
          reason?: string | null
          resolution?: string | null
          roller_id?: string | null
          scene_id?: string | null
          stat: string
          total: number
          visibility?: string
        }
        Update: {
          advantage?: string
          campaign_id?: string
          character_id?: string | null
          created_at?: string
          d20?: number
          difficulty?: number
          id?: string
          message_id?: string | null
          modifier?: number
          outcome?: string
          reason?: string | null
          resolution?: string | null
          roller_id?: string | null
          scene_id?: string | null
          stat?: string
          total?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_rolls_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "narrative_characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_rolls_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "narrative_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_rolls_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_scenes: {
        Row: {
          campaign_id: string
          chapter_id: string | null
          created_by: string | null
          ended_at: string | null
          gm_notes: string | null
          id: string
          location: string | null
          objective: string | null
          position: number
          public_notes: string | null
          stakes: string | null
          started_at: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          chapter_id?: string | null
          created_by?: string | null
          ended_at?: string | null
          gm_notes?: string | null
          id?: string
          location?: string | null
          objective?: string | null
          position?: number
          public_notes?: string | null
          stakes?: string | null
          started_at?: string
          status?: string
          title: string
        }
        Update: {
          campaign_id?: string
          chapter_id?: string | null
          created_by?: string | null
          ended_at?: string | null
          gm_notes?: string | null
          id?: string
          location?: string | null
          objective?: string | null
          position?: number
          public_notes?: string | null
          stakes?: string | null
          started_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_scenes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_scenes_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "narrative_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      narrative_summaries: {
        Row: {
          approved_by: string | null
          body: string
          campaign_id: string
          chapter_id: string | null
          created_at: string
          generated_by_ai: boolean
          id: string
          scene_id: string | null
          title: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          body: string
          campaign_id: string
          chapter_id?: string | null
          created_at?: string
          generated_by_ai?: boolean
          id?: string
          scene_id?: string | null
          title?: string | null
          visibility?: string
        }
        Update: {
          approved_by?: string | null
          body?: string
          campaign_id?: string
          chapter_id?: string | null
          created_at?: string
          generated_by_ai?: boolean
          id?: string
          scene_id?: string | null
          title?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "narrative_summaries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "narrative_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_summaries_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "narrative_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "narrative_summaries_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "narrative_scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_boosts: {
        Row: {
          code: string
          cost_tokens: number
          created_at: string
          description: string
          effect_config: NonNullable<Json>
          icon: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          cost_tokens?: number
          created_at?: string
          description: string
          effect_config?: NonNullable<Json>
          icon?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          cost_tokens?: number
          created_at?: string
          description?: string
          effect_config?: NonNullable<Json>
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      nexus_core_ledger: {
        Row: {
          balance: number
          created_at: string
          delta: number
          details: NonNullable<Json>
          id: number
          kind: string
          run_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance: number
          created_at?: string
          delta: number
          details?: NonNullable<Json>
          id?: number
          kind: string
          run_id?: string | null
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          delta?: number
          details?: NonNullable<Json>
          id?: number
          kind?: string
          run_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_core_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_core_profiles: {
        Row: {
          best_wave: number
          campaign: NonNullable<Json>
          challenges: NonNullable<Json>
          credits: number
          endless_best: number
          legacy_slot: boolean
          loadout: NonNullable<Json>
          research: NonNullable<Json>
          total_runs: number
          total_waves: number
          unlocks: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_wave?: number
          campaign?: NonNullable<Json>
          challenges?: NonNullable<Json>
          credits?: number
          endless_best?: number
          legacy_slot?: boolean
          loadout?: NonNullable<Json>
          research?: NonNullable<Json>
          total_runs?: number
          total_waves?: number
          unlocks?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          best_wave?: number
          campaign?: NonNullable<Json>
          challenges?: NonNullable<Json>
          credits?: number
          endless_best?: number
          legacy_slot?: boolean
          loadout?: NonNullable<Json>
          research?: NonNullable<Json>
          total_runs?: number
          total_waves?: number
          unlocks?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_core_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_core_runs: {
        Row: {
          balance_version: number
          clear_bonus: number
          club_id: string
          created_at: string
          difficulty: number
          duration_seconds: number
          id: string
          kills: number
          loadout: Json | null
          mode: string
          reward: number
          scenario_id: string
          score: number
          stars: number
          user_id: string
          victory: boolean
          wave_reward: number
          waves: number
        }
        ComputedFields: never
        Insert: {
          balance_version?: number
          clear_bonus?: number
          club_id: string
          created_at?: string
          difficulty?: number
          duration_seconds: number
          id: string
          kills: number
          loadout?: Json | null
          mode: string
          reward: number
          scenario_id: string
          score: number
          stars: number
          user_id: string
          victory: boolean
          wave_reward?: number
          waves: number
        }
        Update: {
          balance_version?: number
          clear_bonus?: number
          club_id?: string
          created_at?: string
          difficulty?: number
          duration_seconds?: number
          id?: string
          kills?: number
          loadout?: Json | null
          mode?: string
          reward?: number
          scenario_id?: string
          score?: number
          stars?: number
          user_id?: string
          victory?: boolean
          wave_reward?: number
          waves?: number
        }
        Relationships: [
          {
            foreignKeyName: "nexus_core_runs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_core_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_core_sessions: {
        Row: {
          balance_version: number
          club_id: string
          created_at: string
          difficulty: number
          id: string
          legacy: boolean
          loadout: Json | null
          research: NonNullable<Json>
          scenario_id: string
          seed: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_version?: number
          club_id: string
          created_at?: string
          difficulty?: number
          id: string
          legacy?: boolean
          loadout?: Json | null
          research: NonNullable<Json>
          scenario_id: string
          seed: number
          status?: string
          user_id: string
        }
        Update: {
          balance_version?: number
          club_id?: string
          created_at?: string
          difficulty?: number
          id?: string
          legacy?: boolean
          loadout?: Json | null
          research?: NonNullable<Json>
          scenario_id?: string
          seed?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_core_sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_core_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_mission_calibrations: {
        Row: {
          base_hp_delta: number
          boss_hp_mult: number
          boss_shield_mult: number
          created_at: string
          enemy_hp_mult: number
          enemy_shield_mult: number
          enemy_speed_mult: number
          mission_id: number
          notes: string | null
          reward_cores_delta: number
          spawn_count_mult: number
          spawn_delay_mult: number
          spawn_interval_mult: number
          start_energy_delta: number
          updated_at: string
          updated_by: string | null
          wave_reward_mult: number
        }
        ComputedFields: never
        Insert: {
          base_hp_delta?: number
          boss_hp_mult?: number
          boss_shield_mult?: number
          created_at?: string
          enemy_hp_mult?: number
          enemy_shield_mult?: number
          enemy_speed_mult?: number
          mission_id: number
          notes?: string | null
          reward_cores_delta?: number
          spawn_count_mult?: number
          spawn_delay_mult?: number
          spawn_interval_mult?: number
          start_energy_delta?: number
          updated_at?: string
          updated_by?: string | null
          wave_reward_mult?: number
        }
        Update: {
          base_hp_delta?: number
          boss_hp_mult?: number
          boss_shield_mult?: number
          created_at?: string
          enemy_hp_mult?: number
          enemy_shield_mult?: number
          enemy_speed_mult?: number
          mission_id?: number
          notes?: string | null
          reward_cores_delta?: number
          spawn_count_mult?: number
          spawn_delay_mult?: number
          spawn_interval_mult?: number
          start_energy_delta?: number
          updated_at?: string
          updated_by?: string | null
          wave_reward_mult?: number
        }
        Relationships: []
      }
      nexus_mission_drafts: {
        Row: {
          applied_at: string | null
          archived_at: string | null
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          parent_id: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          archived_at?: string | null
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          name: string
          notes?: string | null
          parent_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          applied_at?: string | null
          archived_at?: string | null
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          parent_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "nexus_mission_drafts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "nexus_mission_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_operation_contributions: {
        Row: {
          best_score: number
          best_waves: number
          contribution_points: number
          created_at: string
          id: string
          last_contribution_at: string
          operation_id: string
          runs_submitted: number
          total_boss_damage: number
          total_kills: number
          total_score: number
          total_waves: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_score?: number
          best_waves?: number
          contribution_points?: number
          created_at?: string
          id?: string
          last_contribution_at?: string
          operation_id: string
          runs_submitted?: number
          total_boss_damage?: number
          total_kills?: number
          total_score?: number
          total_waves?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best_score?: number
          best_waves?: number
          contribution_points?: number
          created_at?: string
          id?: string
          last_contribution_at?: string
          operation_id?: string
          runs_submitted?: number
          total_boss_damage?: number
          total_kills?: number
          total_score?: number
          total_waves?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_operation_contributions_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "nexus_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_operation_runs: {
        Row: {
          boss_damage: number
          contribution_points: number
          created_at: string
          duration_seconds: number
          id: string
          kills: number
          nexus_run_id: string | null
          operation_id: string
          score: number
          user_id: string
          waves: number
        }
        ComputedFields: never
        Insert: {
          boss_damage?: number
          contribution_points?: number
          created_at?: string
          duration_seconds?: number
          id?: string
          kills?: number
          nexus_run_id?: string | null
          operation_id: string
          score?: number
          user_id: string
          waves?: number
        }
        Update: {
          boss_damage?: number
          contribution_points?: number
          created_at?: string
          duration_seconds?: number
          id?: string
          kills?: number
          nexus_run_id?: string | null
          operation_id?: string
          score?: number
          user_id?: string
          waves?: number
        }
        Relationships: [
          {
            foreignKeyName: "nexus_operation_runs_nexus_run_id_fkey"
            columns: ["nexus_run_id"]
            isOneToOne: false
            referencedRelation: "nexus_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_operation_runs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "nexus_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_operations: {
        Row: {
          club_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          current_phase: number
          flavor: string | null
          id: string
          name: string
          phase1_progress: number
          phase1_target: number
          phase2_progress: number
          phase2_target: number
          phase3_progress: number
          phase3_target: number
          rewards_distributed_at: string | null
          started_at: string
          status: string
          total_contributors: number
          total_runs: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          current_phase?: number
          flavor?: string | null
          id?: string
          name: string
          phase1_progress?: number
          phase1_target?: number
          phase2_progress?: number
          phase2_target?: number
          phase3_progress?: number
          phase3_target?: number
          rewards_distributed_at?: string | null
          started_at?: string
          status?: string
          total_contributors?: number
          total_runs?: number
          updated_at?: string
        }
        Update: {
          club_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          current_phase?: number
          flavor?: string | null
          id?: string
          name?: string
          phase1_progress?: number
          phase1_target?: number
          phase2_progress?: number
          phase2_target?: number
          phase3_progress?: number
          phase3_target?: number
          rewards_distributed_at?: string | null
          started_at?: string
          status?: string
          total_contributors?: number
          total_runs?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_operations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_progress: {
        Row: {
          cores: number
          created_at: string
          highest_mission: number
          unlocked_abilities: string[]
          unlocked_towers: string[]
          updated_at: string
          upgrades: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cores?: number
          created_at?: string
          highest_mission?: number
          unlocked_abilities?: string[]
          unlocked_towers?: string[]
          updated_at?: string
          upgrades?: NonNullable<Json>
          user_id: string
        }
        Update: {
          cores?: number
          created_at?: string
          highest_mission?: number
          unlocked_abilities?: string[]
          unlocked_towers?: string[]
          updated_at?: string
          upgrades?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      nexus_runs: {
        Row: {
          ability_usage: NonNullable<Json>
          base_hp_remaining: number
          created_at: string
          duration_seconds: number
          energy_starved_ms: number
          failed_wave: number | null
          id: string
          kills: number
          leaks: number
          loadout: NonNullable<Json>
          mission_id: number
          score: number
          tower_sells: NonNullable<Json>
          tower_upgrades: NonNullable<Json>
          tower_usage: NonNullable<Json>
          user_id: string
          victory: boolean
          waves_cleared: number
        }
        ComputedFields: never
        Insert: {
          ability_usage?: NonNullable<Json>
          base_hp_remaining?: number
          created_at?: string
          duration_seconds?: number
          energy_starved_ms?: number
          failed_wave?: number | null
          id?: string
          kills?: number
          leaks?: number
          loadout?: NonNullable<Json>
          mission_id: number
          score?: number
          tower_sells?: NonNullable<Json>
          tower_upgrades?: NonNullable<Json>
          tower_usage?: NonNullable<Json>
          user_id: string
          victory: boolean
          waves_cleared?: number
        }
        Update: {
          ability_usage?: NonNullable<Json>
          base_hp_remaining?: number
          created_at?: string
          duration_seconds?: number
          energy_starved_ms?: number
          failed_wave?: number | null
          id?: string
          kills?: number
          leaks?: number
          loadout?: NonNullable<Json>
          mission_id?: number
          score?: number
          tower_sells?: NonNullable<Json>
          tower_upgrades?: NonNullable<Json>
          tower_usage?: NonNullable<Json>
          user_id?: string
          victory?: boolean
          waves_cleared?: number
        }
        Relationships: []
      }
      nexus_salvage_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          note: string | null
          reason: Database["public"]["Enums"]["nexus_ledger_reason"]
          ref_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          note?: string | null
          reason: Database["public"]["Enums"]["nexus_ledger_reason"]
          ref_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["nexus_ledger_reason"]
          ref_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      nexus_salvage_wallet: {
        Row: {
          balance: number
          lifetime_earned: number
          lifetime_spent: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          lifetime_earned?: number
          lifetime_spent?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          lifetime_earned?: number
          lifetime_spent?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nexus_sigils: {
        Row: {
          code: string
          created_at: string
          description: string
          glow_color: string
          icon: string
          id: string
          name: string
          rarity: Database["public"]["Enums"]["nexus_sigil_rarity"]
          source: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description: string
          glow_color?: string
          icon?: string
          id?: string
          name: string
          rarity?: Database["public"]["Enums"]["nexus_sigil_rarity"]
          source?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          glow_color?: string
          icon?: string
          id?: string
          name?: string
          rarity?: Database["public"]["Enums"]["nexus_sigil_rarity"]
          source?: string
        }
        Relationships: []
      }
      nexus_user_boosts: {
        Row: {
          boost_id: string
          consumed_at: string | null
          consumed_run_id: string | null
          purchased_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boost_id: string
          consumed_at?: string | null
          consumed_run_id?: string | null
          purchased_at?: string
          user_id: string
        }
        Update: {
          boost_id?: string
          consumed_at?: string | null
          consumed_run_id?: string | null
          purchased_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_user_boosts_boost_id_fkey"
            columns: ["boost_id"]
            isOneToOne: false
            referencedRelation: "nexus_boosts"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_user_sigils: {
        Row: {
          earned_at: string
          id: string
          is_displayed: boolean
          sigil_id: string
          source_ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          earned_at?: string
          id?: string
          is_displayed?: boolean
          sigil_id: string
          source_ref?: string | null
          user_id: string
        }
        Update: {
          earned_at?: string
          id?: string
          is_displayed?: boolean
          sigil_id?: string
          source_ref?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_user_sigils_sigil_id_fkey"
            columns: ["sigil_id"]
            isOneToOne: false
            referencedRelation: "nexus_sigils"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_chain_boards: {
        Row: {
          catch_up: boolean
          checked_at: string | null
          club_id: string
          eligible_game_ids: string[]
          lock_at: string
          season_id: string
          warnings: NonNullable<Json>
          week_id: string
        }
        ComputedFields: never
        Insert: {
          catch_up?: boolean
          checked_at?: string | null
          club_id: string
          eligible_game_ids: string[]
          lock_at: string
          season_id: string
          warnings?: NonNullable<Json>
          week_id: string
        }
        Update: {
          catch_up?: boolean
          checked_at?: string | null
          club_id?: string
          eligible_game_ids?: string[]
          lock_at?: string
          season_id?: string
          warnings?: NonNullable<Json>
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_chain_boards_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_boards_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_boards_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_chain_entries: {
        Row: {
          club_id: string
          created_at: string
          hit_legs: number
          id: string
          links_risked: number
          links_won: number
          locked_at: string
          missed_legs: number
          season_id: string
          settled_at: string | null
          status: string
          updated_at: string
          user_id: string
          void_legs: number
          week_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          hit_legs?: number
          id?: string
          links_risked: number
          links_won?: number
          locked_at?: string
          missed_legs?: number
          season_id: string
          settled_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          void_legs?: number
          week_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          hit_legs?: number
          id?: string
          links_risked?: number
          links_won?: number
          locked_at?: string
          missed_legs?: number
          season_id?: string
          settled_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          void_legs?: number
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_chain_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_chain_legs: {
        Row: {
          actual_value: number | null
          created_at: string
          display_text: string
          entry_id: string
          id: string
          market_id: string
          market_type: string
          operator: string
          position: number
          settled_at: string | null
          status: string
          subject_label: string
          threshold: number
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          actual_value?: number | null
          created_at?: string
          display_text: string
          entry_id: string
          id?: string
          market_id: string
          market_type: string
          operator: string
          position: number
          settled_at?: string | null
          status?: string
          subject_label: string
          threshold: number
          void_reason?: string | null
        }
        Update: {
          actual_value?: number | null
          created_at?: string
          display_text?: string
          entry_id?: string
          id?: string
          market_id?: string
          market_type?: string
          operator?: string
          position?: number
          settled_at?: string | null
          status?: string
          subject_label?: string
          threshold?: number
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfl_chain_legs_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_legs_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_game_cards"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "nfl_chain_legs_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_markets"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_chain_markets: {
        Row: {
          actual_value: number | null
          availability_checked_at: string | null
          availability_evidence: Json | null
          availability_note: string | null
          availability_status: string
          club_id: string
          created_at: string
          created_by: string | null
          display_text: string
          external_id: string | null
          game_id: string
          id: string
          market_type: string
          operator: string
          result: boolean | null
          result_checked_at: string | null
          result_source: string | null
          season_id: string
          settled_at: string | null
          settled_by: string | null
          source_provider: string
          status: string
          subject_external_id: string | null
          subject_label: string
          subject_team_id: string | null
          threshold: number
          updated_at: string
          void_reason: string | null
          week_id: string
        }
        ComputedFields: never
        Insert: {
          actual_value?: number | null
          availability_checked_at?: string | null
          availability_evidence?: Json | null
          availability_note?: string | null
          availability_status?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          display_text: string
          external_id?: string | null
          game_id: string
          id?: string
          market_type: string
          operator?: string
          result?: boolean | null
          result_checked_at?: string | null
          result_source?: string | null
          season_id: string
          settled_at?: string | null
          settled_by?: string | null
          source_provider?: string
          status?: string
          subject_external_id?: string | null
          subject_label: string
          subject_team_id?: string | null
          threshold: number
          updated_at?: string
          void_reason?: string | null
          week_id: string
        }
        Update: {
          actual_value?: number | null
          availability_checked_at?: string | null
          availability_evidence?: Json | null
          availability_note?: string | null
          availability_status?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          display_text?: string
          external_id?: string | null
          game_id?: string
          id?: string
          market_type?: string
          operator?: string
          result?: boolean | null
          result_checked_at?: string | null
          result_source?: string | null
          season_id?: string
          settled_at?: string | null
          settled_by?: string | null
          source_provider?: string
          status?: string
          subject_external_id?: string | null
          subject_label?: string
          subject_team_id?: string | null
          threshold?: number
          updated_at?: string
          void_reason?: string | null
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_chain_markets_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_game_cards"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_subject_team_id_fkey"
            columns: ["subject_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_markets_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_chain_standings: {
        Row: {
          best_chain: number
          busted_cards: number
          club_id: string
          current_chain: number
          id: string
          last_settled_week: number | null
          longest_card: number
          pending_games: number
          perfect_games: number
          perfect_weeks: number
          rank: number | null
          season_id: string
          total_cards: number
          total_hit_legs: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_chain?: number
          busted_cards?: number
          club_id: string
          current_chain?: number
          id?: string
          last_settled_week?: number | null
          longest_card?: number
          pending_games?: number
          perfect_games?: number
          perfect_weeks?: number
          rank?: number | null
          season_id: string
          total_cards?: number
          total_hit_legs?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best_chain?: number
          busted_cards?: number
          club_id?: string
          current_chain?: number
          id?: string
          last_settled_week?: number | null
          longest_card?: number
          pending_games?: number
          perfect_games?: number
          perfect_weeks?: number
          rank?: number | null
          season_id?: string
          total_cards?: number
          total_hit_legs?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_chain_standings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_standings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_games: {
        Row: {
          away_score: number | null
          away_team_id: string
          chain_lock_at: string | null
          crazy_chain_availability_checked_at: string | null
          crazy_chain_lock_at: string | null
          created_at: string
          external_id: string | null
          external_provider: string | null
          home_score: number | null
          home_team_id: string
          id: string
          kickoff_at: string
          pickem_unlock_until: string | null
          season_id: string
          status: string
          updated_at: string
          week_id: string
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          away_score?: number | null
          away_team_id: string
          chain_lock_at?: string | null
          crazy_chain_availability_checked_at?: string | null
          crazy_chain_lock_at?: string | null
          created_at?: string
          external_id?: string | null
          external_provider?: string | null
          home_score?: number | null
          home_team_id: string
          id?: string
          kickoff_at: string
          pickem_unlock_until?: string | null
          season_id: string
          status?: string
          updated_at?: string
          week_id: string
          winner_team_id?: string | null
        }
        Update: {
          away_score?: number | null
          away_team_id?: string
          chain_lock_at?: string | null
          crazy_chain_availability_checked_at?: string | null
          crazy_chain_lock_at?: string | null
          created_at?: string
          external_id?: string | null
          external_provider?: string | null
          home_score?: number | null
          home_team_id?: string
          id?: string
          kickoff_at?: string
          pickem_unlock_until?: string | null
          season_id?: string
          status?: string
          updated_at?: string
          week_id?: string
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfl_games_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_picks: {
        Row: {
          club_id: string
          created_at: string
          game_id: string
          id: string
          is_correct: boolean | null
          picked_team_id: string
          points_awarded: number
          season_id: string
          updated_at: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          game_id: string
          id?: string
          is_correct?: boolean | null
          picked_team_id: string
          points_awarded?: number
          season_id: string
          updated_at?: string
          user_id: string
          week_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          game_id?: string
          id?: string
          is_correct?: boolean | null
          picked_team_id?: string
          points_awarded?: number
          season_id?: string
          updated_at?: string
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_picks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_picks_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_game_cards"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "nfl_picks_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_picks_picked_team_id_fkey"
            columns: ["picked_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_picks_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_picks_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_season_standings: {
        Row: {
          accuracy: number
          avg_weekly_rank: number | null
          club_id: string
          id: string
          rank: number | null
          season_id: string
          total_correct: number
          total_picked: number
          updated_at: string
          user_id: string
          weekly_wins: number
        }
        ComputedFields: never
        Insert: {
          accuracy?: number
          avg_weekly_rank?: number | null
          club_id?: string
          id?: string
          rank?: number | null
          season_id: string
          total_correct?: number
          total_picked?: number
          updated_at?: string
          user_id: string
          weekly_wins?: number
        }
        Update: {
          accuracy?: number
          avg_weekly_rank?: number | null
          club_id?: string
          id?: string
          rank?: number | null
          season_id?: string
          total_correct?: number
          total_picked?: number
          updated_at?: string
          user_id?: string
          weekly_wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "nfl_season_standings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_season_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_seasons: {
        Row: {
          created_at: string
          current_week: number
          ends_at: string
          hide_unresolved_future_weeks: boolean
          id: string
          name: string
          pick_lock_minutes: number
          require_finalized_schedule: boolean
          starts_at: string
          status: string
          updated_at: string
          visible_week_window: number | null
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_week?: number
          ends_at: string
          hide_unresolved_future_weeks?: boolean
          id?: string
          name: string
          pick_lock_minutes?: number
          require_finalized_schedule?: boolean
          starts_at: string
          status?: string
          updated_at?: string
          visible_week_window?: number | null
          year: number
        }
        Update: {
          created_at?: string
          current_week?: number
          ends_at?: string
          hide_unresolved_future_weeks?: boolean
          id?: string
          name?: string
          pick_lock_minutes?: number
          require_finalized_schedule?: boolean
          starts_at?: string
          status?: string
          updated_at?: string
          visible_week_window?: number | null
          year?: number
        }
        Relationships: []
      }
      nfl_teams: {
        Row: {
          abbr: string
          city: string
          conference: string
          created_at: string
          division: string
          external_id: string | null
          external_provider: string | null
          id: string
          logo_url: string | null
          name: string
          primary_color: string | null
        }
        ComputedFields: never
        Insert: {
          abbr: string
          city: string
          conference: string
          created_at?: string
          division: string
          external_id?: string | null
          external_provider?: string | null
          id?: string
          logo_url?: string | null
          name: string
          primary_color?: string | null
        }
        Update: {
          abbr?: string
          city?: string
          conference?: string
          created_at?: string
          division?: string
          external_id?: string | null
          external_provider?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          primary_color?: string | null
        }
        Relationships: []
      }
      nfl_tiebreakers: {
        Row: {
          actual_total: number | null
          club_id: string
          created_at: string
          delta: number | null
          id: string
          predicted_total: number
          season_id: string
          updated_at: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          actual_total?: number | null
          club_id?: string
          created_at?: string
          delta?: number | null
          id?: string
          predicted_total: number
          season_id: string
          updated_at?: string
          user_id: string
          week_id: string
        }
        Update: {
          actual_total?: number | null
          club_id?: string
          created_at?: string
          delta?: number | null
          id?: string
          predicted_total?: number
          season_id?: string
          updated_at?: string
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_tiebreakers_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_tiebreakers_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_tiebreakers_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_weekly_standings: {
        Row: {
          accuracy: number
          club_id: string
          correct_picks: number
          id: string
          rank: number | null
          season_id: string
          tiebreak_delta: number | null
          total_picks: number
          updated_at: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number
          club_id?: string
          correct_picks?: number
          id?: string
          rank?: number | null
          season_id: string
          tiebreak_delta?: number | null
          total_picks?: number
          updated_at?: string
          user_id: string
          week_id: string
        }
        Update: {
          accuracy?: number
          club_id?: string
          correct_picks?: number
          id?: string
          rank?: number | null
          season_id?: string
          tiebreak_delta?: number | null
          total_picks?: number
          updated_at?: string
          user_id?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfl_weekly_standings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_weekly_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_weekly_standings_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_weeks: {
        Row: {
          created_at: string
          ends_at: string
          featured_game_id: string | null
          id: string
          label: string
          season_id: string
          starts_at: string
          status: string
          updated_at: string
          week_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          featured_game_id?: string | null
          id?: string
          label: string
          season_id: string
          starts_at: string
          status?: string
          updated_at?: string
          week_number: number
        }
        Update: {
          created_at?: string
          ends_at?: string
          featured_game_id?: string | null
          id?: string
          label?: string
          season_id?: string
          starts_at?: string
          status?: string
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "nfl_weeks_featured_game_fk"
            columns: ["featured_game_id"]
            isOneToOne: false
            referencedRelation: "nfl_chain_game_cards"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "nfl_weeks_featured_game_fk"
            columns: ["featured_game_id"]
            isOneToOne: false
            referencedRelation: "nfl_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_weeks_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          brackets: boolean
          call_sheet: boolean
          celebrations: boolean
          chat_messages: boolean
          club_id: string
          created_at: string
          deep_claim: boolean
          drafts: boolean
          events: boolean
          id: string
          lockbox: boolean
          lore: boolean
          mentions: boolean
          narrative: boolean
          nexus: boolean
          pickem: boolean
          polls: boolean
          portfolio_wars: boolean
          posts: boolean
          rankings: boolean
          readshift: boolean
          runedelve: boolean
          system: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brackets?: boolean
          call_sheet?: boolean
          celebrations?: boolean
          chat_messages?: boolean
          club_id?: string
          created_at?: string
          deep_claim?: boolean
          drafts?: boolean
          events?: boolean
          id?: string
          lockbox?: boolean
          lore?: boolean
          mentions?: boolean
          narrative?: boolean
          nexus?: boolean
          pickem?: boolean
          polls?: boolean
          portfolio_wars?: boolean
          posts?: boolean
          rankings?: boolean
          readshift?: boolean
          runedelve?: boolean
          system?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          brackets?: boolean
          call_sheet?: boolean
          celebrations?: boolean
          chat_messages?: boolean
          club_id?: string
          created_at?: string
          deep_claim?: boolean
          drafts?: boolean
          events?: boolean
          id?: string
          lockbox?: boolean
          lore?: boolean
          mentions?: boolean
          narrative?: boolean
          nexus?: boolean
          pickem?: boolean
          polls?: boolean
          portfolio_wars?: boolean
          posts?: boolean
          rankings?: boolean
          readshift?: boolean
          runedelve?: boolean
          system?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_sent_log: {
        Row: {
          entity_id: string
          id: string
          sent_at: string
          type: string
          variant: string
        }
        ComputedFields: never
        Insert: {
          entity_id: string
          id?: string
          sent_at?: string
          type: string
          variant?: string
        }
        Update: {
          entity_id?: string
          id?: string
          sent_at?: string
          type?: string
          variant?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_user_id: string | null
          body: string | null
          club_id: string | null
          created_at: string
          id: string
          read_at: string | null
          title: string
          type: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          body?: string | null
          club_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title: string
          type: string
          url?: string | null
          user_id: string
        }
        Update: {
          actor_user_id?: string | null
          body?: string | null
          club_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title?: string
          type?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_assets: {
        Row: {
          category: string
          created_at: string
          default_configuration_json: NonNullable<Json>
          full_description: string
          icon_name: string
          id: string
          is_active: boolean
          is_premium: boolean
          name: string
          placement_area: string
          requires_configuration: boolean
          short_description: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          default_configuration_json?: NonNullable<Json>
          full_description?: string
          icon_name?: string
          id?: string
          is_active?: boolean
          is_premium?: boolean
          name: string
          placement_area?: string
          requires_configuration?: boolean
          short_description?: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          default_configuration_json?: NonNullable<Json>
          full_description?: string
          icon_name?: string
          id?: string
          is_active?: boolean
          is_premium?: boolean
          name?: string
          placement_area?: string
          requires_configuration?: boolean
          short_description?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      poll_options: {
        Row: {
          club_id: string
          id: string
          label: string
          option_date: string | null
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          id?: string
          label: string
          option_date?: string | null
          poll_id: string
          position?: number
        }
        Update: {
          club_id?: string
          id?: string
          label?: string
          option_date?: string | null
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          club_id: string
          created_at: string
          id: string
          option_id: string
          poll_id: string
          response: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          id?: string
          option_id: string
          poll_id: string
          response?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          option_id?: string
          poll_id?: string
          response?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      polls: {
        Row: {
          allow_maybe: boolean
          closes_at: string | null
          club_id: string
          competition_id: string
          created_at: string
          created_by: string
          id: string
          poll_type: string
          question: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_maybe?: boolean
          closes_at?: string | null
          club_id?: string
          competition_id: string
          created_at?: string
          created_by: string
          id?: string
          poll_type?: string
          question: string
          status?: string
          updated_at?: string
        }
        Update: {
          allow_maybe?: boolean
          closes_at?: string | null
          club_id?: string
          competition_id?: string
          created_at?: string
          created_by?: string
          id?: string
          poll_type?: string
          question?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "polls_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "polls_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "polls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pool_members: {
        Row: {
          club_id: string
          id: string
          joined_at: string
          pool_id: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          id?: string
          joined_at?: string
          pool_id: string
          role?: string | null
          user_id: string
        }
        Update: {
          club_id?: string
          id?: string
          joined_at?: string
          pool_id?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pool_members_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pool_members_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pool_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pools: {
        Row: {
          allow_late_entries: boolean
          club_id: string
          created_at: string
          description: string | null
          id: string
          invite_code: string
          lock_time: string
          name: string
          owner_user_id: string
          tournament_id: string
          visibility: string | null
        }
        ComputedFields: never
        Insert: {
          allow_late_entries?: boolean
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          invite_code: string
          lock_time: string
          name: string
          owner_user_id: string
          tournament_id: string
          visibility?: string | null
        }
        Update: {
          allow_late_entries?: boolean
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          invite_code?: string
          lock_time?: string
          name?: string
          owner_user_id?: string
          tournament_id?: string
          visibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pools_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          club_id: string
          content: string
          created_at: string
          id: string
          parent_comment_id: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          content: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          club_id?: string
          content?: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          channel_id: string | null
          club_id: string
          comments_count: number
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          reactions_count: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id?: string | null
          club_id?: string
          comments_count?: number
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          reactions_count?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel_id?: string | null
          club_id?: string
          comments_count?: number
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          reactions_count?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      provider_configs: {
        Row: {
          base_url: string | null
          created_at: string
          enabled: boolean
          id: string
          provider_name: string
          sport: string
          tournament_scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          provider_name: string
          sport?: string
          tournament_scope?: string
          updated_at?: string
        }
        Update: {
          base_url?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          provider_name?: string
          sport?: string
          tournament_scope?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          club_id: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          club_id?: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          club_id?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      push_throttle: {
        Row: {
          channel_id: string
          last_sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          last_sent_at?: string
          user_id: string
        }
        Update: {
          channel_id?: string
          last_sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pw_accolades: {
        Row: {
          challenge_id: string
          club_id: string
          created_at: string
          id: string
          kind: string
          ticker: string | null
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          club_id: string
          created_at?: string
          id?: string
          kind: string
          ticker?: string | null
          user_id: string
          value?: number | null
        }
        Update: {
          challenge_id?: string
          club_id?: string
          created_at?: string
          id?: string
          kind?: string
          ticker?: string | null
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pw_accolades_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "pw_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_accolades_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_challenges: {
        Row: {
          club_id: string
          created_at: string
          end_at: string
          end_trading_date: string | null
          finalized_at: string | null
          id: string
          lock_at: string
          start_trading_date: string | null
          status: Database["public"]["Enums"]["pw_challenge_status"]
          updated_at: string
          week_end: string
          week_number: number
          week_start: string
          year: number
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          end_at: string
          end_trading_date?: string | null
          finalized_at?: string | null
          id?: string
          lock_at: string
          start_trading_date?: string | null
          status?: Database["public"]["Enums"]["pw_challenge_status"]
          updated_at?: string
          week_end: string
          week_number: number
          week_start: string
          year: number
        }
        Update: {
          club_id?: string
          created_at?: string
          end_at?: string
          end_trading_date?: string | null
          finalized_at?: string | null
          id?: string
          lock_at?: string
          start_trading_date?: string | null
          status?: Database["public"]["Enums"]["pw_challenge_status"]
          updated_at?: string
          week_end?: string
          week_number?: number
          week_start?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "pw_challenges_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_daily_values: {
        Row: {
          club_id: string
          created_at: string
          id: string
          portfolio_id: string
          trading_date: string
          value: number
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          portfolio_id: string
          trading_date: string
          value: number
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          portfolio_id?: string
          trading_date?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "pw_daily_values_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_daily_values_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "pw_portfolios"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_entries: {
        Row: {
          avg_pct: number | null
          challenge_id: string
          club_id: string
          created_at: string
          final_rank: number | null
          id: string
          locked_at: string | null
          submitted_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_pct?: number | null
          challenge_id: string
          club_id: string
          created_at?: string
          final_rank?: number | null
          id?: string
          locked_at?: string | null
          submitted_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avg_pct?: number | null
          challenge_id?: string
          club_id?: string
          created_at?: string
          final_rank?: number | null
          id?: string
          locked_at?: string | null
          submitted_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_entries_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "pw_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_holdings: {
        Row: {
          avg_cost: number
          club_id: string
          created_at: string
          id: string
          portfolio_id: string
          shares: number
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_cost?: number
          club_id: string
          created_at?: string
          id?: string
          portfolio_id: string
          shares?: number
          symbol: string
          updated_at?: string
        }
        Update: {
          avg_cost?: number
          club_id?: string
          created_at?: string
          id?: string
          portfolio_id?: string
          shares?: number
          symbol?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_holdings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_holdings_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "pw_portfolios"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_league_settings: {
        Row: {
          club_id: string
          created_at: string
          max_position_pct: number
          max_trades_per_day: number
          starting_cash: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          max_position_pct?: number
          max_trades_per_day?: number
          starting_cash?: number
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          max_position_pct?: number
          max_trades_per_day?: number
          starting_cash?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_league_settings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_market_holidays: {
        Row: {
          early_close: boolean
          holiday_date: string
          label: string | null
        }
        ComputedFields: never
        Insert: {
          early_close?: boolean
          holiday_date: string
          label?: string | null
        }
        Update: {
          early_close?: boolean
          holiday_date?: string
          label?: string | null
        }
        Relationships: []
      }
      pw_orders: {
        Row: {
          amount: number | null
          club_id: string
          created_at: string
          filled_at: string | null
          filled_price: number | null
          filled_shares: number | null
          id: string
          limit_price: number | null
          order_type: string
          placed_on: string
          portfolio_id: string
          reject_reason: string | null
          season_id: string
          shares: number | null
          side: string
          status: string
          symbol: string
          time_in_force: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          club_id: string
          created_at?: string
          filled_at?: string | null
          filled_price?: number | null
          filled_shares?: number | null
          id?: string
          limit_price?: number | null
          order_type: string
          placed_on?: string
          portfolio_id: string
          reject_reason?: string | null
          season_id: string
          shares?: number | null
          side: string
          status?: string
          symbol: string
          time_in_force?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number | null
          club_id?: string
          created_at?: string
          filled_at?: string | null
          filled_price?: number | null
          filled_shares?: number | null
          id?: string
          limit_price?: number | null
          order_type?: string
          placed_on?: string
          portfolio_id?: string
          reject_reason?: string | null
          season_id?: string
          shares?: number | null
          side?: string
          status?: string
          symbol?: string
          time_in_force?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_orders_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_orders_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "pw_portfolios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_orders_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "pw_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_picks: {
        Row: {
          club_id: string
          created_at: string
          end_price: number | null
          entry_id: string
          id: string
          latest_price: number | null
          pct_change: number | null
          position: number
          start_price: number | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          end_price?: number | null
          entry_id: string
          id?: string
          latest_price?: number | null
          pct_change?: number | null
          position: number
          start_price?: number | null
          ticker: string
        }
        Update: {
          club_id?: string
          created_at?: string
          end_price?: number | null
          entry_id?: string
          id?: string
          latest_price?: number | null
          pct_change?: number | null
          position?: number
          start_price?: number | null
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_picks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_picks_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "pw_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_portfolios: {
        Row: {
          cash: number
          club_id: string
          created_at: string
          final_rank: number | null
          holdings_value: number
          id: string
          season_id: string
          total_value: number
          updated_at: string
          user_id: string
          valued_at: string | null
        }
        ComputedFields: never
        Insert: {
          cash?: number
          club_id: string
          created_at?: string
          final_rank?: number | null
          holdings_value?: number
          id?: string
          season_id: string
          total_value?: number
          updated_at?: string
          user_id: string
          valued_at?: string | null
        }
        Update: {
          cash?: number
          club_id?: string
          created_at?: string
          final_rank?: number | null
          holdings_value?: number
          id?: string
          season_id?: string
          total_value?: number
          updated_at?: string
          user_id?: string
          valued_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pw_portfolios_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_portfolios_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "pw_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_price_alerts: {
        Row: {
          club_id: string
          created_at: string
          direction: string
          id: string
          status: string
          symbol: string
          target_price: number
          triggered_at: string | null
          triggered_price: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          direction: string
          id?: string
          status?: string
          symbol: string
          target_price: number
          triggered_at?: string | null
          triggered_price?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          direction?: string
          id?: string
          status?: string
          symbol?: string
          target_price?: number
          triggered_at?: string | null
          triggered_price?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_price_alerts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_price_snapshots: {
        Row: {
          captured_at: string
          challenge_id: string
          club_id: string
          id: string
          kind: string
          price: number
          ticker: string
          trading_date: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          challenge_id: string
          club_id: string
          id?: string
          kind: string
          price: number
          ticker: string
          trading_date?: string | null
        }
        Update: {
          captured_at?: string
          challenge_id?: string
          club_id?: string
          id?: string
          kind?: string
          price?: number
          ticker?: string
          trading_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pw_price_snapshots_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "pw_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_price_snapshots_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_quotes: {
        Row: {
          fetched_at: string
          high: number | null
          low: number | null
          open: number | null
          prev_close: number | null
          price: number | null
          symbol: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          high?: number | null
          low?: number | null
          open?: number | null
          prev_close?: number | null
          price?: number | null
          symbol: string
        }
        Update: {
          fetched_at?: string
          high?: number | null
          low?: number | null
          open?: number | null
          prev_close?: number | null
          price?: number | null
          symbol?: string
        }
        Relationships: []
      }
      pw_seasons: {
        Row: {
          club_id: string
          created_at: string
          ends_on: string
          finalized_at: string | null
          id: string
          quarter: number
          starting_cash: number
          starts_on: string
          status: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          ends_on: string
          finalized_at?: string | null
          id?: string
          quarter: number
          starting_cash?: number
          starts_on: string
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          club_id?: string
          created_at?: string
          ends_on?: string
          finalized_at?: string | null
          id?: string
          quarter?: number
          starting_cash?: number
          starts_on?: string
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "pw_seasons_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_symbols: {
        Row: {
          active: boolean
          exchange: string | null
          name: string
          symbol: string
          type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          exchange?: string | null
          name?: string
          symbol: string
          type?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          exchange?: string | null
          name?: string
          symbol?: string
          type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pw_trades: {
        Row: {
          amount: number
          club_id: string
          created_at: string
          id: string
          portfolio_id: string
          price: number
          realized_pl: number | null
          season_id: string
          shares: number
          side: string
          symbol: string
          trading_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          club_id: string
          created_at?: string
          id?: string
          portfolio_id: string
          price: number
          realized_pl?: number | null
          season_id: string
          shares: number
          side: string
          symbol: string
          trading_date?: string
          user_id: string
        }
        Update: {
          amount?: number
          club_id?: string
          created_at?: string
          id?: string
          portfolio_id?: string
          price?: number
          realized_pl?: number | null
          season_id?: string
          shares?: number
          side?: string
          symbol?: string
          trading_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_trades_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_trades_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "pw_portfolios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pw_trades_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "pw_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_watchlist_items: {
        Row: {
          created_at: string
          id: string
          note: string | null
          sort_order: number
          symbol: string
          user_id: string
          watchlist_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          sort_order?: number
          symbol: string
          user_id: string
          watchlist_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          sort_order?: number
          symbol?: string
          user_id?: string
          watchlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_watchlist_items_watchlist_id_fkey"
            columns: ["watchlist_id"]
            isOneToOne: false
            referencedRelation: "pw_watchlists"
            referencedColumns: ["id"]
          },
        ]
      }
      pw_watchlists: {
        Row: {
          club_id: string
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pw_watchlists_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      ranking_items: {
        Row: {
          club_id: string
          id: string
          image_url: string | null
          label: string
          position: number
          ranking_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          id?: string
          image_url?: string | null
          label: string
          position?: number
          ranking_id: string
        }
        Update: {
          club_id?: string
          id?: string
          image_url?: string | null
          label?: string
          position?: number
          ranking_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ranking_items_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_items_ranking_id_fkey"
            columns: ["ranking_id"]
            isOneToOne: false
            referencedRelation: "rankings"
            referencedColumns: ["id"]
          },
        ]
      }
      ranking_submission_entries: {
        Row: {
          club_id: string
          id: string
          item_id: string
          rank: number
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          id?: string
          item_id: string
          rank: number
          submission_id: string
        }
        Update: {
          club_id?: string
          id?: string
          item_id?: string
          rank?: number
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ranking_submission_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_submission_entries_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ranking_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_submission_entries_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "ranking_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      ranking_submissions: {
        Row: {
          club_id: string
          id: string
          ranking_id: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          id?: string
          ranking_id: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          id?: string
          ranking_id?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ranking_submissions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_submissions_ranking_id_fkey"
            columns: ["ranking_id"]
            isOneToOne: false
            referencedRelation: "rankings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rankings: {
        Row: {
          category: string | null
          club_id: string
          competition_id: string
          created_at: string
          created_by: string
          id: string
          item_count: number
          status: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          club_id?: string
          competition_id: string
          created_at?: string
          created_by: string
          id?: string
          item_count?: number
          status?: string
          topic: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          club_id?: string
          competition_id?: string
          created_at?: string
          created_by?: string
          id?: string
          item_count?: number
          status?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rankings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rankings_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rankings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reactions: {
        Row: {
          club_id: string
          created_at: string
          id: string
          reaction_type: string
          target_id: string
          target_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          id?: string
          reaction_type: string
          target_id: string
          target_type: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          reaction_type?: string
          target_id?: string
          target_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_answers: {
        Row: {
          body: string
          club_id: string
          created_at: string
          id: string
          locked: boolean
          round_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          club_id: string
          created_at?: string
          id?: string
          locked?: boolean
          round_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          club_id?: string
          created_at?: string
          id?: string
          locked?: boolean
          round_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_answers_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_answers_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_comments: {
        Row: {
          answer_id: string | null
          club_id: string
          content: string
          created_at: string
          id: string
          round_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_id?: string | null
          club_id: string
          content: string
          created_at?: string
          id?: string
          round_id: string
          user_id: string
        }
        Update: {
          answer_id?: string | null
          club_id?: string
          content?: string
          created_at?: string
          id?: string
          round_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_comments_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "readshift_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_comments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_comments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_games: {
        Row: {
          allow_custom_prompts: boolean
          allow_reveal_explanations: boolean
          club_id: string
          completed_at: string | null
          created_at: string
          created_by: string
          current_round: number
          early_advance: boolean
          id: string
          name: string
          paused_from_phase: string | null
          phase: string
          phase_deadline: string | null
          prompt_categories: string[]
          prompt_mode: string
          read_hours: number
          reminders_enabled: boolean
          reveal_hours: number
          seed: number
          shift_hours: number
          strong_read_explanations: boolean
          total_rounds: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          allow_custom_prompts?: boolean
          allow_reveal_explanations?: boolean
          club_id: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          current_round?: number
          early_advance?: boolean
          id?: string
          name: string
          paused_from_phase?: string | null
          phase?: string
          phase_deadline?: string | null
          prompt_categories?: string[]
          prompt_mode?: string
          read_hours?: number
          reminders_enabled?: boolean
          reveal_hours?: number
          seed?: number
          shift_hours?: number
          strong_read_explanations?: boolean
          total_rounds?: number
          updated_at?: string
          version?: number
        }
        Update: {
          allow_custom_prompts?: boolean
          allow_reveal_explanations?: boolean
          club_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          current_round?: number
          early_advance?: boolean
          id?: string
          name?: string
          paused_from_phase?: string | null
          phase?: string
          phase_deadline?: string | null
          prompt_categories?: string[]
          prompt_mode?: string
          read_hours?: number
          reminders_enabled?: boolean
          reveal_hours?: number
          seed?: number
          shift_hours?: number
          strong_read_explanations?: boolean
          total_rounds?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "readshift_games_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_guesses: {
        Row: {
          answer_id: string
          club_id: string
          created_at: string
          explanation: string | null
          guessed_user_id: string | null
          id: string
          is_strong_read: boolean
          reader_user_id: string
          round_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_id: string
          club_id: string
          created_at?: string
          explanation?: string | null
          guessed_user_id?: string | null
          id?: string
          is_strong_read?: boolean
          reader_user_id: string
          round_id: string
          updated_at?: string
        }
        Update: {
          answer_id?: string
          club_id?: string
          created_at?: string
          explanation?: string | null
          guessed_user_id?: string | null
          id?: string
          is_strong_read?: boolean
          reader_user_id?: string
          round_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_guesses_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "readshift_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_guesses_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_guesses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_participants: {
        Row: {
          active: boolean
          club_id: string
          game_id: string
          id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          club_id: string
          game_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          club_id?: string
          game_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_participants_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_participants_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "readshift_games"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_prompts: {
        Row: {
          body: string
          category: string
          club_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_group: boolean
          mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          category: string
          club_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_group?: boolean
          mode?: string
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          club_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_group?: boolean
          mode?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_prompts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_round_awards: {
        Row: {
          award_key: string
          club_id: string
          created_at: string
          game_id: string
          id: string
          label: string
          round_id: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          award_key: string
          club_id: string
          created_at?: string
          game_id: string
          id?: string
          label: string
          round_id: string
          user_id: string
          value?: number
        }
        Update: {
          award_key?: string
          club_id?: string
          created_at?: string
          game_id?: string
          id?: string
          label?: string
          round_id?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "readshift_round_awards_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_round_awards_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "readshift_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_round_awards_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_round_results: {
        Row: {
          club_id: string
          created_at: string
          detail: NonNullable<Json>
          game_id: string
          id: string
          reading_points: NonNullable<Json>
          round_id: string
          signal_points: NonNullable<Json>
          total_points: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          detail?: NonNullable<Json>
          game_id: string
          id?: string
          reading_points?: NonNullable<Json>
          round_id: string
          signal_points?: NonNullable<Json>
          total_points?: NonNullable<Json>
        }
        Update: {
          club_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          game_id?: string
          id?: string
          reading_points?: NonNullable<Json>
          round_id?: string
          signal_points?: NonNullable<Json>
          total_points?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "readshift_round_results_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_round_results_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "readshift_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_round_results_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: true
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_rounds: {
        Row: {
          club_id: string
          created_at: string
          game_id: string
          id: string
          phase: string
          prompt_id: string | null
          prompt_snapshot: string | null
          read_deadline: string | null
          reveal_deadline: string | null
          round_number: number
          scored_at: string | null
          shift_deadline: string | null
          updated_at: string
          voided: boolean
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          game_id: string
          id?: string
          phase?: string
          prompt_id?: string | null
          prompt_snapshot?: string | null
          read_deadline?: string | null
          reveal_deadline?: string | null
          round_number: number
          scored_at?: string | null
          shift_deadline?: string | null
          updated_at?: string
          voided?: boolean
        }
        Update: {
          club_id?: string
          created_at?: string
          game_id?: string
          id?: string
          phase?: string
          prompt_id?: string | null
          prompt_snapshot?: string | null
          read_deadline?: string | null
          reveal_deadline?: string | null
          round_number?: number
          scored_at?: string | null
          shift_deadline?: string | null
          updated_at?: string
          voided?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "readshift_rounds_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_rounds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "readshift_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_rounds_prompt_id_fkey"
            columns: ["prompt_id"]
            isOneToOne: false
            referencedRelation: "readshift_prompts"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_signal_assignments: {
        Row: {
          club_id: string
          created_at: string
          frame_target_user_id: string | null
          id: string
          round_id: string
          signal: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          frame_target_user_id?: string | null
          id?: string
          round_id: string
          signal: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          frame_target_user_id?: string | null
          id?: string
          round_id?: string
          signal?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_signal_assignments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "readshift_signal_assignments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "readshift_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      readshift_stats: {
        Row: {
          blur_rounds: number
          blur_success: number
          club_id: string
          correct_reads: number
          correct_strong_reads: number
          eligible_reads: number
          frame_rounds: number
          frame_success: number
          games_played: number
          games_won: number
          id: string
          pairings: NonNullable<Json>
          rounds_played: number
          strong_reads: number
          tell_rounds: number
          tell_success: number
          total_score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blur_rounds?: number
          blur_success?: number
          club_id: string
          correct_reads?: number
          correct_strong_reads?: number
          eligible_reads?: number
          frame_rounds?: number
          frame_success?: number
          games_played?: number
          games_won?: number
          id?: string
          pairings?: NonNullable<Json>
          rounds_played?: number
          strong_reads?: number
          tell_rounds?: number
          tell_success?: number
          total_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          blur_rounds?: number
          blur_success?: number
          club_id?: string
          correct_reads?: number
          correct_strong_reads?: number
          eligible_reads?: number
          frame_rounds?: number
          frame_success?: number
          games_played?: number
          games_won?: number
          id?: string
          pairings?: NonNullable<Json>
          rounds_played?: number
          strong_reads?: number
          tell_rounds?: number
          tell_success?: number
          total_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "readshift_stats_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_action_receipts: {
        Row: {
          action_key: NonNullable<Json>
          action_kind: string
          created_at: string
          request_id: string
          result: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_key: NonNullable<Json>
          action_kind: string
          created_at?: string
          request_id: string
          result: NonNullable<Json>
          user_id: string
        }
        Update: {
          action_key?: NonNullable<Json>
          action_kind?: string
          created_at?: string
          request_id?: string
          result?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      rune_delve_active_quests: {
        Row: {
          claimed_at: string | null
          club_id: string
          created_at: string
          id: string
          period_key: string
          progress: number
          quest_id: string
          scope: Database["public"]["Enums"]["rd_quest_scope"]
          status: Database["public"]["Enums"]["rd_quest_status"]
          target_value: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          club_id?: string
          created_at?: string
          id?: string
          period_key: string
          progress?: number
          quest_id: string
          scope: Database["public"]["Enums"]["rd_quest_scope"]
          status?: Database["public"]["Enums"]["rd_quest_status"]
          target_value: number
          updated_at?: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          club_id?: string
          created_at?: string
          id?: string
          period_key?: string
          progress?: number
          quest_id?: string
          scope?: Database["public"]["Enums"]["rd_quest_scope"]
          status?: Database["public"]["Enums"]["rd_quest_status"]
          target_value?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_active_quests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rune_delve_active_quests_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: false
            referencedRelation: "rune_delve_quest_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_bestiary: {
        Row: {
          archetype_id: string
          club_id: string
          created_at: string
          defeat_count: number
          first_defeated_at: string
          highest_level_defeated: number
          id: string
          last_defeated_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archetype_id: string
          club_id?: string
          created_at?: string
          defeat_count?: number
          first_defeated_at?: string
          highest_level_defeated?: number
          id?: string
          last_defeated_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archetype_id?: string
          club_id?: string
          created_at?: string
          defeat_count?: number
          first_defeated_at?: string
          highest_level_defeated?: number
          id?: string
          last_defeated_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_bestiary_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_class_progress: {
        Row: {
          class: string
          club_id: string
          cosmetic_title: string | null
          created_at: string
          current_chapter: number
          highest_completed_level: number
          highest_unlocked_level: number
          id: string
          level: number
          lifetime_runs: number
          lifetime_score: number
          total_levels_cleared: number
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          class: string
          club_id?: string
          cosmetic_title?: string | null
          created_at?: string
          current_chapter?: number
          highest_completed_level?: number
          highest_unlocked_level?: number
          id?: string
          level?: number
          lifetime_runs?: number
          lifetime_score?: number
          total_levels_cleared?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          class?: string
          club_id?: string
          cosmetic_title?: string | null
          created_at?: string
          current_chapter?: number
          highest_completed_level?: number
          highest_unlocked_level?: number
          id?: string
          level?: number
          lifetime_runs?: number
          lifetime_score?: number
          total_levels_cleared?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_class_progress_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_daily_runs: {
        Row: {
          club_id: string
          completed_at: string
          completion_reported: boolean | null
          created_at: string
          daily_date: string
          dungeon_cleared: boolean
          hero_class: string
          id: string
          kills_count: number
          modifiers: NonNullable<Json>
          reward_shards_awarded: number | null
          reward_xp_awarded: number | null
          score: number
          stars: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          completed_at?: string
          completion_reported?: boolean | null
          created_at?: string
          daily_date: string
          dungeon_cleared?: boolean
          hero_class: string
          id?: string
          kills_count?: number
          modifiers?: NonNullable<Json>
          reward_shards_awarded?: number | null
          reward_xp_awarded?: number | null
          score?: number
          stars?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          completed_at?: string
          completion_reported?: boolean | null
          created_at?: string
          daily_date?: string
          dungeon_cleared?: boolean
          hero_class?: string
          id?: string
          kills_count?: number
          modifiers?: NonNullable<Json>
          reward_shards_awarded?: number | null
          reward_xp_awarded?: number | null
          score?: number
          stars?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_daily_runs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_daily_streaks: {
        Row: {
          best_streak: number
          club_id: string
          created_at: string
          current_streak: number
          last_completed_date: string | null
          lifetime_clears: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_streak?: number
          club_id?: string
          created_at?: string
          current_streak?: number
          last_completed_date?: string | null
          lifetime_clears?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best_streak?: number
          club_id?: string
          created_at?: string
          current_streak?: number
          last_completed_date?: string | null
          lifetime_clears?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_daily_streaks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_dungeons: {
        Row: {
          created_at: string
          enemy_config: NonNullable<Json>
          id: string
          max_turns: number
          run_date: string
          seed: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enemy_config?: NonNullable<Json>
          id?: string
          max_turns?: number
          run_date: string
          seed: number
        }
        Update: {
          created_at?: string
          enemy_config?: NonNullable<Json>
          id?: string
          max_turns?: number
          run_date?: string
          seed?: number
        }
        Relationships: []
      }
      rune_delve_expedition_progress: {
        Row: {
          best_score: number
          club_id: string
          highest_ascension: number
          total_clears: number
          total_runs: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_score?: number
          club_id: string
          highest_ascension?: number
          total_clears?: number
          total_runs?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best_score?: number
          club_id?: string
          highest_ascension?: number
          total_clears?: number
          total_runs?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_expedition_progress_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_expedition_runs: {
        Row: {
          ascension: number
          cleared: boolean
          club_id: string
          finished_at: string | null
          hero_class: string
          id: string
          reward: number
          rooms: number
          score: number
          seed: number
          settlement: Json | null
          started_at: string
          status: string
          turns: number
          user_id: string
          xp_awarded: number
        }
        ComputedFields: never
        Insert: {
          ascension: number
          cleared?: boolean
          club_id: string
          finished_at?: string | null
          hero_class: string
          id: string
          reward?: number
          rooms?: number
          score?: number
          seed: number
          settlement?: Json | null
          started_at?: string
          status?: string
          turns?: number
          user_id: string
          xp_awarded?: number
        }
        Update: {
          ascension?: number
          cleared?: boolean
          club_id?: string
          finished_at?: string | null
          hero_class?: string
          id?: string
          reward?: number
          rooms?: number
          score?: number
          seed?: number
          settlement?: Json | null
          started_at?: string
          status?: string
          turns?: number
          user_id?: string
          xp_awarded?: number
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_expedition_runs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_failure_rewards: {
        Row: {
          club_id: string
          failure_count: number
          hero_class: string
          id: string
          last_awarded_at: string
          level_number: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          failure_count?: number
          hero_class: string
          id?: string
          last_awarded_at?: string
          level_number: number
          user_id: string
        }
        Update: {
          club_id?: string
          failure_count?: number
          hero_class?: string
          id?: string
          last_awarded_at?: string
          level_number?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_failure_rewards_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_heroes: {
        Row: {
          best_streak: number
          class: string
          club_id: string
          cosmetic_title: string | null
          created_at: string
          current_streak: number
          hero_name: string
          id: string
          last_run_date: string | null
          level: number
          lifetime_runs: number
          lifetime_score: number
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          best_streak?: number
          class?: string
          club_id?: string
          cosmetic_title?: string | null
          created_at?: string
          current_streak?: number
          hero_name?: string
          id?: string
          last_run_date?: string | null
          level?: number
          lifetime_runs?: number
          lifetime_score?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          best_streak?: number
          class?: string
          club_id?: string
          cosmetic_title?: string | null
          created_at?: string
          current_streak?: number
          hero_name?: string
          id?: string
          last_run_date?: string | null
          level?: number
          lifetime_runs?: number
          lifetime_score?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_heroes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_levels: {
        Row: {
          board_size: number
          chapter: number
          created_at: string
          difficulty_tier: number
          enemy_config: NonNullable<Json>
          generation_seed: number
          id: string
          level_number: number
          metadata: NonNullable<Json>
          modifiers: NonNullable<Json>
          objective_target: number
          objective_type: string
          starting_board_layout: Json | null
          status: string
          turn_limit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board_size?: number
          chapter?: number
          created_at?: string
          difficulty_tier?: number
          enemy_config?: NonNullable<Json>
          generation_seed: number
          id?: string
          level_number: number
          metadata?: NonNullable<Json>
          modifiers?: NonNullable<Json>
          objective_target?: number
          objective_type?: string
          starting_board_layout?: Json | null
          status?: string
          turn_limit?: number
          updated_at?: string
        }
        Update: {
          board_size?: number
          chapter?: number
          created_at?: string
          difficulty_tier?: number
          enemy_config?: NonNullable<Json>
          generation_seed?: number
          id?: string
          level_number?: number
          metadata?: NonNullable<Json>
          modifiers?: NonNullable<Json>
          objective_target?: number
          objective_type?: string
          starting_board_layout?: Json | null
          status?: string
          turn_limit?: number
          updated_at?: string
        }
        Relationships: []
      }
      rune_delve_loadouts: {
        Row: {
          class: string
          club_id: string
          id: string
          slot_1: string | null
          slot_2: string | null
          slot_3: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class: string
          club_id?: string
          id?: string
          slot_1?: string | null
          slot_2?: string | null
          slot_3?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          class?: string
          club_id?: string
          id?: string
          slot_1?: string | null
          slot_2?: string | null
          slot_3?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_loadouts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_progress: {
        Row: {
          club_id: string
          created_at: string
          current_chapter: number
          highest_completed_level: number
          highest_unlocked_level: number
          id: string
          total_levels_cleared: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          current_chapter?: number
          highest_completed_level?: number
          highest_unlocked_level?: number
          id?: string
          total_levels_cleared?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          current_chapter?: number
          highest_completed_level?: number
          highest_unlocked_level?: number
          id?: string
          total_levels_cleared?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_progress_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_quest_definitions: {
        Row: {
          created_at: string
          description: string
          hero_class: string | null
          id: string
          is_personal: boolean
          objective_type: string
          scope: Database["public"]["Enums"]["rd_quest_scope"]
          shard_reward: number
          target_value: number
          title: string
          weight: number
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          hero_class?: string | null
          id: string
          is_personal?: boolean
          objective_type: string
          scope: Database["public"]["Enums"]["rd_quest_scope"]
          shard_reward?: number
          target_value?: number
          title: string
          weight?: number
          xp_reward?: number
        }
        Update: {
          created_at?: string
          description?: string
          hero_class?: string | null
          id?: string
          is_personal?: boolean
          objective_type?: string
          scope?: Database["public"]["Enums"]["rd_quest_scope"]
          shard_reward?: number
          target_value?: number
          title?: string
          weight?: number
          xp_reward?: number
        }
        Relationships: []
      }
      rune_delve_relic_unlocks: {
        Row: {
          acquired_at: string
          acquired_at_level: number
          club_id: string
          id: string
          rank: number
          relic_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          acquired_at_level?: number
          club_id?: string
          id?: string
          rank?: number
          relic_id: string
          user_id: string
        }
        Update: {
          acquired_at?: string
          acquired_at_level?: number
          club_id?: string
          id?: string
          rank?: number
          relic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_relic_unlocks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_runs: {
        Row: {
          ability_used: boolean
          attempts: number
          best_hp_remaining: number
          best_turns_used: number | null
          clears: number
          club_id: string
          completed_at: string
          created_at: string
          dungeon_cleared: boolean
          dungeon_id: string | null
          enemies_defeated: number
          hero_class: string
          hp_remaining: number
          id: string
          last_played_at: string
          level_id: string | null
          level_number: number | null
          longest_chain: number
          pick_log: NonNullable<Json>
          run_date: string | null
          score: number
          total_damage: number
          turns_used: number
          user_id: string
          xp_earned: number
        }
        ComputedFields: never
        Insert: {
          ability_used?: boolean
          attempts?: number
          best_hp_remaining?: number
          best_turns_used?: number | null
          clears?: number
          club_id?: string
          completed_at?: string
          created_at?: string
          dungeon_cleared?: boolean
          dungeon_id?: string | null
          enemies_defeated?: number
          hero_class: string
          hp_remaining?: number
          id?: string
          last_played_at?: string
          level_id?: string | null
          level_number?: number | null
          longest_chain?: number
          pick_log?: NonNullable<Json>
          run_date?: string | null
          score?: number
          total_damage?: number
          turns_used?: number
          user_id: string
          xp_earned?: number
        }
        Update: {
          ability_used?: boolean
          attempts?: number
          best_hp_remaining?: number
          best_turns_used?: number | null
          clears?: number
          club_id?: string
          completed_at?: string
          created_at?: string
          dungeon_cleared?: boolean
          dungeon_id?: string | null
          enemies_defeated?: number
          hero_class?: string
          hp_remaining?: number
          id?: string
          last_played_at?: string
          level_id?: string | null
          level_number?: number | null
          longest_chain?: number
          pick_log?: NonNullable<Json>
          run_date?: string | null
          score?: number
          total_damage?: number
          turns_used?: number
          user_id?: string
          xp_earned?: number
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_runs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rune_delve_runs_dungeon_id_fkey"
            columns: ["dungeon_id"]
            isOneToOne: false
            referencedRelation: "rune_delve_dungeons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rune_delve_runs_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "rune_delve_levels"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_delve_wallet: {
        Row: {
          club_id: string
          created_at: string
          lifetime_shards_earned: number
          shards: number
          slots_unlocked: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string
          created_at?: string
          lifetime_shards_earned?: number
          shards?: number
          slots_unlocked?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          lifetime_shards_earned?: number
          shards?: number
          slots_unlocked?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_delve_wallet_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rune_puzzle_definitions: {
        Row: {
          active: boolean
          created_at: string
          definition: NonNullable<Json>
          definition_version: number
          ordinal: number
          room_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          definition: NonNullable<Json>
          definition_version: number
          ordinal: number
          room_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          definition?: NonNullable<Json>
          definition_version?: number
          ordinal?: number
          room_id?: string
        }
        Relationships: []
      }
      rune_puzzle_profiles: {
        Row: {
          avatar: string
          created_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar?: string
          created_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar?: string
          created_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rune_puzzle_receipts: {
        Row: {
          actions: NonNullable<Json>
          created_at: string
          definition_version: number
          request_id: string
          result: NonNullable<Json>
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actions: NonNullable<Json>
          created_at?: string
          definition_version: number
          request_id: string
          result: NonNullable<Json>
          room_id: string
          user_id: string
        }
        Update: {
          actions?: NonNullable<Json>
          created_at?: string
          definition_version?: number
          request_id?: string
          result?: NonNullable<Json>
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_puzzle_receipts_room_id_definition_version_fkey"
            columns: ["room_id", "definition_version"]
            isOneToOne: false
            referencedRelation: "rune_puzzle_definitions"
            referencedColumns: ["room_id", "definition_version"]
          },
        ]
      }
      rune_puzzle_results: {
        Row: {
          best_moves: number
          best_pushes: number
          definition_version: number
          first_completed_at: string
          last_completed_at: string
          room_id: string
          stars: number
          treasure_collected: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_moves: number
          best_pushes: number
          definition_version: number
          first_completed_at?: string
          last_completed_at?: string
          room_id: string
          stars: number
          treasure_collected?: boolean
          user_id: string
        }
        Update: {
          best_moves?: number
          best_pushes?: number
          definition_version?: number
          first_completed_at?: string
          last_completed_at?: string
          room_id?: string
          stars?: number
          treasure_collected?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rune_puzzle_results_room_id_definition_version_fkey"
            columns: ["room_id", "definition_version"]
            isOneToOne: false
            referencedRelation: "rune_puzzle_definitions"
            referencedColumns: ["room_id", "definition_version"]
          },
        ]
      }
      scoring_rules: {
        Row: {
          id: string
          points_per_correct_pick: number
          pool_id: string
          round_number: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          points_per_correct_pick: number
          pool_id: string
          round_number: number
        }
        Update: {
          id?: string
          points_per_correct_pick?: number
          pool_id?: string
          round_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "scoring_rules_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_attempts: {
        Row: {
          challenge_id: string
          finished_at: string | null
          rotations: number
          solved_count: number
          started_at: string | null
          total_score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          finished_at?: string | null
          rotations?: number
          solved_count?: number
          started_at?: string | null
          total_score?: number
          user_id: string
        }
        Update: {
          challenge_id?: string
          finished_at?: string | null
          rotations?: number
          solved_count?: number
          started_at?: string | null
          total_score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_attempts_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "showdown_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_challenge_rounds: {
        Row: {
          challenge_id: string
          definition: NonNullable<Json>
          difficulty: string
          minimum_rotations: number | null
          puzzle_id: string
          puzzle_version: number
          round_number: number
          title: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          definition: NonNullable<Json>
          difficulty: string
          minimum_rotations?: number | null
          puzzle_id: string
          puzzle_version: number
          round_number: number
          title: string
        }
        Update: {
          challenge_id?: string
          definition?: NonNullable<Json>
          difficulty?: string
          minimum_rotations?: number | null
          puzzle_id?: string
          puzzle_version?: number
          round_number?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_challenge_rounds_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "showdown_challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_challenges: {
        Row: {
          challenger_id: string
          closed_reason: string | null
          club_id: string
          completed_at: string | null
          created_at: string
          expires_at: string
          game_key: string
          gameplay_expires_at: string | null
          gameplay_started_at: string | null
          id: string
          invitation_expires_at: string | null
          outcome: string | null
          recipient_id: string
          rematch_of: string | null
          rules_version: number
          status: string
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          challenger_id: string
          closed_reason?: string | null
          club_id: string
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          game_key: string
          gameplay_expires_at?: string | null
          gameplay_started_at?: string | null
          id?: string
          invitation_expires_at?: string | null
          outcome?: string | null
          recipient_id: string
          rematch_of?: string | null
          rules_version: number
          status?: string
          winner_id?: string | null
        }
        Update: {
          challenger_id?: string
          closed_reason?: string | null
          club_id?: string
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          game_key?: string
          gameplay_expires_at?: string | null
          gameplay_started_at?: string | null
          id?: string
          invitation_expires_at?: string | null
          outcome?: string | null
          recipient_id?: string
          rematch_of?: string | null
          rules_version?: number
          status?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "showdown_challenges_challenger_id_fkey"
            columns: ["challenger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_challenges_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_challenges_game_key_rules_version_fkey"
            columns: ["game_key", "rules_version"]
            isOneToOne: false
            referencedRelation: "showdown_rules"
            referencedColumns: ["game_key", "rules_version"]
          },
          {
            foreignKeyName: "showdown_challenges_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_challenges_rematch_of_fkey"
            columns: ["rematch_of"]
            isOneToOne: false
            referencedRelation: "showdown_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_challenges_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_cipher_codes: {
        Row: {
          challenge_id: string
          code: string[]
          locked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          code: string[]
          locked_at?: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          code?: string[]
          locked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_cipher_codes_challenge_id_user_id_fkey"
            columns: ["challenge_id", "user_id"]
            isOneToOne: true
            referencedRelation: "showdown_attempts"
            referencedColumns: ["challenge_id", "user_id"]
          },
        ]
      }
      showdown_cipher_guesses: {
        Row: {
          challenge_id: string
          color_only: number
          created_at: string
          exact: number
          guess: string[]
          guess_number: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          color_only: number
          created_at?: string
          exact: number
          guess: string[]
          guess_number: number
          user_id: string
        }
        Update: {
          challenge_id?: string
          color_only?: number
          created_at?: string
          exact?: number
          guess?: string[]
          guess_number?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_cipher_guesses_challenge_id_user_id_fkey"
            columns: ["challenge_id", "user_id"]
            isOneToOne: false
            referencedRelation: "showdown_cipher_states"
            referencedColumns: ["challenge_id", "user_id"]
          },
        ]
      }
      showdown_cipher_states: {
        Row: {
          challenge_id: string
          guess_count: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          guess_count?: number
          status?: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          guess_count?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_cipher_states_challenge_id_user_id_fkey"
            columns: ["challenge_id", "user_id"]
            isOneToOne: true
            referencedRelation: "showdown_attempts"
            referencedColumns: ["challenge_id", "user_id"]
          },
        ]
      }
      showdown_events: {
        Row: {
          challenge_id: string
          created_at: string
          event: string
          notification_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          event: string
          notification_id?: string | null
          user_id: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          event?: string
          notification_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_events_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "showdown_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_events_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_games: {
        Row: {
          current_rules_version: number
          description: string
          enabled: boolean
          game_key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          current_rules_version: number
          description: string
          enabled?: boolean
          game_key: string
          name: string
        }
        Update: {
          current_rules_version?: number
          description?: string
          enabled?: boolean
          game_key?: string
          name?: string
        }
        Relationships: []
      }
      showdown_puzzles: {
        Row: {
          created_at: string
          definition: NonNullable<Json>
          difficulty: string
          game_key: string
          minimum_rotations: number | null
          published: boolean
          puzzle_id: string
          puzzle_version: number
          rules_version: number
          sealed: boolean
          title: string
          validation: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition: NonNullable<Json>
          difficulty: string
          game_key: string
          minimum_rotations?: number | null
          published?: boolean
          puzzle_id: string
          puzzle_version: number
          rules_version: number
          sealed?: boolean
          title: string
          validation: NonNullable<Json>
        }
        Update: {
          created_at?: string
          definition?: NonNullable<Json>
          difficulty?: string
          game_key?: string
          minimum_rotations?: number | null
          published?: boolean
          puzzle_id?: string
          puzzle_version?: number
          rules_version?: number
          sealed?: boolean
          title?: string
          validation?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "showdown_puzzles_game_key_rules_version_fkey"
            columns: ["game_key", "rules_version"]
            isOneToOne: false
            referencedRelation: "showdown_rules"
            referencedColumns: ["game_key", "rules_version"]
          },
        ]
      }
      showdown_requests: {
        Row: {
          challenge_id: string
          club_id: string
          created_at: string
          operation: string
          payload: NonNullable<Json>
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          club_id: string
          created_at?: string
          operation: string
          payload: NonNullable<Json>
          request_id: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          club_id?: string
          created_at?: string
          operation?: string
          payload?: NonNullable<Json>
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_requests_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "showdown_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_requests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showdown_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      showdown_round_states: {
        Row: {
          actions: NonNullable<Json>
          challenge_id: string
          correct_count: number | null
          perfect: boolean | null
          placements: NonNullable<Json>
          revision: number
          rotations: number
          round_number: number
          score: number | null
          skipped: boolean
          solved: boolean
          study_expires_at: string | null
          study_started_at: string | null
          submitted: boolean
          submitted_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          challenge_id: string
          correct_count?: number | null
          perfect?: boolean | null
          placements?: NonNullable<Json>
          revision?: number
          rotations?: number
          round_number: number
          score?: number | null
          skipped?: boolean
          solved?: boolean
          study_expires_at?: string | null
          study_started_at?: string | null
          submitted?: boolean
          submitted_at?: string | null
          user_id: string
        }
        Update: {
          actions?: NonNullable<Json>
          challenge_id?: string
          correct_count?: number | null
          perfect?: boolean | null
          placements?: NonNullable<Json>
          revision?: number
          rotations?: number
          round_number?: number
          score?: number | null
          skipped?: boolean
          solved?: boolean
          study_expires_at?: string | null
          study_started_at?: string | null
          submitted?: boolean
          submitted_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_round_states_challenge_id_round_number_fkey"
            columns: ["challenge_id", "round_number"]
            isOneToOne: false
            referencedRelation: "showdown_challenge_rounds"
            referencedColumns: ["challenge_id", "round_number"]
          },
          {
            foreignKeyName: "showdown_round_states_challenge_id_user_id_fkey"
            columns: ["challenge_id", "user_id"]
            isOneToOne: false
            referencedRelation: "showdown_attempts"
            referencedColumns: ["challenge_id", "user_id"]
          },
        ]
      }
      showdown_rules: {
        Row: {
          game_key: string
          round_count: number
          rules_version: number
          scoring_key: string
        }
        ComputedFields: never
        Insert: {
          game_key: string
          round_count: number
          rules_version: number
          scoring_key: string
        }
        Update: {
          game_key?: string
          round_count?: number
          rules_version?: number
          scoring_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "showdown_rules_game_key_fkey"
            columns: ["game_key"]
            isOneToOne: false
            referencedRelation: "showdown_games"
            referencedColumns: ["game_key"]
          },
        ]
      }
      standings: {
        Row: {
          correct_picks: number | null
          id: string
          pool_id: string
          possible_points_remaining: number | null
          rank: number | null
          total_points: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct_picks?: number | null
          id?: string
          pool_id: string
          possible_points_remaining?: number | null
          rank?: number | null
          total_points?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          correct_picks?: number | null
          id?: string
          pool_id?: string
          possible_points_remaining?: number | null
          rank?: number | null
          total_points?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standings_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      standings_snapshots: {
        Row: {
          correct_picks: number
          id: string
          pool_id: string
          possible_points_remaining: number
          rank: number | null
          snapshot_at: string
          source: string
          total_points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct_picks?: number
          id?: string
          pool_id: string
          possible_points_remaining?: number
          rank?: number | null
          snapshot_at?: string
          source?: string
          total_points?: number
          user_id: string
        }
        Update: {
          correct_picks?: number
          id?: string
          pool_id?: string
          possible_points_remaining?: number
          rank?: number | null
          snapshot_at?: string
          source?: string
          total_points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standings_snapshots_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standings_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_events: {
        Row: {
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          event_type: string
          id: string
          status: string
          sync_run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          event_type: string
          id?: string
          status?: string
          sync_run_id: string
        }
        Update: {
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          event_type?: string
          id?: string
          status?: string
          sync_run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_events_sync_run_id_fkey"
            columns: ["sync_run_id"]
            isOneToOne: false
            referencedRelation: "sync_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_runs: {
        Row: {
          created_at: string
          error_message: string | null
          finished_at: string | null
          id: string
          initiated_by_user_id: string | null
          provider_name: string
          raw_summary: Json | null
          started_at: string
          status: string
          sync_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by_user_id?: string | null
          provider_name: string
          raw_summary?: Json | null
          started_at?: string
          status?: string
          sync_type?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by_user_id?: string | null
          provider_name?: string
          raw_summary?: Json | null
          started_at?: string
          status?: string
          sync_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_runs_initiated_by_user_id_fkey"
            columns: ["initiated_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          id: string
          play_in_group: number | null
          region: string
          school_name: string
          seed: number
          short_name: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          play_in_group?: number | null
          region: string
          school_name: string
          seed: number
          short_name: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          id?: string
          play_in_group?: number | null
          region?: string
          school_name?: string
          seed?: number
          short_name?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          external_season_id: string | null
          gender_division: string | null
          id: string
          last_synced_at: string | null
          lock_time: string
          name: string
          season_year: number
          sport: string | null
          status: string | null
          sync_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_season_id?: string | null
          gender_division?: string | null
          id?: string
          last_synced_at?: string | null
          lock_time: string
          name: string
          season_year: number
          sport?: string | null
          status?: string | null
          sync_status?: string | null
        }
        Update: {
          created_at?: string
          external_season_id?: string | null
          gender_division?: string | null
          id?: string
          last_synced_at?: string | null
          lock_time?: string
          name?: string
          season_year?: number
          sport?: string | null
          status?: string | null
          sync_status?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacancy_action_receipts: {
        Row: {
          accepted_at: string | null
          action: NonNullable<Json>
          club_id: string
          member_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          action: NonNullable<Json>
          club_id: string
          member_id: string
          request_id: string
        }
        Update: {
          accepted_at?: string | null
          action?: NonNullable<Json>
          club_id?: string
          member_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacancy_action_receipts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "vacancy_colonies"
            referencedColumns: ["club_id"]
          },
        ]
      }
      vacancy_colonies: {
        Row: {
          club_id: string
          revision: number
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          revision: number
          state: NonNullable<Json>
        }
        Update: {
          club_id?: string
          revision?: number
          state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "vacancy_colonies_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      vacancy_observations: {
        Row: {
          assistants: number | null
          base_cost: number | null
          club_id: string
          crew: number | null
          desk_minutes: number | null
          dispatch_id: string | null
          due: number | null
          event_no: number
          kind: string
          levels: number[] | null
          max_crew: number | null
          min_crew: number | null
          mission_id: string | null
          occurred_at: string
          outcome: string | null
          paid: number | null
          paired_after: number | null
          production: number | null
          recorded_at: string
          return_failed: boolean | null
          revision: number
          shortage: number | null
          spent: number | null
          supplies: number
          tier: number | null
        }
        ComputedFields: never
        Insert: {
          assistants?: number | null
          base_cost?: number | null
          club_id: string
          crew?: number | null
          desk_minutes?: number | null
          dispatch_id?: string | null
          due?: number | null
          event_no: number
          kind: string
          levels?: number[] | null
          max_crew?: number | null
          min_crew?: number | null
          mission_id?: string | null
          occurred_at: string
          outcome?: string | null
          paid?: number | null
          paired_after?: number | null
          production?: number | null
          recorded_at?: string
          return_failed?: boolean | null
          revision: number
          shortage?: number | null
          spent?: number | null
          supplies: number
          tier?: number | null
        }
        Update: {
          assistants?: number | null
          base_cost?: number | null
          club_id?: string
          crew?: number | null
          desk_minutes?: number | null
          dispatch_id?: string | null
          due?: number | null
          event_no?: number
          kind?: string
          levels?: number[] | null
          max_crew?: number | null
          min_crew?: number | null
          mission_id?: string | null
          occurred_at?: string
          outcome?: string | null
          paid?: number | null
          paired_after?: number | null
          production?: number | null
          recorded_at?: string
          return_failed?: boolean | null
          revision?: number
          shortage?: number | null
          spent?: number | null
          supplies?: number
          tier?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vacancy_observations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "vacancy_colonies"
            referencedColumns: ["club_id"]
          },
        ]
      }
      workout_achievement_unlocks: {
        Row: {
          achievement_key: string
          club_id: string
          id: string
          metadata: NonNullable<Json>
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_key: string
          club_id: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id: string
        }
        Update: {
          achievement_key?: string
          club_id?: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_achievement_unlocks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_activities: {
        Row: {
          activity_local_date: string
          club_id: string
          competition_points: number | null
          created_at: string
          ended_at: string | null
          exercise_id: string
          id: string
          logged_at: string
          measurement_type: string
          metadata: NonNullable<Json>
          raw_value: number
          source_activity_id: string | null
          source_type: string
          started_at: string | null
          status: string
          unit: string
          user_id: string
          week_id: string | null
          xp_awarded: number | null
        }
        ComputedFields: never
        Insert: {
          activity_local_date: string
          club_id: string
          competition_points?: number | null
          created_at?: string
          ended_at?: string | null
          exercise_id: string
          id?: string
          logged_at?: string
          measurement_type: string
          metadata?: NonNullable<Json>
          raw_value: number
          source_activity_id?: string | null
          source_type?: string
          started_at?: string | null
          status?: string
          unit: string
          user_id: string
          week_id?: string | null
          xp_awarded?: number | null
        }
        Update: {
          activity_local_date?: string
          club_id?: string
          competition_points?: number | null
          created_at?: string
          ended_at?: string | null
          exercise_id?: string
          id?: string
          logged_at?: string
          measurement_type?: string
          metadata?: NonNullable<Json>
          raw_value?: number
          source_activity_id?: string | null
          source_type?: string
          started_at?: string | null
          status?: string
          unit?: string
          user_id?: string
          week_id?: string | null
          xp_awarded?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_activities_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_activities_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_activities_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "workout_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          active: boolean
          category: string
          club_id: string
          created_at: string
          created_by: string | null
          default_weekly_goal: number | null
          icon_name: string | null
          id: string
          instructions: string | null
          logging_config: NonNullable<Json>
          measurement_type: string
          milestone_config: NonNullable<Json>
          name: string
          scoring_config: NonNullable<Json>
          short_description: string | null
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          club_id: string
          created_at?: string
          created_by?: string | null
          default_weekly_goal?: number | null
          icon_name?: string | null
          id?: string
          instructions?: string | null
          logging_config?: NonNullable<Json>
          measurement_type: string
          milestone_config?: NonNullable<Json>
          name: string
          scoring_config?: NonNullable<Json>
          short_description?: string | null
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          default_weekly_goal?: number | null
          icon_name?: string | null
          id?: string
          instructions?: string | null
          logging_config?: NonNullable<Json>
          measurement_type?: string
          milestone_config?: NonNullable<Json>
          name?: string
          scoring_config?: NonNullable<Json>
          short_description?: string | null
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_group_goals: {
        Row: {
          club_id: string
          created_at: string
          created_by: string | null
          exercise_id: string
          id: string
          target: number
          title: string
          updated_at: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by?: string | null
          exercise_id: string
          id?: string
          target: number
          title: string
          updated_at?: string
          week_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string | null
          exercise_id?: string
          id?: string
          target?: number
          title?: string
          updated_at?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_group_goals_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_group_goals_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_group_goals_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "workout_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_log_entries: {
        Row: {
          catalog_id: string | null
          category: string | null
          club_id: string
          created_at: string
          distance_mi: number | null
          exercise_name: string
          id: string
          log_kind: string
          points: number
          reps: number | null
          seconds: number | null
          session_id: string
          sets: NonNullable<Json>
          sort_order: number
          unit: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_id?: string | null
          category?: string | null
          club_id: string
          created_at?: string
          distance_mi?: number | null
          exercise_name: string
          id?: string
          log_kind: string
          points?: number
          reps?: number | null
          seconds?: number | null
          session_id: string
          sets?: NonNullable<Json>
          sort_order?: number
          unit?: string | null
          user_id: string
        }
        Update: {
          catalog_id?: string | null
          category?: string | null
          club_id?: string
          created_at?: string
          distance_mi?: number | null
          exercise_name?: string
          id?: string
          log_kind?: string
          points?: number
          reps?: number | null
          seconds?: number | null
          session_id?: string
          sets?: NonNullable<Json>
          sort_order?: number
          unit?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_log_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_log_entries_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_log_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_log_sessions: {
        Row: {
          activity_local_date: string
          club_id: string
          completed_at: string | null
          created_at: string
          id: string
          notes: string | null
          started_at: string
          status: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_local_date: string
          club_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          started_at?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_local_date?: string
          club_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          started_at?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_log_sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_week_exercises: {
        Row: {
          created_at: string
          exercise_id: string
          goal: number | null
          id: string
          scoring_config: NonNullable<Json>
          sort_order: number
          week_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          goal?: number | null
          id?: string
          scoring_config?: NonNullable<Json>
          sort_order?: number
          week_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          goal?: number | null
          id?: string
          scoring_config?: NonNullable<Json>
          sort_order?: number
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_week_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_week_exercises_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "workout_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_weeks: {
        Row: {
          club_id: string
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          scoring_config: NonNullable<Json>
          starts_at: string
          status: string
          theme: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          scoring_config?: NonNullable<Json>
          starts_at: string
          status?: string
          theme?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          scoring_config?: NonNullable<Json>
          starts_at?: string
          status?: string
          theme?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_weeks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      nfl_chain_game_cards: {
        Row: {
          away_team_id: string | null
          chain_lock_at: string | null
          club_id: string | null
          entry_id: string | null
          game_id: string | null
          game_status: string | null
          hits: number | null
          home_team_id: string | null
          kickoff_at: string | null
          links_risked: number | null
          misses: number | null
          pending: number | null
          season_id: string | null
          settled_at: string | null
          status: string | null
          user_id: string | null
          voids: number | null
          week_id: string | null
          week_number: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "nfl_chain_entries_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "nfl_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_chain_entries_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfl_games_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nfl_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_team_records: {
        Row: {
          games_played: number | null
          losses: number | null
          point_diff_avg: number | null
          recent_form: string | null
          season_id: string | null
          team_id: string | null
          ties: number | null
          wins: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _credit_salvage: {
        Args: {
          _amount: number
          _note: string
          _reason: Database["public"]["Enums"]["nexus_ledger_reason"]
          _ref: string
          _user_id: string
        }
        Returns: undefined
      }
      _ensure_salvage_wallet: { Args: { _user_id: string }; Returns: undefined }
      _grant_sigil: {
        Args: { _code: string; _ref: string; _user_id: string }
        Returns: boolean
      }
      admin_set_request_needs_info: {
        Args: { _admin_note: string; _request_id: string }
        Returns: {
          created_at: string
          id: string
          proposed_name: string
          reason: string | null
          requested_by: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_note: string | null
        }
        SetofOptions: {
          from: "*"
          to: "club_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      advance_narrative_clock: {
        Args: {
          _campaign_id: string
          _clock_id: string
          _delta: number
          _note?: string
        }
        Returns: {
          campaign_id: string
          clock_type: string
          created_at: string
          created_by: string | null
          current_value: number
          description: string | null
          history: NonNullable<Json>
          id: string
          max_value: number
          name: string
          related_faction_id: string | null
          related_location_id: string | null
          related_npc_id: string | null
          updated_at: string
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "narrative_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      afterimage_finish_attempt_v1: {
        Args: { p_id: string; p_user: string }
        Returns: undefined
      }
      afterimage_lock_challenge_v1: {
        Args: { p_id: string }
        Returns: {
          challenger_id: string
          closed_reason: string | null
          club_id: string
          completed_at: string | null
          created_at: string
          expires_at: string
          game_key: string
          gameplay_expires_at: string | null
          gameplay_started_at: string | null
          id: string
          invitation_expires_at: string | null
          outcome: string | null
          recipient_id: string
          rematch_of: string | null
          rules_version: number
          status: string
          winner_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "showdown_challenges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      afterimage_round_view_v1: {
        Args: { p_id: string; p_round: number; p_user: string }
        Returns: Json
      }
      afterimage_scene_view_v1: {
        Args: {
          p_completed: boolean
          p_definition: Json
          p_expires_at: string
          p_server_now: string
          p_started_at: string
          p_submitted: boolean
        }
        Returns: Json
      }
      afterimage_score_v1: {
        Args: { p_definition: Json; p_placements: Json }
        Returns: Json
      }
      afterimage_snapshot_v1: {
        Args: { p_id: string; p_server_now: string }
        Returns: Json
      }
      afterimage_trim_v1: { Args: { p_value: string }; Returns: string }
      afterimage_validate_placements_v1: {
        Args: { p_definition: Json; p_placements: Json }
        Returns: undefined
      }
      afterimage_validate_v1: {
        Args: { p_definition: Json }
        Returns: undefined
      }
      afterimage_write_reconstruction_v1: {
        Args: {
          p_challenge_id: string
          p_expected_revision: number
          p_finish: boolean
          p_placements: Json
          p_request_id: string
          p_round_number: number
        }
        Returns: Json
      }
      apply_draft_pick_regrade_atomic: {
        Args: {
          _dispute_id: string
          _new_explanation: string
          _new_score: number
          _pick_id: string
          _resolution_note: string
          _resolved_by: string
          _result_id: string
        }
        Returns: undefined
      }
      apply_mission_draft_live: {
        Args: { _also_update_active_op?: boolean; _draft_id: string }
        Returns: Json
      }
      apply_nfl_chain_availability: {
        Args: {
          _checked_at: string
          _checks: Json
          _event_id: string
          _game_id: string
          _kickoff_at: string
        }
        Returns: Json
      }
      apply_nfl_chain_game_results: {
        Args: { _checked_at: string; _game_id: string; _results: Json }
        Returns: Json
      }
      arcade_board_data: {
        Args: {
          p_club: string
          p_game: string
          p_period: string
          p_rules: string
          p_user: string
        }
        Returns: Json
      }
      arcade_chain_batch: {
        Args: {
          p_club_id: string
          p_offset: number
          p_ruleset_version: string
          p_run_id: string
          p_shots: Json
          p_state: Json
          p_tee_holes: Json
          p_user_id: string
        }
        Returns: Json
      }
      arcade_chain_collection: { Args: { p_club_id: string }; Returns: Json }
      arcade_claim_run: {
        Args: {
          p_club_id: string
          p_encoding_version: number
          p_game_key: string
          p_replay_hash: string
          p_ruleset_version: string
          p_run_id: string
          p_user_id: string
        }
        Returns: Json
      }
      arcade_daily_board: {
        Args: {
          p_challenge_id: string
          p_club_id: string
          p_game_key: string
          p_ruleset_version: string
        }
        Returns: Json
      }
      arcade_daily_board_data: {
        Args: { p_course: string; p_date: string; p_user: string }
        Returns: Json
      }
      arcade_daily_leader_shot: {
        Args: {
          p_challenge_id: string
          p_club_id: string
          p_game_key: string
          p_hole_index: number
          p_ruleset_version: string
        }
        Returns: Json
      }
      arcade_daily_ranks: {
        Args: { p_course: string }
        Returns: {
          aces: number
          achieved_at: string
          avatar_url: string
          baskets: number
          display_name: string
          pos: number
          run_id: string
          user_id: string
        }[]
      }
      arcade_envelope: {
        Args: {
          s: Omit<
            Database["public"]["Tables"]["arcade_run_sessions"]["Row"],
            Database["public"]["Tables"]["arcade_run_sessions"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      arcade_finish_run: {
        Args: {
          p_club_id: string
          p_rejection_code: string
          p_replay_hash: string
          p_run_id: string
          p_summary: Json
          p_user_id: string
        }
        Returns: Json
      }
      arcade_leaderboard: {
        Args: {
          p_club_id: string
          p_game_key: string
          p_period: string
          p_ruleset_version: string
        }
        Returns: Json
      }
      arcade_lock_access: {
        Args: {
          p_club: string
          p_game: string
          p_rules: string
          p_user: string
        }
        Returns: undefined
      }
      arcade_member_eligible: {
        Args: {
          p_club: string
          p_game: string
          p_rules: string
          p_user: string
        }
        Returns: boolean
      }
      arcade_period_envelope: {
        Args: {
          s: Omit<
            Database["public"]["Tables"]["arcade_run_sessions"]["Row"],
            Database["public"]["Tables"]["arcade_run_sessions"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      arcade_period_leaderboard: {
        Args: {
          p_club_id: string
          p_game_key: string
          p_period: string
          p_ruleset_version: string
        }
        Returns: Json
      }
      arcade_period_start: {
        Args: { p_at: string; p_period: string }
        Returns: string
      }
      arcade_row_visible: {
        Args: {
          p_club: string
          p_game: string
          p_member: string
          p_rules: string
        }
        Returns: boolean
      }
      arcade_run_status: { Args: { p_run_id: string }; Returns: Json }
      arcade_start_run: {
        Args: {
          p_client_build: string
          p_club_id: string
          p_game_key: string
          p_request_id: string
          p_ruleset_version: string
        }
        Returns: Json
      }
      award_endless_rewards: {
        Args: { _run_id: string; _wave_reached: number }
        Returns: Json
      }
      award_operation_rewards: {
        Args: { _operation_id: string }
        Returns: Json
      }
      begin_draft_grading: {
        Args: {
          _draft_id: string
          _lease_seconds?: number
          _request_id: string
        }
        Returns: boolean
      }
      bellwake_batch: {
        Args: {
          p_club: string
          p_digest: string
          p_run: string
          p_seq: number
          p_state: Json
          p_user: string
        }
        Returns: Json
      }
      bellwake_daily_board: { Args: { p_club_id: string }; Returns: Json }
      cancel_club_request: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      chat_authored_attachment_paths: {
        Args: { author: string; body: string }
        Returns: string[]
      }
      chat_reaction_target_visible: {
        Args: { p_club: string; p_message: string; p_open_only: boolean }
        Returns: boolean
      }
      cipher_attempt_view_v1: {
        Args: { p_id: string; p_user: string }
        Returns: Json
      }
      cipher_code_valid_v1: { Args: { p_code: string[] }; Returns: boolean }
      cipher_feat_metrics_v1: {
        Args: { p_club: string; p_user: string }
        Returns: Json
      }
      cipher_feedback_v1: {
        Args: { p_guess: string[]; p_secret: string[] }
        Returns: Json
      }
      cipher_finish_attempt_v1: {
        Args: { p_id: string; p_user: string }
        Returns: undefined
      }
      cipher_guesses_view_v1: {
        Args: { p_id: string; p_user: string }
        Returns: Json
      }
      cipher_lock_challenge_v1: {
        Args: { p_id: string }
        Returns: {
          challenger_id: string
          closed_reason: string | null
          club_id: string
          completed_at: string | null
          created_at: string
          expires_at: string
          game_key: string
          gameplay_expires_at: string | null
          gameplay_started_at: string | null
          id: string
          invitation_expires_at: string | null
          outcome: string | null
          recipient_id: string
          rematch_of: string | null
          rules_version: number
          status: string
          winner_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "showdown_challenges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cipher_snapshot_v1: {
        Args: { p_id: string; p_server_now: string }
        Returns: Json
      }
      cipher_statistics_v1: {
        Args: { p_club: string; p_opponent?: string; p_user: string }
        Returns: Json
      }
      cipher_validate_code_v1: {
        Args: { p_code: string[] }
        Returns: undefined
      }
      cipher_write_guess_v1: {
        Args: {
          p_challenge_id: string
          p_expected_guess_count: number
          p_guess: string[]
          p_request_id: string
          p_surrender: boolean
        }
        Returns: Json
      }
      consume_ai_quota: {
        Args: {
          _function_name: string
          _max_requests: number
          _window_minutes: number
        }
        Returns: Json
      }
      consume_boost: { Args: { _run_id: string }; Returns: Json }
      create_narrative_campaign: {
        Args: {
          _club_id: string
          _content_notes: string
          _description: string
          _opening_premise: string
          _pitch: string
          _play_mode: string
          _player_limit: number
          _proposed_gm_id: string
          _schedule_note: string
          _spectators_allowed: boolean
          _submit: boolean
          _template_key: string
          _title: string
          _tone_profile: string
          _visibility: string
        }
        Returns: {
          approval_notes: string | null
          approved_at: string | null
          approved_by: string | null
          canon_locks: NonNullable<Json>
          club_id: string
          content_notes: string | null
          created_at: string
          created_by: string
          current_chapter_id: string | null
          current_scene_id: string | null
          description: string | null
          gm_id: string | null
          id: string
          live_session_id: string | null
          live_started_at: string | null
          memory_summary: string | null
          opening_premise: string | null
          pitch: string | null
          play_mode: string
          player_limit: number | null
          proposed_gm_id: string | null
          schedule_note: string | null
          slug: string | null
          spectators_allowed: boolean
          status: string
          submitted_at: string | null
          template_key: string
          title: string
          tone_profile: string | null
          updated_at: string
          visibility: string
          waiting_on_state: NonNullable<Json>
        }
        SetofOptions: {
          from: "*"
          to: "narrative_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      csf_absent: {
        Args: { p_season: string; p_team: string }
        Returns: boolean
      }
      csf_action: {
        Args: { p_action: string; p_club: string; p_data: Json }
        Returns: Json
      }
      csf_available_calls: {
        Args: { book: Json }
        Returns: {
          id: string
          unit: string
        }[]
      }
      csf_begin_crest: {
        Args: { p_season: string; p_team: string }
        Returns: Json
      }
      csf_break_tie: {
        Args: {
          cards: Json
          p_before: number
          p_ids: string[]
          p_reason: string
          p_season: string
        }
        Returns: {
          reason: string
          t: string
        }[]
      }
      csf_can_access: { Args: { p_club: string }; Returns: boolean }
      csf_check_roster: {
        Args: {
          draft: boolean
          founding: boolean
          j: Json
          previous: Json
          team: string
        }
        Returns: boolean
      }
      csf_claim_job: { Args: { p_fixture_id?: string }; Returns: Json }
      csf_complete_film_credits: {
        Args: { p_fixture: string }
        Returns: {
          player: string
          side: string
          stat: string
          value: number
        }[]
      }
      csf_concepts: {
        Args: Record<PropertyKey, never>
        Returns: {
          family: string
          id: string
          kind: string
          unit: string
        }[]
      }
      csf_cuts: {
        Args: {
          p_caption?: string
          p_club: string
          p_fixture?: string
          p_season: string
          p_seq?: number
        }
        Returns: Json
      }
      csf_deliver_notices: { Args: Record<PropertyKey, never>; Returns: number }
      csf_digest: { Args: { p_season: string; p_week: number }; Returns: Json }
      csf_double_absence_eligible: {
        Args: { p_fixture: string }
        Returns: boolean
      }
      csf_evidence: { Args: { p_fixture_id: string }; Returns: Json }
      csf_film: {
        Args: { p_chunk?: number; p_club: string; p_fixture: string }
        Returns: Json
      }
      csf_film_team: {
        Args: { p_identity: Json; p_names: Json; p_team: string }
        Returns: Json
      }
      csf_finalize: {
        Args: {
          p_away_report: Json
          p_away_score: number
          p_fixture: string
          p_home_report: Json
          p_home_score: number
          p_summary: Json
        }
        Returns: undefined
      }
      csf_finish_crest: {
        Args: { p_asset: string; p_user: string }
        Returns: undefined
      }
      csf_founding_roster: { Args: { team: string }; Returns: Json }
      csf_franchise_readiness: { Args: { p_team: string }; Returns: Json }
      csf_freeze: {
        Args: { p_fixture: string; p_team: string }
        Returns: undefined
      }
      csf_identity: { Args: { j: Json }; Returns: Json }
      csf_installed: { Args: { p_club: string }; Returns: boolean }
      csf_integer: {
        Args: { hi: number; j: Json; lo: number }
        Returns: boolean
      }
      csf_open_week: {
        Args: { p_season: string; p_week: number }
        Returns: undefined
      }
      csf_opening_depth: {
        Args: {
          p_condition: Json
          p_manual: boolean
          p_roster: Json
          p_team: string
        }
        Returns: Json
      }
      csf_personnel: {
        Args: { p_club: string; p_season: string }
        Returns: Json
      }
      csf_personnel_action: {
        Args: {
          p_action: string
          p_club: string
          p_data: Json
          p_season: string
        }
        Returns: Json
      }
      csf_player_history: {
        Args: {
          p_athlete?: string
          p_club: string
          p_roster_slot?: string
          p_season: string
          p_team: string
        }
        Returns: Json
      }
      csf_player_records: {
        Args: {
          p_career?: boolean
          p_club: string
          p_season: string
          p_team: string
        }
        Returns: Json
      }
      csf_public_depth_chart: {
        Args: { condition: Json; lineup: Json }
        Returns: Json
      }
      csf_rankings: {
        Args: { p_before?: number; p_season: string }
        Returns: {
          diff: number
          draw: string
          losses: number
          pa: number
          pf: number
          pts: number
          rank: number
          seed_reason: string
          sos: number
          team_id: string
          ties: number
          wins: number
        }[]
      }
      csf_read_crest: { Args: { p_name: string }; Returns: boolean }
      csf_ready_for_kickoff: { Args: { team: string }; Returns: boolean }
      csf_rebuild_digest: {
        Args: { p_season: string; p_week: number }
        Returns: boolean
      }
      csf_rebuild_source: { Args: { p_fixture: string }; Returns: Json }
      csf_record_book: {
        Args: { p_club: string; p_season: string }
        Returns: Json
      }
      csf_record_cards: {
        Args: { p_before: number; p_season: string }
        Returns: {
          diff: number
          draw: string
          losses: number
          pa: number
          pf: number
          pts: number
          sos: number
          t: string
          ties: number
          wins: number
        }[]
      }
      csf_recover: {
        Args: { p_club: string; p_fixture: string }
        Returns: boolean
      }
      csf_redeem_wake: { Args: { p_ticket: string }; Returns: boolean }
      csf_register_season_roster: {
        Args: {
          p_generation: string
          p_roster: Json
          p_season: string
          p_team: string
        }
        Returns: undefined
      }
      csf_report_source: {
        Args: { p_fixture_id: string; p_token: string }
        Returns: Json
      }
      csf_restore_reports: {
        Args: { p_count: number; p_fixture: string; p_packet: Json }
        Returns: boolean
      }
      csf_retry_job: {
        Args: { p_code?: string; p_fixture_id: string; p_token: string }
        Returns: undefined
      }
      csf_roster_credited_ids: {
        Args: { p_players: Json; p_side: Json; p_team: string }
        Returns: string[]
      }
      csf_roster_name_key: { Args: { p_name: string }; Returns: string }
      csf_roster_profile_locks: { Args: { p_team: string }; Returns: Json }
      csf_schedule: {
        Args: { p_season: string }
        Returns: {
          a: string
          h: string
          w: number
        }[]
      }
      csf_scout_week: {
        Args: { p_club: string; p_season: string; p_week: number }
        Returns: Json
      }
      csf_settle: { Args: { p_season: string }; Returns: undefined }
      csf_state: { Args: { p_club: string; p_season?: string }; Returns: Json }
      csf_store_chunk: {
        Args: {
          p_before: number
          p_events: Json
          p_final?: Json
          p_fixture_id: string
          p_names?: Json
          p_state: Json
          p_token: string
        }
        Returns: boolean
      }
      csf_team_statistics: {
        Args: { p_club: string; p_season: string; p_team: string }
        Returns: Json
      }
      csf_tick: { Args: Record<PropertyKey, never>; Returns: number }
      csf_valid_book: { Args: { j: Json }; Returns: boolean }
      csf_valid_book_draft: { Args: { j: Json }; Returns: boolean }
      csf_valid_plan: { Args: { book: Json; j: Json }; Returns: boolean }
      csf_valid_play: { Args: { p: Json }; Returns: boolean }
      csf_valid_roster: {
        Args: { founding: boolean; j: Json; previous: Json; team: string }
        Returns: boolean
      }
      csf_waiver_name_conflict: {
        Args: { p_name: string; p_roster: Json; p_slot: string }
        Returns: boolean
      }
      csf_wake_worker: { Args: Record<PropertyKey, never>; Returns: undefined }
      current_user_club_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dc_access_v1: { Args: Record<PropertyKey, never>; Returns: string }
      dc_assign_equipment: {
        Args: {
          p_expected_revision: number
          p_item_id: string
          p_request_id: string
          p_worker_id: string
        }
        Returns: Json
      }
      dc_bootstrap: {
        Args: { p_name: string; p_request_id: string }
        Returns: Json
      }
      dc_bootstrap_phase3_base: {
        Args: { p_name: string; p_request_id: string }
        Returns: Json
      }
      dc_building_level_v2: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
          p_key: string
        }
        Returns: number
      }
      dc_buildings_v2: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_buildings_v2_phase2_base: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_buildings_v3: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_buildings_v4: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_buildings_v7: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_buildings_v7_before_office4: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_business_catalog_v4: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dc_business_stats_v4: { Args: { p_company: string }; Returns: Json }
      dc_business_view_v4: { Args: { p_company: string }; Returns: Json }
      dc_calendar_v1: { Args: { p_now: string; p_zone: string }; Returns: Json }
      dc_cell_v1: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_cell_v1_phase1_base: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_cell_v2: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_cell_v3: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_cell_v4: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_chunk_version_v2: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: number
      }
      dc_claim_milestone: {
        Args: {
          p_expected_revision: number
          p_milestone_key: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_claim_project: {
        Args: {
          p_expected_revision: number
          p_project_key: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_club_week_v5: {
        Args: { p_club: string; p_now: string }
        Returns: Json
      }
      dc_collect: {
        Args: { p_job_id: string; p_request_id: string }
        Returns: Json
      }
      dc_collect_production: {
        Args: { p_job_id: string; p_request_id: string }
        Returns: Json
      }
      dc_completed_activity_v5: { Args: { p_user: string }; Returns: string[] }
      dc_conditions_v3: {
        Args: {
          p_company: string
          p_energy: number
          p_route: Json
          p_safety: number
          p_tutorial: boolean
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_contribute_project: {
        Args: {
          p_expected_revision: number
          p_project_key: string
          p_request_id: string
          p_resources: Json
        }
        Returns: Json
      }
      dc_crew_v3: {
        Args: { p_company: string; p_workers: string[] }
        Returns: Json
      }
      dc_deep_catalog_v7: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_deep_modifiers_v7: {
        Args: {
          p_company: string
          p_mode: string
          p_raw_work: number
          p_route: Json
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_dispatch: {
        Args: {
          p_duration_minutes: number
          p_expected_revision: number
          p_mode: string
          p_request_id: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_dispatch_operation: {
        Args: {
          p_duration_minutes: number
          p_expected_revision: number
          p_infrastructure_key: string
          p_mode: string
          p_request_id: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_dispatch_v3_impl: {
        Args: {
          p_duration_minutes: number
          p_expected_revision: number
          p_infrastructure_key: string
          p_mode: string
          p_request_id: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_dispatch_v7_impl: {
        Args: {
          p_duration_minutes: number
          p_expected_revision: number
          p_infrastructure_key: string
          p_mode: string
          p_request_id: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_ensure_business_v4: { Args: { p_company: string }; Returns: boolean }
      dc_ensure_candidates_v2: {
        Args: { p_company: string; p_day: string }
        Returns: boolean
      }
      dc_ensure_projects_v5: { Args: { p_club: string }; Returns: undefined }
      dc_feat_company_v5: { Args: { p_company: string }; Returns: boolean }
      dc_feat_metrics_v5: { Args: { p_user: string }; Returns: Json }
      dc_field_catalog_v3: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_flush_notifications_v5: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_formation_v3: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: string
      }
      dc_freeze_equipment_v2: {
        Args: {
          p_company: string
          p_energy: number
          p_job: string
          p_workers: string[]
        }
        Returns: undefined
      }
      dc_freeze_equipment_v7: {
        Args: {
          p_company: string
          p_energy: number
          p_job: string
          p_workers: string[]
        }
        Returns: undefined
      }
      dc_fulfill_contract: {
        Args: {
          p_contract_key: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_get: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_get_club: {
        Args: { p_metric?: string; p_page?: number }
        Returns: Json
      }
      dc_hardness_v1: { Args: { p_key: string }; Returns: number }
      dc_hardness_v1_pre_v7: { Args: { p_key: string }; Returns: number }
      dc_hash_v3: {
        Args: {
          p_company: string
          p_namespace: string
          p_x: number
          p_y: number
        }
        Returns: number
      }
      dc_hire: {
        Args: {
          p_candidate_id: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_incident_kind_v3: {
        Args: { p_company: string; p_conditions: Json }
        Returns: string
      }
      dc_incident_roll_v3: {
        Args: { p_chance: number; p_seed: string }
        Returns: boolean
      }
      dc_infrastructure_capacity_v7: {
        Args: { p_company: string }
        Returns: number
      }
      dc_lift_discount_v7: {
        Args: { p_company: string; p_route: Json }
        Returns: number
      }
      dc_lock_v1: { Args: Record<PropertyKey, never>; Returns: string }
      dc_mark_feat_dirty_v5: {
        Args: { p_company: string; p_skip_busy?: boolean }
        Returns: undefined
      }
      dc_member_cap_v5: { Args: { p_club: string }; Returns: number }
      dc_minerals_v2: { Args: Record<PropertyKey, never>; Returns: string[] }
      dc_mining_value_v5: { Args: { p_cargo: Json }; Returns: number }
      dc_mining_value_v5_pre_v7: { Args: { p_cargo: Json }; Returns: number }
      dc_phase2_config_v2: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_pin_chunks_v3: {
        Args: { p_company: string; p_coordinates: Json }
        Returns: undefined
      }
      dc_preview: {
        Args: {
          p_duration_minutes: number
          p_mode: string
          p_target_x: number
          p_target_y: number
          p_tutorial?: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_preview_operation: {
        Args: {
          p_duration_minutes: number
          p_infrastructure_key: string
          p_mode: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: Json
      }
      dc_preview_operation_v3: {
        Args: {
          p_company: string
          p_infrastructure_key: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_operation_v3_pre_v7: {
        Args: {
          p_company: string
          p_infrastructure_key: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_operation_v7: {
        Args: {
          p_company: string
          p_infrastructure_key: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_operation_v7_base: {
        Args: {
          p_company: string
          p_infrastructure_key: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_v1: {
        Args: {
          p_company: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_v1_phase2_base: {
        Args: {
          p_company: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_preview_v1_phase2_base_pre_v7: {
        Args: {
          p_company: string
          p_minutes: number
          p_mode: string
          p_now: string
          p_tutorial: boolean
          p_workers: string[]
          p_x: number
          p_y: number
        }
        Returns: Json
      }
      dc_price_v1: { Args: { p_key: string }; Returns: number }
      dc_price_v1_phase1_base: { Args: { p_key: string }; Returns: number }
      dc_price_v1_phase3_base: { Args: { p_key: string }; Returns: number }
      dc_price_v1_pre_v7: { Args: { p_key: string }; Returns: number }
      dc_processing_speed_v4: { Args: { p_company: string }; Returns: number }
      dc_projects_view_v5: {
        Args: { p_club: string; p_company: string }
        Returns: Json
      }
      dc_public_company_v5: {
        Args: { p_club: string; p_company: string }
        Returns: boolean
      }
      dc_public_specimens_v5: {
        Args: { p_company: string; p_ids: string[] }
        Returns: Json
      }
      dc_queue_notification_v5: {
        Args: {
          p_company: string
          p_key: string
          p_kind: string
          p_occurred: string
          p_project?: string
        }
        Returns: undefined
      }
      dc_receipt_v1: {
        Args: {
          p_company: string
          p_operation: string
          p_payload: Json
          p_request: string
        }
        Returns: boolean
      }
      dc_recipes_view_v2: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_recipes_view_v4: {
        Args: {
          p_company: Omit<
            Database["public"]["Tables"]["dc_companies"]["Row"],
            Database["public"]["Tables"]["dc_companies"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_reconcile: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_reconcile_before_shifts: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1_phase1_base: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1_phase2_base: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1_phase3_base: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1_phase5_core_base: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v1_pre_v7: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_reconcile_v7_fields: {
        Args: { p_company: string; p_now: string }
        Returns: undefined
      }
      dc_repair_equipment: {
        Args: {
          p_expected_revision: number
          p_item_id: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_replace_required_v3: {
        Args: { p_anchor: string; p_replacement: string; p_source: string }
        Returns: string
      }
      dc_research_bonuses_v4: { Args: { p_company: string }; Returns: Json }
      dc_resolve_discovery: {
        Args: {
          p_choice: string
          p_discovery_id: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_resources_v1: { Args: Record<PropertyKey, never>; Returns: string[] }
      dc_retire_equipment: {
        Args: {
          p_expected_revision: number
          p_item_id: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_reveal_v1: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: undefined
      }
      dc_route_v1: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_sell: {
        Args: {
          p_expected_revision: number
          p_quantity: number
          p_request_id: string
          p_resource_key: string
        }
        Returns: Json
      }
      dc_server_entropy_v3: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dc_set_social_preferences: {
        Args: {
          p_expected_revision: number
          p_featured_discovery_ids: string[]
          p_request_id: string
          p_showcase: boolean
          p_standings: boolean
        }
        Returns: Json
      }
      dc_setup_field_operation_v3: {
        Args: {
          p_company: string
          p_delay: number
          p_extractions: Json
          p_incident_kind: string
          p_job: string
          p_quote: Json
          p_seed: string
        }
        Returns: undefined
      }
      dc_shared_club_v5: { Args: Record<PropertyKey, never>; Returns: string }
      dc_shift_advance: {
        Args: { c: string; cutoff: string }
        Returns: undefined
      }
      dc_shift_choose: {
        Args: {
          c: string
          consumed: number
          deadline: string
          extra: number
          gear: Json
          goods: Json
          lane: number
          p: Json
          paid: number
          reserved: Json
          room: number
          t: string
          used: number
        }
        Returns: Json
      }
      dc_shift_command: {
        Args: {
          p_action: string
          p_company_id: string
          p_expected_revision: number
          p_payload: Json
          p_request_id: string
        }
        Returns: Json
      }
      dc_shift_dispatch: {
        Args: {
          at_time: string
          c: string
          child: string
          minutes: number
          workers: string[]
          x: number
          y: number
        }
        Returns: string
      }
      dc_shift_event: {
        Args: {
          action: string
          c: string
          info?: Json
          j: string
          o: string
          t: string
        }
        Returns: undefined
      }
      dc_shift_free: { Args: { c: string }; Returns: number }
      dc_shift_freeze_v7: {
        Args: {
          company: string
          moment: string
          p_duration_minutes: number
          p_infrastructure_key: string
          p_mode: string
          p_target_x: number
          p_target_y: number
          p_tutorial: boolean
          p_worker_ids: string[]
        }
        Returns: string
      }
      dc_shift_gear: { Args: { c: string; crew: Json }; Returns: Json }
      dc_shift_incoming: { Args: { c: string }; Returns: number }
      dc_shift_launch: {
        Args: {
          c: string
          lane: number
          num: number
          o: string
          r: Json
          request_key: string
          t: string
        }
        Returns: string
      }
      dc_shift_offer_profile: { Args: { c: string; d: string }; Returns: Json }
      dc_shift_policy: { Args: { c: string; p: Json }; Returns: undefined }
      dc_shift_preview: {
        Args: { p_action: string; p_company_id: string; p_payload: Json }
        Returns: Json
      }
      dc_shift_qualified: { Args: { c: string }; Returns: number }
      dc_shift_ready: {
        Args: { c: string }
        Returns: {
          due: string
          goods: Json
          job_id: string
        }[]
      }
      dc_shift_requirements: { Args: { c: string }; Returns: Json }
      dc_shift_review: {
        Args: { action: string; body: Json; c: string; t: string }
        Returns: Json
      }
      dc_shift_role: { Args: { d: string }; Returns: string }
      dc_shift_row: {
        Args: { c: string; fee?: number; item: Json; t: string }
        Returns: Json
      }
      dc_shift_settle: {
        Args: { at_time: string; c: string }
        Returns: undefined
      }
      dc_shift_staff: { Args: { at_time: string; c: string }; Returns: Json }
      dc_shift_staff_action: {
        Args: { at_time: string; c: string; op: string; payload: Json }
        Returns: Json
      }
      dc_shift_store: {
        Args: { at_time: string; c: string; job: string }
        Returns: Json
      }
      dc_shift_store_one: {
        Args: {
          at_time: string
          c: string
          job: string
          manual_gear: boolean
          production: boolean
        }
        Returns: Json
      }
      dc_shift_stories: { Args: { c: string }; Returns: Json }
      dc_shift_transfer: {
        Args: { c: string; j: string; o: string; t: string }
        Returns: Json
      }
      dc_shift_units: { Args: { goods: Json }; Returns: number }
      dc_showcases_v5: {
        Args: { p_club: string; p_page: number }
        Returns: Json
      }
      dc_snapshot_before_shifts: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_snapshot_v1: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_snapshot_v1_phase1_base: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_snapshot_v1_phase2_base: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_snapshot_v1_phase3_base: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_snapshot_v1_pre_v7: {
        Args: { p_company: string; p_now: string }
        Returns: Json
      }
      dc_social_catalog_v5: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_specimen_v3: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: Json
      }
      dc_standings_v5: {
        Args: { p_club: string; p_metric: string; p_week: Json }
        Returns: Json
      }
      dc_start_production: {
        Args: {
          p_batches: number
          p_expected_revision: number
          p_recipe_key: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_start_production_phase3_base: {
        Args: {
          p_batches: number
          p_expected_revision: number
          p_recipe_key: string
          p_request_id: string
        }
        Returns: Json
      }
      dc_start_research: {
        Args: {
          p_expected_revision: number
          p_request_id: string
          p_research_key: string
        }
        Returns: Json
      }
      dc_stats_v1: {
        Args: {
          p_worker: Omit<
            Database["public"]["Tables"]["dc_workers"]["Row"],
            Database["public"]["Tables"]["dc_workers"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_stats_v1_phase3_base: {
        Args: {
          p_worker: Omit<
            Database["public"]["Tables"]["dc_workers"]["Row"],
            Database["public"]["Tables"]["dc_workers"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dc_store_receipt_v1: {
        Args: {
          p_company: string
          p_operation: string
          p_payload: Json
          p_request: string
        }
        Returns: undefined
      }
      dc_teams_unlocked: { Args: { c: string }; Returns: boolean }
      dc_timezone_v1: { Args: { p_club: string }; Returns: string }
      dc_train: {
        Args: {
          p_expected_revision: number
          p_request_id: string
          p_stat: string
          p_worker_id: string
        }
        Returns: Json
      }
      dc_tutorial_get: { Args: Record<PropertyKey, never>; Returns: Json }
      dc_tutorial_ids_v1: { Args: { p_kind: string }; Returns: string[] }
      dc_tutorial_ids_valid_v1: {
        Args: { p_ids: string[]; p_kind: string; p_limit: number }
        Returns: boolean
      }
      dc_tutorial_save: {
        Args: {
          p_expected_revision: number
          p_patch: Json
          p_request_id: string
        }
        Returns: Json
      }
      dc_tutorial_snapshot_v1: {
        Args: {
          p_club: string
          p_company: string
          p_now: string
          p_user: string
        }
        Returns: Json
      }
      dc_tutorial_union_v1: {
        Args: { p_added: Json; p_before: string[] }
        Returns: string[]
      }
      dc_tutorial_validate_patch_v1: {
        Args: { p_patch: Json }
        Returns: undefined
      }
      dc_upgrade: {
        Args: {
          p_building_key: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_upgrade_phase2_base: {
        Args: {
          p_building_key: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_upgrade_phase3_base: {
        Args: {
          p_building_key: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_upgrade_pre_v7: {
        Args: {
          p_building_key: string
          p_expected_revision: number
          p_request_id: string
        }
        Returns: Json
      }
      dc_world_hash_v1: {
        Args: { p_company: string; p_x: number; p_y: number }
        Returns: number
      }
      delete_unassigned_draft: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      dh_feat_arcade_days: { Args: { p_user: string }; Returns: string[] }
      dh_feat_arcade_metrics: { Args: { p_user: string }; Returns: Json }
      dh_feat_arcade_runs: {
        Args: { p_user: string }
        Returns: {
          aces: number
          clear: boolean
          daily: string
          game: string
          kills: number
          played: string
          score: number
          seconds: number
          wave: number
        }[]
      }
      dh_feat_competition_metrics: { Args: { p_user: string }; Returns: Json }
      dh_feat_draft_finishes: {
        Args: { p_user: string }
        Returns: {
          draft_format: string
          finished_at: string
          id: string
          is_live: boolean
          num_rounds: number
          players: number
          rank: number
          ratings: Json
        }[]
      }
      dh_feat_flag_member: { Args: { p_user: string }; Returns: undefined }
      dh_feat_metrics: { Args: { uid: string }; Returns: Json }
      dh_feat_number: { Args: { v: string }; Returns: number }
      dh_feat_public_source: {
        Args: { p_club: string; p_user: string }
        Returns: boolean
      }
      dh_feat_social_clubs: { Args: { p_user: string }; Returns: string[] }
      dh_feat_social_days: { Args: { p_user: string }; Returns: string[] }
      dh_feat_social_metrics: { Args: { p_user: string }; Returns: Json }
      dh_feat_world_action: {
        Args: { a: Json; source_table: string }
        Returns: string
      }
      dh_feat_world_activity: {
        Args: { p_user: string }
        Returns: {
          detail: string
          kind: string
          played_at: string
          playoff: boolean
          points: number
          won: boolean
        }[]
      }
      dh_feat_world_days: { Args: { p_user: string }; Returns: string[] }
      dh_feat_world_metrics: { Args: { p_user: string }; Returns: Json }
      dh_feats_board: { Args: { p_club_id: string }; Returns: Json }
      dh_feats_pin: { Args: { p_keys: string[] }; Returns: string[] }
      dh_feats_refresh_club: { Args: { cid: string }; Returns: undefined }
      dh_feats_refresh_user: { Args: { uid: string }; Returns: undefined }
      dh_feats_seen: { Args: { p_through: string }; Returns: undefined }
      dh_feats_summary: { Args: { p_club_id: string }; Returns: Json }
      dh_home_progress: { Args: { p_club_id: string }; Returns: Json }
      dh_presence_directory: {
        Args: { p_club_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
        }[]
      }
      dh_public_member: { Args: { uid: string }; Returns: boolean }
      dh_visible_club: { Args: { cid: string }; Returns: boolean }
      dh_visible_member: { Args: { uid: string }; Returns: boolean }
      draft_advance_playoffs: { Args: { p_season_id: string }; Returns: Json }
      draft_commissioner_actor_can_manage: {
        Args: { p_actor_id: string; p_season_id: string }
        Returns: boolean
      }
      draft_commissioner_can_create: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      draft_commissioner_can_manage: {
        Args: { p_season_id: string }
        Returns: boolean
      }
      draft_commissioner_mutate: {
        Args: {
          p_action: string
          p_payload: Json
          p_reason: string
          p_request_id: string
          p_season_id: string
        }
        Returns: Json
      }
      draft_commissioner_reminder_snapshot: {
        Args: { p_club_id: string; p_season_id: string }
        Returns: Json
      }
      draft_commissioner_validate_config: {
        Args: { p_config: Json }
        Returns: undefined
      }
      draft_commissioner_visible_payload: {
        Args: { p_data: Json }
        Returns: boolean
      }
      draft_commissioner_workspace: {
        Args: { p_season_id: string }
        Returns: Json
      }
      draft_ensure_playoff_fixture: {
        Args: {
          p_club_id: string
          p_number: number
          p_qualifiers: string[]
          p_round: string
          p_season_id: string
          p_seed_a: number
          p_seed_b: number
        }
        Returns: boolean
      }
      draft_lineup_action: {
        Args: {
          p_action: string
          p_club_id: string
          p_draft_id: string
          p_payload?: Json
          p_request_id: string
        }
        Returns: Json
      }
      draft_lineup_reject_direct_child: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      draft_lineup_valid_config: { Args: { p_config: Json }; Returns: boolean }
      draft_live_pass_pick: {
        Args: { p_draft_id: string; p_pick_number: number; p_picker_id: string }
        Returns: Json
      }
      draft_open_playoff_match: {
        Args: { p_match_id: string; p_topic: string }
        Returns: Json
      }
      draft_playoff_report_ready: {
        Args: { p_club_id: string; p_draft_id: string }
        Returns: boolean
      }
      ensure_forge_week: {
        Args: {
          p_club_id: string
          p_ends_at: string
          p_exercises: Json
          p_starts_at: string
          p_theme: string
          p_title: string
        }
        Returns: string
      }
      finish_draft_grading: {
        Args: {
          _draft_id: string
          _error?: string
          _request_id: string
          _status: string
        }
        Returns: boolean
      }
      forge_monday_bounds: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      forge_notify_final_hours: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      forge_notify_midweek: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      forge_notify_new_weeks: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      forge_roll_all: { Args: Record<PropertyKey, never>; Returns: undefined }
      forge_roll_club: {
        Args: { p_club_id: string; p_ends_at: string; p_starts_at: string }
        Returns: string
      }
      forge_week_lock: {
        Args: { p_club_id: string; p_starts_at: string }
        Returns: undefined
      }
      fp_act: {
        Args: {
          p_action: Json
          p_club: string
          p_request: string
          p_revision: number
        }
        Returns: Json
      }
      fp_authorize_edit: {
        Args: {
          p_campaign: string
          p_club: string
          p_mode: string
          p_revision: number
        }
        Returns: boolean
      }
      fp_can_read: { Args: { p_id: string }; Returns: boolean }
      fp_chapter: {
        Args: { p_club: string; p_number: number }
        Returns: string
      }
      fp_check_story: {
        Args: {
          a: Json
          mine: string
          t: Omit<
            Database["public"]["Tables"]["fp_tables"]["Row"],
            Database["public"]["Tables"]["fp_tables"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      fp_contacts: {
        Args: {
          t: Omit<
            Database["public"]["Tables"]["fp_tables"]["Row"],
            Database["public"]["Tables"]["fp_tables"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      fp_holder: { Args: { c: string; k: string }; Returns: string }
      fp_home_turn: { Args: { p_club: string }; Returns: Json }
      fp_illustration: {
        Args: { p_club: string; p_still: string }
        Returns: Json
      }
      fp_mark_read: {
        Args: { p_campaign: string; p_club: string; p_revision: number }
        Returns: number
      }
      fp_member: { Args: { p_club: string }; Returns: string }
      fp_memory: {
        Args: { c: string; cutoff: number; role_id: string }
        Returns: Json
      }
      fp_npc_context: {
        Args: {
          p_campaign: string
          p_card: string
          p_club: string
          p_revision: number
        }
        Returns: Json
      }
      fp_portrait: { Args: { p_actor: string; p_club: string }; Returns: Json }
      fp_read_0031: {
        Args: { p_before?: number; p_club: string }
        Returns: Json
      }
      fp_record: {
        Args: {
          a: Json
          mine: string
          t: Omit<
            Database["public"]["Tables"]["fp_tables"]["Row"],
            Database["public"]["Tables"]["fp_tables"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      fp_reel: {
        Args: {
          p_after?: number
          p_before?: number
          p_campaign: string
          p_club: string
          p_revision: number
        }
        Returns: Json
      }
      fp_story_sources: {
        Args: {
          p_campaign: string
          p_club: string
          p_draft: string
          p_mode: string
          p_revision: number
        }
        Returns: Json
      }
      fp_view: { Args: { p_before?: number; p_club: string }; Returns: Json }
      fp_voice_0031: {
        Args: {
          p_campaign: string
          p_card: string
          p_club: string
          p_revision: number
        }
        Returns: Json
      }
      fp_write_0031: {
        Args: {
          p_action: Json
          p_club: string
          p_request: string
          p_revision: number
        }
        Returns: Json
      }
      get_boost_for_run: { Args: Record<PropertyKey, never>; Returns: Json }
      get_bracket_pool_id: { Args: { _bracket_id: string }; Returns: string }
      get_club_password: { Args: { _club_id: string }; Returns: string }
      get_nfl_chain_board: { Args: { _week_id: string }; Returns: Json }
      is_app_admin: { Args: { _user_id: string }; Returns: boolean }
      is_club_admin: {
        Args: { _club: string; _user: string }
        Returns: boolean
      }
      is_club_manager: {
        Args: { _club: string; _user: string }
        Returns: boolean
      }
      is_nfl_week_unlocked: { Args: { _week_id: string }; Returns: boolean }
      is_pick_unlocked: { Args: { _game_id: string }; Returns: boolean }
      is_platform_owner: { Args: { _user: string }; Returns: boolean }
      is_pool_admin: {
        Args: { _pool_id: string; _user_id: string }
        Returns: boolean
      }
      is_pool_member: {
        Args: { _pool_id: string; _user_id: string }
        Returns: boolean
      }
      join_club_with_password:
        | { Args: { _password: string }; Returns: string }
        | { Args: { _password: string; _user_id: string }; Returns: string }
      journey_advance_scene: { Args: { _run_id: string }; Returns: Json }
      journey_adventure_encounter_definition: {
        Args: { _campaign_id: string; _scene_key: string; _version: number }
        Returns: Json
      }
      journey_apply_effects: {
        Args: { _effects: Json; _state: Json }
        Returns: Json
      }
      journey_create_character: {
        Args: {
          _background?: string
          _name: string
          _origin?: string
          _pronouns?: string
          _stats?: Json
        }
        Returns: {
          abilities: string[]
          background: string | null
          created_at: string
          currency: number
          equipment: NonNullable<Json>
          health: number
          id: string
          level: number
          max_health: number
          name: string
          origin: string | null
          portrait: string | null
          pronouns: string | null
          stats: NonNullable<Json>
          traits: string[]
          updated_at: string
          user_id: string
          xp: number
        }
        SetofOptions: {
          from: "*"
          to: "journey_characters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      journey_default_state: {
        Args: {
          _character: Omit<
            Database["public"]["Tables"]["journey_characters"]["Row"],
            Database["public"]["Tables"]["journey_characters"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      journey_effect_notices: { Args: { _effects: Json }; Returns: Json }
      journey_endings_content: {
        Args: { _campaign_id: string; _version: number }
        Returns: Json
      }
      journey_enter_scene: {
        Args: {
          _campaign_id: string
          _scene_key: string
          _state: Json
          _version: number
        }
        Returns: Json
      }
      journey_eval_requirements: {
        Args: { _req: Json; _state: Json }
        Returns: boolean
      }
      journey_execute_choice: {
        Args: { _choice_key: string; _run_id: string; _scene_key: string }
        Returns: Json
      }
      journey_first_tag_value: {
        Args: { _prefix: string; _tags: Json }
        Returns: string
      }
      journey_get_ending: { Args: { _run_id: string }; Returns: Json }
      journey_get_runtime_scene: { Args: { _run_id: string }; Returns: Json }
      journey_get_world: { Args: { _run_id: string }; Returns: Json }
      journey_import_campaign: { Args: { _package: Json }; Returns: Json }
      journey_is_author: { Args: { _uid: string }; Returns: boolean }
      journey_list_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      journey_live_scene: {
        Args: { _campaign_id: string; _scene_key: string }
        Returns: Json
      }
      journey_path_label: { Args: { _path: string }; Returns: string }
      journey_publish_campaign: {
        Args: { _campaign_id: string; _notes?: string }
        Returns: {
          author: string | null
          author_notes: string | null
          config: NonNullable<Json>
          content_notes: string | null
          cover_image: string | null
          created_at: string
          created_by: string | null
          description: string | null
          estimated_length: string | null
          hero_image: string | null
          id: string
          minimum_level: number
          published_at: string | null
          recommended_level: number
          slug: string
          starting_scene_key: string | null
          status: string
          subtitle: string | null
          tags: string[]
          title: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "journey_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      journey_release_package: {
        Args: { _campaign_id: string; _version: number }
        Returns: Json
      }
      journey_resolve_encounter_action: {
        Args: { _action_key: string; _run_id: string; _scene_key: string }
        Returns: Json
      }
      journey_resolve_ending: {
        Args: {
          _campaign_id: string
          _fallback: string
          _state: Json
          _version: number
        }
        Returns: string
      }
      journey_scene_content: {
        Args: { _campaign_id: string; _scene_key: string; _version: number }
        Returns: Json
      }
      journey_set_asset: {
        Args: {
          _campaign_id: string
          _key: string
          _target: string
          _url: string
        }
        Returns: undefined
      }
      journey_set_run_status: {
        Args: { _run_id: string; _status: string }
        Returns: {
          campaign_id: string
          campaign_version: number
          character_id: string | null
          completed_at: string | null
          created_at: string
          current_chapter_key: string | null
          current_scene_key: string | null
          ending_key: string | null
          id: string
          is_test_run: boolean
          last_played_at: string
          playtime_seconds: number
          run_number: number
          started_at: string
          state: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "journey_campaign_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      journey_start_run: {
        Args: {
          _campaign_id: string
          _character_id: string
          _is_test?: boolean
        }
        Returns: {
          campaign_id: string
          campaign_version: number
          character_id: string | null
          completed_at: string | null
          created_at: string
          current_chapter_key: string | null
          current_scene_key: string | null
          ending_key: string | null
          id: string
          is_test_run: boolean
          last_played_at: string
          playtime_seconds: number
          run_number: number
          started_at: string
          state: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "journey_campaign_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      journey_state_number: {
        Args: { _bucket: string; _key: string; _state: Json }
        Returns: number
      }
      journey_tag_values: {
        Args: { _prefix: string; _tags: Json }
        Returns: Json
      }
      journey_test_patch_run: {
        Args: { _run_id: string; _scene_key: string; _state_patch: Json }
        Returns: {
          campaign_id: string
          campaign_version: number
          character_id: string | null
          completed_at: string | null
          created_at: string
          current_chapter_key: string | null
          current_scene_key: string | null
          ending_key: string | null
          id: string
          is_test_run: boolean
          last_played_at: string
          playtime_seconds: number
          run_number: number
          started_at: string
          state: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "journey_campaign_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      journey_validate_campaign: {
        Args: { _campaign_id: string }
        Returns: Json
      }
      journey_world_content: {
        Args: { _campaign_id: string; _version: number }
        Returns: Json
      }
      landfall_access_v1: { Args: { p_club: string }; Returns: boolean }
      landfall_sync_v1: {
        Args: {
          p_club: string
          p_expected?: number
          p_member: string
          p_next?: Json
          p_order: Json
          p_request: string
        }
        Returns: Json
      }
      list_app_requests_v1: {
        Args: {
          p_app_slug?: string
          p_before?: string
          p_category?: string
          p_club_id: string
          p_scope: string
          p_status?: string
        }
        Returns: Json
      }
      lockbox_adventure_v1: {
        Args: {
          p_club: string
          p_day?: string
          p_level?: number
          p_member: string
          p_moves?: Json
        }
        Returns: Json
      }
      lockbox_check_plate: { Args: { moves: Json; p: Json }; Returns: number }
      lockbox_day_v1: { Args: { p_club: string }; Returns: Json }
      lockbox_enabled_v1: { Args: { p_club: string }; Returns: boolean }
      lockbox_finalize_v1: { Args: { p_club?: string }; Returns: number }
      lockbox_guess_v1: {
        Args: {
          p_club: string
          p_guess: string
          p_lock: string
          p_phase: string
          p_turn: number
        }
        Returns: Json
      }
      lockbox_own_v1: { Args: { p_club: string; p_day: string }; Returns: Json }
      lockbox_reminders_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_id: string
          members: string[]
        }[]
      }
      lockbox_rival_v1: {
        Args: { p_club: string; p_lock: string }
        Returns: Json
      }
      lockbox_seal_v1: {
        Args: {
          p_club: string
          p_colors: string
          p_day: string
          p_digits: string
          p_grid: Json
        }
        Returns: boolean
      }
      log_admin_action: {
        Args: {
          _action: string
          _metadata?: Json
          _target_id?: string
          _target_type?: string
        }
        Returns: string
      }
      media_lists_access: { Args: { p_club_id: string }; Returns: boolean }
      media_lists_entries: {
        Args: { p_after?: string; p_club_id: string }
        Returns: {
          artwork: string
          avatar_url: string
          category: string
          display_name: string
          entry_id: string
          external_id: string
          review: string
          score: number
          subtitle: string
          title: string
          updated_at: string
          url: string
          user_id: string
        }[]
      }
      media_lists_entries_v2: {
        Args: {
          p_after?: string
          p_club_id: string
          p_include_videos?: boolean
        }
        Returns: {
          artwork: string
          avatar_url: string
          category: string
          display_name: string
          entry_id: string
          external_id: string
          review: string
          score: number
          subtitle: string
          title: string
          updated_at: string
          url: string
          user_id: string
        }[]
      }
      media_lists_rate: {
        Args: {
          p_category: string
          p_club_id: string
          p_external_id: string
          p_review?: string
          p_score: number
        }
        Returns: undefined
      }
      media_lists_remove: {
        Args: { p_category: string; p_club_id: string; p_external_id: string }
        Returns: undefined
      }
      mesomon_can_play: { Args: Record<PropertyKey, never>; Returns: boolean }
      mesomon_delete_save: {
        Args: {
          p_club_id: string
          p_expected_revision: number
          p_expected_user_id: string
          p_slot: number
        }
        Returns: Json
      }
      mesomon_save: {
        Args: {
          p_club_id: string
          p_expected_revision: number
          p_expected_user_id: string
          p_request_id: string
          p_slot: number
          p_state: Json
        }
        Returns: Json
      }
      narrative_can_see_campaign: {
        Args: { _campaign: string; _user: string }
        Returns: boolean
      }
      narrative_has_pending_invite: {
        Args: { _campaign: string; _user: string }
        Returns: boolean
      }
      narrative_is_club_admin: {
        Args: { _campaign: string; _user: string }
        Returns: boolean
      }
      narrative_is_gm: {
        Args: { _campaign: string; _user: string }
        Returns: boolean
      }
      narrative_is_member: {
        Args: { _campaign: string; _user: string }
        Returns: boolean
      }
      narrative_role_in: {
        Args: { _campaign: string; _user: string }
        Returns: string
      }
      nexus_core_begin: {
        Args: {
          p_club_id: string
          p_id: string
          p_legacy?: boolean
          p_scenario: string
        }
        Returns: Json
      }
      nexus_core_begin_endless: {
        Args: {
          p_balance_version?: number
          p_club_id: string
          p_difficulty?: number
          p_id: string
          p_loadout: Json
        }
        Returns: Json
      }
      nexus_core_finish: {
        Args: { p_club_id: string; p_run: Json }
        Returns: Json
      }
      nexus_core_finish_endless: {
        Args: { p_club_id: string; p_run: Json }
        Returns: Json
      }
      nexus_core_loadout: { Args: { p_loadout: Json }; Returns: Json }
      nexus_core_loadout_valid: {
        Args: { p_loadout: Json; p_unlocks: string[] }
        Returns: boolean
      }
      nexus_core_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      nexus_core_records: {
        Args: { p_club_id: string; p_difficulty?: number; p_mode: string }
        Returns: {
          display_name: string
          scenario_id: string
          score: number
          user_id: string
          waves: number
        }[]
      }
      nexus_core_research: { Args: { p_track: string }; Returns: Json }
      nexus_core_ruleset: { Args: Record<PropertyKey, never>; Returns: number }
      nexus_core_unlock: { Args: { p_item: string }; Returns: Json }
      nfl_chain_board_unlocked: {
        Args: { _club_id: string; _week_id: string }
        Returns: boolean
      }
      nfl_chain_game_unlocked: { Args: { _game_id: string }; Returns: boolean }
      nfl_tiebreaker_unlocked: { Args: { _week_id: string }; Returns: boolean }
      nfl_week_lock_at: { Args: { _week_id: string }; Returns: string }
      normalize_pick_text: { Args: { t: string }; Returns: string }
      prism_minimum_v1: { Args: { p_definition: Json }; Returns: number }
      prism_replay_v1: {
        Args: { p_actions: Json; p_definition: Json }
        Returns: Json
      }
      prism_trace_v1: {
        Args: { p_definition: Json; p_orientations?: Json }
        Returns: Json
      }
      prism_validate_v1: { Args: { p_definition: Json }; Returns: undefined }
      publish_nfl_chain_board: {
        Args: {
          _availability: Json
          _checked_at: string
          _club_id: string
          _markets: Json
          _warnings?: Json
          _week_id: string
        }
        Returns: Json
      }
      purchase_boost: { Args: { _boost_code: string }; Returns: Json }
      pw_ensure_season:
        | { Args: { _club_id: string }; Returns: string }
        | { Args: { _club_id: string; _user_id: string }; Returns: string }
      pw_is_member: { Args: { _club_id: string }; Returns: boolean }
      pw_join_season: {
        Args: { _season_id: string; _user_id?: string }
        Returns: string
      }
      pw_market_is_open: { Args: { _at?: string }; Returns: boolean }
      pw_place_trade: {
        Args: {
          _price: number
          _season_id: string
          _shares: number
          _side: string
          _symbol: string
          _user_id: string
        }
        Returns: Json
      }
      readshift_read_cards: {
        Args: { _round_id: string }
        Returns: {
          answer_id: string
          body: string
        }[]
      }
      readshift_read_progress: {
        Args: { _round_id: string }
        Returns: {
          submitted: number
          total: number
        }[]
      }
      readshift_round_authors: {
        Args: { _round_id: string }
        Returns: {
          user_id: string
        }[]
      }
      readshift_shift_progress: {
        Args: { _round_id: string }
        Returns: {
          submitted: number
          total: number
        }[]
      }
      rebuild_nfl_chain_standings: {
        Args: { _club_id: string; _season_id: string }
        Returns: undefined
      }
      recalculate_draft_season_standings: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      recompute_nfl_week_status: {
        Args: { _week_id: string }
        Returns: undefined
      }
      refresh_nfl_chain_entry: {
        Args: { _entry_id: string }
        Returns: undefined
      }
      replace_draft_results_atomic: {
        Args: { _draft_id: string; _request_id: string; _results: Json }
        Returns: undefined
      }
      review_app_request_v1: {
        Args: { p_expected: string; p_request_id: string; p_status: string }
        Returns: undefined
      }
      rune_delve_assign_quests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rune_delve_bootstrap: {
        Args: {
          p_class?: string
          p_create_hero?: boolean
          p_hero_name?: string
        }
        Returns: Json
      }
      rune_delve_buy_relic: {
        Args: {
          p_expected_rank: number
          p_relic_id: string
          p_request_id: string
        }
        Returns: Json
      }
      rune_delve_claim_quest: { Args: { p_quest_id: string }; Returns: Json }
      rune_delve_class_title: {
        Args: { p_class: string; p_level: number }
        Returns: string
      }
      rune_delve_credit_xp: {
        Args: { p_class: string; p_uid: string; p_xp: number }
        Returns: Json
      }
      rune_delve_daily_reward: { Args: { p_kills: number }; Returns: Json }
      rune_delve_earn_shards: {
        Args: { p_amount: number }
        Returns: {
          club_id: string
          created_at: string
          lifetime_shards_earned: number
          shards: number
          slots_unlocked: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "rune_delve_wallet"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rune_delve_ensure_level: {
        Args: { p_definition: Json }
        Returns: {
          board_size: number
          chapter: number
          created_at: string
          difficulty_tier: number
          enemy_config: NonNullable<Json>
          generation_seed: number
          id: string
          level_number: number
          metadata: NonNullable<Json>
          modifiers: NonNullable<Json>
          objective_target: number
          objective_type: string
          starting_board_layout: Json | null
          status: string
          turn_limit: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rune_delve_levels"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rune_delve_equip: {
        Args: {
          p_class: string
          p_slot_1: string
          p_slot_2: string
          p_slot_3: string
        }
        Returns: {
          class: string
          club_id: string
          id: string
          slot_1: string | null
          slot_2: string | null
          slot_3: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "rune_delve_loadouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rune_delve_expedition_begin: {
        Args: {
          p_ascension: number
          p_club_id: string
          p_hero_class: string
          p_id: string
        }
        Returns: Json
      }
      rune_delve_expedition_finish: {
        Args: {
          p_cleared: boolean
          p_id: string
          p_rooms: number
          p_score: number
          p_turns: number
        }
        Returns: Json
      }
      rune_delve_expedition_profile: {
        Args: { p_club_id: string }
        Returns: Json
      }
      rune_delve_level_from_xp: { Args: { p_xp: number }; Returns: number }
      rune_delve_report_quest: { Args: { p_event: Json }; Returns: Json }
      rune_delve_roll_drop: {
        Args: {
          p_level: number
          p_path: string
          p_request_id: string
          p_uid: string
        }
        Returns: Json
      }
      rune_delve_save_daily: {
        Args: {
          p_class: string
          p_kills: number
          p_request_id: string
          p_score: number
        }
        Returns: Json
      }
      rune_delve_save_run: {
        Args: { p_request_id: string; p_run: Json }
        Returns: Json
      }
      rune_delve_select_class: { Args: { p_class: string }; Returns: Json }
      rune_delve_spend_shards: {
        Args: { p_amount: number }
        Returns: {
          club_id: string
          created_at: string
          lifetime_shards_earned: number
          shards: number
          slots_unlocked: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "rune_delve_wallet"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rune_delve_treasure_cells: {
        Args: { p_level: number; p_path: string }
        Returns: number
      }
      rune_puzzle_area_count: { Args: { p_definition: Json }; Returns: number }
      rune_puzzle_blocked: {
        Args: {
          p_cell: number
          p_definition: Json
          p_ignore_stone?: string
          p_state: Json
        }
        Returns: string
      }
      rune_puzzle_collect_keys: {
        Args: { p_cell: number; p_definition: Json; p_state: Json }
        Returns: Json
      }
      rune_puzzle_complete: {
        Args: {
          p_actions: Json
          p_definition_version: number
          p_request_id: string
          p_room_id: string
        }
        Returns: Json
      }
      rune_puzzle_guardian_calm: {
        Args: { p_definition: Json; p_state: Json }
        Returns: boolean
      }
      rune_puzzle_neighbor: {
        Args: { p_cell: number; p_direction: string }
        Returns: number
      }
      rune_puzzle_passage_destination: {
        Args: { p_cell: number; p_definition: Json }
        Returns: number
      }
      rune_puzzle_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      rune_puzzle_progress: { Args: { p_uid: string }; Returns: Json }
      rune_puzzle_replay: {
        Args: { p_actions: Json; p_definition: Json }
        Returns: Json
      }
      rune_puzzle_select_avatar: { Args: { p_avatar: string }; Returns: Json }
      rune_puzzle_sigils_filled: {
        Args: { p_color?: string; p_definition: Json; p_state: Json }
        Returns: number
      }
      rune_puzzle_stone_blocked: {
        Args: {
          p_cell: number
          p_definition: Json
          p_ignore_stone?: string
          p_state: Json
        }
        Returns: string
      }
      save_nfl_chain_card: {
        Args: { _market_ids: string[]; _week_id: string }
        Returns: Json
      }
      save_nfl_chain_game: {
        Args: { _game_id: string; _market_ids: string[] }
        Returns: Json
      }
      server_now: { Args: Record<PropertyKey, never>; Returns: string }
      set_displayed_sigil: { Args: { _sigil_code: string }; Returns: undefined }
      settle_nfl_chain_market: {
        Args: { _actual_value?: number; _market_id: string; _void?: boolean }
        Returns: Json
      }
      shares_club_with: { Args: { _a: string; _b: string }; Returns: boolean }
      showdown_act: {
        Args: { p_action: string; p_challenge_id: string; p_request_id: string }
        Returns: Json
      }
      showdown_actor_club: { Args: Record<PropertyKey, never>; Returns: string }
      showdown_create: {
        Args: {
          p_game_key: string
          p_recipient_id: string
          p_rematch_of?: string
          p_request_id: string
        }
        Returns: Json
      }
      showdown_create_cipher: {
        Args: {
          p_code: string[]
          p_recipient_id: string
          p_rematch_of?: string
          p_request_id: string
        }
        Returns: Json
      }
      showdown_get: {
        Args: { p_challenge_id: string; p_start?: boolean }
        Returns: Json
      }
      showdown_get_v2_base: {
        Args: { p_challenge_id: string; p_start?: boolean }
        Returns: Json
      }
      showdown_lobby: {
        Args: { p_cursor?: Json; p_game_key?: string; p_limit?: number }
        Returns: Json
      }
      showdown_lobby_v2_base: {
        Args: { p_cursor?: Json; p_game_key?: string; p_limit?: number }
        Returns: Json
      }
      showdown_lock_cipher_code: {
        Args: { p_challenge_id: string; p_code: string[]; p_request_id: string }
        Returns: Json
      }
      showdown_lock_members: {
        Args: { p_club: string; p_first: string; p_second: string }
        Returns: undefined
      }
      showdown_maintenance: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      showdown_member_metrics: {
        Args: { p_club_id: string; p_user_id: string }
        Returns: Json
      }
      showdown_member_valid: {
        Args: { p_club: string; p_user: string }
        Returns: boolean
      }
      showdown_notify: {
        Args: {
          p_body: string
          p_event: string
          p_id: string
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      showdown_profile: {
        Args: { p_club: string; p_user: string }
        Returns: Json
      }
      showdown_reconcile: { Args: { p_id: string }; Returns: undefined }
      showdown_record: {
        Args: {
          p_club: string
          p_game: string
          p_opponent?: string
          p_user: string
        }
        Returns: Json
      }
      showdown_round_view: {
        Args: { p_id: string; p_round: number; p_user: string }
        Returns: Json
      }
      showdown_save_reconstruction: {
        Args: {
          p_challenge_id: string
          p_expected_revision: number
          p_placements: Json
          p_request_id: string
          p_round_number: number
        }
        Returns: Json
      }
      showdown_save_round: {
        Args: {
          p_actions: Json
          p_challenge_id: string
          p_expected_revision: number
          p_request_id: string
          p_round_number: number
        }
        Returns: Json
      }
      showdown_snapshot: { Args: { p_id: string }; Returns: Json }
      showdown_snapshot_v1_base: { Args: { p_id: string }; Returns: Json }
      showdown_snapshot_v2_base: { Args: { p_id: string }; Returns: Json }
      showdown_start_study: {
        Args: {
          p_challenge_id: string
          p_request_id: string
          p_round_number: number
        }
        Returns: Json
      }
      showdown_submit_cipher_guess: {
        Args: {
          p_challenge_id: string
          p_expected_guess_count: number
          p_guess: string[]
          p_request_id: string
        }
        Returns: Json
      }
      showdown_submit_reconstruction: {
        Args: {
          p_challenge_id: string
          p_expected_revision: number
          p_placements: Json
          p_request_id: string
          p_round_number: number
        }
        Returns: Json
      }
      showdown_submit_round: {
        Args: {
          p_actions: Json
          p_challenge_id: string
          p_expected_revision: number
          p_request_id: string
          p_round_number: number
          p_skip?: boolean
        }
        Returns: Json
      }
      showdown_summary: { Args: { p_id: string }; Returns: Json }
      showdown_summary_v1_base: { Args: { p_id: string }; Returns: Json }
      showdown_summary_v2_base: { Args: { p_id: string }; Returns: Json }
      showdown_surrender_cipher: {
        Args: {
          p_challenge_id: string
          p_expected_guess_count: number
          p_request_id: string
        }
        Returns: Json
      }
      showdown_write_round: {
        Args: {
          p_actions: Json
          p_challenge_id: string
          p_expected_revision: number
          p_finish: boolean
          p_request_id: string
          p_round_number: number
          p_skip: boolean
        }
        Returns: Json
      }
      submit_app_request_v1: {
        Args: {
          p_app_slug: string
          p_category: string
          p_club_id: string
          p_details: string
          p_request_id: string
        }
        Returns: string
      }
      submit_operation_contribution: {
        Args: {
          _boss_damage: number
          _duration_seconds: number
          _kills: number
          _nexus_run_id: string
          _operation_id: string
          _score: number
          _waves: number
        }
        Returns: Json
      }
      toggle_message_pin: { Args: { p_message_id: string }; Returns: undefined }
      transition_narrative_campaign: {
        Args: {
          _campaign_id: string
          _event_type: string
          _next_status: string
          _notes: string
        }
        Returns: {
          approval_notes: string | null
          approved_at: string | null
          approved_by: string | null
          canon_locks: NonNullable<Json>
          club_id: string
          content_notes: string | null
          created_at: string
          created_by: string
          current_chapter_id: string | null
          current_scene_id: string | null
          description: string | null
          gm_id: string | null
          id: string
          live_session_id: string | null
          live_started_at: string | null
          memory_summary: string | null
          opening_premise: string | null
          pitch: string | null
          play_mode: string
          player_limit: number | null
          proposed_gm_id: string | null
          schedule_note: string | null
          slug: string | null
          spectators_allowed: boolean
          status: string
          submitted_at: string | null
          template_key: string
          title: string
          tone_profile: string | null
          updated_at: string
          visibility: string
          waiting_on_state: NonNullable<Json>
        }
        SetofOptions: {
          from: "*"
          to: "narrative_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_club_request: {
        Args: { _proposed_name: string; _reason: string; _user_note: string }
        Returns: {
          created_at: string
          id: string
          proposed_name: string
          reason: string | null
          requested_by: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_note: string | null
        }
        SetofOptions: {
          from: "*"
          to: "club_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      vacancy_access_v1: { Args: { p_club: string }; Returns: string }
      vacancy_commit_v1: {
        Args: {
          p_action?: Json
          p_club: string
          p_expected: number
          p_member: string
          p_request?: string
          p_state: Json
        }
        Returns: string
      }
      vacancy_commit_v2: {
        Args: {
          p_action: Json
          p_club: string
          p_expected: number
          p_member: string
          p_observations: Json
          p_request: string
          p_state: Json
        }
        Returns: string
      }
      vacancy_snapshot_v1: {
        Args: { p_club: string; p_member: string; p_request: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "owner"
      nexus_ledger_reason:
        | "endless_milestone"
        | "operation_reward"
        | "operation_mvp"
        | "boost_purchase"
        | "admin_grant"
        | "admin_debit"
      nexus_sigil_rarity: "common" | "rare" | "epic" | "legendary"
      pw_challenge_status:
        | "upcoming"
        | "locked"
        | "active"
        | "completed"
        | "archived"
      rd_quest_scope: "daily" | "weekly"
      rd_quest_status: "active" | "completed" | "claimed"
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
      app_role: ["admin", "moderator", "user", "owner"],
      nexus_ledger_reason: [
        "endless_milestone",
        "operation_reward",
        "operation_mvp",
        "boost_purchase",
        "admin_grant",
        "admin_debit",
      ],
      nexus_sigil_rarity: ["common", "rare", "epic", "legendary"],
      pw_challenge_status: [
        "upcoming",
        "locked",
        "active",
        "completed",
        "archived",
      ],
      rd_quest_scope: ["daily", "weekly"],
      rd_quest_status: ["active", "completed", "claimed"],
    },
  },
} as const
