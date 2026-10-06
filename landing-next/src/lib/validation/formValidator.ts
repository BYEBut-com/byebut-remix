/**
 * Form Validation Utilities
 * Robust validation for all forms
 */

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export interface FormField {
  value: any;
  required?: boolean;
  type?: 'text' | 'email' | 'number' | 'date' | 'phone' | 'url';
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: RegExp;
  customValidator?: (value: any) => string | null;
}

export class FormValidator {
  static validateField(field: FormField, fieldName: string): string | null {
    const { value, required, type, minLength, maxLength, min, max, pattern, customValidator } =
      field;

    // Required validation
    if (required && (value === null || value === undefined || value === '')) {
      return `${fieldName} es requerido`;
    }

    // Skip validation if not required and empty
    if (!required && (value === null || value === undefined || value === '')) {
      return null;
    }

    // Type-specific validation
    switch (type) {
      case 'email':
        if (!this.isValidEmail(value)) {
          return `${fieldName} debe ser un email válido`;
        }
        break;

      case 'number':
        if (isNaN(Number(value))) {
          return `${fieldName} debe ser un número`;
        }
        if (min !== undefined && Number(value) < min) {
          return `${fieldName} debe ser al menos ${min}`;
        }
        if (max !== undefined && Number(value) > max) {
          return `${fieldName} debe ser como máximo ${max}`;
        }
        break;

      case 'phone':
        if (!this.isValidPhone(value)) {
          return `${fieldName} debe ser un teléfono válido`;
        }
        break;

      case 'url':
        if (!this.isValidUrl(value)) {
          return `${fieldName} debe ser una URL válida`;
        }
        break;

      case 'date':
        if (!this.isValidDate(value)) {
          return `${fieldName} debe ser una fecha válida`;
        }
        break;
    }

    // Length validation
    if (typeof value === 'string') {
      if (minLength && value.length < minLength) {
        return `${fieldName} debe tener al menos ${minLength} caracteres`;
      }
      if (maxLength && value.length > maxLength) {
        return `${fieldName} debe tener como máximo ${maxLength} caracteres`;
      }
    }

    // Pattern validation
    if (pattern && !pattern.test(value)) {
      return `${fieldName} no cumple con el formato requerido`;
    }

    // Custom validator
    if (customValidator) {
      const customError = customValidator(value);
      if (customError) {
        return customError;
      }
    }

    return null;
  }

  static validateForm(fields: Record<string, FormField>): ValidationResult {
    const errors: Record<string, string> = {};
    let isValid = true;

    for (const [fieldName, field] of Object.entries(fields)) {
      const error = this.validateField(field, fieldName);
      if (error) {
        errors[fieldName] = error;
        isValid = false;
      }
    }

    return { isValid, errors };
  }

  private static isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private static isValidPhone(phone: string): boolean {
    const phoneRegex = /^\+?[\d\s-()]{10,}$/;
    return phoneRegex.test(phone);
  }

  private static isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  private static isValidDate(date: string): boolean {
    const parsed = new Date(date);
    return !isNaN(parsed.getTime());
  }
}

// Common validators
export const commonValidators = {
  noSpecialChars: (value: string) => {
    if (/[^a-zA-Z0-9\s]/.test(value)) {
      return 'No se permiten caracteres especiales';
    }
    return null;
  },

  noNumbers: (value: string) => {
    if (/\d/.test(value)) {
      return 'No se permiten números';
    }
    return null;
  },

  positiveNumber: (value: number) => {
    if (Number(value) <= 0) {
      return 'Debe ser un número positivo';
    }
    return null;
  },

  futureDate: (value: string) => {
    const date = new Date(value);
    if (date <= new Date()) {
      return 'La fecha debe ser futura';
    }
    return null;
  },

  ageRange: (min: number, max: number) => (value: number) => {
    const age = Number(value);
    if (age < min || age > max) {
      return `La edad debe estar entre ${min} y ${max}`;
    }
    return null;
  },
};
