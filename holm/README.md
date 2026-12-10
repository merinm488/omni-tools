# OmniTools on Holm

An unofficial, static deployment of [OmniTools](https://github.com/iib0011/omni-tools). Files are processed in the browser. The default package is static and has no sign-in, storage, or server-side conversion API. Upstream Docker, npm, and static builds are unchanged.

From the repo root:

```sh
npm ci
node holm/build.mjs
holm app validate ./holm --spec-v1
holm @your-peer app deploy ./holm --spec-v1 --host your-granted-host.example
```

On a Space with limited storage, `node holm/build.mjs --omit-unused-onnx-fallback` skips the bundled ONNX fallback binary that the pinned IMG.LY dependency does not request. Background removal still loads its model and runtime from IMG.LY, just like the stock app. This option aborts on unexpected dependency versions or assets so the assumption can be reviewed on upgrade. The normal packaging command keeps all build output.

## Optional Holm sign-in

```sh
node holm/build.mjs --enable-sign-in
holm app validate ./holm-sign-in --spec-v1
```

The sign-in build is a separate, ignored package at `holm-sign-in/` and leaves the static package at `holm/` untouched. It adds an avatar menu in the navbar for Holm sign-in and sign-out. After sign-in, the menu button shows the Holm account avatar. A Holm sign-in provider must be enabled on the app host. Tools remain anonymous. The build also accepts `--omit-unused-onnx-fallback`.

### Account favorites

Choose **Sign in to sync favorites** from the avatar menu. While signed in, OmniTools shows the account’s favorites and syncs bookmark adds and removals across devices automatically. Changes usually show up on other active devices within ten seconds.

Signing in never uploads, merges, or replaces existing browser-local bookmarks. Signing out brings back the browser’s own favorites, unchanged. Account favorites saved by earlier versions are still available.

Only bookmarked tool IDs are stored in Holm’s member-private storage. Files, tool inputs and outputs, history, theme, and language are not part of sync.

Run the API checks with `node --test holm/session.test.mjs`. For the browser checks, deploy the sign-in package to a disposable loopback Holm instance with dev login enabled, then run `node holm/sync.e2e.mjs http://<app>.holm.localhost:<port> <app-id>`. The browser test creates synthetic accounts on that instance; never run dev login on a public node.

## Packaging details

The package keeps the stock HTML head (including the manifest) instead of injecting Holm’s default browser theme tint or social tags. It does not add analytics scripts or copy the hosted demo’s tracking scripts.

The package allows the browser asset origins used by the stock build, including IMG.LY, Iconify, FFmpeg, Ghostscript, and jsDelivr. IMG.LY’s current runtime uses JavaScript code generation, so the policy permits `unsafe-eval`; PDF previews require blob-backed frames. The package does not add server-side egress permissions.

The build writes ignored output to `holm/web/`. Holm installs from Git need a release tag containing that generated directory; they do not build from source. Keep the original MIT license and do not present this package as an official OmniTools deployment.
