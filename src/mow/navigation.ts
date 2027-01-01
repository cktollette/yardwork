import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { DraftMow } from './timer';

/**
 * The app is a root native-stack whose first screen hosts a bottom-tab
 * navigator (RootTabParamList). Push flows (Save mow, Mow detail, Statistics,
 * the full-screen lawn editor, the garage) live on the root stack ABOVE the
 * tabs, so they cover the tab bar while active.
 */
export type RootTabParamList = {
  Home: undefined;
  /** The Profile tab — occupies the former Stats slot. The full stats screen is
   *  reachable from Profile as the pushed `Statistics` route. `openLocation`
   *  opens the location sheet on arrival (Home's pre-emergent reminder row). */
  Profile: { openLocation?: boolean } | undefined;
  /**
   * The record screen (MowTimerScreen). A real tab: tapping it shows the timer
   * with the tab bar visible, and a cold start with a mow in progress opens here.
   */
  Mow: undefined;
  /** The mow log. Its stack root is MowListScreen; MowDetail pushes on the root stack. */
  Log: undefined;
  Lawn: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<RootTabParamList> | undefined;
  /** The first-run flow (D-129): shown once on launch to a new install, over the tabs. */
  FirstRun: undefined;
  /** The full stats screen — pushed from the Profile tab (was the Stats tab). */
  Statistics: undefined;
  /** The Monthly Yard Report for last month (D-120), from Home's card or Statistics. */
  YardReport: undefined;
  /**
   * Save a session. `manual` (Log a past mow, or an unfinished mow recovered at
   * launch) makes the date, start time, and duration editable; the timer's
   * draft is read-only.
   */
  SaveMow: { draft: DraftMow; manual?: boolean };
  /** The celebration step shown once after a successful save (replaces SaveMow). */
  MowSaved: { mowId: string };
  /** The read view of a single logged session, loaded by id. */
  MowDetail: { mowId: string };
  /** Edit or delete that session. Opened from Mow detail's `Edit`. */
  MowEdit: { mowId: string };
  /**
   * Draw or edit a lawn zone for a Property. `create` starts empty and adds a
   * new zone; `edit` preloads the zone named by `zoneId` and writes back to it.
   * `zoneId` is required for `edit` and ignored for `create`.
   */
  LawnDraw: {
    propertyId: string;
    mode: 'create' | 'edit';
    zoneId?: string;
    /** Who opened a create: the `lawn_traced` event's `from`. Defaults to the Lawn tab. */
    from?: 'first_run' | 'lawn_tab';
  };
  /** The Lawn Album (D-135): every session photo, newest first, from the Lawn tab. */
  LawnAlbum: undefined;
  /** The album's full-screen viewer, opened at the photo with `uri`. */
  LawnAlbumPhoto: { uri: string };
  /** Compare two album photos with a slider (D-135): the older is the base. */
  LawnAlbumCompare: { olderUri: string; newerUri: string };
  /** The Pattern planner (D-139): pick the next mow's pattern, from the Lawn tab. */
  PatternPlanner: undefined;
  /** The equipment garage: a list of the user's equipment (reached from Lawn). */
  Garage: undefined;
  /** Add (no id) or edit (id supplied) a piece of equipment. */
  EquipmentForm: { equipmentId?: string } | undefined;
};

/** Props for a screen that lives directly on the root stack. */
export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

/**
 * Props for a tab screen. Composite so a tab screen can also navigate to the
 * root stack's push routes (e.g. Stats → LawnDraw) with full type safety.
 */
export type RootTabScreenProps<T extends keyof RootTabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<RootTabParamList, T>,
    NativeStackScreenProps<RootStackParamList>
  >;
