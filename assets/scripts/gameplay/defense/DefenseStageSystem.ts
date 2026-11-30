/**
 * 《异界小农场 2.0》（V3 第三期）：百关塔防配置、新手 5 天种地保护期与 PvZ 选卡校验引擎
 * - 严格数据驱动：全部 100 关（及未来 101+ 资料片关卡）直读 DataManager / ContentRegistry。
 * - 新手 5 天保护期：第 1–5 天主岛安心种地无强制夜袭，但玩家仍可主动入场演练或备战。
 * - PvZ 战前选卡护栏：仅允许挑选农场已实际种出并解锁的作物（支持看激励广告临时借用 1 株试用灵植）。
 */

import type { DefenseStageDef } from '../../core/GameTypes';
import { DataManager } from '../../core/DataManager';
import { CodexSystem } from '../../core/CodexSystem';
import { GameApp } from '../../app/GameApp';
import { AdService } from '../../platform/AdService';

/** 塔防工具 ID -> 农田作物图鉴 ID 映射（兼容 iron_melon 与 48 作物中的 iron_wax_gourd） */
const TOOL_TO_PLANT_ALIASES: Record<string, string[]> = {
    iron_melon: ['iron_wax_gourd', 'iron_melon'],
    sky_bamboo: ['sky_bamboo'],
    cloud_bamboo_shoot: ['cloud_bamboo_shoot'],
    thunder_potato: ['thunder_potato'],
    flame_pepper: ['flame_pepper'],
    water_lotus: ['water_lotus'],
    thunder_grass: ['thunder_grass'],
    spirit_tea: ['spirit_tea'],
};

export const ALL_DEFENSE_CARD_IDS: readonly string[] = [
    'cloud_bamboo_shoot',
    'iron_melon',
    'sky_bamboo',
    'thunder_potato',
    'flame_pepper',
    'water_lotus',
    'thunder_grass',
    'spirit_tea',
];

export class DefenseStageSystem {
    private static _inst: DefenseStageSystem | null = null;

    public static get inst(): DefenseStageSystem {
        if (!this._inst) this._inst = new DefenseStageSystem();
        return this._inst;
    }

    /** 是否处于新手 5 天种地保护期 */
    public isProtectionPeriod(): boolean {
        const app = GameApp.inst;
        if (!app?.ready) return true;
        const limit = DataManager.inst.getDefenseProtectionDays();
        return app.time.dayIndex <= limit;
    }

    public getProtectionStatusText(): string {
        const app = GameApp.inst;
        const limit = DataManager.inst.getDefenseProtectionDays();
        const day = app?.ready ? app.time.dayIndex : 1;
        if (day <= limit) {
            return `🌱 新手安心种地保护期（第 ${day}/${limit} 天）：不会触发强制夜袭，可先回农田种出更多灵植，或随时主动试炼`;
        }
        return `⚔️ 封印警报已解除保护期（第 ${day} 天）：按本关怪物情报精选卡组迎战百关动态地形`;
    }

    public getStage(stageNum: number): DefenseStageDef {
        const cfg = DataManager.inst.getDefenseStage(stageNum);
        if (cfg) return cfg;
        // 兜底默认第 1 关
        return {
            id: 'def_stage_1',
            stageNumber: 1,
            name: '第1关 · 三路简地',
            biomeId: 'plain_3lane',
            biomeName: '一阶·三路简地',
            activeRows: [1, 2, 3],
            cardSlots: 4,
            waves: 3,
            hpMult: 0.85,
            speedMult: 0.92,
            monsterPreview: ['imp', 'golem'],
            waterRows: [],
            rockCells: [],
            leylineCells: [[5, 2]],
            dualRift: false,
            rewardGold: 60,
            rewardShards: 1,
            firstClearAccelerator: 'accel_wood_ash',
            description: '新手三路平地，4 槽轻松上手。',
        };
    }

    public getTotalStages(): number {
        const list = DataManager.inst.getAllDefenseStages();
        return list.length > 0 ? list.length : 100;
    }

    /** 判断某张塔防灵植卡是否已在农场实际种出解锁（或正处于广告临时借用态） */
    public isCardUnlocked(toolId: string): boolean {
        const app = GameApp.inst;
        if (!app?.ready) return false;
        if (app.saveData.defense.borrowedTrialPlantId === toolId) return true;

        const aliases = TOOL_TO_PLANT_ALIASES[toolId] ?? [toolId];
        for (const pid of aliases) {
            if (CodexSystem.inst.getEntryState('plants', pid).state === 'unlocked') return true;
            if ((app.saveData.inventory[pid] ?? 0) > 0) return true;
            if (app.saveData.defense.slots.some((s) => s.basePlantId === toolId || s.stackedPlantId === toolId)) return true;
        }
        return false;
    }

    /** 获取当前已解锁的全部塔防灵植卡 ID */
    public getUnlockedCardIds(): string[] {
        return ALL_DEFENSE_CARD_IDS.filter((id) => this.isCardUnlocked(id));
    }

    /** 规范化当前关卡的选卡卡组（剔除未解锁、裁剪至槽位上限、空时自动填已解锁主力） */
    public normalizeLoadout(stageNum: number): string[] {
        const app = GameApp.inst;
        const stage = this.getStage(stageNum);
        const maxSlots = stage.cardSlots;
        if (!app?.ready) return [];

        const raw = Array.isArray(app.saveData.defense.selectedLoadout) ? app.saveData.defense.selectedLoadout : [];
        const valid: string[] = [];
        for (const id of raw) {
            if (ALL_DEFENSE_CARD_IDS.includes(id) && this.isCardUnlocked(id) && !valid.includes(id)) {
                valid.push(id);
                if (valid.length >= maxSlots) break;
            }
        }
        if (valid.length === 0) {
            const unlocked = this.getUnlockedCardIds();
            for (const id of unlocked) {
                valid.push(id);
                if (valid.length >= maxSlots) break;
            }
        }
        app.saveData.defense.selectedLoadout = valid;
        return valid;
    }

    /** 战前通过激励广告（测试期 Mock）临时借用 1 株尚未解锁的主力灵植试用本局 */
    public async borrowTrialCardViaAd(): Promise<{ ok: boolean; cardId?: string; message: string }> {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };

        const locked = ALL_DEFENSE_CARD_IDS.filter((id) => !this.isCardUnlocked(id));
        if (locked.length === 0) {
            return { ok: false, message: '全部 8 种防线灵植均已种出解锁，无需借用试用卡！' };
        }

        const res = await AdService.inst.showRewarded('ad_merchant_refresh');
        if (!res.ok || !res.rewarded) {
            return { ok: false, message: res.message };
        }

        const pick = locked[0];
        app.saveData.defense.borrowedTrialPlantId = pick;
        const stage = this.getStage(app.saveData.defense.selectedStage ?? 1);
        const loadout = app.saveData.defense.selectedLoadout ?? [];
        if (!loadout.includes(pick) && loadout.length < stage.cardSlots) {
            loadout.push(pick);
            app.saveData.defense.selectedLoadout = loadout;
        }
        app.persist('def_borrow_trial');
        return { ok: true, cardId: pick, message: `灵契生效！本局临时借得【${pick}】试用灵植！` };
    }

    /** 消耗本局试用卡（战后收回） */
    public clearBorrowedTrialCard(): void {
        const app = GameApp.inst;
        if (app?.ready && app.saveData.defense.borrowedTrialPlantId) {
            app.saveData.defense.borrowedTrialPlantId = null;
        }
    }
}
