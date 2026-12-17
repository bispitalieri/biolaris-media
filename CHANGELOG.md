## [1.1.13] - 2026-12-17

### 🚀 Features

- *(i18n)* Follow system language by default
## [1.1.12] - 2026-12-17

### 🚀 Features

- *(images)* Add native SVG-to-ICO conversion

### 📚 Documentation

- *(readme)* Update header description and remove dependency badge

### ⚙️ Miscellaneous Tasks

- Release v1.1.12
## [1.1.11] - 2026-12-17

### ⚙️ Miscellaneous Tasks

- Rename Biolaris Media to Buvexa
- Release v1.1.11
## [1.1.10] - 2026-12-13

### 🚀 Features

- *(audio-preview)* Add seek functionality to audio track and chapter previews

### 🐛 Bug Fixes

- Improve audio preview, notifications, and duration formatting

### 🚜 Refactor

- *(frontend)* Consolidate duplicated progress and file utilities
- *(settings)* Simplify settings tab descriptions
- *(frontend)* Split settings into modules and consolidate providers

### ⚙️ Miscellaneous Tasks

- Release v1.1.10
## [1.1.9] - 2026-12-11

### 🚀 Features

- *(notifications)* Add notification inbox with toast history and job context
- *(notifications)* Aggregate multi-file job progress into a single notification

### ⚙️ Miscellaneous Tasks

- *(release)* Bump version to 1.1.8
- Release v1.1.9
## [1.1.6] - 2026-12-10

### 🚀 Features

- *(i18n)* Add German, Spanish, and French backend locales

### ⚙️ Miscellaneous Tasks

- Release v1.1.6
## [1.1.5] - 2026-12-10

### 🚜 Refactor

- *(i18n)* Split locales into per-feature namespaces
- *(i18n)* Drop redundant prefixes from translation keys

### ⚙️ Miscellaneous Tasks

- Release v1.1.5
## [1.1.4] - 2026-12-10

### 🐛 Bug Fixes

- *(organize-pages)* Use path aliases and fix save button text color

### ⚙️ Miscellaneous Tasks

- Release v1.1.4
## [1.1.3] - 2026-12-10

### 🚀 Features

- *(ui)* Add custom title bar with platform-specific window controls
- *(onboarding)* Add ability to restart welcome guide from settings
- *(ui)* Add action bar, tooltip text, and multi-file selection
- *(ui)* Redesign settings screen and sidebar navigation
- *(settings)* Add accent color customization
- *(ui)* Add contrast-safe accent link color and light theme enhancements
- *(settings)* Add window title and notification permissions; refine settings UI and sidebar styling
- *(slideshow)* Add video support to slideshow
- *(ui)* Unify action bars and make audio reordering accessible
- *(notifications)* Add in-app system notification center with desktop alerts

### 🐛 Bug Fixes

- *(titlebar)* Detect macos reliably in desktop title bar
- *(titlebar)* Extend window drag region to title text

### 🚜 Refactor

- *(titlebar)* Use Tauri's native drag region attribute
- *(settings)* Restructure onboarding settings card layout
- *(settings)* Split settings screen into modular components
- *(ui)* Reorganize screens into feature modules and standardize imports
- *(ui)* Move images-to-pdf action bar below results
- *(ui)* Use floating-ui for anchored popover positioning

### 🧪 Testing

- *(convert)* Fix select-all naming and align queue tests

### ⚙️ Miscellaneous Tasks

- *(release)* Extract release notes from CHANGELOG instead of annotated tag
- Release v1.0.2
- *(release)* Bump version to 1.1.0
- Release v1.1.2
- Release v1.1.3

### 💼 Other

- *(deps)* Upgrade Tauri ecosystem packages and Rust dependencies
- Add Makefile for unified development workflows and update docs
## [1.0.1] - 2026-12-06

### 🚀 Features

- *(licenses)* Add dedicated runtime licenses window
- *(runtime-licenses)* Add expandable dependency tree in licenses screen
- *(sidebar)* Use the application icon in the sidebar header

### 🚜 Refactor

- *(settings)* Manage settings window from the backend

### ⚙️ Miscellaneous Tasks

- *(release)* Read release notes from annotated tags
- Release v1.0.1
## [1.0.0] - 2026-12-04

### 🚀 Features

- *(settings)* Add runtime third-party license viewer

### 📚 Documentation

- Rewrite agent instructions for Biolaris Media

### ⚙️ Miscellaneous Tasks

- Release v1.0.0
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
