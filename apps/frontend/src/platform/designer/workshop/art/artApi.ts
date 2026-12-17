// Uploading pictures for the Workshop. One place decides what a good file is, uploads several in a row, and hands back
// manifest entries that already carry the picture's pixel size (the server needs `width` and `height` in the definition).
import type { AssetRef, GameDefinition } from '../../../../engine/types'
import { ASSET_LIMITS, designerApi } from '../../api'
import { IMAGE_TYPES, kb, uniqueName } from './artModel'

export interface UploadResult { added: AssetRef[]; problems: string[] }

export function fileProblem(f: File, def: GameDefinition, extraBytes = 0, usedBytes = 0): string | null {
  if (!IMAGE_TYPES.includes(f.type)) return `${f.name} is not a PNG, JPEG, WebP or GIF picture.`
  if (f.size > ASSET_LIMITS.maxFileBytes) return `${f.name} is ${kb(f.size)}. Each picture can be at most 3 MB.`
  if ((def.assets ?? []).length >= ASSET_LIMITS.maxFiles) return `This game already has ${ASSET_LIMITS.maxFiles} pictures. Delete one to add another.`
  if (usedBytes > 0 && usedBytes + extraBytes + f.size > ASSET_LIMITS.maxTotalBytes) return `Adding ${f.name} would go over the 40 MB limit for this game.`
  return null
}

/** Upload files one after another. Names come from the file names (made safe and unique). */
export async function uploadFiles(definitionId: string, def: GameDefinition, files: File[], usedBytes = 0): Promise<UploadResult> {
  const added: AssetRef[] = []
  const problems: string[] = []
  let extra = 0
  for (const f of files) {
    const why = fileProblem(f, { ...def, assets: [...(def.assets ?? []), ...added] }, extra, usedBytes)
    if (why) { problems.push(why); continue }
    try {
      const name = uniqueName(f.name, [...(def.assets ?? []).map(a => a.name), ...added.map(a => a.name)])
      const info = await designerApi.uploadAsset(definitionId, f, name)
      added.push({ name: info.name, id: info.id, ...(info.width && info.height ? { width: info.width, height: info.height } : {}) })
      extra += f.size
    } catch (e) {
      problems.push(`${f.name}: ${e instanceof Error ? e.message : 'could not be uploaded.'}`)
    }
  }
  return { added, problems }
}
