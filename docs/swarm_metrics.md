# Swarm Metrics

This document describes the design and implementation of the Swarm Metrics module in the `rust-autonomous-sidecar` project. The module is responsible for tracking and summarizing metrics related to steps in a swarm.

## Design

The Swarm Metrics module consists of two main structs: `StepMetric` and `SwarmMetrics`. Additionally, there are two functions: `record_step` and `summary_json`.

### StepMetric

The `StepMetric` struct represents the metrics for a single step in a swarm. It contains the following fields:

- `step_name`: A string representing the name of the step.
- `duration_ms`: A u64 representing the duration of the step in milliseconds.
- `success`: A boolean indicating whether the step was successful or not.

### SwarmMetrics

The `SwarmMetrics` struct represents the overall metrics for a swarm. It contains the following fields:

- `total_steps`: A u64 representing the total number of steps recorded.
- `successful_steps`: A u64 representing the number of successful steps.
- `failed_steps`: A u64 representing the number of failed steps.
- `step_metrics`: A HashMap containing the metrics for each step.

### Functions

#### record_step

The `record_step` function is used to record the metrics for a single step. It takes the following parameters:

- `step_name`: A string representing the name of the step.
- `duration_ms`: A u64 representing the duration of the step in milliseconds.
- `success`: A boolean indicating whether the step was successful or not.

It updates the `total_steps`, `successful_steps`, and `failed_steps` fields accordingly, and inserts the `StepMetric` into the `step_metrics` HashMap.

#### summary_json

The `summary_json` function is used to generate a JSON representation of the `SwarmMetrics`. It returns a string containing the JSON representation of the `SwarmMetrics`.

## Implementation

The implementation of the Swarm Metrics module is located in the `rust-autonomous-sidecar/src/swarm_metrics.rs` file. The module uses the `serde` crate to serialize and deserialize the `StepMetric` and `SwarmMetrics` structs.

## Testing

The tests for the Swarm Metrics module are located in the `rust-autonomous-sidecar/tests/swarm_metrics_test.rs` file. The tests include the following:

- `test_record_step`: Tests the `record_step` function to ensure that it correctly updates the `total_steps`, `successful_steps`, and `failed_steps` fields, and inserts the `StepMetric` into the `step_metrics` HashMap.
- `test_summary_json`: Tests the `summary_json` function to ensure that it correctly generates a JSON representation of the `SwarmMetrics`.
