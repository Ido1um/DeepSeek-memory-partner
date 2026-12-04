import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { crc32, inflateSync } from 'node:zlib';
import { dsmpHome } from './paths.js';

export const AVATAR_ROLE = '助手';
export const AVATAR_LIMIT = 1024 * 1024;
const SIZE_LIMIT = 512;
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const avatarFile = () => path.join(dsmpHome(), 'appearance', 'persona.png');

function invalidImage() {
  return Object.assign(new Error('头像无法解码，请选择有效的 PNG、JPEG 或 WebP 图片'), { code: 'DSMP_AVATAR_IMAGE' });
}

// The editor exports a non-interlaced RGB/RGBA PNG. Check its structure and
// decoded dimensions before saving, independently of the client's decoder.
function validatePng(bytes) {
  if (bytes.length < 57 || bytes.length > AVATAR_LIMIT || !bytes.subarray(0, 8).equals(signature)) throw invalidImage();
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const channels = { 2: 3, 6: 4 }[bytes[25]];
  if (bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR'
    || !width || width !== height || width > SIZE_LIMIT || bytes[24] !== 8 || !channels
    || bytes[26] || bytes[27] || bytes[28]) throw invalidImage();
  const compressed = [];
  let end = false;
  for (let start = 8; start + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(start);
    const payload = start + 8;
    const checksum = payload + length;
    if (checksum + 4 > bytes.length || bytes.readUInt32BE(checksum) !== crc32(bytes.subarray(start + 4, checksum))) throw invalidImage();
    const kind = bytes.toString('ascii', start + 4, payload);
    if (kind === 'IDAT') compressed.push(bytes.subarray(payload, checksum));
    if (kind === 'IEND') {
      end = length === 0 && checksum + 4 === bytes.length;
      break;
    }
    start = checksum + 4;
  }
  if (!end || !compressed.length) throw invalidImage();
  const rowSize = 1 + width * channels;
  let decoded;
  try {
    decoded = inflateSync(Buffer.concat(compressed), { maxOutputLength: height * rowSize });
  } catch {
    throw invalidImage();
  }
  if (decoded.length !== height * rowSize) throw invalidImage();
  for (let offset = 0; offset < decoded.length; offset += rowSize) {
    if (decoded[offset] > 4) throw invalidImage();
  }
}

export function readAvatar(role) {
  if (role !== AVATAR_ROLE) return null;
  let bytes;
  try {
    bytes = fs.readFileSync(avatarFile());
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  const version = createHash('sha256').update(bytes).digest('hex');
  return { bytes, version, url: '/api/dsmp/avatar?v=' + version };
}

export function saveAvatar(bytes) {
  validatePng(bytes);
  const file = avatarFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return readAvatar(AVATAR_ROLE);
}

export function resetAvatar() {
  fs.rmSync(avatarFile(), { force: true });
}
