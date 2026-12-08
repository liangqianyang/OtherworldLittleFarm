/**
 * TapTap 小游戏云存档：本地仍是实时存档，Tap 云端保存一份可跨设备恢复的快照。
 * 只在启动阶段比较并恢复云档；运行中将频繁的本地保存合并，每三分钟最多发起一次云上传。
 */

import type { IPlatformAdapter } from '../core/SaveManager';
import { SaveManager } from '../core/SaveManager';

const ARCHIVE_NAME = 'olf2_main_save';
const SAVE_FILE_NAME = 'olf2_main_save.json';
const RESTORE_FILE_NAME = 'olf2_cloud_restore.json';
const LAST_UPLOAD_ATTEMPT_KEY = 'olf2_cloud_last_upload_attempt_ms';
const SYNC_INTERVAL_MS = 180_000;
const REQUEST_TIMEOUT_MS = 12_000;
const RESTORE_TIMEOUT_MS = 1_800;
const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024;

export class TapCloudSave {
    private readonly _platform: IPlatformAdapter;
    private readonly _saveManager: SaveManager;
    private _manager: TapCloudSaveManager | null = null;
    private _fileSystem: TapFileSystemManager | null = null;
    private _userDataPath = '';
    private _lastUploadAttemptAt = 0;
    private _lastUploadedRaw: string | null = null;
    private _restoreDeadlineAt = 0;
    private _cloudStateResolved = false;
    private _pendingRaw: string | null = null;
    private _uploading = false;
    private _timer: ReturnType<typeof setTimeout> | null = null;

    constructor(platform: IPlatformAdapter, saveManager: SaveManager) {
        this._platform = platform;
        this._saveManager = saveManager;
    }

    /** 必须在 SaveManager.load() 前调用，确保启动时云端较新的存档先落到本地。 */
    public async restoreBeforeBoot(): Promise<void> {
        if (this._platform.platformName !== 'taptap') return;

        const sdk = (globalThis as unknown as { tap?: TapAPI }).tap;
        if (!sdk?.getCloudSaveManager || !sdk.getFileSystemManager || !sdk.env?.USER_DATA_PATH) {
            console.warn('[TapCloudSave] 当前 TapTap 基础库未提供云存档或文件系统 API；本次使用本地存档。');
            return;
        }

        try {
            this._manager = sdk.getCloudSaveManager();
            this._fileSystem = sdk.getFileSystemManager();
            this._userDataPath = sdk.env.USER_DATA_PATH.replace(/\/+$/, '');
        } catch (err) {
            console.warn('[TapCloudSave] 云存档管理器初始化失败；本次使用本地存档。', err);
            this._manager = null;
            this._fileSystem = null;
            return;
        }

        const lastAttempt = Number(this._platform.storage.getItem(LAST_UPLOAD_ATTEMPT_KEY));
        this._lastUploadAttemptAt = Number.isFinite(lastAttempt)
            && lastAttempt > 0
            && lastAttempt <= Date.now() + SYNC_INTERVAL_MS
            ? lastAttempt
            : 0;

        this._restoreDeadlineAt = Date.now() + RESTORE_TIMEOUT_MS;
        try {
            const archive = await this._findArchive();
            if (!archive) {
                this._cloudStateResolved = true;
                console.info('[TapCloudSave] 云端尚无主存档；本地进度将在首次保存后上传。');
                return;
            }

            const cloudRaw = await this._downloadArchive(archive);
            const result = this._saveManager.restoreCloudSnapshot(cloudRaw);
            if (result === 'invalid') {
                console.warn('[TapCloudSave] 云端存档内容无效；保留当前本地存档。');
                return;
            }

            this._cloudStateResolved = true;
            this._lastUploadedRaw = cloudRaw;
            if (result === 'restored') {
                console.info('[TapCloudSave] 云端较新存档已恢复到本地。');
            } else {
                console.info('[TapCloudSave] 保留时间戳较新的本地存档。');
            }
        } catch (err) {
            console.warn('[TapCloudSave] 启动时读取云存档失败；继续使用本地存档。', err);
        } finally {
            this._restoreDeadlineAt = 0;
        }
    }

    /** 本地落盘后调用；连续变更只保留最新快照，不阻塞游戏逻辑。 */
    public requestSync(): void {
        if (!this._manager || !this._fileSystem) return;
        const raw = this._saveManager.getMainSaveRaw();
        if (!raw || raw === this._lastUploadedRaw) return;
        this._pendingRaw = raw;
        if (this._cloudStateResolved) this._scheduleSync();
    }

    /** 切后台时尽力立即上传，但仍遵守云端频率限制。 */
    public flushNow(): void {
        if (!this._manager || !this._fileSystem || !this._cloudStateResolved || !this._pendingRaw) return;
        if (this._timer) {
            clearTimeout(this._timer);
            this._timer = null;
        }
        void this._flushPending();
    }

    private _scheduleSync(): void {
        if (this._timer || this._uploading || !this._cloudStateResolved || !this._pendingRaw) return;
        const remaining = Math.max(0, SYNC_INTERVAL_MS - (Date.now() - this._lastUploadAttemptAt));
        this._timer = setTimeout(() => {
            this._timer = null;
            void this._flushPending();
        }, remaining);
    }

