export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      ai_conversations: {
        Row: {
          archived_at: string | null;
          created_at: string;
          id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      ai_daily_usage: {
        Row: {
          created_at: string;
          request_count: number;
          updated_at: string;
          usage_date: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          request_count?: number;
          updated_at?: string;
          usage_date: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          request_count?: number;
          updated_at?: string;
          usage_date?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          completion_tokens: number | null;
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          model: string | null;
          prompt_tokens: number | null;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completion_tokens?: number | null;
          content: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          model?: string | null;
          prompt_tokens?: number | null;
          role: string;
          user_id?: string;
        };
        Update: {
          completion_tokens?: number | null;
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          model?: string | null;
          prompt_tokens?: number | null;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_owner_fkey";
            columns: ["conversation_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      finance_accounts: {
        Row: {
          account_type: string;
          archived_at: string | null;
          created_at: string;
          currency: string;
          id: string;
          name: string;
          opening_balance_minor: number;
          sort_order: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_type: string;
          archived_at?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          name: string;
          opening_balance_minor?: number;
          sort_order?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          account_type?: string;
          archived_at?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          name?: string;
          opening_balance_minor?: number;
          sort_order?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      finance_budgets: {
        Row: {
          amount_minor: number;
          budget_month: string;
          category: string;
          created_at: string;
          currency: string;
          id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          budget_month: string;
          category: string;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          amount_minor?: number;
          budget_month?: string;
          category?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      finance_recurring_occurrences: {
        Row: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at: string;
          description: string | null;
          id: string;
          resolved_at: string | null;
          rule_id: string;
          scheduled_date: string;
          status: string;
          transaction_id: string | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          resolved_at?: string | null;
          rule_id: string;
          scheduled_date: string;
          status?: string;
          transaction_id?: string | null;
          type: string;
          user_id?: string;
        };
        Update: {
          account_id?: string;
          amount_minor?: number;
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          resolved_at?: string | null;
          rule_id?: string;
          scheduled_date?: string;
          status?: string;
          transaction_id?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "finance_recurring_occurrences_account_owner_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "finance_accounts";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "finance_recurring_occurrences_rule_owner_fkey";
            columns: ["rule_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "finance_recurring_rules";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "finance_recurring_occurrences_transaction_owner_fkey";
            columns: ["transaction_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "finance_transactions";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      finance_recurring_rules: {
        Row: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at: string;
          description: string | null;
          end_date: string | null;
          frequency: string;
          id: string;
          is_paused: boolean;
          next_due_date: string;
          start_date: string;
          type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at?: string;
          description?: string | null;
          end_date?: string | null;
          frequency: string;
          id?: string;
          is_paused?: boolean;
          next_due_date: string;
          start_date: string;
          type: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          account_id?: string;
          amount_minor?: number;
          category?: string;
          created_at?: string;
          description?: string | null;
          end_date?: string | null;
          frequency?: string;
          id?: string;
          is_paused?: boolean;
          next_due_date?: string;
          start_date?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "finance_recurring_rules_account_owner_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "finance_accounts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      finance_transactions: {
        Row: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at: string;
          description: string | null;
          id: string;
          transaction_date: string;
          type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_minor: number;
          category: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          transaction_date: string;
          type: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          account_id?: string;
          amount_minor?: number;
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          transaction_date?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "finance_transactions_account_owner_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "finance_accounts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      habit_logs: {
        Row: {
          count: number;
          created_at: string;
          habit_id: string;
          id: string;
          log_date: string;
          note: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          created_at?: string;
          habit_id: string;
          id?: string;
          log_date: string;
          note?: string | null;
          user_id?: string;
        };
        Update: {
          count?: number;
          created_at?: string;
          habit_id?: string;
          id?: string;
          log_date?: string;
          note?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_owner_fkey";
            columns: ["habit_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      habits: {
        Row: {
          archived_at: string | null;
          color: string | null;
          created_at: string;
          days_of_week: number[] | null;
          description: string | null;
          frequency: string;
          id: string;
          name: string;
          sort_order: number;
          target_count: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          color?: string | null;
          created_at?: string;
          days_of_week?: number[] | null;
          description?: string | null;
          frequency?: string;
          id?: string;
          name: string;
          sort_order?: number;
          target_count?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          color?: string | null;
          created_at?: string;
          days_of_week?: number[] | null;
          description?: string | null;
          frequency?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          target_count?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      learning_items: {
        Row: {
          completed_units: number;
          created_at: string;
          id: string;
          item_type: string;
          notes: string | null;
          resource_url: string | null;
          sort_order: number;
          status: string;
          target_date: string | null;
          title: string;
          total_units: number | null;
          unit_label: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_units?: number;
          created_at?: string;
          id?: string;
          item_type: string;
          notes?: string | null;
          resource_url?: string | null;
          sort_order?: number;
          status?: string;
          target_date?: string | null;
          title: string;
          total_units?: number | null;
          unit_label?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_units?: number;
          created_at?: string;
          id?: string;
          item_type?: string;
          notes?: string | null;
          resource_url?: string | null;
          sort_order?: number;
          status?: string;
          target_date?: string | null;
          title?: string;
          total_units?: number | null;
          unit_label?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      learning_sessions: {
        Row: {
          created_at: string;
          id: string;
          learning_item_id: string;
          minutes: number;
          notes: string | null;
          session_date: string;
          units_completed: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          learning_item_id: string;
          minutes: number;
          notes?: string | null;
          session_date: string;
          units_completed?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          learning_item_id?: string;
          minutes?: number;
          notes?: string | null;
          session_date?: string;
          units_completed?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_sessions_item_owner_fkey";
            columns: ["learning_item_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learning_items";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      planner_time_blocks: {
        Row: {
          block_date: string;
          category: string;
          created_at: string;
          end_minutes: number;
          id: string;
          notes: string | null;
          start_minutes: number;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          block_date: string;
          category?: string;
          created_at?: string;
          end_minutes: number;
          id?: string;
          notes?: string | null;
          start_minutes: number;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          block_date?: string;
          category?: string;
          created_at?: string;
          end_minutes?: number;
          id?: string;
          notes?: string | null;
          start_minutes?: number;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          ai_daily_limit: number;
          created_at: string;
          default_currency: string;
          display_name: string | null;
          id: string;
          timezone: string;
          updated_at: string;
          week_starts_on: number;
        };
        ComputedFields: never;
        Insert: {
          ai_daily_limit?: number;
          created_at?: string;
          default_currency?: string;
          display_name?: string | null;
          id: string;
          timezone?: string;
          updated_at?: string;
          week_starts_on?: number;
        };
        Update: {
          ai_daily_limit?: number;
          created_at?: string;
          default_currency?: string;
          display_name?: string | null;
          id?: string;
          timezone?: string;
          updated_at?: string;
          week_starts_on?: number;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          completed_at: string | null;
          created_at: string;
          due_date: string | null;
          id: string;
          notes: string | null;
          priority: number;
          sort_order: number;
          source: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          notes?: string | null;
          priority?: number;
          sort_order?: number;
          source?: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          notes?: string | null;
          priority?: number;
          sort_order?: number;
          source?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _sync_finance_recurring_for_date: {
        Args: { p_local_today: string; p_user_id: string };
        Returns: number;
      };
      confirm_finance_recurring_occurrence: {
        Args: { p_occurrence_id: string };
        Returns: {
          occurrence_id: string;
          status: string;
          transaction_id: string;
        }[];
      };
      consume_ai_daily_quota: {
        Args: Record<PropertyKey, never>;
        Returns: {
          allowed: boolean;
          daily_limit: number;
          remaining_count: number;
          usage_date: string;
          used_count: number;
        }[];
      };
      finance_next_occurrence_on_or_after: {
        Args: { p_frequency: string; p_min_date: string; p_start_date: string };
        Returns: string;
      };
      finance_resolve_user_local_date: { Args: { p_user_id: string }; Returns: string };
      get_finance_account_summaries: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          currency: string;
          current_balance_minor: string;
          opening_balance_minor: string;
          total_expense_minor: string;
          total_income_minor: string;
          transaction_count: string;
        }[];
      };
      get_finance_monthly_category_totals: {
        Args: { p_month_end: string; p_month_start: string };
        Returns: {
          category: string;
          currency: string;
          total_expense_minor: string;
          transaction_count: string;
        }[];
      };
      get_finance_monthly_currency_totals: {
        Args: { p_month_end: string; p_month_start: string };
        Returns: {
          currency: string;
          net_minor: string;
          total_expense_minor: string;
          total_income_minor: string;
          transaction_count: string;
        }[];
      };
      get_finance_monthly_trends: {
        Args: { p_range_end: string; p_range_start: string };
        Returns: {
          bucket_month: string;
          currency: string;
          net_minor: string;
          total_expense_minor: string;
          total_income_minor: string;
          transaction_count: string;
        }[];
      };
      skip_finance_recurring_occurrence: {
        Args: { p_occurrence_id: string };
        Returns: {
          occurrence_id: string;
          status: string;
        }[];
      };
      sync_due_finance_recurring_occurrences: { Args: Record<PropertyKey, never>; Returns: number };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
