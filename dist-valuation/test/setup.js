"use strict";
/**
 * Test setup file for Vitest
 * This file runs before each test suite
 */
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const react_1 = require("@testing-library/react");
// Cleanup after each test
(0, vitest_1.afterEach)(() => {
    (0, react_1.cleanup)();
});
// Extend Vitest's expect with Testing Library matchers
require("@testing-library/jest-dom");
