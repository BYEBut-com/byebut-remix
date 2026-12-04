#!/usr/bin/env python3
"""
Test script for multi-language code generation capability.
Tests the CodeGenerationAgent with different programming languages.
"""

import requests
import json
import sys
from datetime import datetime

SIDECAR_URL = "http://127.0.0.1:8084"


def agent_vc() -> str:
    """AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute)."""
    import os
    if os.environ.get("BYEBUT_AGENT_VC"):
        return os.environ["BYEBUT_AGENT_VC"].strip()
    try:
        from pathlib import Path
        env = Path(__file__).resolve().parent.parent / ".env"
        for line in env.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith("BYEBUT_AGENT_VC="):
                return line.split("=", 1)[1].strip()
    except Exception:
        pass
    return ""

def test_language_generation(language: str, file_path: str, instruction: str, natural_language: str = "english"):
    """Test code generation for a specific language."""
    print(f"\n{'='*60}")
    print(f"Testing: {language.upper()}")
    print(f"File: {file_path}")
    print(f"Instruction: {instruction[:50]}...")
    print(f"Natural Language: {natural_language}")
    print(f"{'='*60}")
    
    payload = {
        "task_id": f"test-{language}-{datetime.now().strftime('%H%M%S')}",
        "agent_name": "CodeGenerationAgent",
        "task_type": "code_generation",
        "required_capability": "local_code_generation",
        "parameters": {
            "instruction": instruction,
            "allowed_files": [
                {
                    "path": file_path,
                    "mode": "Create"
                }
            ],
            "language": language,
            "natural_language": natural_language
        }
    }
    
    try:
        headers = {}
        vc = agent_vc()
        if vc:
            headers["x-agent-vc"] = vc
        response = requests.post(
            f"{SIDECAR_URL}/api/v1/subagents/execute",
            json=payload,
            headers=headers,
            timeout=300  # 5 minutes for LLM generation
        )
        
        if response.status_code == 200:
            result = response.json()
            print(f"[OK] SUCCESS")
            print(f"   Agent: {result.get('agent_name')}")
            print(f"   Success: {result.get('success')}")
            print(f"   Time: {result.get('execution_time_ms')}ms")
            
            if result.get('result'):
                files = result['result'].get('files', [])
                print(f"   Files generated: {len(files)}")
                for f in files:
                    print(f"     - {f.get('path')} ({f.get('bytes_written')} bytes)")
            
            return True
        else:
            print(f"[FAIL] FAILED: HTTP {response.status_code}")
            print(f"   Response: {response.text[:200]}")
            return False
            
    except requests.exceptions.Timeout:
        print(f"[TIMEOUT] Generation took too long")
        return False
    except requests.exceptions.ConnectionError:
        print(f"[ERROR] Connection error: Sidecar not running at {SIDECAR_URL}")
        return False
    except Exception as e:
        print(f"[ERROR] {e}")
        return False


def main():
    print("Multi-Language Code Generation Test Suite")
    print(f"Started at: {datetime.now().isoformat()}")
    print(f"Sidecar URL: {SIDECAR_URL}")
    
    # Check if sidecar is running
    try:
        health = requests.get(f"{SIDECAR_URL}/health", timeout=5)
        if health.status_code != 200:
            print(f"[WARN] Sidecar health check failed: {health.status_code}")
            print("   Make sure the autonomous sidecar is running on port 8084")
            sys.exit(1)
        print("[OK] Sidecar is running")
    except Exception as e:
        print(f"[ERROR] Cannot connect to sidecar: {e}")
        sys.exit(1)
    
    # Test cases for different languages
    tests = [
        {
            "language": "typescript",
            "file_path": "test-output/math-utils.ts",
            "instruction": "Crear funciones de utilidad matemática: suma, resta, multiplicación y división con validación de tipos",
            "natural_language": "spanish"
        },
        {
            "language": "python",
            "file_path": "test-output/data_processor.py",
            "instruction": "Create a function that processes CSV data and returns statistics",
            "natural_language": "english"
        },
        {
            "language": "rust",
            "file_path": "test-output/string_utils.rs",
            "instruction": "Crear utilidades para manipulación de strings: reverse, capitalize, truncate",
            "natural_language": "spanish"
        },
        {
            "language": "go",
            "file_path": "test-output/calculator.go",
            "instruction": "Create a simple calculator with basic arithmetic operations",
            "natural_language": "english"
        },
        {
            "language": "javascript",
            "file_path": "test-output/dom-utils.js",
            "instruction": "Crear utilidades para manipulación del DOM: querySelector, addEventListener, createElement",
            "natural_language": "spanish"
        }
    ]
    
    results = []
    for test in tests:
        success = test_language_generation(
            test["language"],
            test["file_path"],
            test["instruction"],
            test.get("natural_language", "english")
        )
        results.append({
            "language": test["language"],
            "success": success
        })
    
    # Summary
    print(f"\n{'='*60}")
    print("TEST SUMMARY")
    print(f"{'='*60}")
    
    passed = sum(1 for r in results if r["success"])
    total = len(results)
    
    for r in results:
        status = "[PASS]" if r["success"] else "[FAIL]"
        print(f"{status} - {r['language'].upper()}")
    
    print(f"\nTotal: {passed}/{total} tests passed")
    print(f"Success rate: {(passed/total)*100:.1f}%")
    
    if passed == total:
        print("\n[SUCCESS] All tests passed! Multi-language generation is working.")
    else:
        print(f"\n[WARN] {total - passed} tests failed. Check the errors above.")
    
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
