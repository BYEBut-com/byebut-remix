/**
 * ByeBut White-Label SDK for B2B Partners
 * 
 * This SDK allows partners (ISPs, telcos, schools, enterprises) to integrate
 * ByeBut's digital wellness and parental control features into their own applications.
 * 
 * @example
 * ```typescript
 * import { ByeButSDK } from '@byebut/sdk';
 * 
 * const sdk = new ByeButSDK({
 *   apiKey: 'your-api-key',
 *   organizationId: 'your-org-id',
 *   environment: 'production'
 * });
 * 
 * // Get organization branding
 * const branding = await sdk.getBranding();
 * 
 * // Create a device
 * const device = await sdk.createDevice({ name: 'Family iPad' });
 * ```
 */

export * from './types';
export * from './client';
export { ByeButSDK } from './sdk';
export { ByeButWidget } from './widget';
