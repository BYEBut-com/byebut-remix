/**
 * Structured Data (Schema.org) Generator
 *
 * Renders a JSON-LD script tag for a given schema.org object.
 * Used by dynamic pages (e.g. blog posts) that build their own schema.
 */

// Serializa schema.org a JSON-LD seguro para <script>: escapa "<" para que
// ningún string pueda cerrar el tag </script> e inyectar markup.
export function serializeJsonLd(schema: unknown): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}

// Component to render structured data
export function StructuredData({ schema }: { schema: Record<string, unknown> }) {
  if (typeof window === 'undefined') {
    return (
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
      />
    );
  }
  return null;
}
