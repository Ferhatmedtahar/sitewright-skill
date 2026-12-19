#!/usr/bin/env node
// Architecture lint for a sitewright rebuild.
// Usage (inside the app): node <skill>/scripts/check-architecture.mjs [--src src]
// Scaffolded apps get a self-contained copy as scripts/check-architecture.mjs (npm run check:arch).
import { runCli } from './lib/arch.mjs'

process.exit(runCli())
