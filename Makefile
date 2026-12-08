.DEFAULT_GOAL := help

NODE ?= node
CARGO ?= cargo
CARGO_MANIFEST ?= src-tauri/Cargo.toml
BIN_DIR ?= node_modules/.bin
VITE ?= $(BIN_DIR)/vite
TSC ?= $(BIN_DIR)/tsc
VITEST ?= $(BIN_DIR)/vitest
TAURI ?= $(BIN_DIR)/tauri
ARGS ?=
BUMP ?=
VERSION ?=

.PHONY: help dev build test test-watch test-all check \
	binaries-download binaries-stage dev-tauri tauri-build tauri \
	release release-patch release-minor release-major version-update changelog-update \
	rust-check rust-test rust-clippy rust-fmt rust-fmt-check rust-build rust-doc rust-clean

help:
	@printf '%s\n' \
		'Biolaris Media - available commands:' \
		'  make dev                     Starts Vite' \
		'  make build                   Type-checks and builds the frontend' \
		'  make test                    Runs frontend tests' \
		'  make test-watch              Starts Vitest in watch mode' \
		'  make test-all                Runs frontend and Rust tests' \
		'  make check                   Runs build, tests, and Rust checks' \
		'  make binaries-download       Downloads runtime binaries' \
		'  make binaries-stage          Stages runtime binaries for the host' \
		'  make dev-tauri               Prepares runtime binaries and starts Tauri' \
		'  make tauri-build             Prepares runtime binaries and builds the desktop app' \
		'  make tauri ARGS="info"       Runs a Tauri CLI command' \
		'  make rust-check              Runs cargo check' \
		'  make rust-test               Runs cargo test' \
		'  make rust-clippy             Runs cargo clippy' \
		'  make rust-fmt-check          Checks Rust formatting' \
		'  make rust-fmt                Formats Rust code' \
		'  make rust-build              Builds the Rust crate' \
		'  make rust-doc                Generates Rust documentation' \
		'  make rust-clean              Removes Cargo build artifacts' \
		'  make release BUMP=patch      Prepares a release (patch, minor, or major)' \
		'  make release-patch|minor|major' \
		'  make version-update VERSION=1.2.3' \
		'  make changelog-update VERSION=1.2.3'

dev:
	$(VITE)

build:
	$(TSC) && $(VITE) build

test:
	$(VITEST) run

test-watch:
	$(VITEST)

test-all: test rust-test

rust-all: rust-check rust-test rust-clippy rust-fmt-check rust-build rust-doc

check: build test rust-check rust-test rust-clippy

binaries-download:
	$(NODE) scripts/download-binaries.mjs

binaries-stage:
	$(NODE) scripts/stage-binaries.mjs

dev-tauri:
	$(NODE) scripts/download-binaries.mjs
	$(NODE) scripts/stage-binaries.mjs
	$(TAURI) dev

tauri-build:
	$(NODE) scripts/download-binaries.mjs
	$(NODE) scripts/stage-binaries.mjs
	$(TAURI) build

tauri:
	$(TAURI) $(ARGS)

release:
	@test -n "$(BUMP)" || { printf '%s\n' 'Usage: make release BUMP=patch|minor|major' >&2; exit 2; }
	$(NODE) scripts/release.mjs "$(BUMP)"

release-patch:
	$(NODE) scripts/release.mjs patch

release-minor:
	$(NODE) scripts/release.mjs minor

release-major:
	$(NODE) scripts/release.mjs major

version-update:
	@test -n "$(VERSION)" || { printf '%s\n' 'Usage: make version-update VERSION=1.2.3' >&2; exit 2; }
	$(NODE) scripts/set-version.mjs "$(VERSION)"

changelog-update:
	@test -n "$(v)" || { printf '%s\n' 'Usage: make changelog-update v=1.2.3' >&2; exit 2; }
	npx git-cliff --tag "v$(v)" --output CHANGELOG.md

rust-check:
	$(CARGO) check --locked --manifest-path "$(CARGO_MANIFEST)"

rust-test:
	$(CARGO) test --locked --manifest-path "$(CARGO_MANIFEST)"

rust-clippy:
	$(CARGO) clippy --locked --manifest-path "$(CARGO_MANIFEST)" -- -D warnings

rust-fmt:
	$(CARGO) fmt --manifest-path "$(CARGO_MANIFEST)" --all

rust-fmt-check:
	$(CARGO) fmt --manifest-path "$(CARGO_MANIFEST)" --all -- --check

rust-build:
	$(CARGO) build --locked --manifest-path "$(CARGO_MANIFEST)"

rust-doc:
	$(CARGO) doc --locked --manifest-path "$(CARGO_MANIFEST)" --no-deps

rust-clean:
	$(CARGO) clean --manifest-path "$(CARGO_MANIFEST)"