'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { existsClient } from '../core/client';
import { KeyPair } from '../core/crypto/crypto';
import { DIDDocument, DIDResolutionResult } from '../core/did/types';
import { VerifiableCredential } from '../core/credentials/types';
import { Persona } from '../core/storage';
import { ZKCircuitType, ZKProof, ZKVerificationResult } from '../core/zk/types';
import { PasskeyCredential, PasskeySignatureResult } from '../core/auth/types';
import { WebProof, TLSProofTemplate } from '../core/zktls/types';
import { RecoveryPackage, GuardianShare, RecoveryResult } from '../core/recovery/types';
import { HumanityAuditReport } from '../core/trust/types';

interface IdentityContextValue {
  keyPair: KeyPair | null;
  didDocument: DIDDocument | null;
  activeDID: string | null;
  credentials: VerifiableCredential[];
  personas: Persona[];
  passkeys: PasskeyCredential[];
  webProofs: WebProof[];
  recoveryPackage: RecoveryPackage | null;
  peerEndorsementsCount: number;
  isLoading: boolean;
  createIdentity: (alias?: string) => Promise<{ keyPair: KeyPair; didDocument: DIDDocument }>;
  importPrivateKey: (keyHex: string) => Promise<{ keyPair: KeyPair; didDocument: DIDDocument }>;
  createSubPersona: (name: string, purpose: Persona['purpose']) => Promise<Persona>;
  resolveDID: (did: string) => Promise<DIDResolutionResult>;
  generateZKProof: (
    circuit: ZKCircuitType,
    privateInputs: Record<string, unknown>,
    publicInputs: Record<string, unknown>
  ) => Promise<ZKProof>;
  verifyZKProof: (proof: ZKProof) => Promise<ZKVerificationResult>;
  createPasskey: (alias: string) => Promise<PasskeyCredential>;
  authenticatePasskey: (credentialId: string) => Promise<PasskeySignatureResult>;
  generateWebProof: (
    template: TLSProofTemplate,
    customInputs?: Record<string, string | number | boolean>
  ) => Promise<WebProof>;
  setupSocialRecovery: (threshold?: number, totalShares?: number) => Promise<RecoveryPackage>;
  recoverMasterKey: (shares: GuardianShare[], threshold?: number) => Promise<RecoveryResult>;
  addPeerEndorsement: () => number;
  evaluateProofOfHumanity: () => Promise<HumanityAuditReport>;
  resetIdentity: () => void;
}

const IdentityContext = createContext<IdentityContextValue | null>(null);

