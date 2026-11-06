#!/usr/bin/env python3
import base64
import json
import requests

# Llamar al endpoint
response = requests.post(
    "http://127.0.0.1:8083/api/v1/fusion/dpg-bsre/pipeline",
    json={
        "param_size": 64,
        "learning_rate": 0.05,
        "target_efficiency": 0.90,
        "iterations": 50
    }
)

data = response.json()

# Decodificar heatmap
if "heatmap_base64" in data and data["heatmap_base64"]:
    heatmap_b64 = data["heatmap_base64"].split(",")[1]
    heatmap_data = base64.b64decode(heatmap_b64)
    with open("output/heatmap.png", "wb") as f:
        f.write(heatmap_data)
    print("[OK] Heatmap guardado en output/heatmap.png")

# Decodificar graph
if "graph_base64" in data and data["graph_base64"]:
    graph_b64 = data["graph_base64"].split(",")[1]
    graph_data = base64.b64decode(graph_b64)
    with open("output/graph.png", "wb") as f:
        f.write(graph_data)
    print("[OK] Graph guardado en output/graph.png")

# Mostrar métricas
print(f"\nMétricas:")
print(f"  Parámetros: {len(data['parameters'])}")
print(f"  Final Loss: {data['final_loss']}")
print(f"  Final Efficiency: {data['final_efficiency']}")
print(f"  Optimization Steps: {data['optimization_steps']}")
print(f"  Execution Time: {data['execution_time_ms']}ms")
