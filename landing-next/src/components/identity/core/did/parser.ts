/**
 * W3C DID Syntax Parser & Validator
 * Format: did:<method>:<method-specific-id>
 */

export interface ParsedDID {
  did: string;
  method: string;
  id: string;
  path?: string;
  query?: string;
  fragment?: string;
  isValid: boolean;
  validationError?: string;
}

const DID_REGEX = /^did:([a-z0-9]+):([a-zA-Z0-9._:-]+)(?:(\/[^#?]*)|\?([^#]*)|#(.*))?$/;

export class DIDParser {
  /**
   * Parse a DID string into its component parts
   */
  public static parse(didString: string): ParsedDID {
    if (!didString || typeof didString !== 'string') {
      return {
        did: '',
        method: '',
        id: '',
        isValid: false,
        validationError: 'DID must be a non-empty string',
      };
    }

    const trimmed = didString.trim();
    const match = trimmed.match(DID_REGEX);

    if (!match) {
      return {
        did: trimmed,
        method: '',
        id: '',
        isValid: false,
        validationError: "DID does not conform to the 'did:<method>:<id>' specification",
      };
    }

    const [, method, id, path, query, fragment] = match;

    // Supported exists.global methods
    const supportedMethods = ['zk', 'exists', 'key'];
    if (!supportedMethods.includes(method.toLowerCase())) {
      return {
        did: trimmed,
        method,
        id,
        path,
        query,
        fragment,
        isValid: false,
        validationError: `Unsupported DID method '${method}'. Expected one of: ${supportedMethods.join(', ')}`,
      };
    }

    // Minimum id length check
    if (id.length < 8) {
      return {
        did: trimmed,
        method,
        id,
        isValid: false,
        validationError: 'Method-specific identifier is too short (minimum 8 characters required)',
      };
    }

    return {
      did: trimmed,
      method: method.toLowerCase(),
      id,
      path,
      query,
      fragment,
      isValid: true,
    };
  }

  /**
   * Quick boolean format checker
   */
  public static isValid(didString: string): boolean {
    return this.parse(didString).isValid;
  }
}
