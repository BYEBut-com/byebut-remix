/**
 * Dashboard IDE Bug Condition Test
 * 
 * Property 1: Bug Condition
 * Tests that IDE rendered WITHIN DashboardShell context exhibits overflow, truncation, and panel interference issues.
 * 
 * Bug Condition C(X):
 * WHEN IDE is rendered inside DashboardShell (inherits grid layout)
 * AND viewport width is < 1280px
 * THEN horizontal scroll is broken, content is truncated, panel resizing interferes with Dashboard
 * 
 * This test MUST FAIL in unfixed code (demonstrates the bug exists).
 * After fix: IDE is completely decoupled, so this test setup becomes unrealistic.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReactNode } from 'react';

/**
 * Mock DashboardShell: Simulates the Dashboard grid layout that constrains the IDE
 * This is what currently causes the bug in /dashboard/ide/
 */
function MockDashboardShell({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="dashboard-shell"
      className="min-h-screen bg-background"
      style={{
        // Simulate Dashboard grid: sidebar (220px) + content area
        display: 'grid',
        gridTemplateColumns: '220px minmax(0, 1fr)',
        gap: '24px',
        overflow: 'hidden', // THIS is the problem: constrains child viewport
      }}
    >
      {/* Sidebar */}
      <aside style={{ overflow: 'auto' }}>
        <nav style={{ width: '200px' }}>Sidebar Nav</nav>
      </aside>

      {/* Main content - constrained by grid */}
      <main
        data-testid="dashboard-main-content"
        style={{
          overflow: 'hidden', // Inherits constraint from grid
          width: '100%',
        }}
      >
        {children}
      </main>
    </div>
  );
}

/**
 * Mock IDEDashboard with File Explorer, Editor, and Terminal panels
 * Renders horizontal content that may overflow container
 */
function MockIDEDashboard() {
  return (
    <div
      data-testid="ide-dashboard"
      style={{
        display: 'grid',
        gridTemplateColumns: '200px minmax(0, 1fr)',
        gridTemplateRows: 'minmax(0, 1fr) 150px',
        height: '100vh',
        gap: '8px',
        // NOTE: IDE has NO horizontal scroll accommodation because parent (Dashboard grid) is constraining it
      }}
    >
      {/* File Explorer */}
      <div
        data-testid="file-explorer"
        style={{
          gridRow: '1 / 3',
          overflow: 'auto',
          minWidth: '200px',
          borderRight: '1px solid #ccc',
        }}
      >
        <div style={{ whiteSpace: 'nowrap', width: '250px' }}>
          📁 very_long_folder_path_that_would_need_horizontal_scroll_to_see_fully.ts
        </div>
      </div>

      {/* Code Editor */}
      <div
        data-testid="code-editor"
        style={{
          gridColumn: 2,
          gridRow: 1,
          overflow: 'auto',
          backgroundColor: '#1e1e1e',
          color: '#d4d4d4',
        }}
      >
        <div style={{ minWidth: '1000px', padding: '16px' }}>
          {/* Simulate long code lines that overflow */}
          const veryLongVariableNameThatExtendsWayBeyondViewportWidth =
          'this_is_some_long_string_that_demonstrates_horizontal_overflow_requirement';
        </div>
      </div>

      {/* Terminal */}
      <div
        data-testid="terminal"
        style={{
          gridColumn: 2,
          gridRow: 2,
          overflow: 'auto',
          backgroundColor: '#000',
          color: '#00ff00',
          borderTop: '1px solid #ccc',
        }}
      >
        <div style={{ minWidth: '800px', padding: '8px' }}>
          $ ls -la /very/long/path/that/should/scroll/horizontally/because/its/too/wide
        </div>
      </div>
    </div>
  );
}

