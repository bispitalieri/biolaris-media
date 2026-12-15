#!/usr/bin/env node

import {createHash} from "node:crypto";
import {createWriteStream} from "node:fs";
import {chmod, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile} from "node:fs/promises";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {Readable, Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {spawnSync} from "node:child_process";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const binariesDir = join(projectRoot, "src-tauri", "binaries");
const runtimeRepository = process.env.BUVEXA_RUNTIME_REPOSITORY || "bispitalieri/buvexa-runtime";
const runtimeReleaseTag = "runtime-latest";
const maxDownloadBytes = 400 * 1024 * 1024;
const requiredTools = ["ffmpeg", "ffprobe", "magick", "convert", "pdftoppm", "pdfunite", "yt-dlp"];
const versionArgs = new Map([
  ["ffmpeg", ["-version"]], ["ffprobe", ["-version"]], ["magick", ["-version"]],
  ["convert", ["-version"]], ["vips", ["--version"]], ["pdftoppm", ["-v"]],
  ["pdfunite", ["-v"]], ["yt-dlp", ["--version"]],
]);

function parseArgs(args) {
  let target;
  let force = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      console.log("Uso: node scripts/download-binaries.mjs [--target <rust-target-triple>] [--force]\nScarica l'ultima release stabile di buvexa-runtime per il sistema host; riutilizza i binari validi già presenti.\n--force  Scarica di nuovo la release più recente.");
      process.exit(0);
    }
    if (arg === "--force") {
      force = true;
      continue;
    }
    if (arg === "--target" && args[index + 1] && !args[index + 1].startsWith("--")) {
      target = args[++index];
      continue;
    }
    throw new Error("Uso: node scripts/download-binaries.mjs [--target <rust-target-triple>] [--force]");
  }
  return {target, force};
}

function nativeTarget() {
  for (const args of [["--print", "host-tuple"], ["-vV"]]) {
    const result = spawnSync("rustc", args, {encoding: "utf8", stdio: "pipe", windowsHide: true});
    if (result.error || result.status !== 0) continue;
    const output = result.stdout.trim();
    const target = args[0] === "-vV" ? output.match(/^host:\s*(\S+)$/m)?.[1] : output;
    if (target) return target;
  }
  const targets = {
    "win32/x64": "x86_64-pc-windows-msvc", "darwin/x64": "x86_64-apple-darwin",
    "darwin/arm64": "aarch64-apple-darwin", "linux/x64": "x86_64-unknown-linux-gnu",
  };
  const target = targets[process.platform + "/" + process.arch];
  if (!target) throw new Error("Piattaforma/architettura non supportata: " + process.platform + "/" + process.arch + ".");
  return target;
}

