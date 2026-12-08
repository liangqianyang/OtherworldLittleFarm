/**
 * 《异界小农场 2.0》（V3 第一期）：版本化存档迁移管道（SaveMigrator）
 * - 老版本存档每次升级按 schemaVersion 顺序迁移，自动补齐新切片并钳位边界值，确保老玩家零丢档。
 */

import type { CodexEntryState, SaveDataV2 } from './GameTypes';

export const CURRENT_SAVE_VERSION = 6;

type MigrationStep = (data: Record<string, unknown>) => Record<string, unknown>;

const MIGRATIONS: Record<number, MigrationStep> = {
    // V1 -> V2: 防御性补齐外岛/地牢/农田可选字段
    1: (raw) => {
        const data = { ...raw } as Record<string, any>;
        data.farm = data.farm ?? { unlockedTier: 1, clearedObstacleIds: [], plots: [], auraScore: 0 };
        data.farm.pondFishIds = Array.isArray(data.farm.pondFishIds) ? data.farm.pondFishIds : [];
        data.dungeon = data.dungeon ?? {
            unlockedWeapons: ['bamboo_sword', 'talisman_pistol'],
            equippedWeapons: ['bamboo_sword', 'talisman_pistol'],
            deepestLayer: 0,
        };
        data.dungeon.highestClearedStage = data.dungeon.highestClearedStage ?? 0;
        data.dungeon.unlockedAnchors = Array.isArray(data.dungeon.unlockedAnchors) ? data.dungeon.unlockedAnchors : [1];
        data.version = 2;
        return data;
    },

    // V2 -> V3: auraScore 升级为 0-100 主岛灵脉四档生态 + 作物浮点成长/施肥记录 + 5 种催熟道具 + 广告计数 + 图鉴字典
    2: (raw) => {
        const data = { ...raw } as Record<string, any>;
        const dayIndex = Math.max(1, Math.floor(Number(data.dayIndex) || 1));

        // 1) 主岛灵脉值 0-100 迁移（保留旧档进度感，起步不落入枯竭）
        const legacyAura = typeof data.farm?.auraScore === 'number' ? data.farm.auraScore : 0;
        const migratedQi = data.spiritQi?.value !== undefined
            ? Math.max(0, Math.min(100, Math.round(Number(data.spiritQi.value))))
            : legacyAura > 0
                ? Math.min(100, Math.max(40, Math.round(40 + Math.min(60, legacyAura))))
                : 55;

        data.spiritQi = {
            value: migratedQi,
            dailyGain: Number(data.spiritQi?.dailyGain) || 0,
            dailySpend: Number(data.spiritQi?.dailySpend) || 0,
            lastSettledDay: Number(data.spiritQi?.lastSettledDay) || dayIndex,
            emergencyRecoveredDay: Number(data.spiritQi?.emergencyRecoveredDay) || 0,
        };
        if (data.farm) {
            data.farm.auraScore = migratedQi;
        }

        // 2) 农田地块补齐浮点成长进度与每日施肥护栏字段
        if (Array.isArray(data.farm?.plots)) {
            for (const plot of data.farm.plots) {
                const g = Math.max(0, Number(plot.growthDays) || 0);
                plot.growthDays = Math.floor(g);
                if (typeof plot.growthProgress !== 'number') {
                    plot.growthProgress = g;
                }
                if (typeof plot.lastFertilizedDay !== 'number') {
                    plot.lastFertilizedDay = 0;
                }
                if (typeof plot.ignoreSeasonPenalty !== 'boolean') {
                    plot.ignoreSeasonPenalty = false;
                }
            }
        }

        // 3) 赠送 V3 新手急守催熟起步包（若背包中尚无草木灰肥）
        data.inventory = data.inventory ?? {};
        if (data.inventory['accel_wood_ash'] === undefined) {
            data.inventory['accel_wood_ash'] = 3;
        }
        if (data.inventory['accel_spring_dew'] === undefined) {
            data.inventory['accel_spring_dew'] = 1;
        }

        // 4) 激励广告每日计数状态
        data.adState = {
            dayIndex: Number(data.adState?.dayIndex) || dayIndex,
            dailyCounts: (data.adState?.dailyCounts && typeof data.adState.dailyCounts === 'object')
                ? data.adState.dailyCounts
                : {},
            noAdPass: Boolean(data.adState?.noAdPass),
        };

        // 5) V3 字典化图鉴底座（从旧 codex 数组自动同步已解锁项）
        const codexV3: Record<string, Record<string, CodexEntryState>> = data.codexV3 ?? {};
        const syncCategory = (cat: string, ids: unknown): void => {
            if (!codexV3[cat]) codexV3[cat] = {};
            if (!Array.isArray(ids)) return;
            for (const id of ids) {
                if (typeof id === 'string' && !codexV3[cat][id]) {
                    codexV3[cat][id] = { state: 'unlocked', count: 1, claimedReward: false };
                }
            }
        };
        syncCategory('plants', data.codex?.plants);
        syncCategory('fish', data.codex?.fish);
        syncCategory('weapons', data.codex?.weapons);
        data.codexV3 = codexV3;

        data.version = 3;
        return data;
    },
    // V3 -> V4: 第二期补齐 3 槽随身灵植袋、图鉴里程碑与兵器列表规范化
    3: (raw) => {
        const data = { ...raw } as Record<string, any>;
        data.dungeon = data.dungeon ?? {
            unlockedWeapons: ['bamboo_sword'],
            equippedWeapons: ['bamboo_sword', 'bamboo_sword'],
            deepestLayer: 0,
        };
        if (!Array.isArray(data.dungeon.unlockedWeapons) || data.dungeon.unlockedWeapons.length === 0) {
            data.dungeon.unlockedWeapons = ['bamboo_sword'];
        }
        if (!data.dungeon.unlockedWeapons.includes('bamboo_sword')) {
            data.dungeon.unlockedWeapons.unshift('bamboo_sword');
        }
        if (!Array.isArray(data.dungeon.portableBag) || data.dungeon.portableBag.length !== 3) {
            data.dungeon.portableBag = [null, null, null];
        }
        if (!Array.isArray(data.codexMilestonesClaimed)) {
            data.codexMilestonesClaimed = [];
        }
        data.version = 4;
        return data;
    },
    // V4 -> V5: 第三期补齐百关塔防进度与 PvZ 选卡卡组
    4: (raw) => {
        const data = { ...raw } as Record<string, any>;
        data.defense = data.defense ?? {
            awakened: false,
            sealRepairPct: 0,
            altarHp: 100,
            lastSettledDay: 0,
            slots: [],
        };
        data.defense.highestClearedStage = Math.max(0, Number(data.defense.highestClearedStage) || 0);
        data.defense.selectedStage = Math.max(1, Number(data.defense.selectedStage) || (data.defense.highestClearedStage + 1));
        if (!Array.isArray(data.defense.selectedLoadout)) {
            data.defense.selectedLoadout = [];
        }
        data.defense.borrowedTrialPlantId = data.defense.borrowedTrialPlantId ?? null;
        data.version = 5;
        return data;
    },
    5: (raw) => {
        const data = { ...raw } as Record<string, any>;
        const quantity = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
        data.inventory = { ...data.inventory };
        data.dungeon = { ...data.dungeon };
        const iron = quantity(data.inventory.xuan_iron) + quantity(data.inventory.iron_ore) + quantity(data.dungeon.ironOre);
        if (iron > 0) data.inventory.xuan_iron = iron;
        data.dungeon.highestClearedStage = Math.max(quantity(data.dungeon.highestClearedStage), quantity(data.dungeon.highestStage));
        delete data.inventory.iron_ore;
        delete data.dungeon.ironOre;
        delete data.dungeon.highestStage;
        data.version = 6;
        return data;
    },
};

