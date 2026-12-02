# AGENTS.md

## Mission

You are working on **Biolaris Media**, a local-first, cross-platform desktop application for media conversion, compression, image utilities, audio/video workflows, and PDF tools.

Act as a senior engineer working within an existing production-oriented codebase. Make changes that are correct, secure, maintainable, accessible, and consistent with the repository. Prefer understanding and extending the current implementation over introducing a new architecture or replacing established patterns.

These instructions apply to the entire repository. More specific instructions in nested \`AGENTS.md\` files, if added later, apply to their respective directories. If instructions conflict, follow the most specific applicable instruction and preserve the project's established behavior.

## 1. Project Context and Technology

Use the repository as the source of truth. The current stack includes:

- **Desktop:** Tauri 2.
- **Backend:** Rust 2021, Tokio, Serde, tracing, and Tauri plugins.
- **Frontend:** React 19, TypeScript (strict mode), React Router, and TailwindCSS 4.
- **Frontend build and tests:** Vite 8 and Vitest, with Testing Library and jsdom.
- **Internationalization:** i18next/react-i18next in the frontend and rust-i18n in Rust. Supported locales are English and Italian.
- **Media/runtime tools:** FFmpeg/FFprobe, ImageMagick, Poppler utilities, and yt-dlp, supplied through the separately maintained Biolaris runtime and staged for the desktop build.
- **Native processing libraries:** Rust image processing, vtracer, and lopdf.
- **Background removal:** ONNX Runtime WebAssembly and a remotely downloaded, pinned model that is subsequently used locally.
- **Build and release:** npm scripts, Cargo, and GitHub Actions.

The application is local-first: user media should be processed on the user's device. Do not introduce cloud processing or upload user files unless explicitly requested and the privacy implications are clearly addressed.

Do not assume that every feature uses FFmpeg. Select the existing engine appropriate to the task: Rust libraries, FFmpeg, ImageMagick, Poppler, yt-dlp, or frontend ONNX processing. Check the feature implementation and documentation before changing the processing path.

## 2. Repository Conventions and Project Boundaries

The main code areas currently include:

- \`src/\`: React application, screens, components, frontend services, localization, and tests.
- \`src-tauri/src/\`: Rust application, commands, models, path handling, media tools, and processing logic.
- \`src-tauri/capabilities/\`: Tauri capability and permission declarations.
- \`src-tauri/binaries/\`: local staging area for platform runtime binaries; generated runtime files must not be committed.
- \`scripts/\`: runtime download/staging and release/version automation.
- \`.github/\`: workflows, project documentation, contribution/security policies, and third-party notices.

Treat this list as orientation, not as permission to reorganize the repository. Inspect the actual files before editing; paths and responsibilities may evolve.

Keep the following boundaries:

- Tauri commands are the bridge between the frontend and backend. Keep them focused on input validation, orchestration, and returning results.
- Reusable business and processing logic belongs in appropriate Rust modules, not duplicated across command handlers.
- Frontend screens coordinate user interactions. Reusable UI belongs in components; reusable behavior belongs in hooks or existing frontend libraries/services.
- Runtime download and staging logic belongs in the existing scripts and runtime repository workflow. Do not duplicate it inside application startup or feature code.
- Keep feature-specific behavior isolated where practical, while reusing shared validation, queue, event, and tool-invocation infrastructure.

Do not create layers, abstractions, directories, or generic frameworks solely to satisfy a theoretical architecture. Introduce them when they solve a real, demonstrated maintenance or correctness problem.

## 3. Required Agent Workflow

Before making a change:

1. Inspect the relevant screen, components, Rust command, processing module, models, tests, localization files, and documentation.
2. Trace the complete flow from user action to backend processing and back to the UI. Identify existing events, queue state, error handling, and output conventions.
3. Check related features for reusable implementations. Avoid creating a second implementation of an existing capability.
4. Identify platform-specific behavior and security implications, especially when touching paths, external processes, runtime binaries, Tauri permissions, or downloads.
5. For substantial changes, state a concise implementation plan and the files or layers likely to be affected.

While implementing:

- Keep changes focused and avoid unrelated refactoring.
- Preserve existing public behavior unless a change is explicitly requested.
- Prefer small, reviewable changes and existing project conventions.
- Update tests, translations, and user/developer documentation when behavior changes.
- Do not silently remove features, formats, options, or platform support.
- Do not change release/version metadata unless the task requires it.

Before reporting completion:

- Run the most relevant checks available for the changed code.
- Review the diff for accidental changes, generated files, secrets, and unrelated formatting churn.
- Report what changed, checks actually run, checks not run, and any known limitations. Never claim a test or build passed unless it was executed successfully.

Do not commit, push, publish releases, or modify remote repository settings unless explicitly asked.

## 4. Rust and Tauri Backend

### Design and command boundaries

- Write idiomatic, safe Rust and keep Tauri command handlers thin.
- Use Tauri commands for the frontend/backend boundary; keep core processing functions independent of Tauri where practical so they can be tested without launching the desktop application.
- Use \`tauri::State\` for shared application state only when shared ownership is required. Follow the existing queue/state design rather than introducing a competing global state mechanism.
- Keep shared state protected with appropriate synchronization. Never hold a mutex or write lock across an \`await\`; minimize lock duration and avoid blocking work while holding shared locks.
- Return explicit, structured results where useful. Keep frontend-facing error messages readable and localized, while retaining useful diagnostic context in logs.
- Follow the error conventions already used in the touched module. Do not add \`thiserror\`, \`anyhow\`, or another error framework solely because it is common elsewhere; justify new dependencies and integrate them consistently if genuinely needed.
- Do not use \`unwrap()\`, \`expect()\`, \`panic!()\`, or unchecked assumptions in new production paths. Handle recoverable failures explicitly. Tests may use concise assertions where appropriate. Do not mechanically rewrite unrelated existing code.

### Async work and responsiveness

- Never perform long-running media processing, blocking filesystem work, or CPU-intensive computation on the Tauri UI thread.
- Use the existing asynchronous Tauri shell/process APIs for external tools.
- For CPU-bound or blocking Rust work, use an appropriate blocking worker strategy supported by the current runtime and dependency configuration. Do not assume Tokio features are enabled; inspect \`Cargo.toml\` before using APIs that require additional features.
- Avoid unbounded task creation. Respect the application's parallelism settings and available system resources.
- Ensure asynchronous tasks have clear ownership, error propagation, and cleanup behavior.

### Tauri API and events

- Keep command names, payloads, event names, and serialized data contracts consistent between Rust and TypeScript.
- Use Serde derives for data crossing the boundary. Prefer explicit DTOs over exposing internal implementation types.
- Use Tauri events for job lifecycle and progress updates, following the existing event conventions. Include a stable job identifier so updates can be associated with the correct task.
- Treat events as transient notifications, not the sole source of truth for job state. The frontend must handle listener setup/teardown and avoid stale listeners or duplicate subscriptions.
- Do not expose new commands or plugin APIs to the frontend without reviewing the required Tauri capability/permission changes.

## 5. Media Jobs, Queues, and Process Lifecycle

Media operations can be long-running and resource-intensive. Preserve and extend the existing queue and job model rather than creating a separate queue for each feature.

Every job should have predictable behavior across its lifecycle. Where applicable, account for queued, running, successful, failed, and cancelled states.

- Assign or preserve a unique job ID and use it consistently in state, events, logs, and UI updates.
- Validate the request before starting expensive work.
- Respect configured parallelism; do not launch unlimited FFmpeg, ImageMagick, Poppler, or yt-dlp processes.
- Do not block the UI while jobs are queued or running.
- Handle process spawn failures, non-zero exit codes, process termination, missing tools, malformed output, and unexpected stream closure.
- Capture stderr safely with a bounded buffer. Avoid accumulating unbounded diagnostic output in memory.
- Parse machine-readable progress output where the tool supports it. Do not rely on unstable human-readable console text when a structured progress protocol is available.
- Distinguish unknown progress from 0% and completion. Do not report 100% until processing and output finalization have succeeded.
- Ensure child processes and temporary resources are cleaned up on failure or cancellation.
- If cancellation is supported, terminate the actual child process and settle the job state; merely stopping frontend updates is not cancellation.
- Do not add automatic retries to non-idempotent operations unless retry safety is demonstrated.
- Avoid overwriting input files. Follow the existing output naming and auto-rename behavior.
- Validate that output files exist and are usable before reporting success.
- Keep useful error details for diagnostics, but avoid leaking sensitive user data into logs or frontend messages.

When changing job behavior, test queue ordering, concurrent jobs, progress routing, failure handling, cancellation (if supported), and cleanup where applicable.

## 6. External Tools and Runtime Binaries

The application uses a separately maintained runtime and existing download/staging scripts. Preserve this boundary.

- Use the shared tool-command helper and runtime discovery logic instead of constructing ad hoc executable paths in feature modules.
- Prefer bundled runtime binaries in packaged builds. The global executable fallback exists for development convenience; do not make production behavior silently depend on tools installed on the user's PATH.
- Pass arguments as separate process arguments. Never interpolate user-controlled values into shell command strings or invoke a shell merely to build a command.
- Validate options and paths before passing them to external tools. Treat filenames, URLs, metadata, and command output as untrusted input.
- Do not assume a tool or codec is available on every platform or in every runtime bundle. Check the supported runtime and feature documentation.
- Keep executable names, aliases, environment variables, dynamic library paths, and platform-specific handling centralized in the runtime/tool layer.
- Do not download binaries from arbitrary URLs or bypass checksum/signature verification. Preserve the existing runtime verification and staging process.
- Do not commit downloaded binaries, caches, model weights, generated runtime folders, or local build artifacts.
- When adding or updating a third-party binary, update the runtime source/configuration, supported-platform handling, and third-party notices/license information as required. Do not modify the runtime repository as part of an application change unless explicitly requested.

## 7. Filesystem Safety and Privacy

All filesystem operations must be safe for user-selected files and directories.

- Validate input files on the Rust side, not only in the frontend. Reuse the existing canonicalization and validation helpers where appropriate.
- Validate output parent directories, filenames, extensions, and overwrite/auto-rename behavior.
- Consider symlinks, path traversal, nonexistent parents, permission failures, special files, and platform-specific path semantics.
- Do not assume a frontend-provided path is trusted or that a file remains unchanged between validation and use.
- Avoid time-of-check/time-of-use vulnerabilities where possible; use safe create/open modes and atomic temporary-file strategies for writes when appropriate.
- Never delete, truncate, or overwrite source files unintentionally.
- Keep temporary files in appropriate application or destination locations, use collision-resistant names, and remove partial outputs on failure.
- Enforce reasonable limits for untrusted or potentially huge inputs, including image dimensions, PDF page counts, archive sizes, and memory-heavy operations where relevant.
- Do not log file contents, credentials, private URLs, or unnecessary personal paths.
- Preserve the local-first privacy model. Network access should be limited to documented needs such as runtime/model downloads, updates, or user-requested video downloads.

## 8. Tauri Security and Permissions

Tauri security configuration is part of the application architecture.

- Review \`src-tauri/tauri.conf.json\`, capability files, plugin configuration, and command registration whenever changing filesystem, shell, window, updater, notification, or other privileged behavior.
- Apply least privilege. Add only the capabilities and scopes required for the feature.
- Do not grant broad filesystem or shell permissions for convenience.
- Keep frontend access to privileged operations behind narrow Rust commands or narrowly scoped plugin permissions.
- Validate all data crossing from the webview into Rust, including paths, URLs, format names, numeric options, and output locations.
- Treat downloaded model/runtime content and external process output as untrusted. Preserve integrity verification and safe extraction rules.
- Do not weaken the Content Security Policy, asset protocol scope, updater signature requirements, or other security controls without a clear, documented reason and explicit task scope.
- Never place secrets, private signing keys, tokens, or credentials in source code, frontend bundles, logs, or committed configuration.

## 9. Frontend: React, TypeScript, and TailwindCSS

### React and TypeScript

- Keep TypeScript strict. Avoid \`any\`, unsafe casts, non-null assertions, and ignored compiler errors; use them only when justified by a clear invariant that cannot be represented more safely.
- Keep components focused and composable. Separate UI rendering from data access, Tauri invocation, and job orchestration.
- Follow the existing React hooks, context, and state-management patterns. Do not introduce Zustand, Redux, or another state library unless a concrete need justifies it.
- Avoid duplicating backend state in multiple components. Keep job state normalized and update it predictably.
- Clean up event listeners and subscriptions in effect cleanup functions. Handle component unmounts and navigation while operations continue.
- Prevent stale asynchronous results from overwriting newer state. Handle loading, empty, success, partial, and error states.
- Use React Router conventions already present in the application.
- Keep Tauri-specific APIs behind small, reusable frontend boundaries where practical; do not scatter low-level event handling throughout unrelated components.

### UI and accessibility

- Provide immediate feedback for actions and long-running operations.
- Show meaningful progress, status, and actionable error messages. Do not fabricate precision when the backend cannot determine exact progress.
- Preserve existing visual language, spacing, responsive behavior, and interaction patterns.
- Use semantic elements, keyboard-accessible controls, visible focus states, and accessible labels.
- Avoid blocking dialogs for routine feedback; follow established notification and confirmation patterns.
- Handle large file lists and previews without unnecessary re-rendering or excessive memory use.
- Keep drag-and-drop, file selection, preview, and output interactions consistent across tools.

### Styling

- Use the existing TailwindCSS 4 setup and project styling conventions.
- Avoid adding another styling framework or introducing ad hoc global CSS for component-specific behavior.
- Keep styles maintainable and responsive. Do not use arbitrary values when an existing design token or shared utility already expresses the intent.
- Verify that UI changes work at the app's minimum supported window size as well as the default size.

## 10. Rust–TypeScript Contracts

- Keep command arguments, return values, event payloads, enums, and status values aligned between Rust and TypeScript.
- Prefer explicit serializable Rust structs/enums and corresponding TypeScript types.
- When a contract changes, update every caller, listener, test, and relevant documentation in the same change.
- Avoid loosely typed JSON when a stable domain type is practical.
- Treat optional, nullable, numeric, and enum values consistently across the serialization boundary.
- Do not silently change event names, casing conventions, or field names.
- Add tests for serialization or mapping behavior when contract changes could cause runtime mismatches.

## 11. Internationalization

Biolaris currently supports English and Italian.

- Any user-visible string added or changed must be localized in both supported languages.
- Use the existing frontend i18next and Rust rust-i18n mechanisms; do not hardcode user-facing text in components or backend processing paths.
- Keep translation keys consistent and descriptive. Preserve interpolation variables and pluralization behavior.
- Do not translate file formats, command-line flags, protocol names, or technical identifiers when they must remain literal.
- Check both locales for missing keys whenever adding or removing translation entries.

## 12. Testing and Quality Checks

Add or update tests alongside behavior changes.

### Frontend

- Use the existing Vitest, Testing Library, and jsdom setup.
- Test user-visible behavior, state transitions, error states, and event-driven updates where relevant.
- Prefer tests that exercise observable behavior over tests coupled to implementation details.

### Rust

- Add unit tests for validation, path handling, format selection, job state transitions, argument construction, and processing helpers.
- Use temporary directories and controlled fixtures for filesystem tests.
- Keep tests deterministic and avoid depending on globally installed media tools unless the test is explicitly an integration test.

### Integration and platform behavior

- Test external process handling with representative success, failure, missing executable, and malformed output cases where practical.
- Consider Windows, macOS (Intel and Apple silicon), and Linux behavior. Check path handling, executable naming, permissions, environment variables, and runtime layout.
- Do not claim cross-platform support based only on a successful build on one host.
- Update feature/format documentation when supported inputs, outputs, codecs, or limitations change.

### Repository commands

Use the scripts that exist in \`package.json\`:

- \`npm ci\`: install the locked frontend dependencies.
- \`npm run build\`: TypeScript check and Vite production build.
- \`npm test\`: run the Vitest suite.
- \`npm run dev\`: start the frontend Vite development server.
- \`npm run dev:tauri\`: download/stage the host runtime and start the Tauri development app.
- \`npm run tauri:build\`: download/stage the host runtime and build the desktop application.
- \`cargo check --manifest-path src-tauri/Cargo.toml\`: check the Rust backend.

Run the checks relevant to the change. For frontend-only changes, at minimum run the build and relevant tests. For Rust changes, run Cargo checks and relevant Rust tests when the environment supports them. For runtime, Tauri configuration, or packaging changes, run the relevant desktop build when feasible.

Do not add scripts to this list or claim they exist unless verified in \`package.json\` or the repository.

## 13. Dependencies, Licensing, and Documentation

- Prefer existing dependencies and platform APIs. Add a dependency only when it provides a clear benefit that cannot reasonably be achieved with current project tools.
- Before adding a dependency, check maintenance status, compatibility with the current toolchain, license, bundle size, platform support, and security implications.
- Avoid dependencies that duplicate existing functionality.
- Preserve the project's **AGPL-3.0-only** licensing and third-party license obligations.
- Update third-party notices when introducing or changing bundled tools, models, or libraries that require attribution or license disclosure.
- Update the relevant documentation under \`.github/docs/\` when features, formats, runtime requirements, installation, privacy behavior, or development workflows change.
- Keep README feature claims aligned with actual implementation and supported runtime capabilities.

## 14. Definition of Done

A change is ready when:

- It solves the requested problem without unrelated scope expansion.
- Existing architecture and user-facing behavior are preserved unless intentionally changed.
- Input validation, error handling, cleanup, and security implications are addressed.
- Rust/TypeScript contracts and both locales are updated where needed.
- Relevant tests and checks have been run, with failures investigated rather than hidden.
- Documentation and third-party notices are updated when applicable.
- No secrets, user media, downloaded binaries, generated artifacts, or unrelated files are included.
- The final report accurately describes the implementation, verification performed, and any remaining risks.

When uncertain, inspect the implementation and documentation, choose the smallest safe change, and clearly state assumptions instead of inventing project behavior.
