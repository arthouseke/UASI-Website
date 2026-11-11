import type { ExtraItem } from '../media';

export type FilmStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'published';
export type FilmVisibility = 'public' | 'private' | 'unlisted';
export type UserRole = 'admin' | 'creator' | 'subscriber';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string; avatar_url: string | null; role: UserRole; is_creator: boolean; is_admin: boolean; super_admin: boolean; bio: string; mpesa_phone: string; payout_method: string; bank_name: string | null; bank_account_name: string | null; bank_account_number: string | null; kra_pin: string | null; notification_prefs: Record<string, unknown>; gender: string; date_of_birth: string; country: string; created_at: string; updated_at: string };
        Insert: { id: string; display_name?: string; avatar_url?: string | null; role?: UserRole; is_creator?: boolean; is_admin?: boolean; super_admin?: boolean; bio?: string; gender?: string; date_of_birth?: string; country?: string };
        Update: { display_name?: string; avatar_url?: string | null; role?: UserRole; is_creator?: boolean; is_admin?: boolean; super_admin?: boolean; bio?: string; mpesa_phone?: string; payout_method?: string; bank_name?: string | null; bank_account_name?: string | null; bank_account_number?: string | null; kra_pin?: string | null; notification_prefs?: Record<string, unknown>; gender?: string; date_of_birth?: string; country?: string };
      };
      films: {
        Row: { id: number; title: string; slug: string; year: string; genres: string[]; language: string | null; origin_country: string | null; tagline: string | null; synopsis: string | null; runtime: number | null; studio: string | null; movement: string | null; festivals: string[]; awards: string | null; mood: string[]; themes: string[]; availability: string; rating: string | null; resolution: string | null; audio: string | null; poster_url: string | null; poster_promo_url: string | null; hero_url: string | null; landscape_poster_url: string | null; landscape_promo_url: string | null; backdrop_urls: string[]; frames: string[]; active_frame_index: number; extras: ExtraItem[]; arthouse: boolean; film_type: string | null; filmmaker_notes: string | null; curator_note: string | null; bts: string[]; original_title: string | null; movie_file_url: string | null; video_url: string | null; dash_url: string | null; source_url: string | null; trailer_url: string | null; status: FilmStatus; visibility: FilmVisibility; views: number; earnings: number; creator_id: string | null; published_at: string | null; release_at: string | null; is_debut: boolean; metadata: Record<string, unknown>; distribution_model: string | null; premiere_date: string | null; streaming_date: string | null; distribution_countries: string[]; distribution_countries_mode: 'include' | 'exclude'; needs_attention_at: string | null; needs_attention_reason: string | null; needs_attention_cleared_at: string | null; created_at: string; updated_at: string };
        Insert: { title: string; slug: string; year?: string; status?: FilmStatus; visibility?: FilmVisibility; creator_id?: string | null; genres?: string[]; mood?: string[]; themes?: string[]; festivals?: string[]; bts?: string[]; backdrop_urls?: string[]; poster_promo_url?: string | null; landscape_promo_url?: string | null; frames?: string[]; active_frame_index?: number; extras?: ExtraItem[]; metadata?: Record<string, unknown>; source_url?: string | null };
        Update: { title?: string; slug?: string; year?: string; status?: FilmStatus; visibility?: FilmVisibility; views?: number; earnings?: number; genres?: string[]; synopsis?: string | null; poster_url?: string | null; poster_promo_url?: string | null; hero_url?: string | null; landscape_poster_url?: string | null; landscape_promo_url?: string | null; frames?: string[]; active_frame_index?: number; extras?: ExtraItem[]; curator_note?: string | null; metadata?: Record<string, unknown>; movie_file_url?: string | null; video_url?: string | null; dash_url?: string | null; source_url?: string | null; release_at?: string | null; needs_attention_at?: string | null; needs_attention_reason?: string | null; needs_attention_cleared_at?: string | null; distribution_countries?: string[]; distribution_countries_mode?: 'include' | 'exclude' };
      };
      submissions: {
        Row: { id: number; film_id: number; submitter_id: string; reviewer_id: string | null; status: string; rejection_reason: string | null; rejection_notes: string | null; required_changes: string[]; reviewed_at: string | null; created_at: string; updated_at: string };
        Insert: { film_id: number; submitter_id: string; status?: string };
        Update: { status?: string; reviewer_id?: string; rejection_reason?: string; rejection_notes?: string; required_changes?: string[]; reviewed_at?: string };
      };
      creator_applications: {
        Row: { id: number; user_id: string; status: string; reviewer_id: string | null; review_note: string | null; reviewed_at: string | null; created_at: string };
        Insert: { user_id: string; status?: string };
        Update: { status?: string; reviewer_id?: string; review_note?: string; reviewed_at?: string };
      };
      collections: {
        Row: { id: number; name: string; slug: string; description: string; cover_url: string | null; is_featured: boolean; created_at: string; updated_at: string };
        Insert: { name: string; slug: string; description?: string; is_featured?: boolean };
        Update: { name?: string; slug?: string; description?: string; is_featured?: boolean };
      };
      film_collections: {
        Row: { film_id: number; collection_id: number; position: number };
        Insert: { film_id: number; collection_id: number; position?: number };
      };
      editorial_sections: {
        Row: { id: number; key: string; title: string; section_type: string; meta: Record<string, unknown>; film_ids: number[]; enabled: boolean; sort_order: number; created_at: string; updated_at: string };
        Insert: { key: string; title: string; section_type?: string; meta?: Record<string, unknown>; film_ids?: number[]; enabled?: boolean; sort_order?: number };
        Update: { key?: string; title?: string; section_type?: string; meta?: Record<string, unknown>; film_ids?: number[]; enabled?: boolean; sort_order?: number };
      };
      articles: {
        Row: { id: number; title: string; subtitle: string; type: string; author: string; body: string[]; hero_image: string | null; featured: boolean; issue: number; read_time: string | null; related_film_id: number | null; published: boolean; published_at: string | null; created_at: string; updated_at: string };
        Insert: { title: string; subtitle?: string; type?: string; author?: string; body?: string[]; hero_image?: string | null; featured?: boolean; issue?: number; read_time?: string | null; related_film_id?: number | null; published?: boolean; published_at?: string | null };
        Update: { title?: string; subtitle?: string; type?: string; author?: string; body?: string[]; hero_image?: string | null; featured?: boolean; issue?: number; read_time?: string | null; related_film_id?: number | null; published?: boolean; published_at?: string | null };
      };
      subscriptions: {
        Row: { id: string; user_id: string; stripe_subscription_id: string | null; mpesa_transaction_id: string | null; status: string; plan: string; amount: number; currency: string; current_period_start: string; current_period_end: string; created_at: string; updated_at: string };
        Insert: { user_id: string; plan: string; amount: number; currency?: string; current_period_end: string };
        Update: { status?: string; current_period_end?: string };
      };
      rentals: {
        Row: { id: string; user_id: string; film_id: number; stripe_payment_id: string | null; mpesa_transaction_id: string | null; amount: number; currency: string; expires_at: string; created_at: string };
        Insert: { user_id: string; film_id: number; amount: number; currency?: string; expires_at: string };
      };
      payouts: {
        Row: { id: number; user_id: string; period_start: string; period_end: string; pool_earnings: number; rental_revenue: number; refund_adjustments: number; platform_fees: number; streaming_earnings_ksh: number; prorated_earnings_ksh: number; coverage_pct: number | null; total_amount: number; status: string; paid_at: string | null; created_at: string; updated_at: string };
        Insert: { user_id: string; period_start: string; period_end: string; total_amount: number; streaming_earnings_ksh?: number; prorated_earnings_ksh?: number; coverage_pct?: number | null };
        Update: { status?: string; paid_at?: string; total_amount?: number };
      };
      analytics_events: {
        Row: { id: number; film_id: number; user_id: string | null; session_id: string; event_type: string; metadata: Record<string, unknown>; created_at: string };
        Insert: { film_id: number; session_id: string; event_type: string; user_id?: string | null; metadata?: Record<string, unknown> };
      };
      film_plays: {
        Row: { id: number; film_id: number; user_id: string | null; session_id: string; watched_at: string };
        Insert: { film_id: number; session_id: string; user_id?: string | null };
        Update: { user_id?: string | null };
      };
      /**
       * Member watch state. Written only by POST /api/studio/playback through the
       * `record_watch_progress` RPC (service role); read by Continue Watching,
       * the taste row, the profile's watched list and the player's resume.
       * `position_seconds` is the resume point (monotonic within one viewing
       * session, overwritten by the next), `progress` is 0–100 and never
       * decreases for a member (the RPC takes GREATEST of the two).
       */
      watch_history: {
        Row: { id: string; user_id: string; film_id: number; progress: number; position_seconds: number; watched_at: string };
        Insert: { user_id: string; film_id: number; progress?: number; position_seconds?: number; watched_at?: string };
        Update: { progress?: number; position_seconds?: number; watched_at?: string };
      };
      watchlist: {
        Row: { id: string; user_id: string; film_id: number; created_at: string };
        Insert: { user_id: string; film_id: number; created_at?: string };
        Update: Record<string, never>;
      };
      qualifying_views: {
        Row: { id: number; creator_id: string | null; film_id: number; user_id: string | null; session_id: string; completion_pct: number; payout_whole_ksh: number; watched_at: string };
        Insert: { creator_id?: string | null; film_id: number; session_id: string; completion_pct: number; payout_whole_ksh: number; user_id?: string | null };
        Update: { creator_id?: string | null; completion_pct?: number; payout_whole_ksh?: number };
      };
      payout_config: {
        Row: { id: number; published_rate_ksh: number; proration_trigger_pct: number; creator_pool_pct: number; coverage_pct: number | null; updated_at: string };
        Insert: { id?: number; published_rate_ksh?: number; proration_trigger_pct?: number; creator_pool_pct?: number; coverage_pct?: number | null };
        Update: { published_rate_ksh?: number; proration_trigger_pct?: number; creator_pool_pct?: number; coverage_pct?: number | null };
      };
      people: {
        Row: {
          id: number; name: string; bio: string; photo_url: string | null; created_at: string;
          known_for_department: string | null; birthday: string | null; deathday: string | null;
          place_of_birth: string | null; also_known_as: string[]; homepage: string | null;
          tmdb_id: number | null; imdb_id: string | null;
        };
        Insert: {
          name: string; bio?: string; photo_url?: string | null;
          known_for_department?: string | null; birthday?: string | null; deathday?: string | null;
          place_of_birth?: string | null; also_known_as?: string[]; homepage?: string | null;
          tmdb_id?: number | null; imdb_id?: string | null;
        };
        Update: {
          name?: string; bio?: string; photo_url?: string | null;
          known_for_department?: string | null; birthday?: string | null; deathday?: string | null;
          place_of_birth?: string | null; also_known_as?: string[]; homepage?: string | null;
          tmdb_id?: number | null; imdb_id?: string | null;
        };
      };
      film_crew: {
        Row: { id: number; film_id: number; person_id: number; role: string };
        Insert: { film_id: number; person_id: number; role: string };
        Update: { film_id?: number; person_id?: number; role?: string };
      };
      film_cast: {
        Row: { id: number; film_id: number; person_id: number; character_name: string; billing_order: number };
        Insert: { film_id: number; person_id: number; character_name?: string; billing_order?: number };
        Update: { character_name?: string; billing_order?: number };
      };
      transcode_jobs: {
        Row: { id: number; film_id: number; status: string; source_url: string | null; preset: string; worker_id: string | null; error: string | null; stage: string | null; stage_label: string | null; stage_pct: number | null; total_pct: number | null; started_at: string | null; finished_at: string | null; created_at: string; updated_at: string };
        Insert: { film_id: number; status?: string; source_url?: string | null; preset?: string; worker_id?: string | null; error?: string | null };
        Update: { status?: string; source_url?: string | null; preset?: string; worker_id?: string | null; error?: string | null; stage?: string | null; stage_label?: string | null; stage_pct?: number | null; total_pct?: number | null; started_at?: string | null; finished_at?: string | null; updated_at?: string };
      };
      film_assets: {
        Row: { id: number; film_id: number; kind: string; codec: string | null; bit_depth: number | null; width: number | null; height: number | null; fps: number | null; bitrate_kbps: number | null; pix_fmt: string | null; color_primaries: string | null; color_transfer: string | null; color_space: string | null; color_range: string | null; hdr: boolean; audio_codec: string | null; audio_channels: number | null; audio_sample_rate: number | null; audio_bitrate_kbps: number | null; container: string | null; duration_sec: number | null; file_size: number | null; sha256: string | null; url: string | null; metadata: Record<string, unknown>; created_at: string };
        Insert: { film_id: number; kind: string; codec?: string | null; bit_depth?: number | null; width?: number | null; height?: number | null; fps?: number | null; bitrate_kbps?: number | null; pix_fmt?: string | null; color_primaries?: string | null; color_transfer?: string | null; color_space?: string | null; color_range?: string | null; hdr?: boolean; audio_codec?: string | null; audio_channels?: number | null; audio_sample_rate?: number | null; audio_bitrate_kbps?: number | null; container?: string | null; duration_sec?: number | null; file_size?: number | null; sha256?: string | null; url?: string | null; metadata?: Record<string, unknown> };
        Update: { kind?: string; codec?: string | null; bit_depth?: number | null; width?: number | null; height?: number | null; fps?: number | null; bitrate_kbps?: number | null; pix_fmt?: string | null; color_primaries?: string | null; color_transfer?: string | null; color_space?: string | null; color_range?: string | null; hdr?: boolean; audio_codec?: string | null; audio_channels?: number | null; audio_sample_rate?: number | null; audio_bitrate_kbps?: number | null; container?: string | null; duration_sec?: number | null; file_size?: number | null; sha256?: string | null; url?: string | null; metadata?: Record<string, unknown> };
      };
      admin_permissions: {
        Row: { user_id: string; permission_key: string; granted_by: string | null; granted_at: string };
        Insert: { user_id: string; permission_key: string; granted_by?: string | null };
        Update: { permission_key?: string; granted_by?: string | null };
      };
      audit_log: {
        Row: { id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; detail: Record<string, unknown>; created_at: string };
        Insert: { actor_id?: string | null; action: string; entity: string; entity_id?: string | null; detail?: Record<string, unknown> };
        Update: { actor_id?: string | null; action?: string; entity?: string; entity_id?: string | null; detail?: Record<string, unknown> };
      };
    };
    Functions: {
      search_films: { Args: { query: string }; Returns: Database['public']['Tables']['films']['Row'][] };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_creator: { Args: Record<string, never>; Returns: boolean };
      is_super_admin: { Args: Record<string, never>; Returns: boolean };
      has_admin_permission: { Args: { key: string }; Returns: boolean };
      claim_transcode_job: { Args: { worker: string }; Returns: Database['public']['Tables']['transcode_jobs']['Row'][] };
      /**
       * The single writer of `watch_history`. Service-role only (EXECUTE is
       * revoked from anon/authenticated) — the player reports to
       * POST /api/studio/playback and the server does the bookkeeping.
       * `progress` is clamped 0–100 and stored as GREATEST(existing, new) so a
       * rewind or a rewatch can never lower the bar.
       */
      record_watch_progress: {
        Args: { p_user_id: string; p_film_id: number; p_progress: number; p_position_seconds: number };
        Returns: null;
      };
    };
  };
}