export const IdentityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [keyPair, setKeyPair] = useState<KeyPair | null>(null);
  const [didDocument, setDidDocument] = useState<DIDDocument | null>(null);
  const [credentials, setCredentials] = useState<VerifiableCredential[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [passkeys, setPasskeys] = useState<PasskeyCredential[]>([]);
  const [webProofs, setWebProofs] = useState<WebProof[]>([]);
  const [recoveryPackage, setRecoveryPackage] = useState<RecoveryPackage | null>(null);
  const [peerEndorsementsCount, setPeerEndorsementsCount] = useState<number>(3);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize from vault or auto-provision sovereign genesis identity
  useEffect(() => {
    const init = async () => {
      try {
        let currentKey = existsClient.getKeyPair();
        let currentDoc = existsClient.getDIDDocument();

        // If vault empty, bootstrap a default sovereign identity so user can immediately interact with ZK features
        if (!currentKey || !currentDoc) {
          const created = await existsClient.createIdentity('soberano');
          currentKey = created.keyPair;
          currentDoc = created.didDocument;
        }

        setKeyPair(currentKey);
        setDidDocument(currentDoc);
        setCredentials(existsClient.getCredentials());
        setPersonas(existsClient.getPersonas());
        setPasskeys(existsClient.getPasskeys());
        setWebProofs(existsClient.getWebProofs());
        setRecoveryPackage(existsClient.getRecoveryPackage());
        setPeerEndorsementsCount(existsClient.getPeerEndorsementsCount());
      } catch (err) {
        console.error('Failed to initialize Identity Vault:', err);
      } finally {
        setIsLoading(false);
      }
    };

    init();
  }, []);

  const createIdentity = useCallback(async (alias?: string) => {
    setIsLoading(true);
    try {
      const res = await existsClient.createIdentity(alias);
      setKeyPair(res.keyPair);
      setDidDocument(res.didDocument);
      setCredentials(existsClient.getCredentials());
      setPersonas(existsClient.getPersonas());
      return res;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const importPrivateKey = useCallback(async (keyHex: string) => {
    setIsLoading(true);
    try {
      const res = await existsClient.importPrivateKey(keyHex);
      setKeyPair(res.keyPair);
      setDidDocument(res.didDocument);
      setCredentials(existsClient.getCredentials());
      setPersonas(existsClient.getPersonas());
      return res;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createSubPersona = useCallback(async (name: string, purpose: Persona['purpose']) => {
    const p = await existsClient.createSubPersona(name, purpose);
    setPersonas([...existsClient.getPersonas()]);
    return p;
  }, []);

  const resolveDID = useCallback(async (did: string) => {
    return existsClient.resolveDID(did);
  }, []);

  const generateZKProof = useCallback(
    async (
      circuit: ZKCircuitType,
      privateInputs: Record<string, unknown>,
      publicInputs: Record<string, unknown>
    ) => {
      return existsClient.generateZKProof(circuit, privateInputs, publicInputs);
    },
    []
  );

  const verifyZKProof = useCallback(async (proof: ZKProof) => {
    return existsClient.verifyZKProof(proof);
  }, []);

  const createPasskey = useCallback(async (alias: string) => {
    const cred = await existsClient.createPasskey(alias);
    setPasskeys([...existsClient.getPasskeys()]);
    return cred;
  }, []);

  const authenticatePasskey = useCallback(async (credentialId: string) => {
    return existsClient.authenticatePasskey(credentialId);
  }, []);

  const generateWebProof = useCallback(
    async (
      template: TLSProofTemplate,
      customInputs?: Record<string, string | number | boolean>
    ) => {
      const wp = await existsClient.generateWebProof(template, customInputs);
      setWebProofs([...existsClient.getWebProofs()]);
      setCredentials([...existsClient.getCredentials()]);
      return wp;
    },
    []
  );

  const setupSocialRecovery = useCallback(async (threshold?: number, totalShares?: number) => {
    const pkg = await existsClient.setupSocialRecovery(threshold, totalShares);
    setRecoveryPackage(pkg);
    return pkg;
  }, []);

  const recoverMasterKey = useCallback(async (shares: GuardianShare[], threshold?: number) => {
    return existsClient.recoverMasterKey(shares, threshold);
  }, []);

  const addPeerEndorsement = useCallback(() => {
    const count = existsClient.addPeerEndorsement();
    setPeerEndorsementsCount(count);
    return count;
  }, []);

  const evaluateProofOfHumanity = useCallback(async () => {
    return existsClient.evaluateProofOfHumanity();
  }, []);

  const resetIdentity = useCallback(() => {
    existsClient.resetVault();
    setKeyPair(null);
    setDidDocument(null);
    setCredentials([]);
    setPersonas([]);
    setPasskeys([]);
    setWebProofs([]);
    setRecoveryPackage(null);
    setPeerEndorsementsCount(3);
  }, []);

  const activeDID = didDocument?.id || null;

  return (
    <IdentityContext.Provider
      value={{
        keyPair,
        didDocument,
        activeDID,
        credentials,
        personas,
        passkeys,
        webProofs,
        recoveryPackage,
        peerEndorsementsCount,
        isLoading,
        createIdentity,
        importPrivateKey,
        createSubPersona,
        resolveDID,
        generateZKProof,
        verifyZKProof,
        createPasskey,
        authenticatePasskey,
        generateWebProof,
        setupSocialRecovery,
        recoverMasterKey,
        addPeerEndorsement,
        evaluateProofOfHumanity,
        resetIdentity,
      }}
    >
      {children}
    </IdentityContext.Provider>
  );
};

export const useIdentity = (): IdentityContextValue => {
  const context = useContext(IdentityContext);
  if (!context) {
    throw new Error('useIdentity must be used within an IdentityProvider');
  }
  return context;
};
