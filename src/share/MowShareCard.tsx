import { Image, StyleSheet, Text, View } from 'react-native';
import LawnArt from '../lawn/LawnArt';
import Wordmark, { wordmarkHeight } from './Wordmark';
import { colors } from '../theme';
import type { ShareCardModel, ShareCardStat } from './shareCardModel';

/**
 * The 1080 x 1080 share card (docs/design/redesign.md, Share card; frames
 * 58:457, 60:553, 62:516, 62:582). Pure and presentational: it renders the
 * view-model from buildShareCardModel and nothing else. Fixed pixel size so
 * the capture is the same on every phone; the share sheet scales a copy down
 * for the preview. Every number here is a canvas pixel, not a point.
 *
 * Two variants:
 * - no photo: white card. Gradient wordmark and date on top, the covered
 *   zones as LawnArt, the hero, a rule, up to three stat cells, and a footer
 *   with the tools (or methods) and the URL.
 * - After photo: the photo fills the card under `photoScrim`. The date sits
 *   alone at the top right; everything else is ONE in-flow column pinned 72
 *   above the bottom edge, with the white wordmark in its footer row. Nothing
 *   is absolutely positioned against the stats, so the wordmark can never be
 *   drawn over them (the overlap Kent saw on device, 2026-12-06). No LawnArt
 *   and no tools line on this variant.
 *
 * Both variants also come as a 1080 x 1920 Story (`format="story"`, D-123,
 * docs/design/share-stories.md): the same fields restacked on the taller
 * canvas. Every text node and the wordmark sit inside y 250 to 1580, clear of
 * the profile bar and reply field Instagram and Facebook draw over a Story.
 * The Story is laid out from `storyLayout`, with an explicit line height on
 * each text, so its geometry is known without measuring.
 *
 * Copy is ASCII-only.
 */

/** The card's fixed edge in pixels (square, social-ready); also the Story's width. */
export const SHARE_CARD_SIZE = 1080;

/** The Story canvas height (1080 x 1920, 9:16). */
export const STORY_HEIGHT = 1920;

/** Text and the wordmark stay inside this band on a Story (Instagram's bars). */
export const STORY_SAFE_TOP = 250;
export const STORY_SAFE_BOTTOM = 1580;

export type ShareCardFormat = 'square' | 'story';

const SIDE_PADDING = 80;
const CONTENT_WIDTH = SHARE_CARD_SIZE - SIDE_PADDING * 2; // 920

// Card type scale, local to the card (canvas pixels).
const SHARE_EYEBROW = 28;
const SHARE_HERO = 156;
const SHARE_HERO_LINE = 180;
const SHARE_HERO_UNIT = 64;
const SHARE_STAT_VALUE = 60;
const SHARE_STAT_LABEL = 28;
const SHARE_META = 28;
const SHARE_DATE = 32;

const WORDMARK_WIDTH = 318;
const PHOTO_WORDMARK_WIDTH = 269;

// LawnArt is laid out on a 320 wide box; the slot is 920 x 375, so the art is
// drawn at box scale and scaled up as a whole (stripes and outline with it).
const ART_SLOT_HEIGHT = 375;
const ART_BOX_WIDTH = 320;
const ART_SCALE = CONTENT_WIDTH / ART_BOX_WIDTH;

const GAP = 30;
const PHOTO_GAP = 28;
const STAT_ROW_HEIGHT = 109;
const STAT_RULE_HEIGHT = 90;
const RULE_HEIGHT = 2;
const PHOTO_FOOTER_HEIGHT = 60;

// Story geometry (canvas px). Line heights are explicit on the Story so its
// column height is known: the column is pinned by its bottom edge, and the art
// fills what is left above it.
const STORY_TOP_ROW_TOP = 260;
const STORY_ART_GAP = 60;
const STORY_ART_MAX_HEIGHT = 760;
const STORY_EYEBROW_LINE = 36;
const STORY_DATE_LINE = 40;
const STORY_FOOTER_HEIGHT = 40;
const STORY_PHOTO_STAT_VALUE_LINE = 72;
const STORY_PHOTO_STAT_LABEL_LINE = 36;

/** Where everything sits on a Story. Pure: depends only on what the model shows. */
export interface StoryLayout {
  /** The top row (plain: wordmark and date; photo: the date alone). */
  topRowTop: number;
  topRowHeight: number;
  /** The bottom-pinned column (hero, rule, stats, footer). */
  columnTop: number;
  columnHeight: number;
  /** The LawnArt box, or null when there is no art or no room for it. */
  art: { top: number; height: number } | null;
}