export class SaveMigrator {
    public static migrate(raw: SaveDataV2): SaveDataV2 {
        let current: Record<string, any> = { ...raw };
        let ver = typeof current.version === 'number' ? Math.floor(current.version) : 1;

        while (ver < CURRENT_SAVE_VERSION) {
            const step = MIGRATIONS[ver];
            if (step) {
                current = step(current);
                ver = typeof current.version === 'number' ? current.version : ver + 1;
            } else {
                ver += 1;
                current.version = ver;
            }
        }

        // 防御性数值钳位与脏键清理
        current.version = CURRENT_SAVE_VERSION;
        current.dayIndex = Math.max(1, Math.floor(Number(current.dayIndex) || 1));
        current.gold = Math.max(0, Math.floor(Number(current.gold) || 0));
        if (current.inventory && typeof current.inventory === 'object') {
            delete current.inventory['undefined'];
            delete current.inventory[''];
        }

        if (current.spiritQi) {
            current.spiritQi.value = Math.max(0, Math.min(100, Math.round(Number(current.spiritQi.value) || 0)));
            if (current.farm) {
                current.farm.auraScore = current.spiritQi.value;
            }
        }

        if (current.farm) {
            current.farm.petAdopted = true;
            current.farm.petCollarUpgraded = Boolean(current.farm.petCollarUpgraded);
        }

        if (current.defense) {
            const hasSavedCards = Array.isArray(current.defense.selectedLoadout) && current.defense.selectedLoadout.length > 0;
            current.defense = {
                ...current.defense,
                altarHp: Math.min(100, Math.max(0, Number(current.defense.altarHp ?? 100))),
                sealRepairPct: Math.min(100, Math.max(0, Number(current.defense.sealRepairPct ?? 0))),
                loadoutInitialized: Boolean(current.defense.loadoutInitialized || hasSavedCards),
                petAutoDew: current.defense.petAutoDew !== false,
            };
        }

        return current as SaveDataV2;
    }
}
