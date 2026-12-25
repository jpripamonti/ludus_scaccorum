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

### Turning iCloud on

Off by default. The container `iCloud.io.github.jpripamonti.ludusscaccorum` was approved by the owner and created on 2026-12-25; a
container can never be deleted or renamed. `xcodebuild` alone could not create it ("Provisioning profile doesn't match the entitlements
file's values"): opening the target's Signing & Capabilities tab in Xcode, with the setting on, did. To turn it on, add `LUDUS_ICLOUD=YES` to the command of step 3, or write that line in
`ios/local.xcconfig` for Debug builds from Xcode. Release builds, Archive included, do not read that file: give the setting
in the `xcodebuild archive` command, or the published app comes out without iCloud. The setting picks `ios/App/App/App.entitlements` and tells the page the choice
exists; without it "Where your progress is kept" does not mention iCloud. It needs a paid Apple Developer membership.

There is no npm dependency: Xcode fetches Capacitor through Swift Package Manager. Its version is pinned in
`ios/App/CapApp-SPM/Package.swift` (8.7.2: on 2026-12-24 version 9 had no Swift package yet).

## What differs from the website

| Topic | In the app |
|---|---|
| iCloud | `ICloudFile.swift` keeps one file, `ludus-progress-v1.json`, in the app's own container. It only reads, writes and reports changes and conflicts; the merge is `js/auth.js`, the same as for Google Drive. Only in builds with `LUDUS_ICLOUD=YES`. |
| Google sign-in | Google refuses it inside a web view, so `GoogleSignIn.swift` opens the system's sign-in sheet and keeps the session in the Keychain. Shown only when `googleIosClientId` in `config.js` is filled in (`docs/GOOGLE_SIGNIN.md`, step 7). |
| Progress | Every localStorage key is also copied to `Application Support/progress-backup.json`, and restored before the page starts if web storage was cleared. Web storage wins while it still has `ludus.native.v1`. |
| Download of the progress file | Goes through the system share sheet. |
| Vibration | `navigator.vibrate` is provided on top of the iPhone's haptics. |
| Text size, zoom | The page starts at the iPhone's text size (up to 200%) and follows it if it changes; a pinch zooms (`zoomEnabled`). |
| Shared links and the notices link | Point to the website (`Ludus.config.publicUrl`). |
| First screen | Only the welcome: language, one sentence and the start button. The website's steps, privacy notes and footer are left out. |
| Service worker, install card | None: the files are already on the device. |
| Status bar, notch, keyboard | Handled natively in `TrainerViewController.swift`; the page's CSS does not know about them. |

`Ludus.config.platform === "ios"` tells shared code it runs in the app.
