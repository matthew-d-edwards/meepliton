import type { ArtRequest } from '../ctx'
import { ArtLibrary } from './ArtLibrary'
import { FacesDialog } from './FacesDialog'
import { IconsDialog } from './IconsDialog'
import { LookDialog } from './LookDialog'
import { MatDialog } from './MatDialog'
import { PictureBoardDialog } from './PictureBoardDialog'
import { SheetUseDialog } from './SheetUseDialog'

/** Opens the art tool that was asked for. */
export function ArtHost({ req, onClose }: { req: ArtRequest | null; onClose: () => void }) {
  if (!req) return null
  switch (req.kind) {
    case 'library': return <ArtLibrary key="library" focusAsset={req.focusAsset} onClose={onClose} />
    case 'faces': return <FacesDialog key={`faces-${req.pieceId ?? ''}`} pieceId={req.pieceId} onClose={onClose} />
    case 'sheetUse': return <SheetUseDialog key={`su-${req.pieceId ?? ''}-${req.sheet ?? ''}`} pieceId={req.pieceId} sheetName={req.sheet} onClose={onClose} />
    case 'board': return <PictureBoardDialog key={`pb-${req.boardId ?? ''}`} boardId={req.boardId} onClose={onClose} />
    case 'mat': return <MatDialog key={`mat-${req.placeId ?? ''}`} placeId={req.placeId} onClose={onClose} />
    case 'icons': return <IconsDialog key={`icons-${req.valueId ?? ''}`} valueId={req.valueId} onClose={onClose} />
    case 'look': return <LookDialog key="look" onClose={onClose} />
  }
}
