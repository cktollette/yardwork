// Klippa schedules local notifications only (the pre-emergent reminder) and never
// requests a push token. expo-notifications' plugin is applied automatically and
// adds the `aps-environment` (push) entitlement, which would need the Push
// Notifications capability on the App ID and a new provisioning profile.
// Local notifications do not need it, so it is removed here.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });
};
