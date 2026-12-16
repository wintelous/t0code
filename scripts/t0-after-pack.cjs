// t0: macOS ties Local Network privacy to the main executable's build UUID (Apple TN3178), and
// Electron's prebuilt executable shares it with T3 Code and every app on the same release, so
// T0 Code silently got another app's entry. Give each executable its own reproducible UUID;
// signing (or the ad hoc re-sign of unsigned builds) runs after afterPack.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const prepareServerCompileCache = require("./prepare-server-compile-cache.cjs");

const MH_MAGIC_64 = 0xfeedfacf;
const FAT_MAGIC = 0xcafebabe;
const FAT_MAGIC_64 = 0xcafebabf;
const LC_UUID = 0x1b;

function sliceOffsets(buffer) {
  const magic = buffer.readUInt32BE(0);
  if (magic !== FAT_MAGIC && magic !== FAT_MAGIC_64) return [0];
  const entrySize = magic === FAT_MAGIC ? 20 : 32;
  return Array.from({ length: buffer.readUInt32BE(4) }, (_, index) => {
    const entry = 8 + index * entrySize;
    return magic === FAT_MAGIC
      ? buffer.readUInt32BE(entry + 8)
      : Number(buffer.readBigUInt64BE(entry + 8));
  });
}

function uuidOffset(buffer, slice) {
  if (buffer.readUInt32LE(slice) !== MH_MAGIC_64) return undefined;
  let command = slice + 32;
  for (let index = 0; index < buffer.readUInt32LE(slice + 16); index += 1) {
    if (buffer.readUInt32LE(command) === LC_UUID) return command + 8;
    command += buffer.readUInt32LE(command + 4);
  }
  return undefined;
}

function formatUuid(bytes) {
  const hex = bytes.toString("hex").toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function giveUniqueUuid(file, name) {
  const buffer = fs.readFileSync(file);
  const changes = sliceOffsets(buffer).flatMap((slice) => {
    const offset = uuidOffset(buffer, slice);
    if (offset === undefined) return [];
    const original = buffer.subarray(offset, offset + 16);
    const unique = crypto
      .createHash("sha256")
      .update(original)
      .update(`\0${buffer.readUInt32LE(slice + 4)}\0${name}`)
      .digest()
      .subarray(0, 16);
    unique[6] = (unique[6] & 0x0f) | 0x80;
    unique[8] = (unique[8] & 0x3f) | 0x80;
    return [{ offset, original: formatUuid(original), unique }];
  });
  if (changes.length === 0) throw new Error(`No LC_UUID in ${file}`);
  const handle = fs.openSync(file, "r+");
  try {
    for (const change of changes) fs.writeSync(handle, change.unique, 0, 16, change.offset);
  } finally {
    fs.closeSync(handle);
  }
  for (const change of changes)
    console.log(`[t0-uuid] ${name}: ${change.original} -> ${formatUuid(change.unique)}`);
}

module.exports = async (context) => {
  // The compile cache runs the packaged executable, so it goes first, while the signature holds.
  await prepareServerCompileCache(context);
  if (context.electronPlatformName !== "darwin") return;
  const appId = context.packager.appInfo.id;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  const frameworks = path.join(app, "Contents", "Frameworks");
  const bundles = [
    app,
    ...fs
      .readdirSync(frameworks)
      .filter((entry) => entry.endsWith(".app"))
      .map((entry) => path.join(frameworks, entry)),
  ];
  for (const bundle of bundles) {
    const executables = path.join(bundle, "Contents", "MacOS");
    for (const entry of fs.readdirSync(executables)) {
      giveUniqueUuid(
        path.join(executables, entry),
        `${appId}/${path.relative(app, path.join(executables, entry))}`,
      );
    }
  }
};
