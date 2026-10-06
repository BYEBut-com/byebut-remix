'use client';

import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

interface ExitIntentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOffer: (offerType: string) => void;
}

export function ExitIntentModal({ isOpen, onClose, onOffer }: ExitIntentModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-fade-in-up">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 text-center">
          <div className="mb-4 flex justify-center">
            <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
              <svg
                className="w-6 h-6 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
          </div>

          <h3 className="text-xl font-bold text-slate-900 mb-2">
            ¿Te quieres ir antes de empezar?
          </h3>
          <p className="text-slate-600 mb-6">
            Entendemos. Dinos qué te está deteniendo y te ayudaremos.
          </p>

          <div className="space-y-3">
            <button
              onClick={() => onOffer('discount')}
              className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
            >
              <span className="font-semibold text-slate-900">Busco un descuento</span>
              <span className="block text-xs text-slate-500 mt-1">
                Te contactaremos con una oferta personalizada
              </span>
            </button>

            <button
              onClick={() => onOffer('demo')}
              className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
            >
              <span className="font-semibold text-slate-900">Quiero ver una demo</span>
              <span className="block text-xs text-slate-500 mt-1">
                Agenda una llamada de 15 minutos
              </span>
            </button>

            <button
              onClick={() => onOffer('questions')}
              className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
            >
              <span className="font-semibold text-slate-900">Tengo preguntas</span>
              <span className="block text-xs text-slate-500 mt-1">
                Escríbenos y te respondemos en 24h
              </span>
            </button>

            <button
              onClick={onClose}
              className="w-full p-3 rounded-xl border border-slate-200 hover:bg-slate-50 transition-all text-slate-600"
            >
              Nada, solo quería ver más
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
