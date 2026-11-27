/**
 * ByeBut Backend - GraphQL Handler
 *
 * Simple GraphQL handler using standard HTTP POST endpoint.
 * Uses basic query parsing to avoid dependency compatibility issues.
 */

import { Request, Response } from 'express';
import { resolvers } from './resolvers.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export async function graphqlHandler(req: Request, res: Response) {
  try {
    console.log('[GraphQL] Request received:', req.method, req.url);
    console.log('[GraphQL] Body:', req.body);

    const { query, variables, operationName } = req.body;

    if (!query) {
      return res.status(400).json({
        errors: [{ message: 'Query is required' }],
      });
    }

    // Simple GraphQL query execution
    const result = await executeGraphQL(query, variables, operationName, req);

    if (result.errors) {
      return res.status(400).json(result);
    }

    return res.json(result);
  } catch (error) {
    console.error('[GraphQL] Handler error:', error);
    return res.status(500).json({
      errors: [{ message: 'Internal server error' }],
    });
  }
}

async function executeGraphQL(
  query: string,
  variables: any,
  operationName: string | undefined,
  req: Request
) {
  try {
    console.log('[GraphQL] Executing query:', query);

    // Parse the query to extract operation type and field names
    const operationType = query.includes('mutation') ? 'mutation' : 'query';

    // Extract the main field from the query
    const fieldMatch = query.match(/\{?\s*(\w+)/);
    if (!fieldMatch) {
      throw new Error('Could not parse GraphQL query');
    }

    const fieldName = fieldMatch[1];
    console.log('[GraphQL] Field name:', fieldName, 'Operation:', operationType);

    // Find the resolver
    let resolver: any;
    if (operationType === 'query') {
      resolver = resolvers.Query?.[fieldName as keyof typeof resolvers.Query];
    } else if (operationType === 'mutation') {
      resolver = resolvers.Mutation?.[fieldName as keyof typeof resolvers.Mutation];
    }

    if (!resolver || typeof resolver !== 'function') {
      throw new Error(`No resolver found for ${operationType}.${fieldName}`);
    }

    // Auth: preferir req.user ya verificado por el middleware del mount
    // (requireAuthDevBypass → extractJWT acepta Bearer y cookie byebut_session).
    // Fallback: verificar el Bearer token directamente (por si el handler se
    // monta sin middleware en otro contexto).
    const authReq = req as AuthenticatedRequest;
    let user: any = authReq.user ?? null;

    if (!user) {
      const token = req.headers.authorization?.replace('Bearer ', '');
      if (token) {
        try {
          const { supabaseAdmin } = await import('../services/supabaseClient.js');
          const { data } = await supabaseAdmin.auth.getUser(token);
          user = data.user;
        } catch (error) {
          console.warn('[GraphQL] Failed to authenticate user:', error);
        }
      }
    }

    if (!user) {
      return {
        data: null,
        errors: [{ message: 'Not authenticated' }],
      };
    }

    // Execute the resolver
    if (!fieldName) {
      throw new Error('GraphQL field name is required');
    }
    const result = await resolver(null, variables || {}, { user, req });

    return {
      data: {
        [fieldName]: result,
      },
    };
  } catch (error) {
    console.error('[GraphQL] Execution error:', error);
    return {
      data: null,
      errors: [
        {
          message: error instanceof Error ? error.message : 'Unknown error',
        },
      ],
    };
  }
}
