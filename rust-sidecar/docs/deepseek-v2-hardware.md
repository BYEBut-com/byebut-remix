# DeepSeek-V2 Hardware Requirements

## Model Specifications

**Model**: DeepSeek-Coder-V2-Lite-Instruct  
**Architecture**: DeepSeek-V2 MoE with MLA (native Candle `deepseek2` implementation)  
**Parameters**: 16B (Lite variant; see the Candle DeepSeek-V2 example)  
**Context Length**: Up to 32K in the model; this sidecar defaults to 8K  
**Format**: Sharded Safetensors loaded by Candle

## Minimum Requirements

### CPU-only Inference

- FP16 weights alone require approximately 32 GB (16 billion parameters × 2 bytes), before runtime and KV-cache overhead.
- Plan for at least 64 GB RAM and additional free storage; this is a capacity estimate, not a measured minimum.
- The sidecar currently selects CPU when Candle cannot initialize CUDA or Metal.
- **Operating System**: Linux, macOS, or Windows

### GPU Inference

- The unquantized model needs more than 32 GB of device memory after runtime overhead; 8 GB GPUs are insufficient.
- GPU support depends on building Candle with the relevant backend. The repository's default sidecar build does not configure a GPU feature.

### Apple Silicon

- Unified memory must fit the approximately 32 GB FP16 weights plus runtime overhead; 16 GB systems are insufficient for this model.

## Recommended Requirements

### Development Deployment

- **RAM**: 64 GB recommended for CPU loading and inference.
- **GPU**: More than 32 GB VRAM is needed for unquantized weights plus runtime overhead.
- **Storage**: Keep at least 40 GB free for the model cache; SSD recommended.
- Quantized loading is not implemented by this sidecar.

### Model download

- Download is disabled by default. Set `DEEPSEEK_LOCAL_DOWNLOAD=true` only after confirming available storage and memory.
- Hugging Face caches the sharded model files; the sidecar memory-maps those files and does not copy the full model into a second directory.
- `DEEPSEEK_API_KEY` is only for the hosted API; it is not used to download or run local weights.

## Performance

No current benchmark is available for this sidecar integration. Throughput and peak runtime memory depend on device, prompt length, and generated tokens; measure them on the target development machine before relying on performance budgets.

## Storage Requirements

### Model Files

| File Type                     | Size                | Description                                                  |
| ----------------------------- | ------------------- | ------------------------------------------------------------ |
| Sharded `model-*.safetensors` | ~32 GB raw estimate | 16B parameters at FP16; exact repository size may vary       |
| `config.json`                 | 2-5 KB              | Model configuration                                          |
| `tokenizer.json`              | 1-2 MB              | Tokenizer vocabulary                                         |
| **Total**                     | **~32 GB or more**  | Keep extra space for Hugging Face cache metadata and runtime |

## Platform-Specific Notes

### Windows

- Requires Visual C++ Redistributable
- CUDA Toolkit 11.8+ for GPU support
- WSL2 recommended for better performance

### Linux

- CUDA Toolkit 11.8+ for NVIDIA GPUs
- ROCm 5.7+ for AMD GPUs
- libcuda and libcudart libraries

### macOS

- Metal Performance Shaders framework
- Apple Silicon (M1+) recommended
- Intel Macs supported but slower

## Troubleshooting

### Common Issues

1. **Out of Memory**
   - Confirm the machine has enough RAM/VRAM for unquantized weights and KV cache.
   - Reduce prompt and generation lengths, or use a separately supported smaller model.

2. **Slow Inference**
   - Check CUDA/GPU utilization
   - Measure on the actual target device; batch inference is not implemented by this integration.

3. **Model Loading Failures**
   - Verify safetensors files are complete
   - Check file permissions
   - Ensure sufficient disk space

### Performance Optimization

1. **Cache Configuration**
   - Enable LRU cache for repeated prompts
   - Cache size: 1000 prompts recommended

2. **Batch Processing**
   - Optimal batch size: 4-8 prompts
   - Larger batches benefit from parallel processing

3. **Memory Management**
   - The Candle integration clears its KV cache after each generated response.
   - Monitor memory usage with system tools.

## Deployment Considerations

### Cloud Providers

- **AWS**: g5.xlarge (16 GB VRAM) or larger
- **Azure**: NC6s_v3 (24 GB VRAM) series
- **GCP**: a2-highgpu-1g (16 GB VRAM)
- **Lambda Labs**: Single RTX 4090 (24 GB VRAM)

### Local Deployment

- Docker container with CUDA support
- Systemd service for production
- Monitoring with Prometheus/Grafana

### Cost Estimates

| Provider  | Instance Type | Monthly Cost       | Performance |
| --------- | ------------- | ------------------ | ----------- |
| **AWS**   | g5.xlarge     | ~$1,200            | Good        |
| **Azure** | NC6s_v3       | ~$1,500            | Excellent   |
| **GCP**   | a2-highgpu-1g | ~$1,300            | Good        |
| **Local** | RTX 4090      | ~$1,600 (hardware) | Best        |

## Monitoring and Scaling

### Metrics to Monitor

- **Latency**: Response time <5s for 50-token prompts
- **Throughput**: Requests per second
- **Memory Usage**: Peak and average
- **GPU Utilization**: CUDA core usage

### Scaling Strategies

- **Horizontal**: Add more GPU instances
- **Vertical**: Upgrade to larger GPUs
- **Quantization**: Reduce memory requirements
- **Model Sharding**: Split across multiple GPUs

---

_Last Updated: 2026-10-10_  
_Model Version: DeepSeek-Coder-V2-Lite-Instruct v1.0_
