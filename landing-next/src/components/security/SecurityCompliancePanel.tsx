'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  FileText,
  CheckCircle2,
  AlertCircle,
  Download,
  Settings,
} from 'lucide-react';

/**
 * Security & Compliance Panel Component
 *
 * Features:
 * - Encryption status monitoring
 * - Audit log display
 * - Compliance level indicator
 * - Download security report button
 * - Configuration management
 */

interface ComplianceStatus {
  level: string;
  encryptionAlgorithm: string;
  auditLogsEncrypted: boolean;
  dataRetentionDays: number;
  lastAuditDate: string;
  conformanceScore: number; // 0-100
}

interface AuditEntry {
  id: string;
  action: string;
  timestamp: string;
  status: 'success' | 'failed' | 'denied';
  user: string;
  resource: string;
}

export const SecurityCompliancePanel: React.FC<{ organizationId: string }> = ({
  organizationId,
}) => {
  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatus | null>(
    null
  );
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingReport, setDownloadingReport] = useState(false);

  useEffect(() => {
    loadComplianceStatus();
    loadAuditLogs();
  }, [organizationId]);

  const loadComplianceStatus = async () => {
    try {
      const response = await fetch(
        `/api/v1/compliance/levels?org=${organizationId}`
      );
      const data = await response.json();
      setComplianceStatus(data);
    } catch (error) {
      console.error('Failed to load compliance status:', error);
    }
  };

  const loadAuditLogs = async () => {
    try {
      const response = await fetch(`/api/v1/audit/logs/${organizationId}?limit=10`);
      const data = await response.json();
      setAuditLogs(data.entries || []);
    } catch (error) {
      console.error('Failed to load audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReport = async () => {
    setDownloadingReport(true);
    try {
      const response = await fetch(
        `/api/v1/compliance/download-report?organization_id=${organizationId}&format=pdf`
      );

      if (!response.ok) throw new Error('Failed to download report');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `security-report-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Failed to download report:', error);
      alert('Failed to download security report');
    } finally {
      setDownloadingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center">
        <div className="inline-block h-6 w-6 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compliance Status Card */}
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Shield className="h-5 w-5 text-blue-600" />
            Compliance Status
          </h2>
          <button
            onClick={() =>
              window.location.href = `/compliance/wizard?org=${organizationId}`
            }
            className="inline-flex items-center gap-2 rounded-md bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
          >
            <Settings className="h-4 w-4" />
            Configure
          </button>
        </div>

        {complianceStatus && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-medium text-gray-600">Level</p>
              <p className="mt-1 text-lg font-semibold text-gray-900 capitalize">
                {complianceStatus.level}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-medium text-gray-600">Encryption</p>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-gray-900">
                {complianceStatus.auditLogsEncrypted ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    AES-256
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 text-yellow-600" />
                    Disabled
                  </>
                )}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-medium text-gray-600">Data Retention</p>
              <p className="mt-1 text-lg font-semibold text-gray-900">
                {complianceStatus.dataRetentionDays} days
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-medium text-gray-600">Conformance</p>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-2 w-24 rounded-full bg-gray-200">
                  <div
                    className="h-full rounded-full bg-green-600"
                    style={{
                      width: `${complianceStatus.conformanceScore}%`,
                    }}
                  />
                </div>
                <span className="text-sm font-semibold text-gray-900">
                  {complianceStatus.conformanceScore}%
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Audit Logs Card */}
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <FileText className="h-5 w-5 text-blue-600" />
          Recent Audit Logs (Encrypted)
        </h3>

        <div className="space-y-3">
          {auditLogs.length > 0 ? (
            auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-4"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <Lock className="h-4 w-4 text-gray-400" />
                    <div>
                      <p className="font-medium text-gray-900">{entry.action}</p>
                      <p className="text-xs text-gray-500">
                        {entry.user} • {entry.timestamp}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {entry.status === 'success' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Success
                    </span>
                  )}
                  {entry.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-700">
                      <AlertCircle className="h-3 w-3" />
                      Failed
                    </span>
                  )}
                  {entry.status === 'denied' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-yellow-50 px-3 py-1 text-xs font-medium text-yellow-700">
                      <AlertCircle className="h-3 w-3" />
                      Denied
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : (
            <p className="py-8 text-center text-gray-500">No audit logs yet</p>
          )}
        </div>
      </div>

      {/* Download Security Report */}
      <div className="rounded-lg border-2 border-dashed border-blue-200 bg-blue-50 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-blue-900">Security Report</h3>
            <p className="mt-1 text-sm text-blue-700">
              Download an encrypted PDF report of your security & compliance status
            </p>
          </div>
          <button
            onClick={handleDownloadReport}
            disabled={downloadingReport}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {downloadingReport ? 'Downloading...' : 'Download Report'}
          </button>
        </div>
      </div>

      {/* Encryption Details */}
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Lock className="h-5 w-5 text-blue-600" />
          Encryption Details
        </h3>

        <div className="space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b border-gray-100">
            <span className="text-gray-600">Algorithm</span>
            <span className="font-medium text-gray-900">
              AES-256-GCM (FIPS 140-2)
            </span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-100">
            <span className="text-gray-600">Key Rotation</span>
            <span className="font-medium text-gray-900">Quarterly</span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-100">
            <span className="text-gray-600">Encryption Scope</span>
            <span className="font-medium text-gray-900">All audit logs at rest</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-gray-600">Transport Security</span>
            <span className="font-medium text-gray-900">TLS 1.3 (in transit)</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SecurityCompliancePanel;
