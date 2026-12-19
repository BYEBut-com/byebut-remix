'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ConfirmContextType {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = React.createContext<ConfirmContextType | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [options, setOptions] = React.useState<ConfirmOptions>({
    message: '',
  });
  const resolveRef = React.useRef<((value: boolean) => void) | null>(null);

  const confirm = React.useCallback((opts: ConfirmOptions): Promise<boolean> => {
    setOptions(opts);
    setIsOpen(true);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const handleClose = (value: boolean) => {
    setIsOpen(false);
    if (resolveRef.current) {
      resolveRef.current(value);
      resolveRef.current = null;
    }
  };

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleClose(false);
        }}
      >
        <DialogContent
          className="bg-[#0B0F19] border-slate-800 text-slate-100"
          onEscapeKeyDown={() => handleClose(false)}
          onPointerDownOutside={() => handleClose(false)}
        >
          <DialogHeader>
            <DialogTitle>{options.title || 'Confirmar acción'}</DialogTitle>
            <DialogDescription className="text-slate-400">{options.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => handleClose(false)}
              className="px-4 py-2 text-sm font-medium rounded-md border border-slate-700 bg-transparent text-slate-300 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 focus:ring-offset-[#0B0F19]"
            >
              {options.cancelLabel || 'Cancelar'}
            </button>
            <button
              type="button"
              onClick={() => handleClose(true)}
              autoFocus
              className={`px-4 py-2 text-sm font-medium rounded-md text-white focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#0B0F19] ${
                options.destructive
                  ? 'bg-red-600 hover:bg-red-700 focus:ring-red-500'
                  : 'bg-primary hover:bg-primary/90 focus:ring-primary'
              }`}
            >
              {options.confirmLabel || 'Confirmar'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function ConfirmHost() {
  return null;
}

export function useConfirm() {
  const context = React.useContext(ConfirmContext);
  if (context) return context.confirm;
  return (opts: ConfirmOptions): Promise<boolean> => {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return Promise.resolve(window.confirm(opts.message));
    }
    return Promise.resolve(false);
  };
}
