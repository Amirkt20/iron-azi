// Meal photos wait here for a worker, for minutes at most: in an S3 bucket when one is set, otherwise in Redis.
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
/** Looks at the first bytes; the name and type a browser sends prove nothing. */
export const imageType = b => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b.length > 12 && b.readUInt32BE(0) === 0x89504e47 ? 'image/png' : b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null);
export function photoStore(cfg, redis) {
  if (!cfg.s3.bucket) return { kind: 'redis', put: (k, b) => redis.set(`photo:${k}`, b, 'EX', 900), get: k => redis.getBuffer(`photo:${k}`), del: k => redis.del(`photo:${k}`) };
  const s3 = new S3Client({ region: cfg.s3.region, endpoint: cfg.s3.endpoint, forcePathStyle: cfg.s3.pathStyle, maxAttempts: 3 }), at = k => ({ Bucket: cfg.s3.bucket, Key: `photos/${k}` });
  return {
    kind: 's3',
    put: (k, b, type) => s3.send(new PutObjectCommand({ ...at(k), Body: b, ContentType: type })),
    async get(k) { try { return Buffer.from(await (await s3.send(new GetObjectCommand(at(k)))).Body.transformToByteArray()); } catch (e) { if (e.name === 'NoSuchKey') return null; throw e; } },
    del: k => s3.send(new DeleteObjectCommand(at(k))),
  };
}
