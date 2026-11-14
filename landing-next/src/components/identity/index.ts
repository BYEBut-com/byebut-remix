/**
 * Identity module — UI components extracted from exists.global.
 *
 * Self-contained showcase of sovereign-identity UI flows (DID card, ZK proof
 * playground, DID resolver, key management, advanced architecture suite).
 *
 * IMPORTANT: the `core/` engines are demonstration/simulated implementations
 * ported verbatim from exists.global. They are NOT production cryptography —
 * do not present them as real ZK/zkTLS/WebAuthn verification without a real
 * backend. See README.md in this folder.
 */

export { IdentityProvider, useIdentity } from './context/IdentityContext';
export { ToastProvider, Toaster, useToast } from './components/ui/Toast';

export { IdentityPreview } from './components/IdentityPreview';
export { ZkVaultPlayground } from './components/ZkVaultPlayground';
export { AdvancedArchitectureSuite } from './components/AdvancedArchitectureSuite';
export { VerificationSection } from './components/VerificationSection';
export { KeyManagementSection } from './components/KeyManagementSection';
