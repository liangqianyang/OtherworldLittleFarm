/**
 * 《异界小农场 2.0》（V3 第一期）：平台适配接口与双槽滚动存档管理器
 * - 平台隔离：核心逻辑不直接依赖 wx/tap API，统一走 IPlatformAdapter。
 * - 双槽安全写序：先写新主档，成功后才把可解析旧主档滚入 .bak；主档损坏自动回退 .bak。
 * - 接入 SaveMigrator：旧版 V1/V2 存档自动无损迁移至 V3（灵脉四档 + 成长进度 + 催熟道具 + 广告状态）。
 */

import type { SaveDataV2 } from './GameTypes';
import { EventBus } from './EventBus';
import { CURRENT_SAVE_VERSION, SaveMigrator } from './SaveMigrator';

// 可选 Node 运行时适配；小游戏使用下面的 Web API 分支。
declare const Buffer: { from(value: string, encoding: string): { toString(encoding: string): string } };

export const SAVE_VERSION = CURRENT_SAVE_VERSION;
const MAIN_KEY = 'olf2_save_main';
const BAK_KEY = 'olf2_save_main.bak';

export interface IStorageAdapter {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export interface IPlatformAdapter {
    readonly platformName: string;
    readonly storage: IStorageAdapter;
    nowMs(): number;
    onHide(cb: () => void): void;
    onShow(cb: () => void): void;
}

/** 本地内存/浏览器兜底适配器（开发预览与 Node 无头测试通用） */
export class MemoryPlatformAdapter implements IPlatformAdapter {
    public readonly platformName = 'local';
    private readonly _mem = new Map<string, string>();
    private _nowOffsetMs = 0;

    public readonly storage: IStorageAdapter = {
        getItem: (k) => this._mem.get(k) ?? null,
        setItem: (k, v) => { this._mem.set(k, v); },
        removeItem: (k) => { this._mem.delete(k); },
    };

    public nowMs(): number {
        return Date.now() + this._nowOffsetMs;
    }

    public setNowOffsetMs(ms: number): void {
        this._nowOffsetMs = ms;
    }

    public onHide(_cb: () => void): void { /* no-op in memory adapter */ }
    public onShow(_cb: () => void): void { /* no-op in memory adapter */ }
}

export function createNewSave(nowMs: number): SaveDataV2 {
    return {
        version: SAVE_VERSION,
        dayIndex: 1,
        weather: 'sunny',
        savedRealTimeMs: nowMs,
        gold: 80,
        inventory: {
            spring_greens_seed: 6,
            thunder_potato_seed: 1,
            cloud_bamboo_shoot_seed: 1,
            accel_wood_ash: 3,
            accel_spring_dew: 1,
            wood: 10,
            stone: 5,
        },
        codex: { plants: [], fish: [], weapons: ['bamboo_sword'] },
        codexV3: {
            plants: {},
            fish: {},
            weapons: {
                bamboo_sword: { state: 'unlocked', count: 1, claimedReward: false },
            },
        },
        codexMilestonesClaimed: [],
        spiritQi: {
            value: 55,
            dailyGain: 0,
            dailySpend: 0,
            lastSettledDay: 1,
            emergencyRecoveredDay: 0,
        },
        adState: {
            dayIndex: 1,
            dailyCounts: {},
            noAdPass: false,
        },
        farm: {
            unlockedTier: 1,
            clearedObstacleIds: [],
            plots: Array.from({ length: 6 }, (_, i) => ({
                plotId: i,
                plantId: null,
                growthDays: 0,
                growthProgress: 0,
                wateredOnDay: 0,
                lastFertilizedDay: 0,
                ignoreSeasonPenalty: false,
            })),
            auraScore: 55,
            petAdopted: true,
            petCollarUpgraded: false,
            pondFishIds: [],
        },
        indoor: {
            roomLevel: 1,
            comfortScore: 10,
            furniture: [
                { uid: 'init_bed', furnitureId: 'furn_bed_wood', gx: 2, gy: 2 },
                { uid: 'init_stove', furnitureId: 'furn_stove_clay', gx: 6, gy: 2 },
            ],
            aquariumFishIds: [],
            roomMood: 'day',
            activeDungeonMeal: null,
            activeDungeonMeals: [],
            activeDefenseMeal: null,
        },
        fishing: {
            rodTier: 1,
            masteryLv: 1,
            masteryExp: 0,
            dailyCastsLeft: 15,
            lastCastDate: '',
            selectedBait: 'none',
            bestCmByFish: {},
            riverGoldSpot: null,
        },
        defense: {
            awakened: false,
            sealRepairPct: 0,
            altarHp: 100,
            lastSettledDay: 0,
            slots: [],
            highestClearedStage: 0,
            selectedStage: 1,
            selectedLoadout: [],
            loadoutInitialized: false,
            borrowedTrialPlantId: null,
            petAutoDew: true,
        },
        dungeon: {
            unlockedWeapons: ['bamboo_sword'],
            equippedWeapons: ['bamboo_sword', 'bamboo_sword'],
            portableBag: [null, null, null],
            deepestLayer: 0,
            highestClearedStage: 0,
            unlockedAnchors: [1],
            bestStreak: 0,
            grandCleared: false,
        },
        islands: {
            dockRepaired: false,
            unlockedIslands: [],
        },
        npcFlags: {},
        settings: { bgmVolume: 0.8, sfxVolume: 0.9, overworldBgmEnabled: true, bossBgmEnabled: true, defenseBgmEnabled: true },
    };
}

export class SaveManager {
    private readonly _platform: IPlatformAdapter;

