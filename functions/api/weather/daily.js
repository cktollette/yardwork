import { handleDailyWeather } from '../../_lib/dailyWeather.js';

// Cloudflare Pages Function: GET /api/weather/daily
//
// Binding (Cloudflare Pages dashboard, Production only, encrypted):
//   - OPEN_METEO_API_KEY  the paid Open-Meteo key
export function onRequest(context) {
  return handleDailyWeather({
    request: context.request,
    env: context.env,
    waitUntil: (promise) => context.waitUntil(promise),
  });
}
