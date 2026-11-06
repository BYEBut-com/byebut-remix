/**
 * ApprovalQueuePanel Component
 *
 * Displays pending approvals with approve/reject actions
 */

'use client';

import React, { useState } from 'react';

interface ApprovalRequest {
  approval_id: string;
  task_id: string;
  capability: string;
  priority: string;
  created_at_ms: number;
  orchestrator: string;
}

interface ApprovalQueuePanelProps {
  pendingApprovals: number;
  loading: boolean;
}

export function ApprovalQueuePanel({ pendingApprovals, loading }: ApprovalQueuePanelProps) {
  const [approving, setApproving] = useState<string | null>(null);

  const handleApprove = async (approvalId: string) => {
    setApproving(approvalId);
    try {
      const response = await fetch(`/api/v1/autorouter/approve/${approvalId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approve: true }),
      });

      if (!response.ok) throw new Error('Failed to approve');
      // Refresh would happen via parent component
    } catch (err) {
      console.error('Error approving:', err);
    } finally {
      setApproving(null);
    }
  };

  const handleReject = async (approvalId: string) => {
    setApproving(approvalId);
    try {
      const response = await fetch(`/api/v1/autorouter/reject/${approvalId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approve: false }),
      });

      if (!response.ok) throw new Error('Failed to reject');
      // Refresh would happen via parent component
    } catch (err) {
      console.error('Error rejecting:', err);
    } finally {
      setApproving(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-white rounded-lg shadow">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-lg shadow">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold">Pending Approvals</h3>
        <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
          {pendingApprovals} pending
        </span>
      </div>

      {pendingApprovals === 0 ? (
        <div className="text-center py-8">
          <p className="text-gray-500">No pending approvals</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Mock data for demo - in production, this would come from API */}
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="font-medium text-sm">Task: task_critical_update</p>
                <p className="text-xs text-gray-600">Capability: autonomous_execution</p>
                <p className="text-xs text-gray-600">Orchestrator: Extraordinary</p>
              </div>
              <span className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">
                Critical
              </span>
            </div>
            <div className="flex space-x-2 mt-3">
              <button
                onClick={() => handleApprove('demo_approval_1')}
                disabled={approving === 'demo_approval_1'}
                className="flex-1 px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-50"
              >
                {approving === 'demo_approval_1' ? 'Approving...' : 'Approve'}
              </button>
              <button
                onClick={() => handleReject('demo_approval_1')}
                disabled={approving === 'demo_approval_1'}
                className="flex-1 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:opacity-50"
              >
                {approving === 'demo_approval_1' ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 pt-4 border-t">
        <button className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200">
          View Full Approval History
        </button>
      </div>
    </div>
  );
}
