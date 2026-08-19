// Configure R2 bucket CORS so the browser can PUT presigned multipart parts
// (uploadSource.ts) and read the ETag header back to complete the upload.
// Usage: node scripts/r2-cors.mjs  (origins via R2_CORS_ORIGINS, default *)
import { GetBucketCorsCommand, PutBucketCorsCommand } from '@aws-sdk/client-s3';
import { createR2, requireEnv } from './lib/ingest-core.mjs';

const r2 = createR2();
const bucket = requireEnv('R2_BUCKET');
const origins = (process.env.R2_CORS_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);

const rules = [{ AllowedOrigins: origins, AllowedMethods: ['GET', 'HEAD', 'PUT'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 3600 }];

const current = await r2.send(new GetBucketCorsCommand({ Bucket: bucket })).catch((e) => ({ Err: e }));
console.log('CURRENT:', JSON.stringify(current, null, 2).slice(0, 800));

const res = await r2.send(new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: rules } }));
console.log('PUT OK', res.$metadata.httpStatusCode, rules[0].AllowedOrigins);