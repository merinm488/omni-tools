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

### Opt-in favorites sync

Sign-in alone leaves bookmarks local. In the account menu, choose **Enable favorites sync…**, then:

- **Merge browser favorites** adds the browser’s saved tool IDs to the account list without removing anything.
- **Use account favorites only** opens the existing account list (or an empty list) without uploading local bookmarks.

Both choices leave the browser-local bookmarks untouched. Enable sync separately on each browser; edits then sync between active sessions on that account, usually within ten seconds. **Turn off sync on this browser** or sign out to return to the unchanged browser-local list. Turning off sync does not erase account favorites or affect other browsers. A previously opted-in browser resumes sync if the same account signs in again.

Only bookmarked tool IDs are stored in Holm’s member-private storage. Files, tool inputs and outputs, history, theme, and language are not part of sync.

Run the API checks with `node --test holm/session.test.mjs`. For the browser checks, deploy the sign-in package to a disposable loopback Holm instance with dev login enabled, then run `node holm/sync.e2e.mjs http://<app>.holm.localhost:<port> <app-id>`. The browser test creates synthetic accounts on that instance; never run dev login on a public node.

## Packaging details

The package keeps the stock HTML head (including the manifest) instead of injecting Holm’s default browser theme tint or social tags. It does not add analytics scripts or copy the hosted demo’s tracking scripts.

The package allows the browser asset origins used by the stock build, including IMG.LY, Iconify, FFmpeg, Ghostscript, and jsDelivr. IMG.LY’s current runtime uses JavaScript code generation, so the policy permits `unsafe-eval`; PDF previews require blob-backed frames. The package does not add server-side egress permissions.

The build writes ignored output to `holm/web/`. Holm installs from Git need a release tag containing that generated directory; they do not build from source. Keep the original MIT license and do not present this package as an official OmniTools deployment.
