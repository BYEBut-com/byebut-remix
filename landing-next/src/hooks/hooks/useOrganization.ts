/**
 * useOrganization - Hook para gestión de organizaciones
 * Datos 100% reales – sin mocks – multi-tenant
 * 
 * Este hook maneja la creación, listado y gestión de organizaciones enterprise.
 */

import { useState, useEffect } from 'react';
import { organizationsApi, type Organization } from '../../lib/api';

export function useOrganization() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrganizations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.list();
      if (res.error) {
        setError(res.error);
      } else {
        setOrganizations(res.data?.organizations || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    await loadOrganizations();
  };

  const createOrganization = async (data: {
    name: string;
    slug?: string;
    plan_tier?: string;
    industry?: string;
    size?: number;
    country?: string;
    timezone?: string;
    settings?: Record<string, any>;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.create(data);
      if (res.error) {
        setError(res.error);
        return null;
      }
      await loadOrganizations();
      return res.data?.organization || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const getOrganization = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.get(id);
      if (res.error) {
        setError(res.error);
        return null;
      }
      return res.data?.organization || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get organization');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const updateOrganization = async (id: string, data: Partial<Organization>) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.update(id, data);
      if (res.error) {
        setError(res.error);
        return null;
      }
      await loadOrganizations();
      return res.data?.organization || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update organization');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const deleteOrganization = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.delete(id);
      if (res.error) {
        setError(res.error);
        return false;
      }
      await loadOrganizations();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete organization');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const getOrganizationMetrics = async (id: string, from?: string, to?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.getMetrics(id, from, to);
      if (res.error) {
        setError(res.error);
        return [];
      }
      return res.data?.metrics || [];
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get organization metrics');
      return [];
    } finally {
      setLoading(false);
    }
  };

  const getEsgReport = async (id: string, period?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.getEsgReport(id, period);
      if (res.error) {
        setError(res.error);
        return null;
      }
      return res.data?.report || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get ESG report');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const inviteMember = async (id: string, email: string, role: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.inviteMember(id, email, role);
      if (res.error) {
        setError(res.error);
        return null;
      }
      return res.data?.member || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite member');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const updateMemberRole = async (id: string, userId: string, role: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.updateMemberRole(id, userId, role);
      if (res.error) {
        setError(res.error);
        return null;
      }
      return res.data?.member || null;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update member role');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const removeMember = async (id: string, userId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await organizationsApi.removeMember(id, userId);
      if (res.error) {
        setError(res.error);
        return false;
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove member');
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrganizations();
  }, []);

  return {
    organizations,
    loading,
    error,
    loadOrganizations,
    refresh,
    createOrganization,
    getOrganization,
    updateOrganization,
    deleteOrganization,
    getOrganizationMetrics,
    getEsgReport,
    inviteMember,
    updateMemberRole,
    removeMember,
  };
}
