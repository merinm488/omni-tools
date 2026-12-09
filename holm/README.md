# OmniTools on Holm

An unofficial, static deployment of [OmniTools](https://github.com/iib0011/omni-tools). Files are processed in the browser. This package does not add sign-in, storage, or a server-side conversion API. Upstream Docker, npm, and static builds are unchanged.

From the repo root:

```sh
npm ci
node holm/build.mjs
holm app validate ./holm --spec-v1
holm @your-peer app deploy ./holm --spec-v1 --host your-granted-host.example
```

On a Space with limited storage, `node holm/build.mjs --omit-unused-onnx-fallback` skips the bundled ONNX fallback binary that the pinned IMG.LY dependency does not request. Background removal still loads its model and runtime from IMG.LY, just like the stock app. This option aborts on unexpected dependency versions or assets so the assumption can be reviewed on upgrade. The normal packaging command keeps all build output.

The package keeps the stock HTML head (including the manifest) instead of injecting Holm’s default browser theme tint or social tags. It does not add analytics scripts or copy the hosted demo’s tracking scripts.

The package allows the browser asset origins used by the stock build, including IMG.LY, Iconify, FFmpeg, Ghostscript, and jsDelivr. IMG.LY’s current runtime uses JavaScript code generation, so the policy permits `unsafe-eval`; PDF previews require blob-backed frames. The package does not add server-side egress permissions.

The build writes ignored output to `holm/web/`. Holm installs from Git need a release tag containing that generated directory; they do not build from source. Keep the original MIT license and do not present this package as an official OmniTools deployment.
