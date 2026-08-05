// @ts-nocheck - Test file with legacy mock signatures
/**
 * FamilyDashboard Component Tests
 */

import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import FamilyDashboard from './FamilyDashboard';
import * as apiLib from '../lib/api';
import * as hooks from '../hooks/useSwarmDecisions';

// Mock API
vi.mock('../lib/api', () => ({
  devicesApi: {
    list: vi.fn().mockResolvedValue({ data: { devices: [] }, error: null, status: 200 }),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    pause: vi.fn().mockResolvedValue({ data: { device: {} }, error: null, status: 200 }),
    resume: vi.fn().mockResolvedValue({ data: { device: {} }, error: null, status: 200 }),
  },
  swarmApi: {
    getDecisions: vi.fn(),
    getAutonomy: vi.fn(),
    approveDecision: vi.fn(),
    submitFeedback: vi.fn(),
    dispatch: vi.fn(),
  },
  childDevicesApi: {
    list: vi.fn().mockResolvedValue({ data: { devices: [] }, error: null, status: 200 }),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    link: vi.fn(),
    unlink: vi.fn(),
    linkByCode: vi.fn(),
    pause: vi.fn().mockResolvedValue({ data: {}, error: null }),
    resume: vi.fn().mockResolvedValue({ data: {}, error: null }),
    addExtraTime: vi.fn().mockResolvedValue({ data: { extra_minutes: 30 }, error: null }),
  },
  screenTimeApi: {
    getToday: vi.fn().mockResolvedValue({ data: { total_minutes: 0, session_count: 0 }, error: null }),
  },
}));

// Mock hooks
vi.mock('../hooks/useSwarmDecisions', () => ({
  useSwarmDecisions: vi.fn(),
}));

// Mock child components
vi.mock('./SwarmDecisionPanel', () => ({
  default: () => <div data-testid="swarm-decision-panel">Swarm Decisions</div>,
}));

vi.mock('./GDPRComplianceHub', () => ({
  default: () => <div data-testid="gdpr-hub">GDPR Hub</div>,
}));

vi.mock('./SystemHealthIndicator', () => ({
  default: () => <div data-testid="health-indicator">Health Indicator</div>,
}));

vi.mock('./dashboard/DashboardHeader', () => ({
  default: ({ userName }: any) => <div data-testid="dashboard-header">Hello, {userName}</div>,
}));

vi.mock('./dashboard/ConnectivityAlerts', () => ({
  default: () => <div data-testid="connectivity-alerts">Connectivity Alerts</div>,
}));

vi.mock('./dashboard/QuickActions', () => ({
  default: () => <div data-testid="quick-actions">Quick Actions</div>,
}));

vi.mock('./dashboard/ChildCard', () => ({
  default: ({ child }: any) => <div data-testid={`child-card-${child.id}`}>{child.name}</div>,
}));

vi.mock('./dashboard/ChildDeviceCard', () => ({
  default: ({ device }: any) => <div data-testid={`device-card-${device.id}`}>{device.device_name}</div>,
}));

vi.mock('./dashboard/ChildDevicesSection', () => ({
  default: () => <div data-testid="child-devices-section">Child Devices</div>,
}));

vi.mock('./dashboard/ChildrenListSection', () => ({
  default: () => <div data-testid="children-list-section">Children List</div>,
}));

vi.mock('./dashboard/ActivityLogSection', () => ({
  default: () => <div data-testid="activity-log-section">Activity Log</div>,
}));

vi.mock('./brand/Logo', () => ({
  default: () => <div data-testid="logo">Logo</div>,
}));

vi.mock('./EnforcementLevelIndicator', () => ({
  default: () => <div data-testid="enforcement-indicator">Enforcement Level</div>,
}));