export function storyLayout(model: ShareCardModel): StoryLayout {
  const photo = model.backgroundPhotoUri !== null;
  const hasStats = model.stats.length > 0;
  const hero = STORY_EYEBROW_LINE + SHARE_HERO_LINE;
  const columnHeight = photo
    ? hero +
      (hasStats
        ? PHOTO_GAP * 2 + RULE_HEIGHT + STORY_PHOTO_STAT_VALUE_LINE + STORY_PHOTO_STAT_LABEL_LINE
        : 0) +
      PHOTO_GAP +
      PHOTO_FOOTER_HEIGHT
    : hero + (hasStats ? GAP * 2 + RULE_HEIGHT + STAT_ROW_HEIGHT : 0) + GAP + STORY_FOOTER_HEIGHT;
  const columnTop = STORY_SAFE_BOTTOM - columnHeight;
  const topRowHeight = photo
    ? STORY_DATE_LINE
    : Math.max(wordmarkHeight(WORDMARK_WIDTH, false), STORY_DATE_LINE);

  let art: StoryLayout['art'] = null;
  if (!photo && model.artZones.length > 0) {
    const top = STORY_TOP_ROW_TOP + topRowHeight + STORY_ART_GAP;
    const room = columnTop - STORY_ART_GAP - top;
    const height = Math.min(STORY_ART_MAX_HEIGHT, room);
    if (height > 0) art = { top: top + (room - height) / 2, height };
  }
  return { topRowTop: STORY_TOP_ROW_TOP, topRowHeight, columnTop, columnHeight, art };
}

function Hero({
  model,
  onPhoto,
  story = false,
}: {
  model: ShareCardModel;
  onPhoto: boolean;
  story?: boolean;
}) {
  return (
    <View testID="share-card-hero">
      <Text
        style={[styles.eyebrow, story && styles.storyEyebrow, onPhoto && styles.onPhotoSecondary]}
      >
        {model.eyebrow}
      </Text>
      <Text style={[styles.hero, onPhoto && styles.onPhoto]} numberOfLines={1}>
        {model.heroValue}
        {model.heroUnit !== null && (
          <Text style={styles.heroUnit}>{` ${model.heroUnit}`}</Text>
        )}
      </Text>
    </View>
  );
}

