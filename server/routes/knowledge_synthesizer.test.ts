import { describe, it, expect } from 'vitest';
import {
  RAGProcessSchema,
  IaeaScrapSchema,
  IaeaProtocolsSchema,
  IaeaSyncSchema,
  LocalQuerySchema,
} from './knowledge_synthesizer.js';

describe('Knowledge Synthesizer Zod Validation Schemas', () => {
  it('validates a correct RAG process request', () => {
    const valid = {
      query: 'Mitigación de sequías con marcadores isotópicos de agua O-18',
      user_id: 'user-test-uuid',
      force_llm: false,
      context_limit: 5,
    };
    const parsed = RAGProcessSchema.parse(valid);
    expect(parsed.query).toBe(valid.query);
    expect(parsed.context_limit).toBe(5);
  });

  it('validates default values in RAG process request', () => {
    const minimal = {
      query: 'Test query',
    };
    const parsed = RAGProcessSchema.parse(minimal);
    expect(parsed.force_llm).toBe(false);
    expect(parsed.context_limit).toBe(5);
  });

  it('rejects empty query', () => {
    expect(() => RAGProcessSchema.parse({ query: '' })).toThrow();
  });

  it('validates IAEA scrap categories', () => {
    const valid = IaeaScrapSchema.parse({ category: 'climate' });
    expect(valid.category).toBe('climate');

    expect(() => IaeaScrapSchema.parse({ category: 'invalid_category' })).toThrow();
  });

  it('validates IAEA protocol categories', () => {
    const valid = IaeaProtocolsSchema.parse({ category: 'water' });
    expect(valid.category).toBe('water');
  });

  it('validates IAEA sync sources', () => {
    expect(IaeaSyncSchema.parse({ source: 'ENDF' }).source).toBe('ENDF');
    expect(IaeaSyncSchema.parse({ source: 'NNDC' }).source).toBe('NNDC');
    expect(IaeaSyncSchema.parse({ source: 'INIS' }).source).toBe('INIS');
    expect(() => IaeaSyncSchema.parse({ source: 'UNKNOWN' })).toThrow();
  });

  it('validates local query schema', () => {
    const parsed = LocalQuerySchema.parse({ query: 'nuclear chemistry' });
    expect(parsed.top_k).toBe(10);
  });
});
