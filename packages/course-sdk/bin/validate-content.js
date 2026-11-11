#!/usr/bin/env node
// Thin launcher: the implementation is compiled from src/cli/validate-content.ts.
import { main } from '../dist/cli/validate-content.js';

process.exitCode = await main(process.argv.slice(2));
