/**
 * Componente para inyectar Schema.org structured data (JSON-LD)
 * Ayuda a Google a entender el contenido de la página
 * 
 * @example
 * <SchemaOrg schema={{
 *   '@context': 'https://schema.org',
 *   '@type': 'FAQPage',
 *   mainEntity: [...]
 * }} />
 */

interface SchemaOrgProps {
  schema: Record<string, any>;
}

export default function SchemaOrg({ schema }: SchemaOrgProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema),
      }}
    />
  );
}
