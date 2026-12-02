# Runtime license information

The app's **Settings → Third-party components** dialog reads the target-specific
entries from the static catalog embedded in the app. It lists the bundled tools,
their included third-party libraries and data, component authors, license
identifiers, and target triples. The catalog does not contain license texts or
other license files. Operating-system libraries and frameworks supplied by the
host are outside this catalog.

The source catalog is
[`src-tauri/binaries/runtime-license-inventory.json`](../src-tauri/binaries/runtime-license-inventory.json).
Each entry lists the platforms that include that component, so the dialog only
shows licenses relevant to the current runtime. Dependencies appear indented
under the tool that bundles them. The inventory is maintained against the
runtime manifests, upstream build configurations, and package component lists;
update it when a bundled package or its target-specific build changes.
