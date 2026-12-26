const { withEntitlementsPlist } = require("expo/config-plugins");

// t0: drops the push entitlement that expo-notifications always adds. Pushes needed T0 Connect,
// which is removed, and signing would otherwise need the Push Notifications capability. Unlike
// withoutIosPersonalTeamCapabilities, this keeps the App Group for the widgets and share extension.
module.exports = function withoutUnusedIosCapabilities(config) {
  return withEntitlementsPlist(config, (modConfig) => {
    delete modConfig.modResults["aps-environment"];
    return modConfig;
  });
};
