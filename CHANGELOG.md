## [1.0.0] - 2026-12-03
### Biolaris Media 1.0.0

The first stable release of Biolaris Media brings common media conversion, image tools, and PDF utilities into one desktop app. Processing runs locally on your computer, with the exception of downloads needed for the background-removal model and video downloads.

### Highlights

- Convert and compress supported image, audio, and video formats.
- Crop images, remove backgrounds, trace raster artwork into SVG paths, and generate icon packages.
- Create slideshows, combine videos, join audio tracks, split chapter-marked files, and download supported videos.
- Combine, split, reorder, and remove PDF pages, and create PDFs from images.
- Follow job progress and errors from the desktop interface.

### Downloads

- **Windows x64:** NSIS `.exe` installer
- **macOS 11 or newer:** `.dmg` for Apple silicon (`aarch64`) or Intel (`x86_64`)
- **Linux x64:** `.AppImage`, `.deb`, or `.rpm`

### Before you start

- Available formats depend on the input file and codecs in the bundled runtime. Encrypted PDFs must be unlocked before processing.
- Background removal downloads the BiRefNet Lite 512 model on first use (about 183 MB); inference then runs locally on the CPU.
- Video downloads require an internet connection and a source supported by the included `yt-dlp` version.
- macOS builds are not signed with an Apple Developer ID and are not notarized. Gatekeeper may show a warning when opening the app.
- Open **Settings → Third-party components** to view the runtime names, authors, and license identifiers. The installed target also carries its runtime manifest and license catalog; some upstream packages do not publish complete dependency records for every embedded component.

Documentation: `README.md` and `README.it.md`.

## [0.1.9] - 2026-11-28

### 🐛 Bug Fixes

- *(release)* Correct asset naming pattern and changelog URL in release workflow

### ⚙️ Miscellaneous Tasks

- Release v0.1.9
## [0.1.8] - 2026-11-27

### ⚙️ Miscellaneous Tasks

- *(release)* Slim validate job to signing checks and extend CI wait
- *(release)* Add full changelog link to release notes
- Release v0.1.8
## [0.1.7] - 2026-11-27

### 🐛 Bug Fixes

- *(release)* Tag changelog generation with new version

### ⚙️ Miscellaneous Tasks

- Release v0.1.7
## [0.1.6] - 2026-11-27

### ⚙️ Miscellaneous Tasks

- Release v0.1.5
- Release v0.1.6
## [0.1.4] - 2026-11-27

### ⚙️ Miscellaneous Tasks

- *(release)* Gate release on successful CI and drop Apple signing secrets
- Release v0.1.4
- *(release)* Target repository explicitly in CI gate lookup
- *(release)* Add Linux system dependencies for Tauri build
## [0.1.3] - 2026-11-27

### 🚀 Features

- Aggiungi script release e bump-version
- *(locales)* Add German, Spanish, and French translations
- *(app)* Add onboarding flow and job completion notifications
- *(queue)* Enforce maximum job queue size
- *(tauri)* Add backend localization with rust-i18n
- *(ui)* Add keyboard shortcuts for sidebar navigation
- *(app)* Add global panic crash handler
- *(navigation)* Use React Router instead of full page reload for native menu navigation
- *(tauri)* Add multi-platform bundling and harden file access
- Localize native menu and add Rust test suite with CI
- *(remove-background)* Add retry with exponential backoff for model loading

### 🐛 Bug Fixes

- *(locales)* Escape quote in German combinePdfsDescription
- *(remove-background)* Add network/cache checks and friendly errors

### 📚 Documentation

- Move documentation into .github and restructure READMEs
- *(readme)* Enhance project documentation with tech stack, alternatives, and badges

### 🚜 Refactor

- *(shortcuts)* Move keyboard shortcuts to native Tauri menu
- *(download)* Simplify valid_url boolean return

### 🎨 Styling

- *(media)* Add missing semicolons to type declarations

### ⚙️ Miscellaneous Tasks

- Drop tauri/custom-protocol feature from Rust warm build
- *(workflows)* Use explicit npm cache and git-cliff release notes
- Mark package as private
- *(release)* Refactor release pipeline with shared matrix and tauri-action
- *(workflows)* Inline build matrix and remove shared matrix file
- *(release)* Remove version check step from release workflow
- Clean up stale unreleased changelog and macOS plist config
- Enhance licensing compliance, CI/CD pipeline, and media file access
- Optimize Rust caching and toolchain setup in workflows
- Release v0.1.3

### 💼 Other

- *(tauri)* Add Linux desktop integration and bundle metadata
- *(tauri)* Configure package targets and signing settings
## [0.1.2] - 2026-11-05

### 🚀 Features

- *(ci)* Warm Rust cache on main pushes and bump to 0.1.2

### ⚙️ Miscellaneous Tasks

- *(workflows)* Remove tauri/custom-protocol from warm build
- Prepare runtime placeholder and gate release cache saves
- Precompile tauri/custom-protocol feature during dependency warm-up
## [0.1.1] - 2026-11-05

### ⚙️ Miscellaneous Tasks

- *(release)* Rework release asset naming and Tauri updater handling
## [0.1.0] - 2026-11-05

### 🚀 Features

- Add Tauri application icons
- Add slideshow screen to convert images to MP4 videos
- Add auto-rename outputs setting and open output commands
- Add AppIcon generation screen and backend command
- Add remove background screen with AI subject segmentation
- Add combine videos screen and backend command
- Add video download via yt-dlp
- Add image vectorization to SVG
- Add merge audio feature with chapter markers support
- Add PDF combining and split-by-chapter features
- Switch license to AGPL-3.0 and add release publishing workflow
- Fetch latest yt-dlp release directly from GitHub
- *(runtime)* Create tool aliases in user cache at startup
- *(pdf)* Add split PDFs feature
- Add PDF organize pages feature
- Add images-to-pdf conversion
- *(ui)* Update sidebar icons
- *(updater)* Add in-app update flow and release signing configuration
- *(ci)* Make Apple signing optional for macOS releases
- *(download-binaries)* Scarica unpin prebuilt su Windows dai GitHub Releases
- Prefer published runtime bundles when downloading binaries

### 🐛 Bug Fixes

- *(media)* Correct binary downloads and crop image sizing
- *(ci)* Narrow artifact upload paths per platform

### 🚜 Refactor

- *(scripts)* Build unpin CLI from source instead of downloading binary
- Split backend into modular crates and commands
- *(sidebar)* Reorder navigation items and update app icon label
- Use maxDownloadBytes for yt-dlp download and remove run-workflow skill
- Update PDF section icons in sidebar
- *(remove-bg)* Force WASM CPU inference and optimize release build

### 🎨 Styling

- Reformat rust source files
- *(ui)* Improve scroll behavior and add version display

### ⚙️ Miscellaneous Tasks

- Expose GitHub token to tauri build and propagate it to binary downloads
- Update app icons list in tauri config
- Add tauri build targets
- Widen artifact path glob
- Add version:update script and make set-version path-aware
- Rework release pipeline and read version from env
- Add checkout step to retrieve build artifacts
- Track src-tauri/Cargo.lock for reproducible builds
- Split release job into separate workflow triggered by Build and deploy
- Verify release tag matches committed version before build
- Bump version to 0.1.1
- Restructure validation and release workflows
- Revert version to 0.1.0
- Improve release workflow performance and reliability
- *(release)* Use ubuntu-latest runner label
- *(release)* Generate release notes before creating draft release
- *(release)* Improve asset staging and Rust caching

### 💼 Other

- Switch Windows CI target to MSVC and remove staticlib crate type
