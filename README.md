# Basketball manager (working title)

## Get the Windows installer
1. Open the **Actions** tab and pick the latest green **Windows installer** run.
2. Under **Artifacts**, download `basketball-manager-windows` and unzip it.
3. Run the `.exe`. It is not code-signed yet, so Windows may warn you: **More info → Run anyway**.

## Develop
- `npm install`, then `npm test`, `npm run typecheck`, `npm run calibrate`
- `npm run build:preview` writes `dist/preview.html` (open in a browser)
- `npm run tauri dev` runs the desktop app (needs Rust)
- `src/engine` match, season and career logic · `web` user interface · `src-tauri` desktop wrapper

## Android app

Every push to `main` also builds an Android test app (64-bit ARM phones).

1. On your phone, open the repository's **Actions** tab, then the latest **Android app** run.
2. Download **basketball-manager-android** under Artifacts and unzip it.
3. Open `basketball-manager.apk` and allow installing from this source when asked.

This is a test build signed with a throwaway key. If an update refuses to install, remove the old app first; that also removes its saved game.
