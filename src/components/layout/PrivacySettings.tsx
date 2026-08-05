/**
 * PrivacySettings.tsx
 *
 * GDPR Compliance Section - Settings
 * Includes data export, deletion, and consent management
 * @ts-nocheck
 */

import { useState } from 'react';
import { Download, Trash2, ShieldCheck, FileText, Bell, Globe, User, Clock } from 'lucide-react';
import DownloadMyDataButton from '../DownloadMyDataButton';
import { meApi } from '../../lib/api';

interface PrivacySettingsProps {
  onLogout: () => void;
}

export default function PrivacySettings({ onLogout }: PrivacySettingsProps) {
  const [showDeletionModal, setShowDeletionModal] = useState(false);
  const [deletionReason, setDeletionReason] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  const handleRequestDeletion = async () => {
    if (!deletionReason.trim()) {
      alert('Por favor, indica la razón de tu eliminación');
      return;
    }

    setIsDeleting(true);
    
    try {
      const response = await meApi.requestDeletion(deletionReason);
      
      if (response.error) {
        alert(`Error: ${response.error}`);
        return;
      }

      setDeleteSuccess(true);
    } catch (err) {
      alert('Error al procesar la solicitud de eliminación');
    } finally {
      setIsDeleting(false);
    }
  };

  if (showDeletionModal && !deleteSuccess) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-md w-full p-6">
          <h3 className="text-xl font-bold text-slate-900 mb-2">Eliminar Cuenta</h3>
          <p className="text-slate-600 text-sm mb-4">
            ¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer.
            Tienes 30 días para cancelar esta solicitud.
          </p>
          
          <div className="mb-4">
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Razón de la eliminación (opcional)
            </label>
            <textarea
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              rows={3}
              placeholder="¿Por qué decides eliminar tu cuenta?"
            />
          </div>
          
          <div className="flex items-center justify-end gap-3">
            <button
              onClick={() => setShowDeletionModal(false)}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium"
            >
              Cancelar
            </button>
            <button
              onClick={handleRequestDeletion}
              disabled={isDeleting}
              className="px-6 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isDeleting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  Confirmar eliminación
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (deleteSuccess) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <Trash2 className="w-10 h-10 text-rose-600" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">Solicitud Enviada</h3>
        <p className="text-slate-600 text-sm mb-6">
          Tu solicitud de eliminación ha sido registrada. Tienes 30 días para cancelarla.
          Te enviaremos un correo de confirmación pronto.
        </p>
        <button
          onClick={() => {
            setShowDeletionModal(false);
            setDeleteSuccess(false);
            setDeletionReason('');
          }}
          className="px-6 py-2.5 bg-slate-600 hover:bg-slate-700 text-white font-bold rounded-xl"
        >
          Continuar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Data Export Section */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Download className="w-5 h-5 text-orange-600" />
          <h2 className="text-lg font-bold text-slate-900">Tus Datos</h2>
        </div>
        <DownloadMyDataButton />
      </section>

      {/* Data Deletion Section */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Trash2 className="w-5 h-5 text-rose-600" />
          <h2 className="text-lg font-bold text-slate-900">Eliminar Cuenta</h2>
        </div>
        
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-rose-50 rounded-xl shrink-0">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-lg font-bold text-slate-900">Solicitar Eliminación</h3>
                  <span className="px-2 py-0.5 bg-rose-100 text-rose-700 text-[10px] font-bold rounded uppercase tracking-wider">
                    GDPR Art.17
                  </span>
                </div>
                <p className="text-slate-600 text-sm mb-4">
                  Tienes derecho a solicitar la eliminación de tus datos personales.
                  Tras tu solicitud, tendrás un período de gracia de 30 días para cancelarla.
                </p>

                <button
                  onClick={() => setShowDeletionModal(true)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl transition-all shadow-sm shadow-rose-500/20"
                >
                  <Trash2 className="w-4 h-4" />
                  Solicitar eliminación
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Legal Info */}
      <section className="p-6 bg-slate-50 rounded-xl border border-slate-200">
        <h3 className="font-bold text-slate-900 mb-3">Tus Derechos GDPR</h3>
        <div className="space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Acceder a tus datos (Art. 15)</span>
          </div>
          <div className="flex items-center gap-3">
            <User className="w-4 h-4 text-emerald-500" />
            <span>Rectificar datos incorrectos (Art. 16)</span>
          </div>
          <div className="flex items-center gap-3">
            <Trash2 className="w-4 h-4 text-emerald-500" />
            <span>Eliminar tus datos (Art. 17)</span>
          </div>
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-emerald-500" />
            <span>Limitar el tratamiento (Art. 18)</span>
          </div>
          <div className="flex items-center gap-3">
            <FileText className="w-4 h-4 text-emerald-500" />
            <span>Opponerse al tratamiento (Art. 21)</span>
          </div>
          <div className="flex items-center gap-3">
            <Globe className="w-4 h-4 text-emerald-500" />
            <span>Derecho a la portabilidad (Art. 20)</span>
          </div>
        </div>
      </section>
    </div>
  );
}
