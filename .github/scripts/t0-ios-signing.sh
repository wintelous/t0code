#!/bin/bash
# t0: prepares apps/mobile/ios for a signed device build. Used by .github/workflows/t0-ios.yml.
#
# Imports the certificate into a throwaway keychain, checks and installs one provisioning profile
# per target, points each Xcode target at its profile, and writes the export options.
# Team, profile and certificate names are masked: this repository's build logs are public.
set -euo pipefail

BUNDLE_ID="com.wintelous.t0code"
IOS_DIR="apps/mobile/ios"
work="$RUNNER_TEMP/t0-signing"
keychain="$RUNNER_TEMP/t0-signing.keychain-db"
profiles_dir="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
export_options="$RUNNER_TEMP/ExportOptions.plist"
mkdir -p "$work" "$profiles_dir"
trap 'rm -rf "$work"' EXIT

mask() { echo "::add-mask::$1"; }
plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1"; }

printf '%s' "$CERTIFICATE_P12" | base64 --decode > "$work/certificate.p12"
keychain_password="$(uuidgen)"
mask "$keychain_password"
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security import "$work/certificate.p12" -k "$keychain" -P "$CERTIFICATE_PASSWORD" \
  -T /usr/bin/codesign -T /usr/bin/security > /dev/null
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain" > /dev/null
curl -fsSL -o "$work/wwdr.cer" https://www.apple.com/certificateauthority/AppleWWDRCAG3.cer
security import "$work/wwdr.cer" -k "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" login.keychain-db

identity="$(security find-identity -v -p codesigning "$keychain" | sed -n 's/.*"\(Apple Development: .*\)"/\1/p' | head -1)"
if [ -z "$identity" ]; then
  echo "::error::IOS_CERTIFICATE_P12 holds no valid Apple Development certificate with its private key."
  exit 1
fi
mask "$identity"

/usr/libexec/PlistBuddy -c "Clear dict" \
  -c "Add :method string debugging" \
  -c "Add :signingStyle string manual" \
  -c "Add :signingCertificate string Apple Development" \
  -c "Add :provisioningProfiles dict" "$export_options" > /dev/null

team=""
install_profile() { # target, bundle ID, secret name, base64 profile
  local target="$1" bundle="$2" secret="$3" file="$work/$1.mobileprovision" info="$work/$1.plist"
  printf '%s' "$4" | base64 --decode > "$file"
  security cms -D -i "$file" > "$info"
  local name uuid profile_team app_id
  name="$(plist "$info" Name)"
  uuid="$(plist "$info" UUID)"
  profile_team="$(plist "$info" TeamIdentifier:0)"
  app_id="$(plist "$info" Entitlements:application-identifier)"
  mask "$name"
  mask "$uuid"
  mask "$profile_team"
  if [ "${app_id#*.}" != "$bundle" ]; then
    echo "::error::$secret is a profile for ${app_id#*.}, not $bundle."
    exit 1
  fi
  if ! plist "$info" Entitlements:com.apple.security.application-groups | grep -qx " *group.$BUNDLE_ID"; then
    echo "::error::$secret does not include the app group group.$BUNDLE_ID. Fix the app ID, then make the profile again."
    exit 1
  fi
  if [ -n "$team" ] && [ "$team" != "$profile_team" ]; then
    echo "::error::$secret belongs to a different Apple team than the other profiles."
    exit 1
  fi
  team="$profile_team"
  echo "$bundle: profile expires $(plist "$info" ExpirationDate)"
  cp "$file" "$profiles_dir/$uuid.mobileprovision"
  /usr/libexec/PlistBuddy -c "Add :provisioningProfiles:$bundle string $uuid" "$export_options"
  (cd apps/mobile && TARGET="$target" PROFILE="$name" TEAM="$profile_team" node -e '
    const { IOSConfig } = require("expo/config-plugins");
    const { TARGET: targetName, PROFILE: profileName, TEAM: appleTeamId } = process.env;
    IOSConfig.ProvisioningProfile.setProvisioningProfileForPbxproj(process.cwd(), {
      targetName, profileName, appleTeamId, codeSignIdentity: "Apple Development",
    });
  ')
}
install_profile T0Code "$BUNDLE_ID" IOS_PROFILE_APP "$PROFILE_APP"
install_profile ExpoWidgetsTarget "$BUNDLE_ID.widgets" IOS_PROFILE_WIDGETS "$PROFILE_WIDGETS"
install_profile expo-sharing-extension "$BUNDLE_ID.sharing" IOS_PROFILE_SHARING "$PROFILE_SHARING"
/usr/libexec/PlistBuddy -c "Add :teamID string $team" "$export_options"

# The template pins the old certificate name for devices, which would win over the target setting.
sed -i '' 's/"iPhone Developer"/"Apple Development"/' "$IOS_DIR/T0Code.xcodeproj/project.pbxproj"
