import crypto from 'crypto';
import fs from 'fs';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  publicUrl: string;
}

export interface R2UploadResult {
  key: string;
  url: string;
  storageProvider: 'cloudflare_r2';
  etag?: string;
}

function readEnv(...keys: string[]): string {
  for (const key of keys) {
    const val = (process.env[key] || '').trim();
    if (val) return val;
  }
  return '';
}

export function getR2Config(): R2StorageConfig | null {
  const accountId = readEnv('R2_ACCOUNT_ID', 'CLOUDFLARE_R2_ACCOUNT_ID');
  const accessKeyId = readEnv('R2_ACCESS_KEY_ID', 'CLOUDFLARE_R2_ACCESS_KEY_ID');
  const secretAccessKey = readEnv('R2_SECRET_ACCESS_KEY', 'CLOUDFLARE_R2_SECRET_ACCESS_KEY');
  const bucketName = readEnv('R2_BUCKET_NAME', 'CLOUDFLARE_R2_BUCKET', 'R2_BUCKET');
  const explicitEndpoint = readEnv('R2_ENDPOINT', 'CLOUDFLARE_R2_ENDPOINT').replace(/\/+$/, '');
  const publicUrl = readEnv('R2_PUBLIC_URL', 'CLOUDFLARE_R2_PUBLIC_URL').replace(/\/+$/, '');

  const endpoint =
    explicitEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');

  if (!accessKeyId || !secretAccessKey || !bucketName || !endpoint) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export function getR2ConfigStatus(): {
  configured: boolean;
  hasPublicUrl: boolean;
  bucketConfigured: boolean;
} {
  const cfg = getR2Config();
  return {
    configured: Boolean(cfg),
    hasPublicUrl: Boolean(cfg?.publicUrl),
    bucketConfigured: Boolean(cfg?.bucketName),
  };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeRfc3986Path(pathStr: string): string {
  return pathStr
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join('/');
}

export function signR2Request(params: {
  method: 'PUT' | 'GET' | 'DELETE' | 'HEAD';
  endpoint: string;
  bucketName: string;
  objectKey: string;
  accessKeyId: string;
  secretAccessKey: string;
  payloadHash: string;
  contentType?: string;
  cacheControl?: string;
  date?: Date;
}): {
  url: string;
  headers: Record<string, string>;
} {
  const now = params.date || new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';

  const parsedEndpoint = new URL(params.endpoint);
  const host = parsedEndpoint.host;
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const canonicalUri = encodeRfc3986Path(`/${params.bucketName}/${cleanKey}`);
  const fullUrl = `${parsedEndpoint.protocol}//${host}${canonicalUri}`;

  const headerEntries: Array<[string, string]> = [
    ['host', host],
    ['x-amz-content-sha256', params.payloadHash],
    ['x-amz-date', amzDate],
  ];
  if (params.contentType) {
    headerEntries.push(['content-type', params.contentType]);
  }
  if (params.cacheControl) {
    headerEntries.push(['cache-control', params.cacheControl]);
  }
  headerEntries.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v.trim()}\n`).join('');
  const signedHeaders = headerEntries.map(([k]) => k).join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (params.contentType) headers['Content-Type'] = params.contentType;
  if (params.cacheControl) headers['Cache-Control'] = params.cacheControl;

  return { url: fullUrl, headers };
}

export async function uploadBufferToR2(params: {
  objectKey: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
  timeoutMs?: number;
}): Promise<R2UploadResult | null> {
  const cfg = getR2Config();
  if (!cfg || !cfg.publicUrl) {
    // Only offload to R2 when a public delivery URL is also configured so returned URLs are always playable
    return null;
  }

  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const payloadHash = sha256Hex(params.body);
  const cacheControl = params.cacheControl || 'public, max-age=31536000, immutable';
  const signed = signR2Request({
    method: 'PUT',
    endpoint: cfg.endpoint,
    bucketName: cfg.bucketName,
    objectKey: cleanKey,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    payloadHash,
    contentType: params.contentType,
    cacheControl,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 25_000);

  try {
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: {
        ...signed.headers,
        'Content-Length': String(params.body.length),
      },
      body: new Uint8Array(params.body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`R2 upload failed with HTTP ${res.status}`);
    }
    const encodedPublicKey = cleanKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return {
      key: cleanKey,
      url: `${cfg.publicUrl}/${encodedPublicKey}`,
      storageProvider: 'cloudflare_r2',
      etag: res.headers.get('etag') || undefined,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function uploadFileToR2(params: {
  objectKey: string;
  filePath: string;
  contentType: string;
  cacheControl?: string;
  timeoutMs?: number;
}): Promise<R2UploadResult | null> {
  const cfg = getR2Config();
  if (!cfg || !cfg.publicUrl) return null;
  const buffer = await fs.promises.readFile(params.filePath);
  return uploadBufferToR2({
    objectKey: params.objectKey,
    body: buffer,
    contentType: params.contentType,
    cacheControl: params.cacheControl,
    timeoutMs: params.timeoutMs ?? 60_000,
  });
}

export async function deleteObjectFromR2(objectKey: string): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg) return false;
  const cleanKey = objectKey.replace(/^\/+/, '');
  const signed = signR2Request({
    method: 'DELETE',
    endpoint: cfg.endpoint,
    bucketName: cfg.bucketName,
    objectKey: cleanKey,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    payloadHash: sha256Hex(''),
  });
  try {
    const res = await fetch(signed.url, {
      method: 'DELETE',
      headers: signed.headers,
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}
