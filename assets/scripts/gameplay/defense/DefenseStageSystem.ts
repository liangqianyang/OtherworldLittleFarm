/**
 * 《异界小农场 2.0》（V3 第三期 · 27 守卫满编版）：百关塔防配置、新手 5 天种地保护期与 PvZ 选卡校验引擎
 * - 严格数据驱动：全部 100 关（及未来 101+ 资料片关卡）直读 DataManager / ContentRegistry。
 * - 全满编 27 种守卫灵植（5 奇门连携 + 14 常规两栖奇珍 + 8 节庆绝品），彻底解决 8 槽选卡策略深度。
 * - 支持战前玄关右上角「试炼全开」快捷测试开关，一键体验全部 27 种灵植搭配。
 */

import { DEV } from 'cc/env';
import type { DefenseStageDef } from '../../core/GameTypes';
import { DataManager } from '../../core/DataManager';
import { CodexSystem } from '../../core/CodexSystem';
import { GameApp } from '../../app/GameApp';
import { AdService } from '../../platform/AdService';
import { DebugPanel } from '../../ui/DebugPanel';

/** 塔防工具 ID -> 农田作物图鉴 ID 映射（兼容 iron_melon 与 48 作物中的 iron_wax_gourd） */
const TOOL_TO_PLANT_ALIASES: Record<string, string[]> = {
    spirit_tea: ['spirit_tea'],
    cloud_bamboo_shoot: ['cloud_bamboo_shoot'],
    iron_melon: ['iron_wax_gourd', 'iron_melon'],
    thunder_potato: ['thunder_potato'],
    sky_bamboo: ['sky_bamboo'],
    water_lotus: ['water_lotus'],
    flame_pepper: ['flame_pepper'],
    thunder_grass: ['thunder_grass'],
    frost_melon: ['frost_melon'],
    qingming_mugwort: ['qingming_mugwort'],
    golden_corn: ['golden_corn'],
    peanut: ['peanut'],
    jade_lotus_root: ['jade_lotus_root'],
    golden_pumpkin: ['golden_pumpkin'],
    venom_mushroom: ['venom_mushroom'],
    frost_plum: ['frost_plum'],
    purple_thunder_bamboo: ['purple_thunder_bamboo'],
    mystic_ice_lotus: ['mystic_ice_lotus'],
    taixu_star_orchid: ['taixu_star_orchid'],
    fest_spring_plum: ['fest_spring_plum'],
    fest_lantern_fruit: ['fest_lantern_fruit'],
    fest_qingming_jade_ai: ['fest_qingming_jade_ai'],
    fest_dragon_calamus: ['fest_dragon_calamus'],
    fest_qixi_star_vine: ['fest_qixi_star_vine'],
    fest_midautumn_osmanthus: ['fest_midautumn_osmanthus'],
    fest_chongyang_chrysanthemum: ['fest_chongyang_chrysanthemum'],
    fest_christmas_pine: ['fest_christmas_pine'],
};

