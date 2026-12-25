import { hasDrawableZone, type LawnArtZone } from '../lawn/lawnArtGeometry';
import type { Zone } from '../mow/models';
import {
  recapArea,
  recapSpan,
  recapTime,
  type SeasonRecap,
} from '../stats/seasonRecap';
import type { ShareCardModel, ShareCardStat } from './shareCardModel';

/**
 * The Season Recap as a share card model (docs/design/redesign.md, "Season
 * Recap card"): the existing no-photo card with season content. No new layout,
 * no photo variant. Copy is ASCII-only.
 */
export function buildSeasonRecapModel(
  recap: SeasonRecap,
  zones: Pick<Zone, 'id' | 'vertices'>[],
): ShareCardModel {
  const stats: ShareCardStat[] = [recapTime(recap.hours)];
  if (recap.sqFtMowed !== null && recap.sqFtMowed > 0) {
    stats.push({ value: recapArea(recap.sqFtMowed), label: 'sq ft mowed' });
  }
  const weeks = recap.longestStreakWeeks;
  stats.push({ value: String(weeks), label: weeks === 1 ? 'week in a row' : 'weeks in a row' });

  // The whole lawn, not one session's coverage.
  const artZones: LawnArtZone[] = zones
    .filter((z) => Array.isArray(z.vertices))
    .map((z) => ({ id: z.id, vertices: z.vertices }))
    .filter((z) => hasDrawableZone([z]));

  return {
    kind: 'season_recap',
    sheetTitle: 'Share your season',
    dateLabel: `${recap.year} SEASON`,
    eyebrow: `MOWS IN ${recap.year}`,
    heroValue: String(recap.mows),
    heroUnit: recap.mows === 1 ? 'mow' : 'mows',
    stats,
    footerLabel: recapSpan(recap),
    artZones,
    backgroundPhotoUri: null,
  };
}