    constructor(platform: IPlatformAdapter) {
        this._platform = platform;
    }

    public load(): SaveDataV2 | null {
        const primary = this._tryParse(this._platform.storage.getItem(MAIN_KEY));
        if (primary) return this._migrate(primary);

        const backup = this._tryParse(this._platform.storage.getItem(BAK_KEY));
        if (backup) {
            console.warn('[SaveManager] Primary save corrupted; recovered from .bak');
            return this._migrate(backup);
        }
        return null;
    }

    /** 读取当前可恢复本地存档的时间戳，供云端冲突判断使用。 */
    public getLocalSaveTimestampMs(): number | null {
        const local = this._tryParse(this._platform.storage.getItem(MAIN_KEY))
            ?? this._tryParse(this._platform.storage.getItem(BAK_KEY));
        if (!local) return null;
        const timestamp = Number(local.savedRealTimeMs);
        return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
    }

    /** 返回主存档原文，云同步会直接上传 SaveManager 已落盘的快照。 */
    public getMainSaveRaw(): string | null {
        return this._platform.storage.getItem(MAIN_KEY);
    }

    /**
     * 将云端快照应用到本地。仅当云端时间戳更新时替换主档，并把有效旧档保留在备份槽。
     * 返回值用于区分成功应用、保留本地版本和云档无效三种情况。
     */
    public restoreCloudSnapshot(raw: string): 'restored' | 'kept_local' | 'invalid' {
        const cloud = this._tryParse(raw);
        if (!cloud) return 'invalid';

        let migrated: SaveDataV2;
        try {
            migrated = this._migrate(cloud);
        } catch (err) {
            console.warn('[SaveManager] Cloud save migration failed:', err);
            return 'invalid';
        }
        if (!migrated.inventory || !migrated.farm || !migrated.indoor || !migrated.defense || !migrated.dungeon) {
            return 'invalid';
        }

        const cloudTimestamp = Number(cloud.savedRealTimeMs);
        const localTimestamp = this.getLocalSaveTimestampMs();
        if (localTimestamp !== null && localTimestamp >= (Number.isFinite(cloudTimestamp) ? cloudTimestamp : 0)) {
            return 'kept_local';
        }

        const mainRaw = this._platform.storage.getItem(MAIN_KEY);
        const backupRaw = this._platform.storage.getItem(BAK_KEY);
        const keepRaw = (mainRaw && this._tryParse(mainRaw) ? mainRaw : null)
            ?? (backupRaw && this._tryParse(backupRaw) ? backupRaw : null);

        try {
            if (keepRaw) this._platform.storage.setItem(BAK_KEY, keepRaw);
            const serialized = JSON.stringify(migrated);
            this._platform.storage.setItem(MAIN_KEY, serialized);
            if (this._platform.storage.getItem(MAIN_KEY) !== serialized) return 'invalid';
            return 'restored';
        } catch (err) {
            console.error('[SaveManager] Failed to restore cloud save:', err);
            return 'invalid';
        }
    }

    public save(data: SaveDataV2, reason = 'manual'): boolean {
        const prevRaw = this._platform.storage.getItem(MAIN_KEY);
        const payload: SaveDataV2 = {
            ...data,
            version: SAVE_VERSION,
            savedRealTimeMs: this._platform.nowMs(),
        };
        const serialized = JSON.stringify(payload);
        try {
            this._platform.storage.setItem(MAIN_KEY, serialized);
            // 仅当旧主档可安全解析时才滚入 .bak，避免坏档污染备份槽
            if (prevRaw && this._tryParse(prevRaw)) {
                this._platform.storage.setItem(BAK_KEY, prevRaw);
            }
            EventBus.inst.emit('saveCompleted', { reason, timestampMs: payload.savedRealTimeMs });
            return true;
        } catch (err) {
            console.error('[SaveManager] Save failed:', err);
            return false;
        }
    }

    /** 导出可复制的存档码（UTF-8 → Base64） */
    public exportCode(data: SaveDataV2): string {
        const json = JSON.stringify(data);
        if (typeof Buffer !== 'undefined') {
            return Buffer.from(json, 'utf-8').toString('base64');
        }
        const bytes = new TextEncoder().encode(json);
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin);
    }

    /** 导入存档码并校验基本结构 */
    public importCode(code: string): SaveDataV2 | null {
        try {
            let json: string;
            if (typeof Buffer !== 'undefined') {
                json = Buffer.from(code.trim(), 'base64').toString('utf-8');
            } else {
                const bin = atob(code.trim());
                const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
                json = new TextDecoder().decode(bytes);
            }
            const parsed = this._tryParse(json);
            return parsed ? this._migrate(parsed) : null;
        } catch {
            return null;
        }
    }

    private _tryParse(raw: string | null): SaveDataV2 | null {
        if (!raw) return null;
        try {
            const obj = JSON.parse(raw);
            if (!obj || typeof obj !== 'object' || typeof obj.dayIndex !== 'number') return null;
            return obj as SaveDataV2;
        } catch {
            return null;
        }
    }

    /** 委托 SaveMigrator 执行版本迁移链与数值钳位 */
    private _migrate(data: SaveDataV2): SaveDataV2 {
        return SaveMigrator.migrate(data);
    }
}
