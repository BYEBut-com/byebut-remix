-- Drop verification_codes table to recreate with correct structure
DROP TABLE IF EXISTS verification_codes CASCADE;
DROP FUNCTION IF EXISTS generate_verification_code(VARCHAR(255), VARCHAR(50), VARCHAR(255), UUID, VARCHAR(45), TEXT);
DROP FUNCTION IF EXISTS verify_code(VARCHAR(255), VARCHAR(10), VARCHAR(50));
DROP FUNCTION IF EXISTS update_verification_codes_updated_at();