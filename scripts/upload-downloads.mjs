import { readFile, stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { put } from '@vercel/blob';

const ALLOWED_FILES = new Map([
  ['Blackmamer-Music-Android-arm64.apk', 'application/vnd.android.package-archive'],
  ['Blackmamer-Music-Windows-x64.exe', 'application/vnd.microsoft.portable-executable'],
  ['Blackmamer-Music-iOS-unsigned.ipa', 'application/octet-stream'],
  ['version.json', 'application/json; charset=utf-8'],
]);

const token = process.env.DOWNLOADS_BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error('Missing DOWNLOADS_BLOB_READ_WRITE_TOKEN environment variable.');
  process.exit(1);
}

const [, , inputArg, targetArg] = process.argv;
if (!inputArg) {
  console.error('Usage:\n  node scripts/upload-downloads.mjs <folder>\n  node scripts/upload-downloads.mjs <file> [target-name]');
  process.exit(1);
}

async function uploadOne(localPath, targetName) {
  const contentType = ALLOWED_FILES.get(targetName);
  if (!contentType) {
    console.error(`Unsupported target filename: ${targetName}`);
    console.error(`Allowed: ${Array.from(ALLOWED_FILES.keys()).join(', ')}`);
    process.exit(1);
  }
  const buffer = await readFile(localPath);
  if (buffer.byteLength === 0) {
    console.error(`Refusing to upload empty file: ${localPath}`);
    process.exit(1);
  }
  await put(targetName, buffer, {
    access: 'public',
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    cacheControlMaxAge: targetName === 'version.json' ? 60 : 300,
  });
  console.log(`Uploaded ${targetName} (${buffer.byteLength} bytes) -> /downloads/${targetName}`);
}

const fullInput = resolve(inputArg);
const info = await stat(fullInput);

if (info.isDirectory()) {
  let uploaded = 0;
  for (const name of ALLOWED_FILES.keys()) {
    const candidate = resolve(fullInput, name);
    try {
      const s = await stat(candidate);
      if (s.isFile()) {
        await uploadOne(candidate, name);
        uploaded += 1;
      }
    } catch {
      // Skip missing file in folder mode.
    }
  }
  if (uploaded === 0) {
    console.error(`No matching installer files found in ${fullInput}`);
    console.error(`Expected one or more of: ${Array.from(ALLOWED_FILES.keys()).join(', ')}`);
    process.exit(1);
  }
} else {
  const targetName = targetArg || basename(fullInput);
  await uploadOne(fullInput, targetName);
}