    private async _flushPending(): Promise<void> {
        if (this._uploading || !this._pendingRaw || !this._manager || !this._fileSystem || !this._cloudStateResolved) return;
        const remaining = SYNC_INTERVAL_MS - (Date.now() - this._lastUploadAttemptAt);
        if (remaining > 0) {
            this._scheduleSync();
            return;
        }

        const raw = this._pendingRaw;
        this._pendingRaw = null;
        this._uploading = true;
        this._lastUploadAttemptAt = Date.now();
        try {
            this._platform.storage.setItem(LAST_UPLOAD_ATTEMPT_KEY, String(this._lastUploadAttemptAt));
            if (this._utf8ByteLength(raw) > MAX_ARCHIVE_BYTES) {
                throw new Error('存档超过 TapTap 云存档 10 MiB 限制。');
            }

            const filePath = `${this._userDataPath}/${SAVE_FILE_NAME}`;
            await this._writeFile(filePath, raw);

            // 每次上传前重新查列表，处理新设备、创建回调超时和文件 ID 变更。
            const archive = await this._findArchive();
            const metadata: TapArchiveMetaData = {
                name: ARCHIVE_NAME,
                summary: this._buildSummary(raw),
            };

            if (archive) {
                await this._updateArchive(archive.uuid, metadata, filePath);
            } else {
                await this._createArchive(metadata, filePath);
            }

            this._lastUploadedRaw = raw;
            console.info('[TapCloudSave] 云端存档同步完成。');
        } catch (err) {
            console.warn('[TapCloudSave] 云端同步失败，最新本地快照会稍后重试。', err);
            if (!this._pendingRaw) this._pendingRaw = raw;
        } finally {
            this._uploading = false;
            if (this._pendingRaw && this._pendingRaw !== this._lastUploadedRaw) this._scheduleSync();
        }
    }

    private async _findArchive(): Promise<TapArchiveItem | null> {
        const manager = this._manager;
        if (!manager) throw new Error('云存档管理器尚未初始化。');
        const result = await this._callback<{ saves: TapArchiveItem[] }>(
            (success, fail) => manager.getArchiveList({ success, fail }),
            '读取云存档列表',
        );
        return (result.saves ?? []).find((item) => item.name === ARCHIVE_NAME) ?? null;
    }

    private async _downloadArchive(archive: TapArchiveItem): Promise<string> {
        const manager = this._manager;
        const fileSystem = this._fileSystem;
        if (!manager || !fileSystem) throw new Error('云存档依赖未初始化。');

        const targetPath = `${this._userDataPath}/${RESTORE_FILE_NAME}`;
        const result = await this._callback<{ filePath: string }>(
            (success, fail) => manager.getArchiveData({
                archiveUUID: archive.uuid,
                archiveFileId: archive.fileId,
                targetFilePath: targetPath,
                success,
                fail,
            }),
            '下载云存档',
        );
        const file = await this._callback<{ data: string | ArrayBuffer }>(
            (success, fail) => fileSystem.readFile({ filePath: result.filePath || targetPath, encoding: 'utf8', success, fail }),
            '读取下载的云存档文件',
        );
        const raw = typeof file.data === 'string' ? file.data : new TextDecoder('utf-8').decode(file.data);
        if (this._utf8ByteLength(raw) > MAX_ARCHIVE_BYTES) {
            throw new Error('云端存档超过 TapTap 云存档 10 MiB 限制。');
        }
        return raw;
    }

    private async _writeFile(filePath: string, data: string): Promise<void> {
        const fileSystem = this._fileSystem;
        if (!fileSystem) throw new Error('TapTap 文件系统管理器尚未初始化。');
        await this._callback<void>(
            (success, fail) => fileSystem.writeFile({ filePath, data, encoding: 'utf8', success, fail }),
            '写入云存档临时文件',
        );
    }

    private async _createArchive(metadata: TapArchiveMetaData, filePath: string): Promise<void> {
        const manager = this._manager;
        if (!manager) throw new Error('云存档管理器尚未初始化。');
        await this._callback<{ uuid: string; fileId: string }>(
            (success, fail) => manager.createArchive({ archiveMetaData: metadata, archiveFilePath: filePath, success, fail }),
            '创建云存档',
        );
    }

    private async _updateArchive(uuid: string, metadata: TapArchiveMetaData, filePath: string): Promise<void> {
        const manager = this._manager;
        if (!manager) throw new Error('云存档管理器尚未初始化。');
        await this._callback<{ fileId: string }>(
            (success, fail) => manager.updateArchive({
                archiveUUID: uuid,
                archiveMetaData: metadata,
                archiveFilePath: filePath,
                success,
                fail,
            }),
            '更新云存档',
        );
    }

    private _callback<T>(
        start: (success: (value: T) => void, fail: (err: unknown) => void) => void,
        label: string,
    ): Promise<T> {
        return new Promise((resolve, reject) => {
            let settled = false;
            const restoreRemaining = this._restoreDeadlineAt > 0
                ? Math.max(1, this._restoreDeadlineAt - Date.now())
                : REQUEST_TIMEOUT_MS;
            const timer = setTimeout(() => finish(new Error(`${label}超时。`)), Math.min(REQUEST_TIMEOUT_MS, restoreRemaining));
            const finish = (err: unknown, value?: T): void => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (err) reject(err instanceof Error ? err : new Error(`${label}失败：${this._errorText(err)}`));
                else resolve(value as T);
            };

            try {
                start((value) => finish(null, value), (err) => finish(err));
            } catch (err) {
                finish(err);
            }
        });
    }

    private _buildSummary(raw: string): string {
        try {
            const save = JSON.parse(raw) as { version?: number; dayIndex?: number };
            return `v${Number(save.version) || 1}_day${Number(save.dayIndex) || 1}`;
        } catch {
            return 'olf2_save';
        }
    }

    private _utf8ByteLength(value: string): number {
        if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).byteLength;
        return value.length * 3;
    }

    private _errorText(err: unknown): string {
        if (err && typeof err === 'object') {
            const value = err as { errMsg?: string; message?: string; errCode?: number };
            return value.errMsg ?? value.message ?? String(value.errCode ?? 'unknown error');
        }
        return String(err);
    }
}
