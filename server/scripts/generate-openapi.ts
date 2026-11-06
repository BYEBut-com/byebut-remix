#!/usr/bin/env tsx
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
//
// generate-openapi.ts
// ─────────────────────────────────────────────────────────────────────────────
// Script that exports the runtime OpenAPI spec to a static JSON file.
//
// Usage:
//   npm run generate:openapi
//
// Output: docs/api/openapi.json
// ─────────────────────────────────────────────────────────────────────────────

import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, join } from 'path';
import { openApiSpec } from '../openapi.js';

function run() {
  const currentDirname =
    typeof __dirname !== 'undefined'
      ? __dirname
      : process.cwd().endsWith('scripts')
        ? process.cwd()
        : join(process.cwd(), 'server', 'scripts');

  // Validate spec guard
  if (!openApiSpec || openApiSpec.openapi !== '3.1.0') {
    console.error('❌ openApiSpec is missing or has an unexpected openapi version.');
    process.exit(1);
  }

  const pathCount = Object.keys(openApiSpec.paths ?? {}).length;
  const schemaCount = Object.keys(openApiSpec.components?.schemas ?? {}).length;
  const tagCount = (openApiSpec.tags ?? []).length;

  const OUTPUT_DIR = resolve(currentDirname, '../../docs/api');
  const OUTPUT_FILE = resolve(OUTPUT_DIR, 'openapi.json');

  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
    console.log(`📁 Created directory: ${OUTPUT_DIR}`);
  }

  const json = JSON.stringify(openApiSpec, null, 2);
  writeFileSync(OUTPUT_FILE, json, 'utf-8');

  const sizeKb = (Buffer.byteLength(json, 'utf-8') / 1024).toFixed(1);

  console.log('');
  console.log('✅ OpenAPI spec exported successfully');
  console.log('────────────────────────────────────────');
  console.log(`   Output  : ${OUTPUT_FILE}`);
  console.log(`   Version : ${openApiSpec.info.version}`);
  console.log(`   Paths   : ${pathCount}`);
  console.log(`   Schemas : ${schemaCount}`);
  console.log(`   Tags    : ${tagCount}`);
  console.log(`   Size    : ${sizeKb} KB`);
  console.log('');
}

run();
