import { createPrivateKey, sign } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [source, output] = process.argv.slice(2);
const keyFile = process.env.KIREI_EXTENSION_SIGNING_KEY_FILE;
if (!source || !output || !keyFile) {
  throw new Error('用法：设置 KIREI_EXTENSION_SIGNING_KEY_FILE，然后运行 node scripts/pack-extension.mjs <扩展目录> <输出文件>');
}
const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
const document = await readFile(join(source, 'index.html'), 'utf8');
const key = createPrivateKey(await readFile(keyFile));
if (key.asymmetricKeyType !== 'ed25519') throw new Error('需要 Ed25519 签名密钥');
const payload = JSON.stringify({ manifest, document });
const signature = sign(null, Buffer.from(payload), key).toString('base64');
const contents = JSON.stringify({ payload, signature });
if (Buffer.byteLength(contents) > 8 * 1024 * 1024) throw new Error('扩展包超过 8 MiB');
await writeFile(output, contents, { flag: 'wx' });
