'use client';

import React, { useState, useEffect } from 'react';
import { KeyRound, ShieldAlert, Eye, Copy, Check, Sparkles, Upload } from 'lucide-react';
import { Button } from './ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/Dialog';
import { Tooltip } from './ui/Tooltip';
import { ScrollAnimation } from './ScrollAnimation';
import { Input } from './ui/Input';
import { useToast } from './ui/Toast';
import { useIdentity } from '../context/IdentityContext';

const isValidPrivateKey = (key: string): boolean => {
  return /^0x[0-9a-fA-F]{64}$/.test(key.trim());
};

export const KeyManagementSection: React.FC = () => {
  const { keyPair, createIdentity, importPrivateKey } = useIdentity();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewStep, setViewStep] = useState<
    'options' | 'warning' | 'reveal' | 'import' | 'confirmImport'
  >('options');
  const [isKeyCopied, setIsKeyCopied] = useState(false);
  const [importKey, setImportKey] = useState('');
  const [importError, setImportError] = useState('');
  const [confirmImportKey, setConfirmImportKey] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const { toast } = useToast();

  const currentPrivateKey =
    keyPair?.privateKeyHex || '0x0000000000000000000000000000000000000000000000000000000000000000';

  const handleCopyKey = () => {
    navigator.clipboard.writeText(currentPrivateKey);
    setIsKeyCopied(true);
    setTimeout(() => setIsKeyCopied(false), 2000);
  };

  useEffect(() => {
    if (!isDialogOpen) {
      const timer = setTimeout(() => {
        setViewStep('options');
        setIsKeyCopied(false);
        setImportKey('');
        setImportError('');
        setConfirmImportKey('');
        setIsImporting(false);
        setConfirmationText('');
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isDialogOpen]);

  useEffect(() => {
    if ((viewStep === 'import' || viewStep === 'confirmImport') && importKey) {
      if (!isValidPrivateKey(importKey)) {
        setImportError(
          'Formato de clave inválido. Debe ser "0x" seguido de 64 caracteres hexadecimales.'
        );
      } else {
        setImportError('');
      }
    } else {
      setImportError('');
    }
  }, [importKey, viewStep]);

  const handleGenerateNewKey = async () => {
    setIsGenerating(true);
    try {
      const res = await createIdentity();
      toast({
        variant: 'success',
        title: 'Nueva Identidad Soberana Generada',
        description: `Nuevo DID: ${res.didDocument.id}`,
      });
      setViewStep('reveal');
    } catch {
      toast({
        variant: 'error',
        title: 'Error',
        description: 'No se pudo generar la nueva clave criptográfica.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmImport = async () => {
    if (importKey !== confirmImportKey) {
      setImportError('Las claves no coinciden.');
      return;
    }
    if (!isValidPrivateKey(importKey)) {
      setImportError('Formato de clave inválido.');
      return;
    }

    setIsImporting(true);
    try {
      const res = await importPrivateKey(importKey.trim());
      setIsDialogOpen(false);
      toast({
        variant: 'success',
        title: 'Clave Importada con Éxito',
        description: `Identidad restaurada: ${res.didDocument.id}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al importar clave';
      setImportError(msg);
      toast({
        variant: 'error',
        title: 'Error de Importación',
        description: msg,
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <section
      id="key-management"
      className="identity-scope w-full py-20 z-10 border-t border-zinc-800/30"
    >
      <div className="container mx-auto px-4 max-w-3xl text-center">
        <ScrollAnimation>
          <KeyRound className="h-16 w-16 text-primary mx-auto mb-6 drop-shadow-lg animate-float" />
          <h2 className="text-4xl font-bold tracking-tighter text-white">Gestión de Claves</h2>
          <p className="text-muted-foreground mt-4 max-w-xl mx-auto">
            Tu clave privada es el único acceso a tu identidad soberana. Guárdala de forma segura y
            nunca la compartas.
          </p>
        </ScrollAnimation>

        <ScrollAnimation delay={200}>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <Tooltip content="Controla y asegura tu clave privada para proteger tu identidad soberana.">
              <DialogTrigger asChild>
                <Button size="lg" className="mt-8">
                  Gestionar Clave Privada
                </Button>
              </DialogTrigger>
            </Tooltip>
            <DialogContent className="sm:max-w-lg border-zinc-800 bg-zinc-950/90 backdrop-blur-xl">
              <DialogHeader>
                <DialogTitle>Gestión de Clave Privada</DialogTitle>
                <DialogDescription>
                  Accede y administra la clave criptográfica que asegura tu identidad.
                </DialogDescription>
              </DialogHeader>

              {viewStep === 'options' && (
                <div className="grid grid-cols-1 gap-4 pt-4 animate-enter">
                  <Button
                    variant="outline"
                    onClick={() => setViewStep('warning')}
                    className="justify-start text-left p-4 h-auto"
                  >
                    <Eye className="mr-3 h-5 w-5 text-emerald-400" />
                    <div>
                      <p className="font-semibold text-white">Ver mi Clave Privada</p>
                      <p className="text-xs text-muted-foreground">
                        Muestra tu clave actual. Requiere un entorno seguro.
                      </p>
                    </div>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleGenerateNewKey}
                    disabled={isGenerating}
                    className="justify-start text-left p-4 h-auto"
                  >
                    <Sparkles className="mr-3 h-5 w-5 text-amber-400" />
                    <div>
                      <p className="font-semibold text-white">
                        {isGenerating ? 'Generando entropía...' : 'Generar Nueva Clave Maestra'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Genera un nuevo par de claves CSPRNG 256-bit y actualiza tu DID.
                      </p>
                    </div>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setViewStep('import')}
                    className="justify-start text-left p-4 h-auto"
                  >
                    <Upload className="mr-3 h-5 w-5 text-blue-400" />
                    <div>
                      <p className="font-semibold text-white">Importar Clave Privada</p>
                      <p className="text-xs text-muted-foreground">
                        Restaura el acceso a tu identidad usando una clave existente.
                      </p>
                    </div>
                  </Button>
                </div>
              )}

              {viewStep === 'warning' && (
                <div className="pt-4 text-center animate-enter">
                  <ShieldAlert className="h-12 w-12 text-yellow-500 mx-auto mb-4" />
                  <h3 className="font-semibold text-lg text-yellow-400">
                    ¡Advertencia de Seguridad!
                  </h3>
                  <p className="text-sm text-muted-foreground mt-2 mb-6">
                    Exponer tu clave privada puede resultar en la pérdida PERMANENTE de tu
                    identidad. Para continuar, escribe &apos;CONFIRMAR&apos; en el campo de abajo.
                  </p>
                  <div className="flex flex-col gap-4">
                    <Input
                      placeholder="Escribe 'CONFIRMAR' para continuar"
                      value={confirmationText}
                      onChange={(e) => setConfirmationText(e.target.value)}
                      className="text-center font-mono"
                    />
                    <div className="flex gap-4">
                      <Button
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setViewStep('options')}
                      >
                        Cancelar
                      </Button>
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => setViewStep('reveal')}
                        disabled={confirmationText !== 'CONFIRMAR'}
                      >
                        Entiendo, mostrar clave
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {viewStep === 'reveal' && (
                <div className="pt-4 animate-enter">
                  <p className="text-sm text-muted-foreground mb-2">
                    Tu clave privada (Ed25519 seed 256-bit):
                  </p>
                  <div className="flex items-center gap-2 p-3 rounded-md bg-zinc-900 border border-zinc-800">
                    <span className="font-mono text-xs text-red-400 break-all flex-1">
                      {currentPrivateKey}
                    </span>
                    <Tooltip content={isKeyCopied ? 'Copiado' : 'Copiar'}>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleCopyKey}
                        className="h-8 w-8"
                      >
                        {isKeyCopied ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </Button>
                    </Tooltip>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-2">
                    Huella de clave pública:{' '}
                    <span className="font-mono text-zinc-300">{keyPair?.fingerprint || 'N/A'}</span>
                  </p>
                  <Button
                    variant="secondary"
                    className="w-full mt-6"
                    onClick={() => setViewStep('options')}
                  >
                    Volver
                  </Button>
                </div>
              )}

              {viewStep === 'import' && (
                <div className="pt-4 animate-enter">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="import-key" className="text-sm text-muted-foreground">
                      Introduce tu clave privada
                    </label>
                    <Input
                      id="import-key"
                      placeholder="0x..."
                      value={importKey}
                      onChange={(e) => setImportKey(e.target.value)}
                      className={`font-mono text-xs ${importKey && !isValidPrivateKey(importKey) ? 'border-red-500/50 focus-visible:ring-red-500' : ''}`}
                    />
                    {importError && <p className="text-xs text-red-400">{importError}</p>}
                  </div>
                  <div className="flex gap-4 mt-6">
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setViewStep('options')}
                    >
                      Cancelar
                    </Button>
                    <Button
                      className="flex-1"
                      onClick={() => setViewStep('confirmImport')}
                      disabled={!isValidPrivateKey(importKey)}
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              )}

              {viewStep === 'confirmImport' && (
                <div className="pt-4 animate-enter">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="confirm-import-key" className="text-sm text-muted-foreground">
                      Confirma tu clave privada
                    </label>
                    <Input
                      id="confirm-import-key"
                      placeholder="0x..."
                      value={confirmImportKey}
                      onChange={(e) => setConfirmImportKey(e.target.value)}
                      className={`font-mono text-xs ${confirmImportKey && importKey !== confirmImportKey ? 'border-red-500/50 focus-visible:ring-red-500' : ''}`}
                    />
                    {importError && <p className="text-xs text-red-400">{importError}</p>}
                  </div>
                  <div className="flex gap-4 mt-6">
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setViewStep('import')}
                    >
                      Atrás
                    </Button>
                    <Button
                      className="flex-1"
                      onClick={handleConfirmImport}
                      disabled={
                        !isValidPrivateKey(importKey) ||
                        importKey !== confirmImportKey ||
                        isImporting
                      }
                      loading={isImporting}
                    >
                      Importar
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </ScrollAnimation>
      </div>
    </section>
  );
};
