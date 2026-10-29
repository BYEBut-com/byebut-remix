'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/contexts/auth-store';

interface UpsellOpportunity {
  userId: string;
  currentPlan: string;
  triggerId: string;
  campaignId: string;
  urgency: 'low' | 'medium' | 'high';
  reason: string;
  recommendedAction: string;
  expectedValue: number;
}

interface UpsellCampaign {
  id: string;
  name: string;
  message: string;
  ctaText: string;
  offerType: 'discount' | 'trial_extension' | 'feature_unlock' | 'bundle';
  offerValue: number;
  dismissible: boolean;
  targetPlan: string;
}

export function useUpsell() {
  const { user, isAuthenticated } = useAuthStore();
  const [opportunities, setOpportunities] = useState<UpsellOpportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentCampaign, setCurrentCampaign] = useState<UpsellCampaign | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Fetch upsell opportunities
  const fetchOpportunities = async () => {
    if (!isAuthenticated || !user) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const response = await fetch('/api/upsell/opportunities', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch opportunities');
      }

      const data = await response.json();
      setOpportunities(data.data || []);

      // Auto-show highest priority opportunity
      if (data.data && data.data.length > 0) {
        const topOpportunity = data.data[0];
        await showCampaign(topOpportunity.campaignId);
      }
    } catch (error) {
      console.error('Error fetching upsell opportunities:', error);
    } finally {
      setLoading(false);
    }
  };

  // Show specific campaign
  const showCampaign = async (campaignId: string) => {
    try {
      const token = localStorage.getItem('auth_token');
      const response = await fetch(`/api/upsell/campaign/${campaignId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch campaign');
      }

      const data = await response.json();
      setCurrentCampaign(data.data);
      setShowModal(true);

      // Track that the upsell was shown
      await trackInteraction(campaignId, 'shown');
    } catch (error) {
      console.error('Error showing campaign:', error);
    }
  };

  // Track user interaction with upsell
  const trackInteraction = async (
    campaignId: string,
    action: 'shown' | 'dismissed' | 'clicked' | 'converted'
  ) => {
    try {
      const token = localStorage.getItem('auth_token');
      await fetch('/api/upsell/interaction', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          campaignId,
          action,
        }),
      });
    } catch (error) {
      console.error('Error tracking interaction:', error);
    }
  };

  // Handle campaign action (click)
  const handleAction = async () => {
    if (!currentCampaign) return;

    await trackInteraction(currentCampaign.id, 'clicked');

    // Redirect to pricing or upgrade page
    window.location.href = `/pricing?campaign=${currentCampaign.id}`;
  };

  // Handle campaign dismissal
  const handleDismiss = async () => {
    if (!currentCampaign) return;

    await trackInteraction(currentCampaign.id, 'dismissed');
    setShowModal(false);
    setCurrentCampaign(null);
  };

  // Close modal
  const closeModal = () => {
    setShowModal(false);
    setCurrentCampaign(null);
  };

  // Auto-check for opportunities on mount and user change
  useEffect(() => {
    if (isAuthenticated && user) {
      fetchOpportunities();
    }
  }, [isAuthenticated, user]);

  return {
    opportunities,
    loading,
    currentCampaign,
    showModal,
    showCampaign,
    handleAction,
    handleDismiss,
    closeModal,
    fetchOpportunities,
  };
}
