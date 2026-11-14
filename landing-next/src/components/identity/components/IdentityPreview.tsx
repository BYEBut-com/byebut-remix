'use client';

import React, { useState, useRef } from 'react';
import { QrCode, Fingerprint, Scan, Wifi, Zap, Check } from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { useIdentity } from '../context/IdentityContext';
import { useToast } from './ui/Toast';

export const IdentityPreview: React.FC = () => {
  const { activeDID, createIdentity } = useIdentity();
  const [handle, setHandle] = useState('');
  const [rotation, setRotation] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const displayedDid =
    activeDID || (handle ? `did:zk:${handle.slice(0, 8)}...` : 'did:zk:genesis001...');

  const getGradient = (text: string) => {
    if (!text) return 'from-zinc-800 to-zinc-950';
    const len = text.length;
    if (len % 3 === 0) return 'from-indigo-900 to-purple-950';
    if (len % 3 === 1) return 'from-emerald-900 to-teal-950';
    return 'from-rose-900 to-orange-950';
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;

    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotateX = ((y - centerY) / centerY) * -10; // Max 10 deg rotation
    const rotateY = ((x - centerX) / centerX) * 10;

    setRotation({ x: rotateX, y: rotateY });
    setMousePosition({ x, y });
  };

  const handleMouseLeave = () => {
    setIsHovering(false);
    setRotation({ x: 0, y: 0 });
  };

  const handleCreateOrUpdate = async () => {
    if (!handle) return;
    setIsChecking(true);
    try {
      const res = await createIdentity(handle);
      toast({
        variant: 'success',
        title: 'Identidad Anclada Exitosamente',
        description: `DID: ${res.didDocument.id} registrado con alias @${handle}.`,
      });
    } catch {
      toast({
        variant: 'error',
        title: 'Error',
        description: 'No se pudo generar la identidad.',
      });
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <section className="identity-scope w-full py-24 px-4 relative overflow-hidden">
      <div className="container mx-auto max-w-6xl">
        <div className="flex flex-col lg:flex-row items-center gap-16">
          {/* Text Content */}
          <div className="flex-1 space-y-8 text-center lg:text-left">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tighter text-white">
              Visualiza tu{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-400">
                Identidad Digital
              </span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto lg:mx-0">
              Cada identidad en exists.global es única y soberana. Tu hash genético digital se
              genera a partir de tu entropía personal y algoritmos W3C DID Core.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 max-w-md mx-auto lg:mx-0 bg-zinc-900/50 p-2 rounded-xl border border-zinc-800/50 backdrop-blur-sm">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-mono">
                  @
                </span>
                <Input
                  value={handle}
                  onChange={(e) =>
                    setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())
                  }
                  placeholder="usuario"
                  className="pl-8 bg-transparent border-transparent focus-visible:ring-0 text-white placeholder:text-zinc-600 h-10 font-mono"
                  maxLength={15}
                />
              </div>
              <Button
                onClick={handleCreateOrUpdate}
                disabled={!handle || isChecking}
                className="w-full sm:w-auto"
              >
                {isChecking ? (
                  <Scan className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="mr-2 h-4 w-4" />
                )}
                {isChecking ? 'Anclando...' : 'Anclar Identidad'}
              </Button>
            </div>

            <div className="flex items-center justify-center lg:justify-start gap-4 text-xs text-zinc-500 font-mono">
              <span className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                Red Génesis Activa
              </span>
              <span>•</span>
              <span>Curva Ed25519 & BN254</span>
              <span>•</span>
              <span>Gas: 0.0000 ZK</span>
            </div>
          </div>

          {/* 3D Card Preview */}
          <div className="flex-1 perspective-1000 relative flex justify-center w-full min-h-[400px] items-center">
            {/* Background Glow */}
            <div
              className={`absolute inset-0 bg-gradient-to-tr ${getGradient(handle || 'soberano')} opacity-20 blur-[100px] rounded-full transition-colors duration-700`}
            ></div>

            <div
              ref={cardRef}
              onMouseMove={handleMouseMove}
              onMouseEnter={() => setIsHovering(true)}
              onMouseLeave={handleMouseLeave}
              style={{
                transform: `perspective(1000px) rotateX(${rotation.x}deg) rotateY(${rotation.y}deg) scale3d(1, 1, 1)`,
                transition: isHovering ? 'transform 0.1s ease-out' : 'transform 0.5s ease-out',
              }}
              className={`
                relative w-full max-w-[380px] aspect-[1.586/1] rounded-2xl 
                bg-gradient-to-br ${getGradient(handle || 'soberano')} 
                border border-white/10 shadow-2xl backdrop-blur-xl
                flex flex-col p-6 justify-between overflow-hidden
                group select-none
              `}
            >
              {/* Glossy Sheen Overlay */}
              <div
                className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/10 to-white/0 pointer-events-none z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background: `linear-gradient(${115 + rotation.y * 2}deg, transparent 30%, rgba(255,255,255,0.1) 45%, rgba(255,255,255,0.0) 50%)`,
                }}
              />

              {/* Noise Texture */}
              <div
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10"
                style={{
                  background: `radial-gradient(circle at ${mousePosition.x}px ${mousePosition.y}px, rgba(255, 255, 255, 0.2), transparent 40%)`,
                }}
              ></div>

              {/* Card Header */}
              <div className="relative z-20 flex justify-between items-start">
                <div className="flex items-center gap-2">
                  <Fingerprint className="h-8 w-8 text-white/80" />
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-widest text-white/50">
                      Exists ID
                    </span>
                    <span className="text-xs font-bold text-white/90">W3C SOVEREIGN DID</span>
                  </div>
                </div>
                <Wifi className="h-6 w-6 text-white/30 rotate-90" />
              </div>

              {/* Card Chip & Strip */}
              <div className="relative z-20 flex items-center justify-between mt-4">
                <div className="w-12 h-9 rounded bg-gradient-to-br from-yellow-200 to-yellow-600 opacity-80 border border-yellow-400/50 flex items-center justify-center overflow-hidden">
                  <div className="w-[120%] h-[1px] bg-black/20 absolute top-1/3"></div>
                  <div className="w-[120%] h-[1px] bg-black/20 absolute bottom-1/3"></div>
                  <div className="h-[120%] w-[1px] bg-black/20 absolute left-1/3"></div>
                  <div className="h-[120%] w-[1px] bg-black/20 absolute right-1/3"></div>
                </div>

                {/* Verification Badge */}
                <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-black/40 border border-white/10 text-[10px] text-emerald-400 font-mono">
                  <Check className="h-3 w-3" />
                  <span>ZK-VERIFIED</span>
                </div>
              </div>

              {/* Card Footer (User Details) */}
              <div className="relative z-20 mt-auto">
                <div className="mb-2">
                  <div className="text-[9px] text-white/40 font-mono uppercase tracking-wider">
                    Sovereign Handle
                  </div>
                  <div className="text-xl font-mono text-white tracking-wider flex items-center gap-2">
                    {handle ? `@${handle}` : <span className="text-white/80">@soberano</span>}
                    <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]"></div>
                  </div>
                </div>

                <div className="flex justify-between items-end">
                  <div className="font-mono text-[9px] text-white/50 max-w-[200px] break-all">
                    {displayedDid}
                  </div>
                  <QrCode className="h-9 w-9 text-white/80 mix-blend-overlay p-1 bg-white/10 rounded" />
                </div>
              </div>
            </div>

            {/* Reflection Shadow */}
            <div
              className="absolute -bottom-8 w-[90%] h-4 bg-black/50 blur-xl rounded-[100%]"
              style={{
                transform: `scale(${1 - Math.abs(rotation.x) * 0.01}) translateX(${rotation.y * -2}px)`,
              }}
            ></div>
          </div>
        </div>
      </div>
    </section>
  );
};
