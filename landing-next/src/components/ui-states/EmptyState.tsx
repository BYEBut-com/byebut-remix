/**
 * Empty State - Estado vacío con CTA
 * Mejora la UX cuando no hay datos para mostrar
 */

import { Inbox, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({
  title = 'No hay datos',
  message = 'Aún no hay contenido para mostrar. Comienza agregando algo nuevo.',
  actionLabel = 'Agregar',
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 text-center p-12 border-2 border-dashed rounded-lg">
      <div className="rounded-full bg-muted p-4">
        {icon || <Inbox className="h-12 w-12 text-muted-foreground" />}
      </div>
      
      <div className="space-y-2 max-w-md">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-muted-foreground">{message}</p>
      </div>

      {onAction && (
        <Button onClick={onAction} variant="default">
          <Plus className="mr-2 h-4 w-4" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

/**
 * Empty state específico para listas
 */
export function EmptyListState({ onAdd }: { onAdd?: () => void }) {
  return (
    <EmptyState
      title="Lista vacía"
      message="No hay elementos en esta lista aún."
      actionLabel="Agregar elemento"
      onAction={onAdd}
    />
  );
}

/**
 * Empty state específico para búsquedas
 */
export function EmptySearchState({ onClear }: { onClear?: () => void }) {
  return (
    <EmptyState
      title="Sin resultados"
      message="No encontramos resultados para tu búsqueda. Intenta con otros términos."
      actionLabel="Limpiar búsqueda"
      onAction={onClear}
      icon={<Inbox className="h-12 w-12 text-muted-foreground" />}
    />
  );
}
