/**
 * Structured Data (Schema.org) Generator
 *
 * Renders a JSON-LD script tag for a given schema.org object.
 * Used by dynamic pages (e.g. blog posts) that build their own schema.
 */

// Component to render structured data
export function StructuredData({ schema }: { schema: Record<string, unknown> }) {
  if (typeof window === 'undefined') {
    return (
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
    );
  }
  return null;
}
