/**
 * Type augmentation for Express route params and custom properties
 *
 * In @types/express-serve-static-core, ParamsDictionary is typed as
 * `[key: string]: string | string[]`, which is overly broad for named route
 * params (`:id`, `:userId`, etc.) which are always plain `string` values.
 *
 * This module declaration narrows the index signature so all service calls
 * that receive `req.params.id` compile without needing `as string` casts.
 */

// eslint-disable-next-line @typescript-eslint/no-unused-vars
import 'express';

declare module 'express-serve-static-core' {
  interface ParamsDictionary {
    [key: string]: string;
  }

  interface Request {
    webhookMetadata?: {
      eventId: string;
      eventType: string;
      timestamp: number;
      request_id?: string;
      timestamp_age?: number;
    };
    auditLog?: {
      userId: string;
      action: string;
      resource: string;
      timestamp: number;
    };
  }
}
