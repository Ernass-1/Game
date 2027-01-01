# Basketball manager (working title)

## Get the Windows installer
Builds run only when you ask for one.

1. Open the **Actions** tab, choose **Windows installer**, press **Run workflow** and wait for it to turn green.
2. Under **Artifacts**, download `basketball-manager-windows` and unzip it.
3. Run the `.exe`. It is not code-signed yet, so Windows may warn you: **More info → Run anyway**.

## Develop
- `npm install`, then `npm test` (about 4 minutes on two cores; `npm run test:quick` skips the many-season checks), `npm run typecheck`, `npm run calibrate`
- `npm run build:preview` writes `dist/preview.html` (open in a browser)
- `npm run tauri dev` runs the desktop app (needs Rust)
- `src/engine` match, season and career logic · `web` user interface · `src-tauri` desktop wrapper

## Android app

The Android test app (64-bit ARM phones) is also built only on request.

1. On your phone, open the repository's **Actions** tab, choose **Android app**, press **Run workflow** and open the run when it turns green.
2. Download **basketball-manager-android** under Artifacts and unzip it.
3. Open `basketball-manager.apk` and allow installing from this source when asked.

This is a test build signed with a throwaway key. If an update refuses to install, remove the old app first; that also removes its saved game.
