import { describe, expect, it } from 'vitest';
import { openApiSpec } from '../openapi.js';

describe('OpenAPI contracts for live landing routes', () => {
  it('documents the public content endpoint and query parameters', () => {
    const operation = openApiSpec.paths['/api/v1/landing/content'].get;

    expect(operation.security).toEqual([]);
    expect(operation.parameters.map((parameter) => parameter.name)).toEqual(['segment', 'locale']);
    expect(operation.responses['200'].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/LandingContentResponse'
    );
  });

  it('documents the public tracking payload and its validation and persistence errors', () => {
    const operation = openApiSpec.paths['/api/v1/landing/intelligence/track'].post;

    expect(operation.security).toEqual([]);
    expect(operation.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/LandingNavigationEventRequest'
    );
    expect(operation.responses).toHaveProperty('400');
    expect(operation.responses).toHaveProperty('500');
  });

  it('keeps the documented content response aligned with the route shape', () => {
    const schema = openApiSpec.components.schemas.LandingContentResponse;

    expect(schema.required).toEqual([
      'success',
      'segment',
      'locale',
      'sections',
      'meta',
      'generated_at',
    ]);
    expect(schema.properties.sections.type).toBe('object');
    expect(schema.properties.meta.additionalProperties.$ref).toBe(
      '#/components/schemas/LandingContentMeta'
    );
  });

  it('documents accepted optional tracking fields and the exact action enum', () => {
    const schema = openApiSpec.components.schemas.LandingNavigationEventRequest;

    expect(schema.required).toEqual(['sessionId', 'section', 'action']);
    expect(schema.properties.userId).toBeDefined();
    expect(schema.properties.action.enum).toEqual([
      'view',
      'scroll',
      'click',
      'hover',
      'form_submit',
      'abandon',
    ]);
  });

  it('documents the live prediction and oracle proxy routes with their access boundaries', () => {
    for (const path of [
      '/api/v1/predictions/ensemble/predict',
      '/api/v1/predictions/ensemble/weights',
      '/api/v1/predictions/ensemble/drift',
      '/api/v1/predictions/ml/status',
      '/api/v1/predictions/calibration/latest',
      '/api/v1/predictions/oracles/status',
    ]) {
      expect(openApiSpec.paths[path].get ?? openApiSpec.paths[path].post).toBeDefined();
      expect(
        openApiSpec.paths[path].get?.security ?? openApiSpec.paths[path].post?.security
      ).toEqual([{ bearerAuth: [] }]);
    }

    const run = openApiSpec.paths['/api/v1/predictions/oracles/run'].post;
    expect(run['x-required-roles']).toEqual(['admin', 'super_admin', 'owner']);
    expect(run.description).toContain('cadence');
  });
});
