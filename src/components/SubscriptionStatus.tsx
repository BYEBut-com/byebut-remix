import { useState, useEffect } from 'react';
import { paymentsApi } from '../lib/api';
import { CheckCircle2, Clock, XCircle, RefreshCw, AlertCircle } from 'lucide-react';

interface SubscriptionStatusProps {
  externalReference?: string;
  autoPoll?: boolean;
  pollInterval?: number;
  onStatusChange?: (status: string) => void;
}

interface SubscriptionData {
  id: string;
  status: 'trial' | 'active' | 'cancelled' | 'expired' | 'pending';
  planType: 'free' | 'family' | 'enterprise';
  externalReference: string;
  activatedAt?: string;
  currentPeriodEndsAt?: string;
  maxDevices?: number;
  amount?: number;
  currency?: string;
}

export default function SubscriptionStatus({
  externalReference,
  autoPoll = true,
  pollInterval = 5000,
  onStatusChange,
}: SubscriptionStatusProps) {
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const response = await paymentsApi.getSubscriptionStatus(externalReference);
      
      if (response.error) {
        setError(response.error);
        setSubscription(null);
      } else if (response.data?.exists && response.data?.subscription) {
        setSubscription(response.data.subscription);
        setError(null);
        if (onStatusChange) {
          onStatusChange(response.data.subscription.status);
        }
      } else {
        setSubscription(null);
        setError(null);
      }
      
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch subscription status');
      setSubscription(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();

    let intervalId: NodeJS.Timeout;
    if (autoPoll) {
      intervalId = setInterval(fetchStatus, pollInterval);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [externalReference, autoPoll, pollInterval]);

  const getStatusIcon = () => {
    if (loading) return <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />;
    
    switch (subscription?.status) {
      case 'active':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'pending':
        return <Clock className="w-5 h-5 text-yellow-500" />;
      case 'cancelled':
      case 'expired':
        return <XCircle className="w-5 h-5 text-red-500" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusText = () => {
    if (loading) return 'Checking status...';
    if (error) return `Error: ${error}`;
    if (!subscription) return 'No subscription found';
    
    switch (subscription.status) {
      case 'active':
        return 'Subscription Active';
      case 'pending':
        return 'Payment Pending';
      case 'cancelled':
        return 'Subscription Cancelled';
      case 'expired':
        return 'Subscription Expired';
      case 'trial':
        return 'Trial Period';
      default:
        return 'Unknown Status';
    }
  };

  const getStatusColor = () => {
    if (error) return 'bg-red-50 border-red-200 text-red-800';
    if (!subscription) return 'bg-gray-50 border-gray-200 text-gray-800';
    
    switch (subscription.status) {
      case 'active':
        return 'bg-green-50 border-green-200 text-green-800';
      case 'pending':
        return 'bg-yellow-50 border-yellow-200 text-yellow-800';
      case 'cancelled':
      case 'expired':
        return 'bg-red-50 border-red-200 text-red-800';
      case 'trial':
        return 'bg-blue-50 border-blue-200 text-blue-800';
      default:
        return 'bg-gray-50 border-gray-200 text-gray-800';
    }
  };

  return (
    <div className={`p-4 rounded-lg border ${getStatusColor()}`}>
      <div className="flex items-center gap-3">
        {getStatusIcon()}
        <div className="flex-1">
          <div className="font-semibold">{getStatusText()}</div>
          {subscription && (
            <div className="text-sm opacity-75 mt-1">
              <div>Plan: {subscription.planType}</div>
              {subscription.amount && (
                <div>Amount: {subscription.currency} {subscription.amount}</div>
              )}
              {subscription.currentPeriodEndsAt && (
                <div>
                  Renews: {new Date(subscription.currentPeriodEndsAt).toLocaleDateString()}
                </div>
              )}
              {subscription.maxDevices && (
                <div>Max Devices: {subscription.maxDevices}</div>
              )}
            </div>
          )}
        </div>
        {!autoPoll && (
          <button
            onClick={fetchStatus}
            className="p-2 hover:bg-black/10 rounded-lg transition-colors"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
      {lastUpdated && (
        <div className="text-xs opacity-50 mt-2">
          Last updated: {lastUpdated.toLocaleTimeString()}
        </div>
      )}
    </div>
  );
}
