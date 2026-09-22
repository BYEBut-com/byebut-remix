/**
 * Age Verification Middleware - COPPA & GDPR Compliance
 *
 * Purpose:
 * - Verify user age before allowing access to certain features
 * - Implement COPPA (Children's Online Privacy Protection Act) compliance
 * - Support GDPR age verification requirements
 * - Integrate with parental consent system
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: P0 - COPPA & GDPR Age Verification
 */

import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';

// Constants
const SUPABASE_URL_ENV = 'SUPABASE_URL';
const SUPABASE_SERVICE_KEY_ENV = 'SUPABASE_SERVICE_ROLE_KEY';
const MINIMUM_AGE = 13; // COPPA minimum age
const ADULT_AGE = 18; // Adult threshold for certain features

const supabaseUrl = process.env[SUPABASE_URL_ENV]!;
const supabaseServiceKey = process.env[SUPABASE_SERVICE_KEY_ENV]!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Age verification result
 */
interface AgeVerificationResult {
  isVerified: boolean;
  age?: number;
  requiresParentalConsent?: boolean;
  restrictedFeatures?: string[];
  reason?: string;
}

/**
 * Verify user age based on birth date
 */
export function calculateAge(birthDate: Date): number {
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/**
 * Check if user is old enough for the service
 */
export function isEligibleForService(birthDate: Date): boolean {
  const age = calculateAge(birthDate);
  return age >= MINIMUM_AGE;
}

/**
 * Check if user is an adult
 */
export function isAdult(birthDate: Date): boolean {
  const age = calculateAge(birthDate);
  return age >= ADULT_AGE;
}

/**
 * Get age verification status for a user
 */
export async function getAgeVerificationStatus(userId: string): Promise<AgeVerificationResult> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('birth_date, age_verified, parental_consent_status')
      .eq('id', userId)
      .single();

    if (error || !data) {
      return {
        isVerified: false,
        reason: 'User not found or verification data missing',
      };
    }

    if (!data.birth_date) {
      return {
        isVerified: false,
        reason: 'Birth date not provided',
        requiresParentalConsent: true,
      };
    }

    const age = calculateAge(new Date(data.birth_date));
    const isAdultUser = age >= ADULT_AGE;
    const isEligible = age >= MINIMUM_AGE;

    if (!isEligible) {
      return {
        isVerified: false,
        age,
        reason: 'User is below minimum age requirement',
        restrictedFeatures: ['all'],
      };
    }

    if (!isAdultUser && data.parental_consent_status !== 'granted') {
      return {
        isVerified: false,
        age,
        requiresParentalConsent: true,
        reason: 'Parental consent required for minors',
        restrictedFeatures: ['premium_features', 'data_export', 'social_sharing'],
      };
    }

    return {
      isVerified: true,
      age,
      requiresParentalConsent: false,
    };
  } catch (error: any) {
    console.error('[Age Verification] Error getting verification status:', error);
    return {
      isVerified: false,
      reason: 'Verification service error',
    };
  }
}

/**
 * Middleware: Require age verification
 */
export function requireAgeVerification() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id;
      
      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required for age verification',
        });
        return;
      }

      const verificationResult = await getAgeVerificationStatus(userId);

      if (!verificationResult.isVerified) {
        console.warn(`[Age Verification] User ${userId} failed age verification:`, verificationResult.reason);
        
        res.status(403).json({
          success: false,
          error: 'AGE_VERIFICATION_REQUIRED',
          message: verificationResult.reason,
          requiresParentalConsent: verificationResult.requiresParentalConsent,
          restrictedFeatures: verificationResult.restrictedFeatures,
        });
        return;
      }

      // Attach verification result to request
      (req as any).ageVerification = verificationResult;
      
      console.log(`[Age Verification] ✅ User ${userId} age verified successfully`);
      next();
    } catch (error: any) {
      console.error('[Age Verification] Middleware error:', error);
      res.status(500).json({
        success: false,
        error: 'Age verification service error',
      });
    }
  };
}

/**
 * Middleware: Require adult status (18+)
 */
export function requireAdult() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id;
      
      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      const { data, error } = await supabase
        .from('users')
        .select('birth_date')
        .eq('id', userId)
        .single();

      if (error || !data || !data.birth_date) {
        res.status(400).json({
          success: false,
          error: 'Birth date information required',
        });
        return;
      }

      const age = calculateAge(new Date(data.birth_date));
      
      if (age < ADULT_AGE) {
        console.warn(`[Age Verification] User ${userId} is under 18: ${age} years old`);
        res.status(403).json({
          success: false,
          error: 'ADULT_ONLY',
          message: 'This feature is only available to users 18 years or older',
          currentAge: age,
          requiredAge: ADULT_AGE,
        });
        return;
      }

      (req as any).userAge = age;
      next();
    } catch (error: any) {
      console.error('[Age Verification] Adult check error:', error);
      res.status(500).json({
        success: false,
        error: 'Age verification service error',
      });
    }
  };
}

/**
 * Middleware: Optional age verification (attaches result if available)
 */
export function optionalAgeVerification() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id;
      
      if (userId) {
        const verificationResult = await getAgeVerificationStatus(userId);
        (req as any).ageVerification = verificationResult;
      }
      
      next();
    } catch (error) {
      // Silently continue without verification
      next();
    }
  };
}

/**
 * Update user's birth date and trigger verification
 */
export async function updateUserBirthDate(
  userId: string,
  birthDate: Date
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('users')
      .update({
        birth_date: birthDate.toISOString(),
        age_verified: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      console.error(`[Age Verification] Failed to update birth date for user ${userId}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }

    console.log(`[Age Verification] ✅ Updated birth date for user ${userId}`);
    return { success: true };
  } catch (error: any) {
    console.error('[Age Verification] Error updating birth date:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Check if a feature requires age verification
 */
export function requiresAgeVerification(feature: string): boolean {
  const ageRestrictedFeatures = [
    'premium_features',
    'data_export',
    'social_sharing',
    'payments',
    'location_sharing',
    'public_profile',
  ];
  
  return ageRestrictedFeatures.includes(feature);
}

/**
 * Get restricted features for a user based on age
 */
export async function getRestrictedFeatures(userId: string): Promise<string[]> {
  try {
    const verificationResult = await getAgeVerificationStatus(userId);
    return verificationResult.restrictedFeatures || [];
  } catch (error) {
    console.error('[Age Verification] Error getting restricted features:', error);
    return [];
  }
}

export default {
  requireAgeVerification,
  requireAdult,
  optionalAgeVerification,
  getAgeVerificationStatus,
  updateUserBirthDate,
  isEligibleForService,
  isAdult,
  requiresAgeVerification,
  getRestrictedFeatures,
};