async function hasValidRuntime(prefix, target) {
  try {
    const manifest = JSON.parse(await readFile(join(prefix, "runtime-manifest.json"), "utf8"));
    const tools = [...requiredTools, ...(target.startsWith("x86_64-pc-windows") ? ["vips"] : [])];
    if (manifest.schemaVersion !== 2 || manifest.targetTriple !== target || manifest.standalone !== true ||
        !Array.isArray(manifest.tools) || manifest.tools.length !== tools.length ||
        !tools.every((tool) => manifest.tools.includes(tool))) return false;
    for (const tool of tools) {
      const executable = join(prefix, "bin", tool + (process.platform === "win32" ? ".exe" : ""));
      const metadata = await stat(executable);
      if (!metadata.isFile() || metadata.size === 0) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function githubHeaders(extra = {}) {
  const headers = {Accept: "application/vnd.github+json", "User-Agent": "buvexa-binary-downloader", "X-GitHub-Api-Version": "2022-11-28", ...extra};
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = "Bearer " + token;
  return headers;
}

async function fetchOk(url, headers = {}) {
  const response = await fetch(url, {headers, redirect: "follow"});
  if (!response.ok) {
    const details = (await response.text()).slice(0, 300);
    throw new Error("Richiesta " + url + " non riuscita (" + response.status + " " + response.statusText + "): " + details);
  }
  return response;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: projectRoot, env: options.env ?? process.env, encoding: "utf8", stdio: "pipe",
    windowsHide: true, timeout: options.timeout, maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw new Error("Impossibile eseguire " + command + ": " + result.error.message);
  if (result.status !== 0) {
    const details = (result.stderr || result.stdout || "").trim();
    throw new Error(command + " è terminato con codice " + result.status + (details ? ": " + details : "."));
  }
  return result.stdout || "";
}

async function downloadFile(url, destination, expectedSha256) {
  const response = await fetchOk(url, {Accept: "application/octet-stream"});
  if (!response.body) throw new Error("Risposta senza contenuto: " + url);
  if (Number(response.headers.get("content-length") || 0) > maxDownloadBytes) {
    throw new Error("L'archivio supera il limite di " + maxDownloadBytes + " byte.");
  }
  const hash = createHash("sha256");
  let bytes = 0;
  const meter = new Transform({transform(chunk, _encoding, callback) {
    bytes += chunk.length;
    if (bytes > maxDownloadBytes) return callback(new Error("L'archivio supera il limite di " + maxDownloadBytes + " byte."));
    hash.update(chunk);
    callback(null, chunk);
  }});
  await pipeline(Readable.fromWeb(response.body), meter, createWriteStream(destination));
  if (hash.digest("hex") !== expectedSha256) throw new Error("SHA-256 non corrispondente per " + destination + ".");
}

async function installLatestRuntime(target, scratch) {
  const apiUrl = "https://api.github.com/repos/" + runtimeRepository + "/releases/tags/" + runtimeReleaseTag;
  const release = await (await fetchOk(apiUrl, githubHeaders())).json();
  if (release.draft) throw new Error("La release runtime-latest è una bozza e non è scaricabile pubblicamente.");

  // Keep old runtime-latest assets usable until the first Buvexa runtime bundle is published.
  const archiveNames = [
    "buvexa-runtime-" + target + ".tar.gz",
    "biolaris-runtime-" + target + ".tar.gz",
  ];
  const archive = release.assets?.find((asset) => archiveNames.includes(asset.name));
  const archiveName = archive?.name ?? archiveNames[0];
  const checksum = release.assets?.find((asset) => asset.name === archiveName + ".sha256");
  if (!archive || !checksum) throw new Error("La release " + release.tag_name + " non contiene gli asset buvexa-runtime richiesti per " + target + ".");

  const checksumText = await (await fetchOk(checksum.browser_download_url, {Accept: "text/plain"})).text();
  const match = checksumText.trim().match(/^([a-f0-9]{64})(?:\s+\*?(.+))?$/i);
  if (!match || (match[2] && match[2].trim() !== archiveName)) throw new Error("Checksum non valido per " + archiveName + ".");
  const expectedHash = match[1].toLowerCase();
  const digest = archive.digest?.match(/^sha256:([a-f0-9]{64})$/i)?.[1]?.toLowerCase();
  if (digest && digest !== expectedHash) throw new Error("Il digest GitHub non corrisponde al checksum di " + archiveName + ".");

  const archivePath = join(scratch, archiveName);
  console.log("Scarico buvexa-runtime " + release.tag_name + " per " + target + "...");
  await downloadFile(archive.browser_download_url, archivePath, expectedHash);
  const extracted = join(scratch, "runtime");
  await mkdir(extracted, {recursive: true});
  const listing = run("tar", ["-tf", archivePath]);
  for (const entry of listing.split(/\r?\n/).filter(Boolean)) {
    const normalized = entry.replace(/^\.\//, "").replace(/\\/g, "/");
    if (normalized.startsWith("/") || /^[a-z]:/i.test(normalized) || normalized.split("/").includes("..")) {
      throw new Error("Percorso non sicuro nell'archivio: " + entry);
    }
  }
  run("tar", ["-xf", archivePath, "-C", extracted]);

  const sourceDir = join(extracted, target);
  const manifest = JSON.parse(await readFile(join(sourceDir, "runtime-manifest.json"), "utf8"));
  const tools = [...requiredTools, ...(target.startsWith("x86_64-pc-windows") ? ["vips"] : [])];
  if (manifest.schemaVersion !== 2 || manifest.targetTriple !== target || manifest.standalone !== true ||
      !Array.isArray(manifest.tools) || manifest.tools.length !== tools.length || !tools.every((tool) => manifest.tools.includes(tool))) {
    throw new Error("Il runtime " + release.tag_name + " non contiene un manifest compatibile per " + target + ".");
  }
  await smokeCheck(sourceDir, tools);
  await installRuntime(sourceDir, target, manifest);
}

async function smokeCheck(prefix, tools) {
  const binDir = join(prefix, "bin");
  const env = {...process.env, PATH: [binDir, process.env.PATH].filter(Boolean).join(process.platform === "win32" ? ";" : ":")};
  if (process.platform === "linux") env.LD_LIBRARY_PATH = [join(prefix, "lib"), join(prefix, "lib64"), env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  if (process.platform === "darwin") env.DYLD_LIBRARY_PATH = [join(prefix, "lib"), join(prefix, "lib64"), env.DYLD_LIBRARY_PATH].filter(Boolean).join(":");
  if (process.platform === "win32") { env.MAGICK_HOME = prefix; env.VIPSHOME = prefix; }
  for (const tool of tools) {
    const executable = join(binDir, tool + (process.platform === "win32" ? ".exe" : ""));
    const metadata = await stat(executable).catch(() => undefined);
    if (!metadata?.isFile() || metadata.size === 0) throw new Error("Manca il binario " + executable + ".");
    if (process.platform !== "win32") await chmod(executable, 0o755);
    try { run(executable, versionArgs.get(tool), {env, timeout: 30_000}); }
    catch (error) { throw new Error("Il binario " + tool + " non si avvia dal runtime: " + error.message); }
  }
}

async function installRuntime(sourceDir, target, manifest) {
  const destination = join(binariesDir, target);
  const backup = destination + ".backup-" + process.pid;
  const hadPrevious = Boolean(await stat(destination).catch(() => undefined));
  if (hadPrevious) { await rm(backup, {recursive: true, force: true}); await rename(destination, backup); }
  try {
    await rename(sourceDir, destination);
    await rm(join(destination, "runtime-license-inventory.json"), {force: true});
    const installedManifest = {...manifest};
    delete installedManifest.licenseInventory;
    await writeFile(join(destination, "runtime-manifest.json"), JSON.stringify(installedManifest, null, 2) + "\n");
    await smokeCheck(destination, manifest.tools);
    if (hadPrevious) await rm(backup, {recursive: true, force: true});
  } catch (error) {
    await rm(destination, {recursive: true, force: true});
    if (hadPrevious) await rename(backup, destination).catch(() => {});
    throw error;
  }
}

let scratch;
try {
  const {target: requestedTarget, force} = parseArgs(process.argv.slice(2));
  const host = nativeTarget();
  const target = requestedTarget ?? host;
  if (target !== host) throw new Error("Il target " + target + " non corrisponde al sistema host (" + host + ").");
  const destination = join(binariesDir, target);
  if (!force && await hasValidRuntime(destination, target)) {
    console.log("Runtime valido già presente per " + target + "; uso i binari locali (passa --force per aggiornarli)." );
    process.exit(0);
  }
  await mkdir(binariesDir, {recursive: true});
  scratch = await mkdtemp(join(binariesDir, ".binary-download-"));
  await installLatestRuntime(target, scratch);
  console.log("Runtime aggiornato in " + destination + ".");
} catch (error) {
  console.error("Download runtime non riuscito: " + error.message);
  process.exitCode = 1;
} finally {
  if (scratch) await rm(scratch, {recursive: true, force: true}).catch(() => {});
}
