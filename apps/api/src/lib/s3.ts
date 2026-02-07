import { Client } from 'minio';
import { config } from '../config.js';
import { logger } from './logger.js';

const s3Url = new URL(config.S3_ENDPOINT);

export const s3Client = new Client({
  endPoint: s3Url.hostname,
  port: s3Url.port ? parseInt(s3Url.port, 10) : undefined,
  useSSL: s3Url.protocol === 'https:',
  accessKey: config.S3_ACCESS_KEY,
  secretKey: config.S3_SECRET_KEY,
  region: config.S3_REGION,
});

export async function ensureBucket() {
  try {
    const exists = await s3Client.bucketExists(config.S3_BUCKET);
    if (!exists) {
      await s3Client.makeBucket(config.S3_BUCKET, config.S3_REGION);
      logger.info({ bucket: config.S3_BUCKET }, 'Created S3 bucket');
    } else {
      logger.info({ bucket: config.S3_BUCKET }, 'S3 bucket exists');
    }
  } catch (error) {
    logger.error(error, 'Failed to ensure S3 bucket');
    throw error;
  }
}

export async function uploadAttachment(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  await s3Client.putObject(config.S3_BUCKET, key, buffer, buffer.length, {
    'Content-Type': contentType,
  });
}

export async function getAttachmentStream(key: string) {
  return s3Client.getObject(config.S3_BUCKET, key);
}

export async function deleteAttachment(key: string): Promise<void> {
  await s3Client.removeObject(config.S3_BUCKET, key);
}

export async function deleteAttachments(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await s3Client.removeObjects(config.S3_BUCKET, keys);
}

export function getPresignedUrl(key: string, expirySeconds = 3600): Promise<string> {
  return s3Client.presignedGetObject(config.S3_BUCKET, key, expirySeconds);
}
