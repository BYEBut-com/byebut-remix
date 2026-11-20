'use client';

/**
 * BtcTicker — precio BTC/USDT en vivo desde la API pública de Binance.
 *
 * Es la misma fuente que alimenta el oráculo de predicciones
 * (rust-prediction-sidecar api/oracles/binance.rs): un solo dato,
 * dos mercados — prediction engine y la vitrina del casino.
 * CORS abierto en api.binance.com; fallback silencioso si falla.
 */

import { useEffect, useRef, useState } from 'react';

interface Ticker {
  price: number;
  changePct: number;
}

const REFRESH_MS = 20_000;

interface Props {
  /** Callback con el último precio cargado (para crédito demo BTC). */
  onPrice?: (price: number) => void;
}

export function BtcTicker({ onPrice }: Props = {}) {
  const [t, setT] = useState<Ticker | null>(null);
  const onPriceRef = useRef(onPrice);
  onPriceRef.current = onPrice;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT', {
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) return;
        const d = (await res.json()) as { lastPrice: string; priceChangePercent: string };
        if (!alive) return;
        setT({
          price: parseFloat(d.lastPrice),
          changePct: parseFloat(d.priceChangePercent),
        });
        onPriceRef.current?.(parseFloat(d.lastPrice));
      } catch {
        /* sin red / CORS / rate limit → queda el último valor o nada */
      }
    };
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!t) return null;

  const up = t.changePct >= 0;
  return (
    <span
      className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/40 px-3 py-1 font-mono text-[11px]"
      title="BTC/USDT · Binance · refresca cada 20s"
    >
      <span className="text-amber-400">₿</span>
      <span className="text-zinc-200 tabular">
        ${t.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}
      </span>
      <span className={up ? 'text-emerald-400' : 'text-red-400'}>
        {up ? '▲' : '▼'} {Math.abs(t.changePct).toFixed(2)}%
      </span>
    </span>
  );
}
