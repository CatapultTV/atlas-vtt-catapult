import { ATLAS_VTT_DIR } from '../assetPaths';
import { movedFolderPathOf } from '../renamedPaths';

/** Tracks the root rename and the descendant rename events Obsidian emits for the same move. */
export class LibraryFolderMoves {
  private rootPath = ATLAS_VTT_DIR;
  private movingFrom: string | null = null;
  private leavingFor: string | null = null;

  /** Whether this event belongs to the library folder leaving its previous location. */
  isLeaving(from: string, to: string): boolean {
    if (from === this.rootPath) {
      this.movingFrom = from;
      this.leavingFor = to;
      this.rootPath = to;
    } else if (this.leavingFor !== null && this.movingFrom !== null
      && movedFolderPathOf([{ from: this.movingFrom, to: this.leavingFor }])(from) !== to) {
      this.movingFrom = null;
      this.leavingFor = null;
    }
    return this.leavingFor !== null;
  }
}
