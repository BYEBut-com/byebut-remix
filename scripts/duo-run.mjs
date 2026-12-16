#!/usr/bin/env node
/**
 * Dispara un dúo en rust-autonomous-sidecar (:8084) emitiendo/reusando
 * automáticamente un AgentCredential en :8080/api/vc/agents/issue.
 *
 * Uso:
 *   node scripts/duo-run.mjs <task_type> "<goal>" [--mutate] [--rounds=2]
 */
import fs from "node:fs";
import path from "node:path";

function loadSidecarKey() {
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY.trim();
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return "";
  const line = fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("SIDECAR_API_KEY="));
  return line ? line.slice("SIDECAR_API_KEY=".length).trim() : "";
}

async function issueAgentVc(apiKey) {
  const res = await fetch("http://127.0.0.1:8080/api/vc/agents/issue", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Sidecar-Key": apiKey,
    },
    body: JSON.stringify({
      name: "antigravity-dev",
      allowed_scopes: ["subagents:execute"],
      ensure: true,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`VC issue failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  const vcJson = JSON.stringify(data.verifiable_credential);
  return Buffer.from(vcJson, "utf8").toString("base64url");
}

async function main() {
  const args = process.argv.slice(2);
  const taskType = args[0] || "duo_analysis";
  const goal = args[1];
  if (!goal) {
    console.error(
      'Uso: node scripts/duo-run.mjs <task_type> "<goal>" [--mutate] [--rounds=2]'
    );
    process.exit(1);
  }
  const allowMutation = args.includes("--mutate");
  const roundsArg = args.find((a) => a.startsWith("--rounds="));
  const maxRounds = roundsArg ? Number(roundsArg.split("=")[1]) || 2 : 2;
  const patternArg = args.find((a) => a.startsWith("--pattern="));
  const pattern = patternArg ? patternArg.slice("--pattern=".length) : undefined;

  const apiKey = loadSidecarKey();
  if (!apiKey) {
    throw new Error("SIDECAR_API_KEY no encontrada en entorno ni en .env");
  }

  const vcBase64Url = await issueAgentVc(apiKey);
  const res = await fetch("http://127.0.0.1:8084/api/v1/subagents/duo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Sidecar-Key": apiKey,
      "x-agent-vc": vcBase64Url,
    },
    body: JSON.stringify({
      task_type: taskType,
      parameters: {
        duo: { max_rounds: maxRounds, allow_mutation: allowMutation },
        goal,
        ...(pattern ? { pattern } : {}),
      },
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    console.error(`Duo error (${res.status}): ${text}`);
    process.exit(1);
  }
  console.log(text);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
