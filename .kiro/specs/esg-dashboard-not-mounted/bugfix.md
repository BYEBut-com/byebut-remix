# ESG Dashboard Not Mounted - Bugfix Requirements

## Introduction

The ESG Reporting Engine backend is fully functional and serves ESG metrics data via `GET /api/v1/esg/report/demo`, including CO2 savings, kWh avoided, Merkle Root verification, and tree equivalence calculations. However, there is no Next.js page mounted at `/dashboard/esg` to consume and visualize this data. Users attempting to access the ESG dashboard receive a 404 or blank page, while the backend data is complete and auditable with SHA-256 Merkle proofs.

This bugfix addresses the missing UI layer by creating a new dashboard page that:

- Consumes the `/api/v1/esg/report/demo` endpoint
- Renders real-time ESG metrics (CO2 saved, kWh avoided, equivalent trees planted)
- Displays the Merkle Root for verification
- Provides responsive charts using recharts
- Integrates seamlessly with the existing dashboard layout

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN user navigates to `/dashboard/esg` THEN the system returns HTTP 404 Not Found or renders a blank page without error handling

1.2 WHEN backend endpoint `GET /api/v1/esg/report/demo` is called THEN the system returns valid JSON with GRI 305, SASB, TCFD metrics, Merkle Root, and CO2 equivalences, but no frontend page exists to consume this data

1.3 WHEN user tries to access ESG metrics through the dashboard navigation THEN no link or route exists to reach ESG dashboard functionality

### Expected Behavior (Correct)

2.1 WHEN user navigates to `/dashboard/esg` THEN the system SHALL load the ESG dashboard page without errors (HTTP 200)

2.2 WHEN ESG dashboard page loads THEN the system SHALL call `GET /api/v1/esg/report/demo` and render metrics including CO2 saved (kg), kWh avoided, tree equivalents, and Merkle Root for verification

2.3 WHEN ESG dashboard renders THEN the system SHALL display interactive charts showing CO2 metrics over time using recharts library, with labels and legend visible

2.4 WHEN user views the dashboard on mobile, tablet, or desktop THEN the system SHALL render responsive layout that adapts to viewport size without horizontal scrolling or broken layout

2.5 WHEN user views Merkle Root hash THEN the system SHALL display it in a formatted, copyable box with clear labeling explaining its purpose for audit verification

### Unchanged Behavior (Regression Prevention)

3.1 WHEN user accesses other dashboard routes (`/dashboard/devices`, `/dashboard/esg-certificates`, `/dashboard/billing`, etc.) THEN the system SHALL CONTINUE TO render those pages without errors

3.2 WHEN dashboard layout renders (`/dashboard`) THEN the system SHALL CONTINUE TO apply DashboardShell component with navigation, auth guard, and consistent styling

3.3 WHEN backend authentication is required THEN the system SHALL CONTINUE TO enforce auth middleware and redirect unauthenticated users appropriately

3.4 WHEN user accesses `/dashboard/esg-certificates` (existing certificates page) THEN the system SHALL CONTINUE TO render that page without interference or breaking changes
