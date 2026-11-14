-- Drop data_exports table to recreate with correct structure
DROP TABLE IF EXISTS data_exports CASCADE;
DROP FUNCTION IF EXISTS update_data_exports_updated_at();
DROP FUNCTION IF EXISTS update_data_exports_status_timestamps();