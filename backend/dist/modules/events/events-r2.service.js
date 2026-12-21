var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var EventsR2Service_1;
import { BadRequestException, Injectable, Logger, } from '@nestjs/common';
import { inflateRawSync } from 'node:zlib';
import { createR2PresignedPutUrl, deleteR2ObjectsBatch, putR2SignedObject, } from '../../common/r2/r2-sigv4.util.js';
const VALID_ID_REGEX = /^[a-z0-9_]+$/;
const SAFE_EVENT_KEY_REGEX = /^events\/[a-z0-9_]+\/(Build\/)?[a-zA-Z0-9_.-]+$/;
const PRESIGN_EXPIRES_SECONDS = 900;
function isSafeEventObjectKey(key) {
    if (!key || key.includes('..') || key.startsWith('/')) {
        return false;
    }
    return SAFE_EVENT_KEY_REGEX.test(key);
}
export function classifyUnityBuildFileName(rawName) {
    const baseName = rawName.split('/').pop()?.split('\\').pop()?.trim() || '';
    if (!baseName || baseName.startsWith('.'))
        return null;
    const lower = baseName.toLowerCase();
    if (lower.endsWith('.loader.js')) {
        return {
            role: 'loader',
            buildName: baseName.slice(0, -'.loader.js'.length) || 'UnityBuild',
            compression: 'none',
            contentType: 'application/javascript',
        };
    }
    const frameworkMatch = baseName.match(/^(.+?)\.framework\.js(\.(gz|br|unityweb))?$/i);
    if (frameworkMatch) {
        const ext = (frameworkMatch[3] || '').toLowerCase();
        return {
            role: 'framework',
            buildName: frameworkMatch[1] || 'UnityBuild',
            compression: ext === 'gz' ? 'gzip' : ext === 'br' ? 'brotli' : 'none',
            contentType: 'application/javascript',
        };
    }
    const wasmMatch = baseName.match(/^(.+?)\.wasm(\.(gz|br|unityweb))?$/i);
    if (wasmMatch) {
        const ext = (wasmMatch[3] || '').toLowerCase();
        return {
            role: 'wasm',
            buildName: wasmMatch[1] || 'UnityBuild',
            compression: ext === 'gz' ? 'gzip' : ext === 'br' ? 'brotli' : 'none',
            contentType: 'application/wasm',
        };
    }
    const dataMatch = baseName.match(/^(.+?)\.data(\.(gz|br|unityweb))?$/i);
    if (dataMatch) {
        const ext = (dataMatch[3] || '').toLowerCase();
        return {
            role: 'data',
            buildName: dataMatch[1] || 'UnityBuild',
            compression: ext === 'gz' ? 'gzip' : ext === 'br' ? 'brotli' : 'none',
            contentType: 'application/octet-stream',
        };
    }
    return null;
}
let EventsR2Service = EventsR2Service_1 = class EventsR2Service {
    logger = new Logger(EventsR2Service_1.name);
    getConfigOrNull() {
        const accountId = (process.env.R2_ACCOUNT_ID ?? '').trim();
        const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? '').trim();
        const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? '').trim();
        const bucketName = (process.env.R2_BUCKET_NAME ?? '').trim();
        const rawPublicUrl = (process.env.R2_PUBLIC_DOMAIN ||
            process.env.R2_PUBLIC_URL ||
            process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ||
            '')
            .trim()
            .replace(/\/+$/, '');
        if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
            return null;
        }
        const publicUrl = rawPublicUrl || `https://${bucketName}.${accountId}.r2.dev`;
        return {
            accountId,
            accessKeyId,
            secretAccessKey,
            bucketName,
            publicUrl,
        };
    }
    getRequiredConfig() {
        const config = this.getConfigOrNull();
        if (!config) {
            throw new BadRequestException('Dịch vụ lưu trữ đám mây chưa được cấu hình đầy đủ trên máy chủ.');
        }
        return config;
    }
    createEventMediaPresignUrl(input) {
        const eventId = (input.eventId ?? '').trim();
        if (!VALID_ID_REGEX.test(eventId)) {
            throw new BadRequestException('Mã sự kiện (EventId) không hợp lệ. Chỉ dùng chữ thường, số và dấu gạch dưới.');
        }
        const rawFileName = (input.fileName ?? '')
            .split('/')
            .pop()
            ?.split('\\')
            .pop()
            ?.replace(/[^a-zA-Z0-9_.-]/g, '_') || 'file.bin';
        const role = input.role;
        let contentType = (input.contentType ?? '').trim();
        if (!contentType) {
            if (role === 'html')
                contentType = 'text/html; charset=utf-8';
            else if (role === 'loader' || role === 'framework')
                contentType = 'application/javascript';
            else if (role === 'wasm')
                contentType = 'application/wasm';
            else
                contentType = 'application/octet-stream';
        }
        const lowerFileName = rawFileName.toLowerCase();
        const contentEncoding = lowerFileName.endsWith('.br')
            ? 'br'
            : lowerFileName.endsWith('.gz')
                ? 'gzip'
                : undefined;
        const config = this.getRequiredConfig();
        const ts = Date.now();
        const key = role === 'html'
            ? `events/${eventId}/index_${ts}.html`
            : `events/${eventId}/Build/${ts}_${rawFileName}`;
        const signed = createR2PresignedPutUrl(config, {
            key,
            contentType,
            contentEncoding,
            expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
        });
        return {
            ...signed,
            ...(contentEncoding ? { contentEncoding } : {}),
        };
    }
    async putObjectToR2(key, bodyBuffer, contentType) {
        if (!isSafeEventObjectKey(key)) {
            throw new BadRequestException('Đường dẫn lưu trữ tệp sự kiện không hợp lệ.');
        }
        const config = this.getConfigOrNull();
        if (!config) {
            return null;
        }
        const response = await putR2SignedObject(config, {
            key,
            bodyBuffer,
            contentType,
        });
        if (!response.ok) {
            this.logger.warn(`R2 PUT failed (${response.status}) for key=${key}`);
            return null;
        }
        return {
            key,
            publicUrl: `${config.publicUrl}/${key}`,
        };
    }
    async deleteEventObjects(keys) {
        const config = this.getConfigOrNull();
        if (!config) {
            const uniqueSafeKeys = Array.from(new Set(keys
                .map((k) => (typeof k === 'string' ? k.trim() : ''))
                .filter((k) => isSafeEventObjectKey(k))));
            return { deletedKeys: [], failedKeys: uniqueSafeKeys };
        }
        return deleteR2ObjectsBatch(config, keys, isSafeEventObjectKey);
    }
    extractUnityZipBuffer(zipBuffer) {
        let eocdOffset = -1;
        const minEocdOffset = Math.max(0, zipBuffer.length - 65557);
        for (let i = zipBuffer.length - 22; i >= minEocdOffset; i--) {
            if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset < 0) {
            throw new BadRequestException('Tệp .zip không hợp lệ hoặc bị hỏng cấu trúc.');
        }
        const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
        const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
        const found = {};
        let detectedBuildName = 'UnityBuild';
        let detectedCompression = 'none';
        let totalSizeBytes = 0;
        let ptr = centralDirOffset;
        for (let idx = 0; idx < totalEntries && ptr + 46 <= zipBuffer.length; idx++) {
            const sig = zipBuffer.readUInt32LE(ptr);
            if (sig !== 0x02014b50)
                break;
            const compressionMethod = zipBuffer.readUInt16LE(ptr + 10);
            const compressedSize = zipBuffer.readUInt32LE(ptr + 20);
            const fileNameLen = zipBuffer.readUInt16LE(ptr + 28);
            const extraLen = zipBuffer.readUInt16LE(ptr + 30);
            const commentLen = zipBuffer.readUInt16LE(ptr + 32);
            const localHeaderOffset = zipBuffer.readUInt32LE(ptr + 42);
            const entryName = zipBuffer
                .subarray(ptr + 46, ptr + 46 + fileNameLen)
                .toString('utf-8');
            ptr += 46 + fileNameLen + extraLen + commentLen;
            if (entryName.endsWith('/') || entryName.includes('__MACOSX'))
                continue;
            const classified = classifyUnityBuildFileName(entryName);
            if (!classified)
                continue;
            if (localHeaderOffset + 30 > zipBuffer.length)
                continue;
            const localSig = zipBuffer.readUInt32LE(localHeaderOffset);
            if (localSig !== 0x04034b50)
                continue;
            const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
            const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
            const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
            const compressedSlice = zipBuffer.subarray(dataStart, dataStart + compressedSize);
            let uncompressed;
            if (compressionMethod === 0) {
                uncompressed = Buffer.from(compressedSlice);
            }
            else if (compressionMethod === 8) {
                uncompressed = inflateRawSync(compressedSlice);
            }
            else {
                throw new BadRequestException(`Phương thức nén ZIP (${compressionMethod}) trong tệp "${entryName}" không được hỗ trợ. Vui lòng nén ZIP chuẩn Deflate/Store.`);
            }
            const cleanFileName = entryName.split('/').pop()?.split('\\').pop() || entryName;
            found[classified.role] = {
                role: classified.role,
                fileName: cleanFileName,
                contentType: classified.contentType,
                buffer: uncompressed,
            };
            detectedBuildName = classified.buildName;
            if (classified.compression !== 'none') {
                detectedCompression = classified.compression;
            }
            totalSizeBytes += uncompressed.length;
        }
        const missingRoles = [];
        if (!found.loader)
            missingRoles.push('*.loader.js');
        if (!found.data)
            missingRoles.push('*.data');
        if (!found.framework)
            missingRoles.push('*.framework.js');
        if (!found.wasm)
            missingRoles.push('*.wasm');
        if (missingRoles.length > 0) {
            throw new BadRequestException(`Tệp .zip bản build Unity WebGL thiếu các thành phần bắt buộc: ${missingRoles.join(', ')}.`);
        }
        return {
            buildName: detectedBuildName,
            compression: detectedCompression,
            totalSizeBytes,
            files: {
                loader: found.loader,
                data: found.data,
                framework: found.framework,
                wasm: found.wasm,
            },
        };
    }
};
EventsR2Service = EventsR2Service_1 = __decorate([
    Injectable()
], EventsR2Service);
export { EventsR2Service };
//# sourceMappingURL=events-r2.service.js.map