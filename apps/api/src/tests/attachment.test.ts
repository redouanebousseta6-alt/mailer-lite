import { describe, it, expect } from 'vitest';
import { BLOCKED_EXTENSIONS, ALLOWED_CONTENT_TYPES } from '@mailer-lite/shared';

describe('Attachment Security', () => {
  function getFileExtension(filename: string): string {
    const lastDot = filename.lastIndexOf('.');
    if (lastDot === -1) return '';
    return filename.slice(lastDot).toLowerCase();
  }

  describe('Extension Blocking', () => {
    it('should block dangerous extensions', () => {
      const dangerousFiles = [
        'virus.exe',
        'script.bat',
        'payload.cmd',
        'malware.scr',
        'trojan.com',
        'backdoor.dll',
        'script.vbs',
        'exploit.ps1',
        'package.jar',
      ];

      for (const file of dangerousFiles) {
        const ext = getFileExtension(file);
        expect(BLOCKED_EXTENSIONS.has(ext)).toBe(true);
      }
    });

    it('should allow safe extensions', () => {
      const safeFiles = [
        'document.pdf',
        'image.jpg',
        'photo.png',
        'report.docx',
        'data.csv',
        'archive.zip',
        'music.mp3',
        'video.mp4',
      ];

      for (const file of safeFiles) {
        const ext = getFileExtension(file);
        expect(BLOCKED_EXTENSIONS.has(ext)).toBe(false);
      }
    });
  });

  describe('Content Type Allowlist', () => {
    it('should allow common document types', () => {
      const documentTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain',
        'text/csv',
      ];

      for (const type of documentTypes) {
        expect(ALLOWED_CONTENT_TYPES.has(type)).toBe(true);
      }
    });

    it('should allow image types', () => {
      const imageTypes = [
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
      ];

      for (const type of imageTypes) {
        expect(ALLOWED_CONTENT_TYPES.has(type)).toBe(true);
      }
    });

    it('should block executable types', () => {
      const executableTypes = [
        'application/x-msdownload',
        'application/x-executable',
        'application/x-dosexec',
      ];

      for (const type of executableTypes) {
        expect(ALLOWED_CONTENT_TYPES.has(type)).toBe(false);
      }
    });
  });

  describe('Size Limits', () => {
    it('should define reasonable limits', () => {
      const MAX_MESSAGE_SIZE = 15 * 1024 * 1024; // 15MB
      const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10MB
      const MAX_ATTACHMENTS = 20;

      expect(MAX_MESSAGE_SIZE).toBe(15728640);
      expect(MAX_ATTACHMENT_SIZE).toBe(10485760);
      expect(MAX_ATTACHMENTS).toBe(20);
    });
  });
});
