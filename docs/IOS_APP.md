# iPhone app

The app is the website's own files inside a Capacitor web view, so both share one codebase. It is free and ships
Stockfish under GPL-3.0-or-later, like the website.

## Build

1. `node scripts/build-ios.js` copies the published files plus `ios/texts.js` (the app's own wording) and `ios/native.js` into `ios/App/App/public` (git-ignored).
   Run it again after any change to the web files.
2. Open `ios/App/App.xcodeproj`, scheme `App`, and run. For a real iPhone write your team in
   `ios/local.xcconfig` (git-ignored): `DEVELOPMENT_TEAM = <team id>`.
3. Or install it from the command line, with the Mac unlocked (locked, `xcodebuild` cannot read the Apple account and says
   "No Accounts"). `<udid>` comes from `xcrun devicectl list devices`:
   `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination "id=<udid>" -derivedDataPath <dir> -allowProvisioningUpdates DEVELOPMENT_TEAM=<team id> build`,
   then `xcrun devicectl device install app --device <udid> <dir>/Build/Products/Release-iphoneos/App.app`.

There is no npm dependency: Xcode fetches Capacitor through Swift Package Manager. Its version is pinned in
`ios/App/CapApp-SPM/Package.swift` (8.7.2: on 2026-12-24 version 9 had no Swift package yet).

## What differs from the website

| Topic | In the app |
|---|---|
| Google sign-in | Off: Google refuses it inside a web view. `ios/native.js` empties the client id. |
| Progress | Every localStorage key is also copied to `Application Support/progress-backup.json`, and restored before the page starts if web storage was cleared. Web storage wins while it still has `ludus.native.v1`. |
| Download of the progress file | Goes through the system share sheet. |
| Vibration | `navigator.vibrate` is provided on top of the iPhone's haptics. |
| Shared links and the notices link | Point to the website (`Ludus.config.publicUrl`). |
| Service worker, install card | None: the files are already on the device. |
| Status bar, notch, keyboard | Handled natively in `TrainerViewController.swift`; the page's CSS does not know about them. |

`Ludus.config.platform === "ios"` tells shared code it runs in the app.
