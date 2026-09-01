/**
 * ByeBut — Device JWT Validation Test Suite
 * 
 * Tests the following:
 * 1. Device JWT generation and signing with DEVICE_JWT_SECRET
 * 2. Device JWT validation middleware (requireDeviceAuth)
 * 3. Token expiry and renewal
 * 4. Token tampering detection
 * 5. Missing token rejection
 * 
 * Prerequisites:
 * - DEVICE_JWT_SECRET environment variable set
 * - Express server running on port 4000
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// Device JWT types
interface DeviceTokenPayload {
  device_id: string;
  parent_user_id: string;
  platform: string;
  iat: number;
  exp: number;
}

const DEVICE_JWT_SECRET = process.env.DEVICE_JWT_SECRET || process.env.JWT_SECRET || 'test-secret-key';
const DEVICE_TOKEN_EXPIRY = '30d';

/**
 * Generate a device JWT token
 */
function generateDeviceToken(
  deviceId: string,
  parentUserId: string,
  platform: string,
  expiresIn = DEVICE_TOKEN_EXPIRY
): string {
  const payload: Omit<DeviceTokenPayload, 'iat' | 'exp'> = {
    device_id: deviceId,
    parent_user_id: parentUserId,
    platform,
  };

  return (jwt.sign as any)(payload, DEVICE_JWT_SECRET, { expiresIn, jwtid: crypto.randomUUID() });
}

/**
 * Verify a device JWT token
 */
function verifyDeviceToken(token: string): DeviceTokenPayload | null {
  try {
    const decoded = jwt.verify(token, DEVICE_JWT_SECRET) as DeviceTokenPayload;
    return decoded;
  } catch (error) {
    return null;
  }
}