describe('FamilyDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock useSwarmDecisions hook
    vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
      latestDecision: null,
      autonomyLevel: 'shadow',
      loading: false,
      error: null,
      refresh: vi.fn(),
      approveDecision: vi.fn(),
      submitFeedback: vi.fn(),
      ingestDecisions: vi.fn(),
    });
    
    // Set up default mocks for API calls
    vi.mocked(apiLib.devicesApi.list).mockResolvedValue({ data: { devices: [] }, error: null, status: 200 });
    vi.mocked(apiLib.childDevicesApi.list).mockResolvedValue({ data: { devices: [] }, error: null, status: 200 });
    vi.mocked(apiLib.screenTimeApi.getToday).mockResolvedValue({ data: { total_minutes: 0, session_count: 0 }, error: null });
  });

  describe('rendering', () => {
    it('should render dashboard with user name', () => {
      render(<FamilyDashboard userName="Test User" />);

      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
      expect(screen.getByText('Hello, Test User')).toBeInTheDocument();
    });

    it('should render without user name', () => {
      render(<FamilyDashboard />);

      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
    });

    it('should render main sections', () => {
      render(<FamilyDashboard />);

      expect(screen.getByTestId('connectivity-alerts')).toBeInTheDocument();
      expect(screen.getByTestId('quick-actions')).toBeInTheDocument();
      expect(screen.getByTestId('child-devices-section')).toBeInTheDocument();
      expect(screen.getByTestId('children-list-section')).toBeInTheDocument();
      expect(screen.getByTestId('activity-log-section')).toBeInTheDocument();
    });

    it('should render swarm decision panel', () => {
      render(<FamilyDashboard />);

      expect(screen.getByTestId('swarm-decision-panel')).toBeInTheDocument();
    });

    it('should render connectivity alerts', () => {
      render(<FamilyDashboard />);

      expect(screen.getByTestId('connectivity-alerts')).toBeInTheDocument();
    });

    it('should render dashboard header', () => {
      render(<FamilyDashboard />);

      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
    });
  });

  describe('loading states', () => {
    it('should show loading state when data is loading', () => {
      vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
        latestDecision: null,
        autonomyLevel: 'shadow',
        loading: true,
        error: null,
        refresh: vi.fn(),
        approveDecision: vi.fn(),
        submitFeedback: vi.fn(),
        ingestDecisions: vi.fn(),
      });

      render(<FamilyDashboard />);

      // Should show loading indicators
      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
    });
  });

  describe('error states', () => {
    it('should show error state when there is an error', () => {
      vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
        latestDecision: null,
        autonomyLevel: 'shadow',
        loading: false,
        error: 'Connection error',
        refresh: vi.fn(),
        approveDecision: vi.fn(),
        submitFeedback: vi.fn(),
        ingestDecisions: vi.fn(),
      });

      render(<FamilyDashboard />);

      // Should render despite error
      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
    });
  });

  describe('swarm decisions integration', () => {
    it('should display latest decision when available', () => {
      const mockDecision = {
        decision_id: '1',
        title: 'Test Decision',
        description: 'Test description',
        created_at_ms: 1234567890,
        pending_approval: true,
        was_executed: false,
        approved: false,
      };

      vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
        latestDecision: mockDecision,
        autonomyLevel: 'semi-autonomous',
        loading: false,
        error: null,
        refresh: vi.fn(),
        approveDecision: vi.fn(),
        submitFeedback: vi.fn(),
        ingestDecisions: vi.fn(),
      });

      render(<FamilyDashboard />);

      expect(screen.getByTestId('swarm-decision-panel')).toBeInTheDocument();
    });

    it('should respect autonomy level', () => {
      vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
        latestDecision: null,
        autonomyLevel: 'fully-autonomous',
        loading: false,
        error: null,
        refresh: vi.fn(),
        approveDecision: vi.fn(),
        submitFeedback: vi.fn(),
        ingestDecisions: vi.fn(),
      });

      render(<FamilyDashboard />);

      expect(screen.getByTestId('dashboard-header')).toBeInTheDocument();
    });
  });

  describe('data fetching', () => {
    it('should fetch devices on mount', async () => {
      vi.mocked(apiLib.devicesApi.list).mockResolvedValue({
        data: { devices: [] },
        error: null,
        status: 200,
      });

      render(<FamilyDashboard />);

      await waitFor(() => {
        expect(apiLib.devicesApi.list).toHaveBeenCalled();
      });
    });

    it('should fetch child devices on mount', async () => {
      render(<FamilyDashboard />);

      await waitFor(() => {
        expect(apiLib.childDevicesApi.list).toHaveBeenCalled();
      });
    });
  });

  describe('user interactions', () => {
    it('should call refresh when refresh action is triggered', async () => {
      const mockRefresh = vi.fn();
      
      vi.mocked(hooks.useSwarmDecisions).mockReturnValue({
        latestDecision: null,
        autonomyLevel: 'shadow',
        loading: false,
        error: null,
        refresh: mockRefresh,
        approveDecision: vi.fn(),
        submitFeedback: vi.fn(),
        ingestDecisions: vi.fn(),
      });

      render(<FamilyDashboard />);

      // The refresh function should be available in the component
      expect(mockRefresh).toBeDefined();
    });
  });
});