//! FFT radix-2 iterativa (Cooley-Tukey). Señal real → espectro complejo.
//! Rechaza tamaños que no sean potencia de 2 (el caller zero-paddea si quiere).

use crate::error::{limits, MathError};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Complex {
    pub re: f64,
    pub im: f64,
}

impl Complex {
    fn add(self, o: Self) -> Self {
        Self { re: self.re + o.re, im: self.im + o.im }
    }
    fn sub(self, o: Self) -> Self {
        Self { re: self.re - o.re, im: self.im - o.im }
    }
    fn mul(self, o: Self) -> Self {
        Self {
            re: self.re * o.re - self.im * o.im,
            im: self.re * o.im + self.im * o.re,
        }
    }
    #[allow(dead_code)]
    fn scale(self, s: f64) -> Self {
        Self { re: self.re * s, im: self.im * s }
    }
    #[allow(dead_code)]
    fn conj(self) -> Self {
        Self { re: self.re, im: -self.im }
    }
    pub fn magnitude(self) -> f64 {
        self.re.hypot(self.im)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct FftResult {
    /// Frecuencias en Hz (solo mitad del espectro, 0..Nyquist).
    pub frequencies: Vec<f64>,
    /// Magnitudes normalizadas por N.
    pub magnitudes: Vec<f64>,
    /// Índices de los `top_k` picos (ordenados por magnitud desc).
    pub peaks: Vec<usize>,
    pub n: usize,
}

/// FFT directa sobre señal real. Devuelve mitad del espectro (simétrica).
pub fn fft(signal: &[f64], sample_rate: f64, top_k: usize) -> Result<FftResult, MathError> {
    let n = signal.len();
    if n == 0 || n > limits::MAX_FFT_LEN {
        return Err(MathError::LimitExceeded {
            detail: format!("fft len={n}, máximo {} y potencia de 2", limits::MAX_FFT_LEN),
        });
    }
    if !n.is_power_of_two() {
        return Err(MathError::InvalidSize(n));
    }
    if sample_rate <= 0.0 || !sample_rate.is_finite() {
        return Err(MathError::InvalidParams("sample_rate > 0 finito"));
    }

    // Bit-reversal permutation.
    let mut data: Vec<Complex> = signal.iter().map(|&v| Complex { re: v, im: 0.0 }).collect();
    let bits = n.trailing_zeros();
    for i in 0..n {
        let j = i.reverse_bits() >> (usize::BITS - bits);
        if i < j {
            data.swap(i, j);
        }
    }

    // Butterflies.
    let mut len = 2;
    while len <= n {
        let ang = -2.0 * PI / len as f64;
        let wlen = Complex { re: ang.cos(), im: ang.sin() };
        let half = len / 2;
        for i in (0..n).step_by(len) {
            let mut w = Complex { re: 1.0, im: 0.0 };
            for j in 0..half {
                let u = data[i + j];
                let v = data[i + j + half].mul(w);
                data[i + j] = u.add(v);
                data[i + j + half] = u.sub(v);
                w = w.mul(wlen);
            }
        }
        len *= 2;
    }

    // Mitad del espectro (0..Nyquist) normalizada por N.
    let half_n = n / 2 + 1;
    let mut frequencies = Vec::with_capacity(half_n);
    let mut magnitudes = Vec::with_capacity(half_n);
    for k in 0..half_n {
        frequencies.push(k as f64 * sample_rate / n as f64);
        magnitudes.push(data[k].magnitude() / n as f64);
    }
    // Espectro de una cara: bins interiores duplican su contribución
    // (simetría de señal real); DC y Nyquist NO se duplican.
    for k in 1..half_n.saturating_sub(1) {
        magnitudes[k] *= 2.0;
    }

    let mut order: Vec<usize> = (0..half_n).collect();
    order.sort_by(|&a, &b| magnitudes[b].partial_cmp(&magnitudes[a]).unwrap());
    let peaks: Vec<usize> = order.into_iter().take(top_k.min(half_n)).collect();

    Ok(FftResult { frequencies, magnitudes, peaks, n })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dft_naive(signal: &[f64], k: usize) -> Complex {
        let n = signal.len();
        let mut re = 0.0;
        let mut im = 0.0;
        for (t, &v) in signal.iter().enumerate() {
            let ang = -2.0 * PI * k as f64 * t as f64 / n as f64;
            re += v * ang.cos();
            im += v * ang.sin();
        }
        Complex { re, im }
    }

    #[test]
    fn matches_naive_dft() {
        let n = 8;
        let signal: Vec<f64> = (0..n).map(|i| (i as f64 * 0.7).sin() + 0.3 * i as f64).collect();
        // FFT interna — replicamos el pipeline llamando fft y comparando magnitud
        // contra DFT naive en k=3 (normalizada ×2 por simetría real).
        let r = fft(&signal, 100.0, 4).unwrap();
        let naive = dft_naive(&signal, 3);
        // magnitudes[k] = |X_k|/N*2 para k interior
        let expected = naive.magnitude() / n as f64 * 2.0;
        assert!((r.magnitudes[3] - expected).abs() < 1e-9);
        assert!((r.frequencies[3] - 37.5).abs() < 1e-9); // 3*100/8
    }

    #[test]
    fn detects_pure_tone() {
        // Seno puro de 10 Hz, fs=100, n=100 → padear a 128
        let n = 128;
        let fs = 100.0;
        let f0 = 10.0;
        let signal: Vec<f64> = (0..n).map(|i| (2.0 * PI * f0 * i as f64 / fs).sin()).collect();
        let r = fft(&signal, fs, 3).unwrap();
        // Pico esperado en k = f0*n/fs = 12.8 → bins 12 y 13 comparten energía
        let top = r.peaks[0];
        assert!(top == 12 || top == 13, "peak en bin {top}");
        assert!(r.magnitudes[top] > 0.4, "magnitud {}", r.magnitudes[top]);
    }

    #[test]
    fn rejects_non_power_of_two() {
        assert!(fft(&[1.0, 2.0, 3.0], 100.0, 2).is_err());
        assert!(fft(&[], 100.0, 2).is_err());
    }
}
