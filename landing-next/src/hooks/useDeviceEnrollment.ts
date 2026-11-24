/**
 * useDeviceEnrollment - Hook para enrollment de dispositivos con QR code
 *
 * Implementa:
 * - Wizard paso-a-paso para enrollment
 * - QR code generation para linking
 * - PWA scan-to-link
 * - Manual code fallback
 */

import { useState, useCallback } from 'react';
import { request } from '@/lib/api';

interface DeviceEnrollmentResult {
  // Estado del wizard
  currentStep: number;
  totalSteps: number;
  enrollmentComplete: boolean;

  // Datos del enrollment
  enrollmentToken: string | null;
  qrCodeUrl: string | null;
  manualCode: string | null;
  devicePlatform: 'windows' | 'macos' | 'linux' | null;

  // Estado del dispositivo
  deviceLinked: boolean;
  deviceVerified: boolean;
  deviceInfo: DeviceInfo | null;

  // Acciones
  startEnrollment: (platform: 'windows' | 'macos' | 'linux') => Promise<void>;
  generateQRCode: () => Promise<void>;
  verifyLinking: (code: string) => Promise<boolean>;
  checkDeviceStatus: (token: string) => Promise<DeviceInfo | null>;
  completeEnrollment: () => Promise<void>;
  resetEnrollment: () => void;
  setCurrentStep: (step: number) => void;
}

interface DeviceInfo {
  id: string;
  platform: string;
  osVersion: string;
  agentVersion: string;
  enrolledAt: string;
  lastHeartbeat: string;
  status: 'active' | 'offline' | 'error';
}

export function useDeviceEnrollment(parentId?: string): DeviceEnrollmentResult {
  const [currentStep, setCurrentStep] = useState(0);
  const [totalSteps] = useState(5);
  const [enrollmentComplete, setEnrollmentComplete] = useState(false);
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState<string | null>(null);
  const [devicePlatform, setDevicePlatform] = useState<'windows' | 'macos' | 'linux' | null>(null);
  const [deviceLinked, setDeviceLinked] = useState(false);
  const [deviceVerified, setDeviceVerified] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  // Paso 1: Iniciar enrollment
  const startEnrollment = useCallback(
    async (platform: 'windows' | 'macos' | 'linux') => {
      setDevicePlatform(platform);
      setCurrentStep(1);

      const response = await request<{
        token: string;
        manual_code: string;
        qr_code_url: string;
        expires_at: string;
      }>('POST', '/api/v1/devices/enrollment/start', {
        parent_id: parentId,
        platform,
      });

      if (response.error || !response.data) {
        setCurrentStep(0);
        throw new Error(response.error || 'No se pudo iniciar la vinculacion del dispositivo.');
      }

      setEnrollmentToken(response.data.token);
      setManualCode(response.data.manual_code);
      setQrCodeUrl(response.data.qr_code_url);
    },
    [parentId]
  );

  // Paso 2: Generar QR code
  const generateQRCode = useCallback(async () => {
    if (!enrollmentToken) return;

    setCurrentStep(2);

    // QR code URL ya generado en startEnrollment
    // Aquí se podría usar una librería como qrcode.react para generar localmente
  }, [enrollmentToken]);

  // Paso 3: Verificar linking (QR scan o código manual)
  const verifyLinking = useCallback(
    async (code: string): Promise<boolean> => {
      setCurrentStep(3);

      const response = await request<{
        linked: boolean;
        device_info?: DeviceInfo;
      }>('POST', '/api/v1/devices/enrollment/verify', {
        code,
        enrollment_token: enrollmentToken,
      });

      if (response.error || !response.data) {
        console.error('Error verifying linking:', response.error);
        return false;
      }

      setDeviceLinked(response.data.linked);
      if (response.data.linked) {
        setDeviceInfo(response.data.device_info || null);
        setDeviceVerified(true);
        setCurrentStep(4);
      }
      return response.data.linked;
    },
    [enrollmentToken]
  );

  // Paso 4: Check device status
  const checkDeviceStatus = useCallback(async (token: string): Promise<DeviceInfo | null> => {
    const response = await request<{
      status: string;
      verified: boolean;
      device_info: DeviceInfo | null;
    }>('GET', `/api/v1/devices/enrollment/status/${encodeURIComponent(token)}`);

    if (response.error || !response.data) {
      console.error('Error checking device status:', response.error);
      return null;
    }

    setDeviceInfo(response.data.device_info);
    setDeviceVerified(response.data.verified);
    return response.data.device_info;
  }, []);

  // Paso 5: Completar enrollment
  const completeEnrollment = useCallback(async () => {
    setCurrentStep(5);
    const response = await request<{ success: boolean }>(
      'POST',
      '/api/v1/devices/enrollment/complete',
      {
        enrollment_token: enrollmentToken,
        parent_id: parentId,
      }
    );

    if (response.error || !response.data?.success) {
      console.error('Error completing enrollment:', response.error);
      return;
    }

    setEnrollmentComplete(true);
    setCurrentStep(5);
  }, [enrollmentToken, parentId]);

  const resetEnrollment = useCallback(() => {
    setCurrentStep(0);
    setEnrollmentComplete(false);
    setEnrollmentToken(null);
    setQrCodeUrl(null);
    setManualCode(null);
    setDevicePlatform(null);
    setDeviceLinked(false);
    setDeviceVerified(false);
    setDeviceInfo(null);
  }, []);

  return {
    currentStep,
    totalSteps,
    enrollmentComplete,
    enrollmentToken,
    qrCodeUrl,
    manualCode,
    devicePlatform,
    deviceLinked,
    deviceVerified,
    deviceInfo,
    startEnrollment,
    generateQRCode,
    verifyLinking,
    checkDeviceStatus,
    completeEnrollment,
    resetEnrollment,
    setCurrentStep,
  };
}
