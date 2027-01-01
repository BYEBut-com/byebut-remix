import { describe, expect, it } from 'vitest';
import {
  createLandingFaqSchema,
  DEFAULT_LANDING_FAQS,
  getLandingFaqs,
  groupLandingFaqs,
} from './landing-faq';

describe('landing FAQ content and JSON-LD', () => {
  it('uses the same validated live FAQ entries for visible content and schema', () => {
    const faqs = getLandingFaqs({
      faqs: [
        { q: '  ¿Cómo funciona? ', a: '  Según el módulo.  ' },
        { q: '', a: 'Respuesta sin pregunta' },
        null,
      ],
    });

    expect(faqs).toEqual([{ q: '¿Cómo funciona?', a: 'Según el módulo.', category: 'Personal' }]);
    expect(createLandingFaqSchema(faqs).mainEntity).toEqual([
      {
        '@type': 'Question',
        name: '¿Cómo funciona?',
        acceptedAnswer: { '@type': 'Answer', text: 'Según el módulo.' },
      },
    ]);
  });

  it('falls back to the public FAQ when live content is absent or invalid', () => {
    expect(getLandingFaqs()).toBe(DEFAULT_LANDING_FAQS);
    expect(getLandingFaqs({ faqs: [{ q: '   ', a: '   ' }] })).toBe(DEFAULT_LANDING_FAQS);
  });

  it('groups FAQs by category while keeping the original order', () => {
    expect(
      groupLandingFaqs([
        { q: 'Una', a: 'A', category: 'Personal' },
        { q: 'Dos', a: 'B', category: 'Datos' },
        { q: 'Tres', a: 'C', category: 'Personal' },
      ])
    ).toEqual([
      {
        category: 'Personal',
        faqs: [
          { q: 'Una', a: 'A', category: 'Personal' },
          { q: 'Tres', a: 'C', category: 'Personal' },
        ],
      },
      { category: 'Datos', faqs: [{ q: 'Dos', a: 'B', category: 'Datos' }] },
    ]);
  });
});
