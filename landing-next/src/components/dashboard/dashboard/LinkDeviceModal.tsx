interface LinkDeviceModalProps {
  isOpen?: boolean;
  registrationCode?: string;
  onCodeChange?: (code: string) => void;
  onLink?: () => void;
  onClose?: () => void;
}

export default function LinkDeviceModal({
  isOpen = false,
  registrationCode = '',
  onCodeChange = () => {},
  onLink = () => {},
  onClose = () => {}
}: LinkDeviceModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Vincular dispositivo</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>
        <p className="text-sm text-slate-400">
          Ingresa el código de registro de 6 caracteres que aparece en el dispositivo del menor.
        </p>
        <input
          type="text"
          value={registrationCode}
          onChange={(e) => onCodeChange(e.target.value.toUpperCase())}
          placeholder="Ej: ABC123"
          maxLength={6}
          className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white font-mono text-center text-lg uppercase focus:outline-none focus:border-teal-600 transition-colors"
        />
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={onLink}
            disabled={registrationCode.length !== 6}
            className="flex-1 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
          >
            Vincular
          </button>
        </div>
      </div>
    </div>
  );
}