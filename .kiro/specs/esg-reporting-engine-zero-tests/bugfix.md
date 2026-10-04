# Bugfix Requirements: EsgReportingEngine Zero Tests

## Introduction

The EsgReportingEngine Rust module (500+ líneas, 4 métodos generadores: GRI 305, SASB, TCFD, Consolidated) compiles successfully and mounts live endpoints (`POST /api/v1/esg/report`, `POST /api/v1/esg/report/sasb`, `GET /api/v1/esg/demo`). However, the module lacks unit tests, integration tests, and test coverage entirely. This creates a critical gap: the four report generation methods produce JSON responses without verification of correctness, edge case handling, or regression detection. The bug fix requires comprehensive test coverage for all generator methods, edge cases, and Merkle verification logic.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN EsgReportingEngine.gri305_report() is called with valid BatchScreenTimeEvent data THEN the system generates a report but there is no unit test validating the output structure or correctness

1.2 WHEN EsgReportingEngine.sasb_report() is called with valid data THEN the system generates a report but there is no test verifying field accuracy or schema compliance

1.3 WHEN EsgReportingEngine.tcfd_report() is called with valid data THEN the system generates a report but there is no test checking climate risk classification logic

1.4 WHEN EsgReportingEngine.consolidated_report() is called with valid data THEN the system generates a report but there is no test verifying aggregation across all four report types

1.5 WHEN EsgReportingEngine receives empty BatchScreenTimeEvent data THEN the system behavior is undefined and untested (may panic, return incorrect values, or fail silently)

1.6 WHEN EsgReportingEngine receives null or malformed event fields THEN the system behavior is undefined and untested

1.7 WHEN Merkle hash verification is required (SHA-256) THEN there is no test validating the hash correctness or immutability

1.8 WHEN the module is integrated with the HTTP layer (`POST /api/v1/esg/report`, `POST /api/v1/esg/report/sasb`) THEN there is no integration test verifying the end-to-end pipeline (event → generation → response → Merkle verification)

1.9 WHEN boundary values are tested (zero events, maximum event count, very large kWh values) THEN there is no test coverage for these edge cases

1.10 WHEN `cargo test` is executed THEN no tests exist in rust-sidecar/tests/ or as inline unit tests in the EsgReportingEngine module

### Expected Behavior (Correct)

2.1 WHEN EsgReportingEngine.gri305_report() is called with valid BatchScreenTimeEvent data THEN there SHALL exist a unit test that validates the output structure, field correctness, and numerical accuracy against a known-good reference

2.2 WHEN EsgReportingEngine.sasb_report() is called with valid data THEN there SHALL exist a unit test verifying all SASB fields (e.g., security metrics, risk indicators) are present and correctly computed

2.3 WHEN EsgReportingEngine.tcfd_report() is called with valid data THEN there SHALL exist a unit test confirming climate risk classifications and stress test data are accurate

2.4 WHEN EsgReportingEngine.consolidated_report() is called with valid data THEN there SHALL exist a unit test ensuring all four report types are aggregated correctly and metric totals are accurate

2.5 WHEN EsgReportingEngine receives empty BatchScreenTimeEvent data THEN there SHALL be a test validating that the system returns a valid empty report structure (not a panic or error)

2.6 WHEN EsgReportingEngine receives null or malformed event fields THEN there SHALL be a test validating that the system returns a graceful error or handles the missing field according to specification

2.7 WHEN Merkle hash verification is required THEN there SHALL be a unit test that validates the SHA-256 hash is correctly computed, deterministic, and matches the expected root

2.8 WHEN the module is integrated with the HTTP layer THEN there SHALL be an integration test verifying the complete pipeline from event ingestion to JSON response, including Merkle proof generation

2.9 WHEN boundary values are tested THEN there SHALL exist tests for zero events, maximum event count, and large numerical values to ensure no overflow or precision loss

2.10 WHEN `cargo test` is executed THEN all unit tests SHALL pass, all integration tests SHALL pass, and code coverage SHALL reach ≥80% for EsgReportingEngine module

### Unchanged Behavior (Regression Prevention)

3.1 WHEN EsgReportingEngine.gri305_report() is called with valid data in production use THEN the system SHALL CONTINUE TO return the same JSON schema and numerical results as before (regression test ensures no behavioral change)

3.2 WHEN the HTTP endpoints (`POST /api/v1/esg/report`, `POST /api/v1/esg/report/sasb`, `GET /api/v1/esg/demo`) are called THEN the system SHALL CONTINUE TO return 200 status with valid JSON for all currently-passing requests

3.3 WHEN the Rust module compiles THEN the system SHALL CONTINUE TO compile without errors or warnings

3.4 WHEN the module is not called THEN the system performance and memory usage SHALL CONTINUE TO be unaffected by the addition of tests (tests do not run in production, no binary bloat)

3.5 WHEN other Rust modules call EsgReportingEngine methods THEN the system SHALL CONTINUE TO operate identically (no API signature or behavior changes)
