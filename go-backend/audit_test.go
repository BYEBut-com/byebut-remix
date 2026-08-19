package main

import (
	"crypto/aes"
	"crypto/rand"
	"encoding/hex"
	"testing"
	"time"
)

/**
 * Tests for Audit Log Encryption/Decryption
 *
 * Tests cover:
 * - Encryption key generation
 * - Audit entry encryption
 * - Integrity verification
 * - Decryption accuracy
 * - Error handling
 */

func TestEncryptionKeyGeneration(t *testing.T) {
	// Generate 256-bit key for AES-256
	keyMaterial := make([]byte, 32)
	_, err := rand.Read(keyMaterial)

	if err != nil {
		t.Fatalf("Failed to generate random key: %v", err)
	}

	if len(keyMaterial) != 32 {
		t.Errorf("Expected 32-byte key, got %d", len(keyMaterial))
	}

	// Verify it can create a cipher
	block, err := aes.NewCipher(keyMaterial)
	if err != nil {
		t.Fatalf("Failed to create cipher with generated key: %v", err)
	}

	if block.BlockSize() != 16 {
		t.Errorf("Expected block size 16, got %d", block.BlockSize())
	}
}

func TestAuditEntryEncryption(t *testing.T) {
	// Setup
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	entry := &AuditLogEntry{
		ID:              "test-123",
		OrganizationID:  "org-456",
		UserID:          "user-789",
		Action:          "view_report",
		ResourceType:    "report",
		ResourceID:      "report-001",
		IPAddress:       "192.168.1.1",
		UserAgent:       "Mozilla/5.0...",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "confidential",
		Metadata:        map[string]interface{}{"key": "value"},
	}

	// Encrypt
	err := EncryptAuditEntry(entry, keyMaterial)
	if err != nil {
		t.Fatalf("Failed to encrypt audit entry: %v", err)
	}

	// Verify encryption occurred
	if entry.EncryptedContent == "" {
		t.Error("EncryptedContent is empty after encryption")
	}

	if entry.EncryptionIV == "" {
		t.Error("EncryptionIV is empty after encryption")
	}

	if entry.ContentHash == "" {
		t.Error("ContentHash is empty after encryption")
	}

	// Verify IVs are different each time (truly random)
	entry2 := &AuditLogEntry{
		ID:              "test-124",
		OrganizationID:  "org-456",
		UserID:          "user-789",
		Action:          "view_report",
		ResourceType:    "report",
		ResourceID:      "report-001",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "confidential",
	}

	EncryptAuditEntry(entry2, keyMaterial)

	if entry.EncryptionIV == entry2.EncryptionIV {
		t.Error("IVs should be different for different encryptions")
	}
}

func TestAuditEntryDecryption(t *testing.T) {
	// Setup
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	originalEntry := &AuditLogEntry{
		ID:              "test-decrypt-1",
		OrganizationID:  "org-456",
		UserID:          "user-789",
		Action:          "download_report",
		ResourceType:    "report",
		ResourceID:      "report-002",
		IPAddress:       "10.0.0.1",
		UserAgent:       "Chrome/120.0",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "restricted",
		Metadata:        map[string]interface{}{"sensitive": "data"},
	}

	// Encrypt
	err := EncryptAuditEntry(originalEntry, keyMaterial)
	if err != nil {
		t.Fatalf("Encryption failed: %v", err)
	}

	// Store encrypted data
	encryptedContent := originalEntry.EncryptedContent
	encryptionIV := originalEntry.EncryptionIV
	contentHash := originalEntry.ContentHash

	// Decrypt
	decryptedData, err := DecryptAuditEntry(originalEntry, keyMaterial)
	if err != nil {
		t.Fatalf("Decryption failed: %v", err)
	}

	if len(decryptedData) == 0 {
		t.Error("Decrypted data is empty")
	}

	// Verify encryption was preserved
	if originalEntry.EncryptedContent != encryptedContent {
		t.Error("Encrypted content should not be modified")
	}

	if originalEntry.EncryptionIV != encryptionIV {
		t.Error("IV should not be modified")
	}

	if originalEntry.ContentHash != contentHash {
		t.Error("Content hash should not be modified")
	}
}

