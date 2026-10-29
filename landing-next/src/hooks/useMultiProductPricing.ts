/**
 * Hook for interacting with Rust Sidecar Multi-Product Pricing Engine
 *
 * This is the single source of truth for pricing and tenant management.
 * All frontends use this hook for pricing calculations and tenant resolution.
 * No duplicate pricing logic anywhere.
 */

import { useState, useCallback, useEffect } from 'react';
import type {
  ProductType,
  SubscriptionTier,
  BillingCycle,
  SubscriptionStatus,
  PricingRequest,
  PricingResponse,
  ProductPricing,
  UserSubscription,
  TenantInfo,
  CustomDomainRequest,
} from '@/types/rust-contracts';

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

export function useMultiProductPricing() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Calculate pricing for a product/tier/cycle combination
   */
  const calculatePricing = useCallback(
    async (request: PricingRequest): Promise<PricingResponse | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/calculate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });

        if (!response.ok) {
          throw new Error(`Failed to calculate pricing: ${response.statusText}`);
        }

        const data = await response.json();
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to calculate pricing');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Get all pricing for a product
   */
  const getProductPricing = useCallback(
    async (productType: string): Promise<ProductPricing | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `${RUST_SIDECAR_URL}/api/multi-product/pricing/${productType}`
        );

        if (!response.ok) {
          throw new Error(`Failed to get product pricing: ${response.statusText}`);
        }

        const data = await response.json();
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to get product pricing');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Resolve tenant from current hostname
   */
  const resolveTenant = useCallback(async (): Promise<TenantInfo | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/resolve-tenant`);

      if (!response.ok) {
        throw new Error(`Failed to resolve tenant: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve tenant');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get product type from current hostname
   */
  const getProductType = useCallback(async (): Promise<ProductType | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/product-type`);

      if (!response.ok) {
        throw new Error(`Failed to get product type: ${response.statusText}`);
      }

      const data = await response.json();
      return data.product_type || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get product type');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Create user subscription
   */
  const createSubscription = useCallback(
    async (subscription: UserSubscription): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/subscription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(subscription),
        });

        if (!response.ok) {
          throw new Error(`Failed to create subscription: ${response.statusText}`);
        }

        const data = await response.json();
        return data.message === 'Subscription created successfully';
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create subscription');
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Get user subscriptions
   */
  const getUserSubscriptions = useCallback(
    async (userId: string): Promise<UserSubscription[] | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `${RUST_SIDECAR_URL}/api/multi-product/subscriptions/${userId}`
        );

        if (!response.ok) {
          throw new Error(`Failed to get user subscriptions: ${response.statusText}`);
        }

        const data = await response.json();
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to get user subscriptions');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Register custom domain for tenant
   */
  const registerCustomDomain = useCallback(
    async (request: CustomDomainRequest): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/custom-domain`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });

        if (!response.ok) {
          throw new Error(`Failed to register custom domain: ${response.statusText}`);
        }

        const data = await response.json();
        return data.message === 'Custom domain registered successfully';
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to register custom domain');
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return {
    isLoading,
    error,
    calculatePricing,
    getProductPricing,
    resolveTenant,
    getProductType,
    createSubscription,
    getUserSubscriptions,
    registerCustomDomain,
    clearError: () => setError(null),
  };
}

/**
 * Hook for tenant-specific data (simplified version)
 */
export function useTenant() {
  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { resolveTenant } = useMultiProductPricing();

  useEffect(() => {
    const loadTenant = async () => {
      setIsLoading(true);
      const tenantInfo = await resolveTenant();
      setTenant(tenantInfo);
      setIsLoading(false);
    };

    loadTenant();
  }, [resolveTenant]);

  return {
    tenant,
    isLoading,
    error,
    refresh: () => resolveTenant().then(setTenant),
    clearError: () => setError(null),
  };
}

/**
 * Hook for product type detection
 */
export function useProductType() {
  const [productType, setProductType] = useState<ProductType | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { getProductType: getProductTypeFromServer } = useMultiProductPricing();

  useEffect(() => {
    const loadProductType = async () => {
      setIsLoading(true);
      const type = await getProductTypeFromServer();
      setProductType(type);
      setIsLoading(false);
    };

    loadProductType();
  }, [getProductTypeFromServer]);

  return {
    productType,
    isLoading,
    error,
    refresh: () => getProductTypeFromServer().then(setProductType),
    clearError: () => setError(null),
  };
}