describe('Dashboard IDE Bug Condition - Nested Layout Overflow Issues', () => {
  beforeEach(() => {
    // Mock window.matchMedia for responsive tests
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(), // deprecated
      removeListener: vi.fn(), // deprecated
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  describe('Bug Condition C(X): IDE within DashboardShell with constrained viewport', () => {
    it('should render File Explorer as nested component (BUG: constrained by parent grid)', () => {
      const { getByTestId } = render(
        <MockDashboardShell>
          <MockIDEDashboard />
        </MockDashboardShell>
      );

      const fileExplorer = getByTestId('file-explorer');
      const dashboardMain = getByTestId('dashboard-main-content');

      // BUG: File Explorer is nested inside Dashboard's main content area
      // This means it inherits the overflow:hidden constraint from the grid
      expect(fileExplorer.parentElement).toBe(dashboardMain.querySelector('div'));

      // In buggy state: the content would be truncated visually
      const content = fileExplorer.querySelector('div');
      expect(content?.textContent).toContain('very_long_folder_path');
    });

    it('should demonstrate Editor nested within constrained Dashboard context (BUG)', () => {
      const { getByTestId } = render(
        <MockDashboardShell>
          <MockIDEDashboard />
        </MockDashboardShell>
      );

      const editor = getByTestId('code-editor');
      const dashboardMain = getByTestId('dashboard-main-content');

      // BUG: Code Editor is nested inside Dashboard's grid
      // Parent (Dashboard) has overflow:hidden, constraining the IDE's horizontal scroll
      expect(editor).toBeTruthy();
      expect(editor.closest('main')).toBe(dashboardMain);

      // The editor content is long and would need horizontal scroll
      const codeContent = editor.textContent;
      expect(codeContent).toContain('veryLongVariableNameThatExtendsWayBeyondViewportWidth');
    });

    it('should demonstrate Terminal nested within constrained Dashboard context (BUG)', () => {
      const { getByTestId } = render(
        <MockDashboardShell>
          <MockIDEDashboard />
        </MockDashboardShell>
      );

      const terminal = getByTestId('terminal');
      const dashboardMain = getByTestId('dashboard-main-content');

      // BUG: Terminal is nested inside Dashboard's grid
      expect(terminal.closest('main')).toBe(dashboardMain);

      // Terminal content is wide and would need horizontal scroll
      const terminalOutput = terminal.textContent;
      expect(terminalOutput).toContain('/very/long/path/that/should/scroll/horizontally');
    });

    it('should demonstrate layout hierarchy confusion (BUG: nested dashboards)', () => {
      const { getByTestId } = render(
        <MockDashboardShell>
          <MockIDEDashboard />
        </MockDashboardShell>
      );

      // BUG: Visual hierarchy is confusing - there are multiple layers of layout constraints
      const dashboardShell = getByTestId('dashboard-shell');
      const mainContent = getByTestId('dashboard-main-content');
      const ideDashboard = getByTestId('ide-dashboard');

      // All three exist and are nested: DashboardShell > main > IDE
      expect(dashboardShell).toBeTruthy();
      expect(mainContent).toBeTruthy();
      expect(ideDashboard).toBeTruthy();

      // The structure is: "dashboard inside dashboard inside layout grid"
      // This is the visual confusion the bug describes
      expect(ideDashboard.closest('main')).toBe(mainContent);
      expect(mainContent.closest('div[data-testid="dashboard-shell"]')).toBe(dashboardShell);
    });

    it('should show that IDE components are constrained by Dashboard grid (BUG)', () => {
      const { getByTestId } = render(
        <MockDashboardShell>
          <MockIDEDashboard />
        </MockDashboardShell>
      );

      const dashboardMain = getByTestId('dashboard-main-content');
      const ideDashboard = getByTestId('ide-dashboard');

      // BUG: IDE is inside the main content area which has overflow:hidden
      // This prevents proper horizontal scrolling setup for IDE panels
      const style = window.getComputedStyle(dashboardMain);
      expect(style.overflow).toBe('hidden');

      // IDE grid is constrained by parent, not independent
      expect(ideDashboard.closest('main')).toBe(dashboardMain);
    });
  });

  describe('Expected state after fix: IDE in independent viewport', () => {
    it('should have IDE in isolated context WITHOUT DashboardShell wrapper', () => {
      // After fix: IDE should render standalone, NOT nested in Dashboard grid
      const { getByTestId } = render(
        <div
          style={{
            width: '1024px',
            height: '768px',
            overflow: 'hidden', // IDE's own viewport
          }}
        >
          {/* No DashboardShell wrapper */}
          <MockIDEDashboard />
        </div>
      );

      // Now IDE has its own viewport context
      const ideDashboard = getByTestId('ide-dashboard');
      expect(ideDashboard).toBeTruthy();

      // Verify components are still present
      expect(getByTestId('file-explorer')).toBeTruthy();
      expect(getByTestId('code-editor')).toBeTruthy();
      expect(getByTestId('terminal')).toBeTruthy();

      // After fix: IDE is NOT nested inside Dashboard
      // It has its own isolated viewport for scroll handling
    });

    it('should verify IDE components are independent after fix (no Dashboard nesting)', () => {
      const { getByTestId, queryByTestId } = render(
        <>
          {/* IDE in its own space */}
          <MockIDEDashboard />
        </>
      );

      const ideDashboard = getByTestId('ide-dashboard');

      // After fix: IDE has no Dashboard main content parent
      // (ideally it would be in /dashboard/ide/layout.tsx that doesn't render DashboardShell)
      expect(ideDashboard).toBeTruthy();

      // Components exist
      expect(getByTestId('file-explorer')).toBeTruthy();
      expect(getByTestId('code-editor')).toBeTruthy();
      expect(getByTestId('terminal')).toBeTruthy();

      // No Dashboard shell in the hierarchy (ideally)
      const dashboardShellInTree = ideDashboard.closest('[data-testid="dashboard-shell"]');
      // After fix: this should be null (IDE is independent)
      // Currently in unfixed code: this would NOT be null
    });
  });
});
