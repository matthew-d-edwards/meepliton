// What the API runs to tell an assistant what the editor will make of a game: this file and all it imports, bundled into
// src/Meepliton.Api/Services/Mcp/editor-reader.js (bundle.test.ts keeps the two in step).
import { editorReport } from './model/adopt'
import type { Def } from './model/objects'

export const report = (json: string): string => JSON.stringify(editorReport(JSON.parse(json) as Def))