export const ALL_DEFENSE_CARD_IDS: readonly string[] = [
    // 基础与四季常规两栖 / 连携（19 种）
    'spirit_tea',
    'cloud_bamboo_shoot',
    'iron_melon',
    'thunder_potato',
    'golden_corn',
    'peanut',
    'sky_bamboo',
    'water_lotus',
    'flame_pepper',
    'qingming_mugwort',
    'golden_pumpkin',
    'frost_melon',
    'venom_mushroom',
    'jade_lotus_root',
    'thunder_grass',
    'frost_plum',
    'purple_thunder_bamboo',
    'mystic_ice_lotus',
    'taixu_star_orchid',
    // 年度节庆限定绝品（8 种）
    'fest_lantern_fruit',
    'fest_spring_plum',
    'fest_qingming_jade_ai',
    'fest_qixi_star_vine',
    'fest_dragon_calamus',
    'fest_chongyang_chrysanthemum',
    'fest_midautumn_osmanthus',
    'fest_christmas_pine',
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
            return `🌱 新手安心种地保护期（第 ${day}/${limit} 天）：不会触发强制夜袭，可随时试炼 27 守卫`;
        }
        return `⚔️ 封印警报已解除保护期（第 ${day} 天）：按本关妖灵情报从 27 守卫精选卡组迎战`;
    }

    public getStage(stageNum: number): DefenseStageDef {
        const cfg = DataManager.inst.getDefenseStage(stageNum);
        if (cfg) return cfg;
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

    /** 当前是否处于开发版且已在设置中开启 DBG 调试模式 */
    public isDebugModeAvailable(): boolean {
        return DEV && DebugPanel.isDebugVisible;
    }

    /** 是否开启「试炼全开」测试解锁模式（仅 DBG 模式生效，正式包或未开 DBG 时强制关闭） */
    public isDebugUnlockAll(): boolean {
        if (!this.isDebugModeAvailable()) return false;
        const app = GameApp.inst;
        return !!app?.ready && !!app.saveData.defense.debugUnlockAllCards;
    }

    public toggleDebugUnlockAll(): boolean {
        if (!this.isDebugModeAvailable()) return false;
        const app = GameApp.inst;
        if (!app?.ready) return false;
        const next = !app.saveData.defense.debugUnlockAllCards;
        app.saveData.defense.debugUnlockAllCards = next;
        app.persist('def_debug_unlock_all');
        return next;
    }

    /** 判断某张塔防灵植卡是否已在农场实际种出解锁（或处于试炼全开 / 广告试用态） */
    public isCardUnlocked(toolId: string): boolean {
        if (this.isDebugUnlockAll()) return true;
        if (toolId === 'spirit_tea' || toolId === 'cloud_bamboo_shoot') return true;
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

    /** 获取灵植获取线索文案（供未解锁剪影卡提示） */
    public getUnlockClue(toolId: string): string {
        const aliases = TOOL_TO_PLANT_ALIASES[toolId] ?? [toolId];
        const plant = DataManager.inst.getPlant(aliases[0]);
        if (!plant) return '农场收获解锁';
        const seasonMap: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
        const sTxt = plant.seasons.map((s) => seasonMap[s] ?? s).join('/');
        return plant.rarity === 'solar_limited' ? `${sTxt}季佳节种出` : `${sTxt}季农田种出`;
    }

    /**
     * 规范化当前关卡的选卡卡组：
     * - 仅在存档首次初始化（loadoutInitialized !== true）且为空时填充一次新手默认卡组；
     * - 一旦玩家主动卸空或点击「清空重配」，严格保留空槽（0/N），绝不再强塞前 4 卡！
     */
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
        if (valid.length === 0 && !app.saveData.defense.loadoutInitialized) {
            const unlocked = this.getUnlockedCardIds();
            for (const id of unlocked) {
                valid.push(id);
                if (valid.length >= maxSlots) break;
            }
            app.saveData.defense.loadoutInitialized = true;
        } else if (valid.length > 0 && !app.saveData.defense.loadoutInitialized) {
            app.saveData.defense.loadoutInitialized = true;
        }
        app.saveData.defense.selectedLoadout = valid;
        return valid;
    }

    /** 一键清空当前已选卡组（保持 loadoutInitialized = true，绝不自动回填） */
    public clearLoadout(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.defense.loadoutInitialized = true;
        app.saveData.defense.selectedLoadout = [];
        app.persist('def_clear_loadout');
    }

    /** 战前通过激励广告（测试期 Mock）临时借用 1 株尚未解锁的主力灵植试用本局 */
    public async borrowTrialCardViaAd(): Promise<{ ok: boolean; cardId?: string; message: string }> {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };

        const locked = ALL_DEFENSE_CARD_IDS.filter((id) => !this.isCardUnlocked(id));
        if (locked.length === 0) {
            return { ok: false, message: '全部 27 种防线守卫均已解锁，无需借用试用卡！' };
        }

        const res = await AdService.inst.showRewarded('ad_merchant_refresh');
        if (!res.ok || !res.rewarded) {
            return { ok: false, message: res.message };
        }

        const stage = this.getStage(app.saveData.defense.selectedStage ?? 1);
        const recMatch = stage.recommendCards?.find((id) => locked.includes(id));
        const pick = recMatch ?? locked[0];
        const aliases = TOOL_TO_PLANT_ALIASES[pick] ?? [pick];
        const pName = DataManager.inst.getPlant(aliases[0])?.name ?? pick;
        app.saveData.defense.borrowedTrialPlantId = pick;
        const loadout = app.saveData.defense.selectedLoadout ?? [];
        if (!loadout.includes(pick) && loadout.length < stage.cardSlots) {
            loadout.push(pick);
            app.saveData.defense.selectedLoadout = loadout;
        }
        app.persist('def_borrow_trial');
        return { ok: true, cardId: pick, message: `灵契生效！本局临时借得【${pName}】参战！` };
    }

    /** 消耗本局试用卡（战后收回） */
    public clearBorrowedTrialCard(): void {
        const app = GameApp.inst;
        if (app?.ready && app.saveData.defense.borrowedTrialPlantId) {
            app.saveData.defense.borrowedTrialPlantId = null;
        }
    }
}
