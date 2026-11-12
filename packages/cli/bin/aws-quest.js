#!/usr/bin/env node
// Thin launcher: the implementation is compiled from src/main.ts.
import { main } from '../dist/main.js';

process.exitCode = await main(process.argv.slice(2));
