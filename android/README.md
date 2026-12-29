# Tag Team for Android

For Android 10 and later: the Tag Team web app full screen, with what a web page can't do:

- **Printing**: Print opens the phone's own print window, already set to Letter paper with no margins, so the
  pages come out at their true size. "Save as PDF" is in the same window.
- **A Print shortcut**: hold the app icon.
- **Updates**: it keeps itself up to date (below). Settings in the app shows the version and can look right away.

## Signing in

There is no password or key in the app. You sign in to Cloudflare Access once inside it.

## How the page and the app talk

The app gives the page `window.TagTeamAndroid` (`MainActivity.Bridge`): `print(name)`, `update()` and `version()`.
`public/app.js` uses it when it is there, and a browser's own `window.print()` when it isn't. The app tells the page
`afterprint` when the print window closes. `TagTeamAndroid/<version>` is in the user agent.

## Installing and updating

A merge to `main` builds the app (`.github/workflows/app.yml`) and serves it from the web app, behind the same
sign-in: `/android/tag-team.apk`. Open the web app's Settings in the phone's browser for the first install.

After that it updates itself from this repo's [releases](https://github.com/alexjpaz-incubator/tag-team/releases).
Allow it once, when it asks. From Android 12 updates install by themselves while the app isn't open. On Android 10
and 11 a notification asks for a tap. The code is `updater/`, shared by our Android apps. Only a change under
`android/` makes a new version: the pages themselves come from the web app, so they are always the newest.

Android only accepts updates signed with the same key. The first deploy makes the key and keeps it in the
private R2 bucket as `tag-team-android-signing-key.json`. **If it is lost, the app must be uninstalled and
installed again.**

## Building

Needs a JDK (17 or later) and the Android SDK.

```sh
./gradlew testDebugUnitTest lintDebug assembleDebug
```

The web app's address is `tagteam.url` in `gradle.properties`, and in `app/src/main/res/xml/shortcuts.xml`.
