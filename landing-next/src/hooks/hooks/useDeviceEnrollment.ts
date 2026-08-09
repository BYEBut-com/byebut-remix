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
  const startEnrollment = useCallback(async (platform: 'windows' | 'macos' | 'linux') => {
    setDevicePlatform(platform);
    setCurrentStep(1);
    
    try {
      const response = await fetch('/api/devices/enrollment/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent_id: parentId,
          platform,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setEnrollmentToken(data.token);
        setManualCode(data.manual_code);
        setQrCodeUrl(data.qr_code_url);
      } else {
        // Fallback: generar token local
        const token = `enroll_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const manualCode = token.toUpperCase().substring(0, 6);
        setEnrollmentToken(token);
        setManualCode(manualCode);
        setQrCodeUrl(`https://api.qrserver.com/v1/create-qr-code/?data=${token}`);
      }
    } catch (err) {
      // Fallback: generar token local
      const token = `enroll_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const manualCode = token.toUpperCase().substring(0, 6);
      setEnrollmentToken(token);
      setManualCode(manualCode);
      setQrCodeUrl(`https://api.qrserver.com/v1/create-qr-code/?data=${token}`);
    }
  }, [parentId]);

  // Paso 2: Generar QR code
  const generateQRCode = useCallback(async () => {
    if (!enrollmentToken) return;
    
    setCurrentStep(2);
    
    // QR code URL ya generado en startEnrollment
    // Aquí se podría usar una librería como qrcode.react para generar localmente
  }, [enrollmentToken]);

  // Paso 3: Verificar linking (QR scan o código manual)
  const verifyLinking = useCallback(async (code: string): Promise<boolean> => {
    setCurrentStep(3);
    
    try {
      const response = await fetch('/api/devices/enrollment/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          enrollment_token: enrollmentToken,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setDeviceLinked(data.linked);
        if (data.linked) {
          setDeviceInfo(data.device_info);
          setDeviceVerified(true);
          setCurrentStep(4);
        }
        return data.linked;
      }
      return false;
    } catch (err) {
      console.error('Error verifying linking:', err);
      return false;
    }
  }, [enrollmentToken]);

  // Paso 4: Check device status
  const checkDeviceStatus = useCallback(async (token: string): Promise<DeviceInfo | null> => {
    try {
      const response = await fetch(`/api/devices/enrollment/status/${token}`);
      if (response.ok) {
        const data = await response.json();
        setDeviceInfo(data);
        setDeviceVerified(data.verified);
        return data;
      }
      return null;
    } catch (err) {
      console.error('Error checking device status:', err);
      return null;
    }
  }, []);

  // Paso 5: Completar enrollment
  const completeEnrollment = useCallback(async () => {
    setCurrentStep(5);
    
    try {
      const response = await fetch('/api/devices/enrollment/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enrollment_token: enrollmentToken,
          parent_id: parentId,
        }),
      });
      
      if (response.ok) {
        setEnrollmentComplete(true);
        setCurrentStep(5); // Completed
      }
    } catch (err) {
      console.error('Error completing enrollment:', err);
    }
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