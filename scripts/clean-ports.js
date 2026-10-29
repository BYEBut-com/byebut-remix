// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * clean-ports.js
 *
 * Legacy command retained for compatibility. Reports an available local port
 * plan and never stops processes that may belong to another environment.
 */

import { allocateLocalPorts } from './setup/local-ports.mjs';

const ports = await allocateLocalPorts();
console.log('Diagnóstico de puertos loopback (no se detuvo ningún proceso):');
console.log(`Frontend: ${ports.frontend}`);
console.log(`Backend:  ${ports.backend}`);
console.log(`Rust:     ${ports.rust}`);
