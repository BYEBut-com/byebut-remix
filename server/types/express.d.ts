/**
 * Extended Express Request types for ByeBut Backend
 */

import 'express';

declare global {
  namespace Express {
    interface Request {
      apiKey?: string;
      organizationId?: string;
      organization?: any;
      user?: {
        id: string;
        email: string;
        role?: string;
      };
      webhookMetadata?: {
        request_id: string;
        timestamp_age?: number;
      };
      auditLog?: any;
    }
  }
}