function Stats({
  stats,
  onPhoto,
  story = false,
}: {
  stats: ShareCardStat[];
  onPhoto: boolean;
  story?: boolean;
}) {
  const photoStory = onPhoto && story;
  return (
    <View style={onPhoto ? styles.photoStats : styles.stats} testID="share-card-stats">
      {stats.map((stat, i) => (
        <View key={stat.label} style={styles.statSlot}>
          {!onPhoto && i > 0 && <View style={styles.statRule} testID="share-card-stat-rule" />}
          <View style={[styles.statCell, onPhoto && styles.photoStatCell]} testID="share-card-stat">
            <Text
              style={[
                styles.statValue,
                photoStory && styles.storyPhotoStatValue,
                onPhoto && styles.onPhoto,
              ]}
              numberOfLines={1}
            >
              {stat.value}
            </Text>
            <Text
              style={[
                styles.statLabel,
                photoStory && styles.storyPhotoStatLabel,
                onPhoto && styles.onPhotoSecondary,
              ]}
              numberOfLines={1}
            >
              {stat.label}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function PlainCard({ model }: { model: ShareCardModel }) {
  const hasStats = model.stats.length > 0;
  return (
    <View style={[styles.card, styles.plainCard]} testID="share-card">
      <View style={styles.topRow}>
        <Wordmark
          variant="gradient"
          tagline={false}
          width={WORDMARK_WIDTH}
          testID="share-card-wordmark"
        />
        <Text style={styles.date} testID="share-card-date">
          {model.dateLabel}
        </Text>
      </View>

      {model.artZones.length > 0 && (
        <View style={styles.artSlot} testID="share-card-art">
          <View style={styles.artBox}>
            <LawnArt zones={model.artZones} height={ART_SLOT_HEIGHT / ART_SCALE} />
          </View>
        </View>
      )}

      <View style={styles.heroBlock}>
        <Hero model={model} onPhoto={false} />
      </View>

      {hasStats && (
        <>
          <View style={styles.rule} testID="share-card-rule" />
          <Stats stats={model.stats} onPhoto={false} />
        </>
      )}

      <View style={styles.footer}>
        <Text style={styles.footerLabel} numberOfLines={1} testID="share-card-footer-label">
          {model.footerLabel ?? ''}
        </Text>
        <Text style={styles.url}>getklippa.com</Text>
      </View>
    </View>
  );
}

function PhotoCard({ model, uri }: { model: ShareCardModel; uri: string }) {
  return (
    <View style={[styles.card, styles.photoCard]} testID="share-card">
      {/* Cover center-crops a non-square source onto the square canvas. */}
      <Image
        source={{ uri }}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
        testID="share-card-photo"
      />
      <View style={[StyleSheet.absoluteFill, styles.scrim]} testID="share-card-scrim" />

      <Text style={[styles.date, styles.photoDate, styles.onPhoto]} testID="share-card-date">
        {model.dateLabel}
      </Text>

      <View style={styles.photoColumn} testID="share-card-column">
        <Hero model={model} onPhoto />
        {model.stats.length > 0 && (
          <>
            <View style={styles.photoRule} testID="share-card-rule" />
            <Stats stats={model.stats} onPhoto />
          </>
        )}
        <View style={styles.photoFooter}>
          <Wordmark
            variant="white"
            tagline={false}
            width={PHOTO_WORDMARK_WIDTH}
            testID="share-card-wordmark"
          />
          <Text style={[styles.url, styles.onPhoto]}>getklippa.com</Text>
        </View>
      </View>
    </View>
  );
}

/** The Story with no photo: top row at 260, art in the middle, column pinned at 1580. */
function StoryPlainCard({ model }: { model: ShareCardModel }) {
  const layout = storyLayout(model);
  const hasStats = model.stats.length > 0;
  return (
    <View style={[styles.card, styles.storyCard, styles.storyPlainCard]} testID="share-card">
      <View
        style={[
          styles.topRow,
          styles.storyTopRow,
          { top: layout.topRowTop, height: layout.topRowHeight },
        ]}
        testID="share-card-top-row"
      >
        <Wordmark
          variant="gradient"
          tagline={false}
          width={WORDMARK_WIDTH}
          testID="share-card-wordmark"
        />
        <Text style={[styles.date, styles.storyDate]} testID="share-card-date">
          {model.dateLabel}
        </Text>
      </View>

      {layout.art !== null && (
        <View
          style={[styles.storyArtSlot, { top: layout.art.top, height: layout.art.height }]}
          testID="share-card-art"
        >
          <View style={[styles.artBox, { height: layout.art.height / ART_SCALE }]}>
            <LawnArt zones={model.artZones} height={layout.art.height / ART_SCALE} />
          </View>
        </View>
      )}

      <View style={styles.storyColumn} testID="share-card-column">
        <Hero model={model} onPhoto={false} story />
        {hasStats && (
          <>
            <View style={styles.rule} testID="share-card-rule" />
            <Stats stats={model.stats} onPhoto={false} story />
          </>
        )}
        <View style={[styles.footer, styles.storyFooter]}>
          <Text style={styles.footerLabel} numberOfLines={1} testID="share-card-footer-label">
            {model.footerLabel ?? ''}
          </Text>
          <Text style={styles.url}>getklippa.com</Text>
        </View>
      </View>
    </View>
  );
}

/** The Story with an After photo: the photo fills 1080 x 1920, column pinned at 1580. */
function StoryPhotoCard({ model, uri }: { model: ShareCardModel; uri: string }) {
  return (
    <View style={[styles.card, styles.storyCard, styles.photoCard]} testID="share-card">
      {/* Cover center-crops the source onto the 9:16 canvas. */}
      <Image
        source={{ uri }}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
        testID="share-card-photo"
      />
      <View style={[StyleSheet.absoluteFill, styles.scrim]} testID="share-card-scrim" />

      <Text
        style={[styles.date, styles.storyDate, styles.storyPhotoDate, styles.onPhoto]}
        testID="share-card-date"
      >
        {model.dateLabel}
      </Text>

      <View style={styles.storyColumn} testID="share-card-column">
        <Hero model={model} onPhoto story />
        {model.stats.length > 0 && (
          <>
            <View style={styles.photoRule} testID="share-card-rule" />
            <Stats stats={model.stats} onPhoto story />
          </>
        )}
        <View style={styles.photoFooter}>
          <Wordmark
            variant="white"
            tagline={false}
            width={PHOTO_WORDMARK_WIDTH}
            testID="share-card-wordmark"
          />
          <Text style={[styles.url, styles.onPhoto]}>getklippa.com</Text>
        </View>
      </View>
    </View>
  );
}

export default function MowShareCard({
  model,
  format = 'square',
}: {
  model: ShareCardModel;
  format?: ShareCardFormat;
}) {
  const photo = model.backgroundPhotoUri;
  if (format === 'story') {
    return photo !== null ? (
      <StoryPhotoCard model={model} uri={photo} />
    ) : (
      <StoryPlainCard model={model} />
    );
  }
  return photo !== null ? <PhotoCard model={model} uri={photo} /> : <PlainCard model={model} />;
}

const styles = StyleSheet.create({
  // A fixed-size social card, not app chrome: geometry is explicit canvas px.
  card: {
    width: SHARE_CARD_SIZE,
    height: SHARE_CARD_SIZE,
    paddingHorizontal: SIDE_PADDING,
    overflow: 'hidden',
  },
  plainCard: { backgroundColor: colors.surface, paddingTop: 68 },
  photoCard: {
    backgroundColor: colors.ink,
    justifyContent: 'flex-end',
    paddingBottom: 72,
  },
  scrim: { backgroundColor: colors.photoScrim },

  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: { fontSize: SHARE_DATE, fontWeight: '500', color: colors.textSecondary },
  photoDate: { position: 'absolute', top: 76, right: SIDE_PADDING },

  artSlot: {
    marginTop: GAP,
    height: ART_SLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artBox: {
    width: ART_BOX_WIDTH,
    height: ART_SLOT_HEIGHT / ART_SCALE,
    transform: [{ scale: ART_SCALE }],
  },

  heroBlock: { marginTop: GAP },
  eyebrow: {
    fontSize: SHARE_EYEBROW,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  hero: {
    fontSize: SHARE_HERO,
    lineHeight: SHARE_HERO_LINE,
    fontWeight: '700',
    color: colors.ink,
  },
  heroUnit: { fontSize: SHARE_HERO_UNIT, fontWeight: '600' },

  rule: { marginTop: GAP, height: RULE_HEIGHT, backgroundColor: colors.hairlineOnSurface },
  stats: {
    marginTop: GAP,
    height: STAT_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statSlot: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  statRule: { width: 1, height: STAT_RULE_HEIGHT, backgroundColor: colors.hairlineOnSurface },
  statCell: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: SHARE_STAT_VALUE, fontWeight: '600', color: colors.ink },
  statLabel: { fontSize: SHARE_STAT_LABEL, color: colors.textSecondary },

  footer: {
    marginTop: GAP,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 40,
  },
  footerLabel: {
    flexShrink: 1,
    maxWidth: 600,
    fontSize: SHARE_META,
    color: colors.textSecondary,
  },
  url: { fontSize: SHARE_META, fontWeight: '600', color: colors.primary },

  photoColumn: { width: CONTENT_WIDTH },
  photoRule: {
    marginTop: PHOTO_GAP,
    height: RULE_HEIGHT,
    backgroundColor: colors.onPhoto,
    opacity: 0.35,
  },
  photoStats: { marginTop: PHOTO_GAP, flexDirection: 'row' },
  photoStatCell: { alignItems: 'flex-start' },
  photoFooter: {
    marginTop: PHOTO_GAP,
    height: PHOTO_FOOTER_HEIGHT,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  onPhoto: { color: colors.onPhoto },
  onPhotoSecondary: { color: colors.onPhotoSecondary },

  // Story (D-123): absolute positions from storyLayout, explicit line heights.
  storyCard: { height: STORY_HEIGHT },
  storyPlainCard: { backgroundColor: colors.surface },
  storyTopRow: { position: 'absolute', left: SIDE_PADDING, right: SIDE_PADDING },
  storyDate: { lineHeight: STORY_DATE_LINE },
  storyPhotoDate: { position: 'absolute', top: STORY_TOP_ROW_TOP, right: SIDE_PADDING },
  storyArtSlot: {
    position: 'absolute',
    left: SIDE_PADDING,
    width: CONTENT_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyColumn: {
    position: 'absolute',
    left: SIDE_PADDING,
    width: CONTENT_WIDTH,
    bottom: STORY_HEIGHT - STORY_SAFE_BOTTOM,
  },
  storyEyebrow: { lineHeight: STORY_EYEBROW_LINE },
  storyFooter: { height: STORY_FOOTER_HEIGHT },
  storyPhotoStatValue: { lineHeight: STORY_PHOTO_STAT_VALUE_LINE },
  storyPhotoStatLabel: { lineHeight: STORY_PHOTO_STAT_LABEL_LINE },
});
