-- Add dash_url column to films for DASH manifest pointer (P2)
-- Pointer-flip promotion sets both video_url (HLS) and dash_url (DASH) in one transaction.

ALTER TABLE films ADD COLUMN IF NOT EXISTS dash_url TEXT;