// @vitest-environment node
// The API's copy of the editor's reader is this code, bundled. After changing the reader: UPDATE_BUNDLE=1 npm test
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { describe, expect, it } from 'vitest'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

describe('the reader the API runs', () => {
  it('is the one the editor runs', () => {
    const file = at('../../../../../../src/Meepliton.Api/Services/Mcp/editor-reader.js')
    const built = buildSync({ entryPoints: [at('./report.entry.ts')], bundle: true, write: false, format: 'iife', globalName: 'editorReader', target: 'es2020', minify: true,
      banner: { js: '// Generated from apps/frontend/src/platform/designer/studio by bundle.test.ts. Do not edit.' } }).outputFiles[0]!.text
    if (process.env['UPDATE_BUNDLE'] === '1') writeFileSync(file, built)
    expect(readFileSync(file, 'utf8') === built, 'editor-reader.js is out of date: run UPDATE_BUNDLE=1 npm test').toBe(true)
  })
})
