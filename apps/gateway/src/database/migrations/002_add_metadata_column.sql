-- Add metadata column to records table for storing conversion details
ALTER TABLE records 
ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Create index on metadata for faster queries
CREATE INDEX IF NOT EXISTS idx_records_metadata ON records USING GIN (metadata);

-- Create index on record_type for filtering
CREATE INDEX IF NOT EXISTS idx_records_type ON records (record_type);

COMMENT ON COLUMN records.metadata IS 'Stores additional metadata about the record including document type, OCR results, validation status, etc.';