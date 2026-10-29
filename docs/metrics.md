# Sidecar Metrics

| Metric              | Meaning                                                                                                        | Interpretation                                                                                                                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LLM_FAILURE_COUNT` | Number of failed fix-generation attempts, including provider errors and responses that are not valid fix JSON. | A monotonically increasing counter for the running sidecar. An increase indicates an LLM availability or response-contract problem; compare its rate with refinement requests and restart boundaries. |

The metric is available as JSON from `GET /api/metrics`:

````json
{ "LLM_FAILURE_COUNT": 0 }

```text
````
