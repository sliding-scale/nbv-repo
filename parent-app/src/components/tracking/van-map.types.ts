import type { LatLng, MapStop } from '@/lib/tracking';

export type VanMapProps = {
  /** The van's last reported position. A new fix starts the camera following the moving van. */
  van: LatLng | null;
  /** Where the van icon is drawn. Slides from the previous report to the latest one. */
  motion: LatLng | null;
  /** Remaining drive from the moving van to the child's home. Empty when that home is not set. */
  path: LatLng[];
  /** The child's pickup/drop-off points (may be empty). */
  stops: MapStop[];
  /** False until the first answer from the backend, so the map frames everything once it's known. */
  loaded: boolean;
  /** The last report isn't recent: draw the van grey. */
  stale: boolean;
  /** Keep the camera on the van as new positions arrive. */
  follow: boolean;
  /** The parent dragged the map: stop following until they tap re-centre. */
  onUserPan: () => void;
  /** Space taken by controls drawn over the map, so the van is centred in what's visible. */
  insets: { top: number; right: number; bottom: number; left: number };
};
