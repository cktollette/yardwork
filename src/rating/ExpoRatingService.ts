import * as StoreReview from 'expo-store-review';
import type { RatingService } from './RatingService';

/** The expo-store-review binding (SKStoreReviewController on iOS). */
export const expoRatingService: RatingService = {
  isAvailable: () => StoreReview.isAvailableAsync(),
  request: () => StoreReview.requestReview(),
};