func TestIntegrityVerification(t *testing.T) {
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	entry := &AuditLogEntry{
		ID:              "test-integrity",
		OrganizationID:  "org-123",
		Action:          "test_action",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "public",
	}

	// Encrypt
	EncryptAuditEntry(entry, keyMaterial)

	// Try to decrypt - should succeed
	_, err := DecryptAuditEntry(entry, keyMaterial)
	if err != nil {
		t.Fatalf("Decryption should succeed with original key: %v", err)
	}

	// Tamper with hash
	originalHash := entry.ContentHash
	entry.ContentHash = "tamperedvalue"

	// Try to decrypt - should fail
	_, err = DecryptAuditEntry(entry, keyMaterial)
	if err == nil {
		t.Error("Decryption should fail when hash is tampered")
	}

	// Restore hash and tamper with ciphertext instead
	entry.ContentHash = originalHash
	encryptedBytes, _ := hex.DecodeString(entry.EncryptedContent)
	if len(encryptedBytes) > 10 {
		encryptedBytes[5] ^= 0xFF // Flip bits in middle of ciphertext
		entry.EncryptedContent = hex.EncodeToString(encryptedBytes)

		_, err = DecryptAuditEntry(entry, keyMaterial)
		if err == nil {
			t.Error("Decryption should fail when ciphertext is tampered")
		}
	}
}

func TestDecryptionWithWrongKey(t *testing.T) {
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	entry := &AuditLogEntry{
		ID:              "test-wrong-key",
		OrganizationID:  "org-123",
		Action:          "test_action",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "public",
	}

	EncryptAuditEntry(entry, keyMaterial)

	// Generate different key
	wrongKeyMaterial := make([]byte, 32)
	rand.Read(wrongKeyMaterial)

	// Try to decrypt with wrong key
	_, err := DecryptAuditEntry(entry, wrongKeyMaterial)
	// Decryption won't fail, but hash verification should
	if err == nil {
		t.Error("Decryption or hash verification should fail with wrong key")
	}
}

func TestComplianceLevelStorage(t *testing.T) {
	level := &ComplianceLevel{
		ID:    "test-gdpr",
		Level: "gdpr",
		Description: "GDPR compliance configuration",
		Config: AuditConfig{
			CollectIPAddress:    true,
			CollectGeolocation:  true,
			DataRetentionDays:   90,
			EncryptionAlgorithm: "AES-256-GCM",
			RedactPII:           false,
			AuditLogRetention:   "1_year",
			RequireConsent:      true,
		},
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}

	// Note: These would only work with a real database connection
	// For unit tests, we're just verifying the structure
	if level.Level != "gdpr" {
		t.Error("Compliance level should be gdpr")
	}

	if !level.Config.CollectIPAddress {
		t.Error("GDPR should collect IP address")
	}

	if level.Config.DataRetentionDays != 90 {
		t.Error("GDPR should have 90 day retention")
	}
}

func TestEncryptionKeyRotation(t *testing.T) {
	// Generate first key
	key1Material := make([]byte, 32)
	rand.Read(key1Material)

	entry := &AuditLogEntry{
		ID:              "test-rotation",
		OrganizationID:  "org-123",
		Action:          "test",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "public",
	}

	// Encrypt with first key
	EncryptAuditEntry(entry, key1Material)
	encryptedWithKey1 := entry.EncryptedContent

	// Generate second key
	key2Material := make([]byte, 32)
	rand.Read(key2Material)

	// Re-encrypt with second key
	originalHash := entry.ContentHash
	originalIV := entry.EncryptionIV
	EncryptAuditEntry(entry, key2Material)

	// Verify encryption changed
	if entry.EncryptedContent == encryptedWithKey1 {
		t.Error("Re-encryption with different key should produce different ciphertext")
	}

	// But IV should be different (new random value)
	if entry.EncryptionIV == originalIV {
		t.Error("New encryption should generate new IV")
	}

	// Hash might be same (content is same)
	if entry.ContentHash != originalHash {
		t.Error("Content hash should remain same for same content")
	}
}

func BenchmarkEncryption(b *testing.B) {
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	entry := &AuditLogEntry{
		ID:              "bench-123",
		OrganizationID:  "org-456",
		Action:          "test_action",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "public",
		Metadata:        map[string]interface{}{"data": "value"},
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		EncryptAuditEntry(entry, keyMaterial)
	}
}

func BenchmarkDecryption(b *testing.B) {
	keyMaterial := make([]byte, 32)
	rand.Read(keyMaterial)

	entry := &AuditLogEntry{
		ID:              "bench-456",
		OrganizationID:  "org-789",
		Action:          "test_action",
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "public",
	}

	EncryptAuditEntry(entry, keyMaterial)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		DecryptAuditEntry(entry, keyMaterial)
	}
}
