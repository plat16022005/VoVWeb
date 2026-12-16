export type GachaMediaVariant = 'main' | 'tab';
export interface CreateGachaBannerPresignInput {
    seasonId: string;
    bannerId: string;
    variant?: GachaMediaVariant;
    fileName?: string;
    contentType: string;
    fileSize?: number;
}
export interface GachaPresignResult {
    uploadUrl: string;
    publicUrl: string;
    key: string;
    contentType: 'image/png' | 'image/jpeg';
    expiresInSeconds: number;
}
export interface CreateItemIconPresignInput {
    itemId?: string;
    fileName?: string;
    contentType: string;
    fileSize?: number;
}
export interface ItemIconPresignResult {
    uploadUrl: string;
    publicUrl: string;
    key: string;
    contentType: 'image/png' | 'image/jpeg' | 'image/webp';
    expiresInSeconds: number;
}
export interface TicketImagePresignResult {
    uploadUrl: string;
    publicUrl: string;
    key: string;
    contentType: string;
    expiresInSeconds: number;
}
export interface TrailerVideoPresignResult {
    uploadUrl: string;
    publicUrl: string;
    key: string;
    contentType: string;
    expiresInSeconds: number;
}
export interface WebGameUploadFileInput {
    path: string;
    size: number;
}
export interface WebGameUploadFileResult {
    path: string;
    uploadUrl: string;
    publicUrl: string;
    contentType: string;
    contentEncoding?: 'br' | 'gzip';
}
export interface WebGameStoredBuildSummary {
    buildId: string;
    uploadedAt: string;
    timestamp: number;
    fileCount: number;
    totalSizeBytes: number;
    hasIndexHtml: boolean;
}
export interface DeleteR2ObjectsResult {
    deletedKeys: string[];
    failedKeys: string[];
}
export declare class GachaR2Service {
    private getConfig;
    createWebGameUploadBatch(rawFiles: WebGameUploadFileInput[]): {
        buildId: string;
        files: WebGameUploadFileResult[];
        indexUrl: string;
    };
    activateWebGameBuild(input: {
        buildId: string;
        indexUrl: string;
        fileCount: number;
        totalSizeBytes: number;
        updatedBy: string;
    }): Promise<{
        buildId: string;
        indexUrl: string;
        uploadedAt: string;
        fileCount: number;
        totalSizeBytes: number;
    }>;
    getActiveWebGameBuild(): Promise<Record<string, unknown> | null>;
    listWebGameBuilds(): Promise<WebGameStoredBuildSummary[]>;
    private validateWebGamePath;
    private getWebGameContentType;
    validateGachaBannerUploadInput(input: CreateGachaBannerPresignInput): {
        seasonId: string;
        bannerId: string;
        variant: GachaMediaVariant;
        contentType: 'image/png' | 'image/jpeg';
        extension: 'png' | 'jpg';
    };
    createGachaBannerPresignUrl(input: CreateGachaBannerPresignInput): GachaPresignResult;
    deleteBannerObjects(keys: string[]): Promise<DeleteR2ObjectsResult>;
    validateItemIconUploadInput(input: CreateItemIconPresignInput): {
        itemIdSlug: string;
        contentType: 'image/png' | 'image/jpeg' | 'image/webp';
        extension: 'png' | 'jpg' | 'webp';
    };
    createItemIconPresignUrl(input: CreateItemIconPresignInput): ItemIconPresignResult;
    deleteItemIconObjects(keys: string[]): Promise<DeleteR2ObjectsResult>;
    private deleteSingleObject;
    createTicketImagePresignUrl(uid: string, input: {
        fileName?: string;
        contentType: string;
        fileSize?: number;
    }): TicketImagePresignResult;
    isOwnTicketImageUrl(uid: string, url: string): boolean;
    createTrailerVideoPresignUrl(input: {
        fileName?: string;
        contentType: string;
        fileSize?: number;
    }): TrailerVideoPresignResult;
    deleteTrailerObjectByUrl(url: string): Promise<boolean>;
}
