import { Image, StyleSheet, Text, View } from 'react-native';
import LawnArt from '../lawn/LawnArt';
import Wordmark from './Wordmark';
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
 * Copy is ASCII-only.
 */

/** The card's fixed edge in pixels (square, social-ready). */
export const SHARE_CARD_SIZE = 1080;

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

function Hero({ model, onPhoto }: { model: ShareCardModel; onPhoto: boolean }) {
  return (
    <View testID="share-card-hero">
      <Text style={[styles.eyebrow, onPhoto && styles.onPhotoSecondary]}>{model.eyebrow}</Text>
      <Text style={[styles.hero, onPhoto && styles.onPhoto]} numberOfLines={1}>
        {model.heroValue}
        {model.heroUnit !== null && (
          <Text style={styles.heroUnit}>{` ${model.heroUnit}`}</Text>
        )}
      </Text>
    </View>
  );
}

function Stats({ stats, onPhoto }: { stats: ShareCardStat[]; onPhoto: boolean }) {
  return (
    <View style={onPhoto ? styles.photoStats : styles.stats} testID="share-card-stats">
      {stats.map((stat, i) => (
        <View key={stat.label} style={styles.statSlot}>
          {!onPhoto && i > 0 && <View style={styles.statRule} testID="share-card-stat-rule" />}
          <View style={[styles.statCell, onPhoto && styles.photoStatCell]} testID="share-card-stat">
            <Text style={[styles.statValue, onPhoto && styles.onPhoto]} numberOfLines={1}>
              {stat.value}
            </Text>
            <Text style={[styles.statLabel, onPhoto && styles.onPhotoSecondary]} numberOfLines={1}>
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

export default function MowShareCard({ model }: { model: ShareCardModel }) {
  return model.backgroundPhotoUri !== null ? (
    <PhotoCard model={model} uri={model.backgroundPhotoUri} />
  ) : (
    <PlainCard model={model} />
  );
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

  rule: { marginTop: GAP, height: 2, backgroundColor: colors.hairlineOnSurface },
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
  photoRule: { marginTop: PHOTO_GAP, height: 2, backgroundColor: colors.onPhoto, opacity: 0.35 },
  photoStats: { marginTop: PHOTO_GAP, flexDirection: 'row' },
  photoStatCell: { alignItems: 'flex-start' },
  photoFooter: {
    marginTop: PHOTO_GAP,
    height: 60,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  onPhoto: { color: colors.onPhoto },
  onPhotoSecondary: { color: colors.onPhotoSecondary },
});
