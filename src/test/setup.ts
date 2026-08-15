/**
 * Test setup file for Vitest
 * This file runs before each test suite
 */

import { expect, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Extend Vitest's expect with Testing Library matchers
import '@testing-library/jest-dom';
