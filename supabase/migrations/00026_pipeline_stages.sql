-- 00026_pipeline_stages.sql
-- Multi-stage transcode pipeline: budget tracking, preset selection, stage completion tracking
--
-- New table:
--   storage_budget: single-row counter of R2 usage against 9GB free-tier cap
--
-- Extensions:
--   film_assets: source metadata fields for detail page display + preset decisions
--   transcode_jobs: preset tracking, budget validation, stage completion flags

-- ============================================================================
-- Storage budget tracking (spec 0.6)
-- ============================================================================
CREATE TABLE IF NOT EXISTS storage_budget (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  used_bytes BIGINT NOT NULL DEFAULT 0,
  cap_bytes BIGINT NOT NULL DEFAULT 9663676416, -- 9 GiB effective cap (10GB - 1GB headroom)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT single_row CHECK (id = 1)
);

INSERT INTO storage_budget (id) VALUES (1) ON CONFLICT DO NOTHING;

-- ============================================================================
-- film_assets: source metadata + detail page fields (spec 0.3, 0.4)
-- ============================================================================
ALTER TABLE film_assets
  ADD COLUMN IF NOT EXISTS source_width INT,
  ADD COLUMN IF NOT EXISTS source_height INT,
  ADD COLUMN IF NOT EXISTS resolution_label TEXT, -- '4K UHD' | '1080p HD' | '720p HD' | 'SD'
  ADD COLUMN IF NOT EXISTS runtime_seconds NUMERIC,
  ADD COLUMN IF NOT EXISTS aspect_ratio TEXT, -- '2.39:1', '16:9', etc.
  ADD COLUMN IF NOT EXISTS frame_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS pix_fmt TEXT,
  ADD COLUMN IF NOT EXISTS source_bit_depth SMALLINT,
  ADD COLUMN IF NOT EXISTS color_primaries TEXT,
  ADD COLUMN IF NOT EXISTS color_transfer TEXT,
  ADD COLUMN IF NOT EXISTS color_space TEXT,
  ADD COLUMN IF NOT EXISTS hdr_format TEXT, -- 'sdr' | 'hdr10' | 'hlg'
  ADD COLUMN IF NOT EXISTS source_bitrate_kbps INT,
  ADD COLUMN IF NOT EXISTS audio_channels SMALLINT,
  ADD COLUMN IF NOT EXISTS audio_channel_layout TEXT,
  ADD COLUMN IF NOT EXISTS audio_label TEXT, -- 'Mono' | 'Stereo' | '5.1 Surround' | '7.1 Surround'
  ADD COLUMN IF NOT EXISTS encode_preset TEXT, -- 'premium' | 'standard' | 'compact'
  ADD COLUMN IF NOT EXISTS preset_downgraded BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS preset_decision JSONB, -- full decision log when downgrade/rejection occurs
  ADD COLUMN IF NOT EXISTS manifest_url TEXT, -- HLS master playlist (Stage 5)
  ADD COLUMN IF NOT EXISTS dash_manifest_url TEXT, -- DASH manifest (Stage 5)
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ; -- when promoted to live

-- ============================================================================
-- transcode_jobs: preset tracking, budget validation, stage completion (spec 0.6)
-- ============================================================================
ALTER TABLE transcode_jobs
  ADD COLUMN IF NOT EXISTS requested_preset TEXT NOT NULL DEFAULT 'premium',
  ADD COLUMN IF NOT EXISTS selected_preset TEXT,
  ADD COLUMN IF NOT EXISTS suggested_preset TEXT, -- when pending_manual_review
  ADD COLUMN IF NOT EXISTS estimated_bytes BIGINT, -- Stage 0 projection
  ADD COLUMN IF NOT EXISTS actual_bytes BIGINT, -- Stage 4 measurement
  ADD COLUMN IF NOT EXISTS probe_metadata JSONB, -- raw ffprobe JSON for debugging/reprocessing
  ADD COLUMN IF NOT EXISTS stage0_status TEXT, -- 'complete' when Stage 0 done
  ADD COLUMN IF NOT EXISTS stage1_status TEXT, -- 'complete' when Stage 1 done
  ADD COLUMN IF NOT EXISTS stage2_status TEXT, -- 'complete' when Stage 2 done
  ADD COLUMN IF NOT EXISTS stage3_status TEXT, -- 'complete' when Stage 3 done
  ADD COLUMN IF NOT EXISTS stage4_status TEXT; -- 'complete' when Stage 4 done

-- New terminal/intermediate statuses (spec 0.2, 0.5, 4.8, 5.9):
--   probing              Stage 0 in progress
--   queued_for_encode    Stage 0 complete, ready for Stages 1/2/3
--   rejected_budget      No preset fits remaining budget (terminal)
--   pending_manual_review Downgrade required, waiting for admin approval (terminal until manually advanced)
--   stage123_complete    Stages 1/2/3 all done, ready for Stage 4
--   stage4_complete      Stage 4 done, ready for Stage 5
--   promoted             Stage 5 done, film is live (terminal success)
--   failed_budget_overshoot Stage 4 actual bytes exceeded budget (terminal)
--   failed_stage0 through failed_stage4 (terminal failures)

-- Backfill note: Existing 'done' jobs stay as-is; new pipeline uses 'promoted' for completion.
