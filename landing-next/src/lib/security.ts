/**
 * Security utilities for input sanitization and XSS protection
 */

/**
 * Sanitize user input to prevent XSS attacks
 */
export function sanitizeInput(input: string): string {
  if (!input) return '';
  
  // Remove potentially dangerous characters
  return input
    .replace(/[<>]/g, '') // Remove < and >
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+\s*=/gi, '') // Remove on* attributes
    .replace(/data:text\/html/gi, '') // Remove data:text/html
    .trim();
}

/**
 * Validate email format with additional security checks
 */
export function validateEmail(email: string): { valid: boolean; sanitized: string } {
  const sanitized = sanitizeInput(email.toLowerCase().trim());
  
  // Basic email regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
  // Additional security checks
  if (sanitized.length > 254) return { valid: false, sanitized };
  if (sanitized.includes('..')) return { valid: false, sanitized };
  if (sanitized.includes('//')) return { valid: false, sanitized };
  
  return {
    valid: emailRegex.test(sanitized),
    sanitized,
  };
}

/**
 * Validate password strength
 */
export function validatePassword(password: string): { 
  valid: boolean; 
  strength: 'weak' | 'medium' | 'strong';
  errors: string[];
} {
  const errors: string[] = [];
  let strength: 'weak' | 'medium' | 'strong' = 'weak';
  
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters');
  }
  
  if (password.length > 128) {
    errors.push('Password must be less than 128 characters');
  }
  
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  
  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one number');
  }
  
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must contain at least one special character');
  }
  
  // Check for common weak passwords
  const commonPasswords = ['password', '12345678', 'qwerty', 'admin', 'letmein'];
  if (commonPasswords.includes(password.toLowerCase())) {
    errors.push('Password is too common');
  }
  
  // Calculate strength
  const score = errors.length;
  if (score === 0) strength = 'strong';
  else if (score <= 2) strength = 'medium';
  else strength = 'weak';
  
  return {
    valid: errors.length === 0,
    strength,
    errors,
  };
}

/**
 * Sanitize URL to prevent XSS through URL attacks
 */
export function sanitizeUrl(url: string): string {
  if (!url) return '';
  
  try {
    const urlObj = new URL(url);
    
    // Only allow http, https protocols
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return '';
    }
    
    // Remove dangerous characters from URL parameters
    urlObj.searchParams.forEach((value, key) => {
      urlObj.searchParams.set(key, sanitizeInput(value));
    });
    
    return urlObj.toString();
  } catch {
    return '';
  }
}

/**
 * Escape HTML to prevent XSS when rendering user content
 */
export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Validate and sanitize numeric input
 */
export function validateNumber(input: string, min?: number, max?: number): {
  valid: boolean;
  sanitized: number | null;
} {
  const sanitized = sanitizeInput(input);
  const num = parseFloat(sanitized);
  
  if (isNaN(num)) {
    return { valid: false, sanitized: null };
  }
  
  if (min !== undefined && num < min) {
    return { valid: false, sanitized: null };
  }
  
  if (max !== undefined && num > max) {
    return { valid: false, sanitized: null };
  }
  
  return { valid: true, sanitized: num };
}

/**
 * Content Security Policy nonce generator for dynamic scripts
 */
export function generateNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