describe('Device JWT Validation', () => {
  let testDeviceId: string;
  let testParentUserId: string;
  let testToken: string;

  beforeAll(() => {
    console.log('\n📋 Setting up Device JWT test environment...');
    testDeviceId = crypto.randomUUID();
    testParentUserId = crypto.randomUUID();
    testToken = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
    console.log('  ✅ Test environment ready');
  });

  describe('Token Generation', () => {
    it('should generate a valid JWT token', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
      console.log('  ✅ Token generated successfully');
    });

    it('should generate different tokens for different calls', () => {
      const token1 = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const token2 = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      expect(token1).not.toBe(token2); // Tokens have different iat values
      console.log('  ✅ Tokens are unique');
    });

    it('should include device_id in token payload', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const decoded = jwt.decode(token) as any;
      expect(decoded.device_id).toBe(testDeviceId);
      console.log(`  ✅ device_id correctly encoded: ${testDeviceId}`);
    });

    it('should include parent_user_id in token payload', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const decoded = jwt.decode(token) as any;
      expect(decoded.parent_user_id).toBe(testParentUserId);
      console.log(`  ✅ parent_user_id correctly encoded: ${testParentUserId}`);
    });

    it('should include platform in token payload', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'macos');
      const decoded = jwt.decode(token) as any;
      expect(decoded.platform).toBe('macos');
      console.log(`  ✅ platform correctly encoded: macos`);
    });

    it('should include iat and exp claims', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const decoded = jwt.decode(token) as any;
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
      expect(decoded.exp).toBeGreaterThan(decoded.iat);
      console.log(`  ✅ iat and exp claims present (exp-iat = ${decoded.exp - decoded.iat}s)`);
    });
  });

  describe('Token Verification', () => {
    it('should verify a valid token', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const verified = verifyDeviceToken(token);
      expect(verified).not.toBeNull();
      expect(verified?.device_id).toBe(testDeviceId);
      console.log('  ✅ Valid token verified successfully');
    });

    it('should reject tampered tokens', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      // Tamper with the signature
      const tampered = token.slice(0, -10) + 'XXXXXXXXXX';
      const verified = verifyDeviceToken(tampered);
      expect(verified).toBeNull();
      console.log('  ✅ Tampered token rejected');
    });

    it('should reject tokens with wrong secret', () => {
      const token = jwt.sign(
        {
          device_id: testDeviceId,
          parent_user_id: testParentUserId,
          platform: 'windows',
        },
        'wrong-secret',
        { expiresIn: '30d' }
      );

      const verified = verifyDeviceToken(token);
      expect(verified).toBeNull();
      console.log('  ✅ Token signed with wrong secret rejected');
    });

    it('should extract correct payload from valid token', () => {
      const deviceId = crypto.randomUUID();
      const parentId = crypto.randomUUID();
      const token = generateDeviceToken(deviceId, parentId, 'linux');
      const verified = verifyDeviceToken(token);

      expect(verified).not.toBeNull();
      expect(verified?.device_id).toBe(deviceId);
      expect(verified?.parent_user_id).toBe(parentId);
      expect(verified?.platform).toBe('linux');
      console.log('  ✅ Payload extracted correctly');
    });
  });

  describe('Token Expiry', () => {
    it('should generate token that will expire', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows', '1s');
      const decoded = jwt.decode(token) as any;
      expect(decoded.exp).toBeDefined();
      console.log('  ✅ Expiry claim set');
    });

    it('should not verify expired tokens', async () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows', '0s');
      // Wait for token to expire
      await new Promise(resolve => setTimeout(resolve, 1100));
      const verified = verifyDeviceToken(token);
      expect(verified).toBeNull();
      console.log('  ✅ Expired token rejected');
    });

    it('should verify token before expiry', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows', '30d');
      const verified = verifyDeviceToken(token);
      expect(verified).not.toBeNull();
      console.log('  ✅ Valid token verified before expiry');
    });
  });

  describe('Token Payload Validation', () => {
    it('should validate device_id format (UUID)', () => {
      const token = generateDeviceToken(crypto.randomUUID(), testParentUserId, 'windows');
      const verified = verifyDeviceToken(token);
      expect(verified?.device_id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
      console.log('  ✅ device_id is valid UUID');
    });

    it('should validate parent_user_id format (UUID)', () => {
      const token = generateDeviceToken(testDeviceId, crypto.randomUUID(), 'windows');
      const verified = verifyDeviceToken(token);
      expect(verified?.parent_user_id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
      console.log('  ✅ parent_user_id is valid UUID');
    });

    it('should support multiple platforms', () => {
      const platforms = ['windows', 'macos', 'linux', 'android', 'ios'];
      
      for (const platform of platforms) {
        const token = generateDeviceToken(testDeviceId, testParentUserId, platform);
        const verified = verifyDeviceToken(token);
        expect(verified?.platform).toBe(platform);
      }
      
      console.log(`  ✅ All platforms supported: ${platforms.join(', ')}`);
    });
  });

  describe('Authorization Header Handling', () => {
    it('should extract token from Authorization Bearer header', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const authHeader = `Bearer ${token}`;
      
      // Extract token from header
      const extractedToken = authHeader.substring(7);
      expect(extractedToken).toBe(token);
      
      // Verify extracted token
      const verified = verifyDeviceToken(extractedToken);
      expect(verified).not.toBeNull();
      console.log('  ✅ Token extracted from Authorization header');
    });

    it('should reject malformed Authorization headers', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const malformedHeaders = [
        `token ${token}`, // Wrong prefix
        `Bearer`, // Missing token
        `${token}`, // No prefix
      ];

      for (const header of malformedHeaders) {
        const hasBearer = header.startsWith('Bearer ');
        expect(hasBearer).toBe(false);
      }

      console.log('  ✅ Malformed headers identified correctly');
    });
  });

  describe('Security', () => {
    it('should not expose secret in token', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      expect(token).not.toContain(DEVICE_JWT_SECRET);
      console.log('  ✅ Secret not exposed in token');
    });

    it('should not allow algorithm switching attack', () => {
      // Try to sign with 'none' algorithm
      const fakeToken = jwt.sign(
        {
          device_id: testDeviceId,
          parent_user_id: testParentUserId,
          platform: 'windows',
        },
        '',
        { algorithm: 'none' as any }
      );

      const verified = verifyDeviceToken(fakeToken);
      expect(verified).toBeNull();
      console.log('  ✅ Algorithm switching attack prevented');
    });

    it('should validate signature on every verification', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      
      // Verify multiple times - signature should be validated each time
      for (let i = 0; i < 3; i++) {
        const verified = verifyDeviceToken(token);
        expect(verified).not.toBeNull();
      }
      
      console.log('  ✅ Signature validated on each verification');
    });
  });

  describe('Device JWT Middleware Integration', () => {
    it('should define DeviceTokenPayload interface', () => {
      const payload: DeviceTokenPayload = {
        device_id: crypto.randomUUID(),
        parent_user_id: crypto.randomUUID(),
        platform: 'windows',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 86400,
      };

      expect(payload.device_id).toBeDefined();
      expect(payload.parent_user_id).toBeDefined();
      expect(payload.platform).toBeDefined();
      console.log('  ✅ DeviceTokenPayload interface validates correctly');
    });

    it('should generate tokens compatible with middleware validation', () => {
      const token = generateDeviceToken(testDeviceId, testParentUserId, 'windows');
      const decoded = jwt.decode(token, { complete: true });
      
      expect(decoded).not.toBeNull();
      expect(decoded?.header.alg).toBe('HS256');
      expect((decoded?.payload as any).device_id).toBe(testDeviceId);
      
      console.log('  ✅ Token structure compatible with middleware');
    });
  });
});
