-- Add missing filepath column to proposals table
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS filepath VARCHAR(500);
