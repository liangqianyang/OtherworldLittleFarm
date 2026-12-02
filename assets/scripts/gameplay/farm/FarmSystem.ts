/**
 * 《异界小农场 2.0》（V3 第一期升级）：农场种植、1–9 天成长、灵脉四档联动、5 种急守催熟与开荒核心逻辑
 * - 严格读写 GameApp.inst.saveData，不直接操作 UI 节点。
 * - 监听 dayAdvanced：按主岛灵脉四档倍率（大盛 1.25x / 平稳 1.0x / 亏空 0.85x / 枯竭 0.7x）推进作物成长；支持多茬再生。
 * - 实装 5 种急守催熟道具与「单株每日限施 1 次常规肥 + 紧急道具/广告破局」护栏。
 */

import type { FarmPlotSave, PlantDef, PlantTier } from '../../core/GameTypes';
import { DataManager } from '../../core/DataManager';
import { EventBus } from '../../core/EventBus';
import { GameApp } from '../../app/GameApp';
import { SpiritQiSystem } from './SpiritQiSystem';
import { CodexSystem } from '../../core/CodexSystem';
import { AdService } from '../../platform/AdService';

export interface ActionResult {
    ok: boolean;
    message: string;
}

const TIER_ORDER: Record<PlantTier, number> = {
    common: 1,
    spirit: 2,
    rare: 3,
    legend: 4,
};

export class FarmSystem {
    private static _inst: FarmSystem | null = null;
    private _bound = false;

    public static get inst(): FarmSystem {
        if (!this._inst) this._inst = new FarmSystem();
        return this._inst;
    }

    public init(): void {
        if (this._bound) return;
        this._bound = true;
        EventBus.inst.on('dayAdvanced', this._onDayAdvanced, this);
    }

    private _getPlantTier(def: PlantDef): PlantTier {
        if (def.tier) return def.tier;
        if (def.rarity === 'solar_limited') return 'legend';
        if (def.rarity === 'rare') return 'rare';
        if (def.rarity === 'uncommon') return 'spirit';
        return 'common';
    }

    private _onDayAdvanced(ev: { dayIndex: number; weather: string }): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const prevDay = ev.dayIndex - 1;
        const qiBuff = SpiritQiSystem.inst.getBuffs();
        let changed = false;

        for (const plot of app.saveData.farm.plots) {
            if (!plot.plantId) continue;
            const def = DataManager.inst.getPlant(plot.plantId);
            if (!def) continue;

            // 前一天已浇水，或作物无需浇水，或新的一天为雨天自动润泽
            const watered = plot.wateredOnDay === prevDay || !def.waterNeed || ev.weather === 'rainy';
            if (watered && plot.growthDays < def.growDays) {
                const baseProg = typeof plot.growthProgress === 'number' ? plot.growthProgress : plot.growthDays;
                const nextProg = Math.min(def.growDays, baseProg + qiBuff.growthRateMult);
                plot.growthProgress = Math.round(nextProg * 100) / 100;
                plot.growthDays = Math.min(def.growDays, Math.floor(plot.growthProgress + 1e-6));
                changed = true;
            }
            if (ev.weather === 'rainy') {
                plot.wateredOnDay = ev.dayIndex;
                changed = true;
            }
        }

        // V1.2 国风伴生灵宠·青云灵狐：晨起自动润泽 8 块（佩戴金铃项圈 12 块）已播灵植并滋养主岛灵脉
        if (app.saveData.farm.petAdopted !== false) {
            const collar = !!app.saveData.farm.petCollarUpgraded;
            const maxWater = collar ? 12 : 8;
            let petWatered = 0;
            for (const plot of app.saveData.farm.plots) {
                if (plot.plantId && !this.isMature(plot) && plot.wateredOnDay !== ev.dayIndex) {
                    plot.wateredOnDay = ev.dayIndex;
                    petWatered += 1;
                    changed = true;
                    if (petWatered >= maxWater) break;
                }
            }
            SpiritQiSystem.inst.addQi(collar ? 8 : 5, 'pet_fox');
            changed = true;
        }

        // V1.1 东北灵泉荷塘养鱼池：晨起自动产出金币与主岛灵脉
        const pondFish = app.saveData.farm.pondFishIds ?? [];
        if (pondFish.length > 0) {
            app.addGold(pondFish.length * 10);
            SpiritQiSystem.inst.addQi(pondFish.length * 5, 'pond_fish');
            changed = true;
        }

        // B-9：陆伯好感达到 150 满级特权——每日晨起自动赠送 1 袋草木灰肥！
        if (Number(app.saveData.npcFlags['favor_lubo'] ?? 0) >= 150) {
            app.addItem('accel_wood_ash', 1);
            changed = true;
        }

        if (changed) {
            app.persist('farm_day_grow');
        }
    }

    public getPlot(plotId: number): FarmPlotSave | undefined {
        return GameApp.inst?.saveData.farm.plots.find((p) => p.plotId === plotId);
    }

    public isMature(plot: FarmPlotSave): boolean {
        if (!plot.plantId) return false;
        const def = DataManager.inst.getPlant(plot.plantId);
        return !!def && plot.growthDays >= def.growDays;
    }

    public isWateredToday(plot: FarmPlotSave): boolean {
        const app = GameApp.inst;
        if (!app?.ready) return false;
        return plot.wateredOnDay === app.time.dayIndex;
    }

    /** 获取当前背包里所有有库存的灵植种子 */
    public getAvailableSeeds(): { plant: PlantDef; seedItemId: string; count: number }[] {
        const app = GameApp.inst;
        if (!app?.ready) return [];
        const res: { plant: PlantDef; seedItemId: string; count: number }[] = [];
        for (const p of DataManager.inst.getAllPlants()) {
            const seedItemId = `${p.id}_seed`;
            const count = app.saveData.inventory[seedItemId] ?? 0;
            if (count > 0) {
                res.push({ plant: p, seedItemId, count });
            }
        }
        return res;
    }

    public plantSeed(plotId: number, plantId: string, ignoreSeason = false): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot) return { ok: false, message: '未找到该地块' };
        if (plot.plantId) return { ok: false, message: '这块地已经种上灵植了' };

        const def = DataManager.inst.getPlant(plantId);
        if (!def) return { ok: false, message: '未知灵植品种' };

        if (!ignoreSeason && !app.time.canPlantToday(def, false)) {
            const d = app.time.getDate();
            return { ok: false, message: `当前为${d.solarTerm.name}，${def.name}不在适种期（可用节气催生符反季抢种）` };
        }

        const seedKey = `${plantId}_seed`;
        if ((app.saveData.inventory[seedKey] ?? 0) <= 0) {
            return { ok: false, message: `背包里没有${def.name}种子了` };
        }

        app.addItem(seedKey, -1);
        plot.plantId = plantId;
        plot.growthDays = 0;
        plot.growthProgress = 0;
        plot.lastFertilizedDay = 0;
        plot.ignoreSeasonPenalty = ignoreSeason;
        plot.wateredOnDay = app.time.weather === 'rainy' ? app.time.dayIndex : 0;
        app.persist('farm_plant');
        return { ok: true, message: `已播下 ${def.name}（成长周期 ${def.growDays} 天）` };
    }

    public waterPlot(plotId: number): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot || !plot.plantId) return { ok: false, message: '空地无需浇水' };
        if (this.isMature(plot)) return { ok: false, message: '灵植已成熟，可以直接收获' };
        if (this.isWateredToday(plot)) return { ok: false, message: '今天已经浇过水了' };

        plot.wateredOnDay = app.time.dayIndex;
        app.persist('farm_water');
        const mult = SpiritQiSystem.inst.getBuffs().growthRateMult;
        return {
            ok: true,
            message: mult > 1 ? `浇水完成！灵脉大盛加速中（×${mult}）` : '浇水完成，明早将推进成长',
        };
    }

    /** V3 使用 5 种急守催熟道具之一 */
    public useAccelerator(plotId: number, acceleratorId: string, areaPlotIds?: number[]): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };

        const accel = DataManager.inst.getAccelerator(acceleratorId);
        if (!accel) return { ok: false, message: '未知催熟道具' };
        if ((app.saveData.inventory[acceleratorId] ?? 0) <= 0) {
            return { ok: false, message: `背包里没有【${accel.name}】了` };
        }

        const today = app.time.dayIndex;
        let targets: FarmPlotSave[] = [];

        if (accel.scope === 'all') {
            targets = app.saveData.farm.plots.filter((p) => p.plantId && !this.isMature(p));
        } else if (accel.scope === 'area3x3') {
            const ids = areaPlotIds && areaPlotIds.length > 0 ? areaPlotIds : [plotId];
            for (const pid of ids) {
                const p = this.getPlot(pid);
                if (p && p.plantId && !this.isMature(p)) targets.push(p);
            }
        } else {
            const p = this.getPlot(plotId);
            if (!p || !p.plantId) return { ok: false, message: '空地无法使用催熟道具' };
            if (this.isMature(p)) return { ok: false, message: '该灵植已经成熟，直接收获即可' };
            targets = [p];
        }

        if (targets.length === 0) {
            return { ok: false, message: '目标范围内没有成长中的灵植' };
        }

        let affected = 0;
        let blockedByLimit = 0;
        let blockedByTier = 0;

        for (const plot of targets) {
            const def = plot.plantId ? DataManager.inst.getPlant(plot.plantId) : undefined;
            if (!def) continue;

            // 品阶检查（如千年灵泉水仅限珍品及以下）
            const cropTier = this._getPlantTier(def);
            if (TIER_ORDER[cropTier] > TIER_ORDER[accel.maxTier]) {
                blockedByTier += 1;
                continue;
            }

            // 单株每日限施 1 次常规肥护栏
            if (accel.dailyLimited && (plot.lastFertilizedDay ?? 0) === today) {
                blockedByLimit += 1;
                continue;
            }

            if (accel.ignoreSeasonPenalty) {
                plot.ignoreSeasonPenalty = true;
            }

            if (accel.instant) {
                plot.growthProgress = def.growDays;
                plot.growthDays = def.growDays;
            } else {
                const curProg = typeof plot.growthProgress === 'number' ? plot.growthProgress : plot.growthDays;
                const nextProg = Math.min(def.growDays, curProg + accel.addDays);
                plot.growthProgress = Math.round(nextProg * 100) / 100;
                plot.growthDays = Math.min(def.growDays, Math.floor(plot.growthProgress + 1e-6));
            }

            if (accel.dailyLimited) {
                plot.lastFertilizedDay = today;
            }
            affected += 1;
        }

        if (affected === 0) {
            if (blockedByTier > 0) {
                return { ok: false, message: `【${accel.name}】无法作用于更高品阶的灵植` };
            }
            if (blockedByLimit > 0) {
                return { ok: false, message: '该地块今日已施过常规肥，急守请使用灵泉水/时光沙漏或紧急催熟' };
            }
            return { ok: false, message: '没有满足条件的灵植' };
        }

        app.addItem(acceleratorId, -1);
        app.persist(`farm_accel_${acceleratorId}`);
        return {
            ok: true,
            message: accel.instant
                ? `使用【${accel.name}】成功！${affected} 株灵植瞬间成熟！`
                : `使用【${accel.name}】成功！${affected} 株灵植推进 +${accel.addDays} 天`,
        };
    }

    /** V3 紧急激励广告催熟（每日限 3 次，打破单日施肥限制：凡/灵品瞬熟，珍/绝品 +1 天） */
    public async useAdEmergencyAccelerate(plotId: number): Promise<ActionResult> {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot || !plot.plantId) return { ok: false, message: '请先选择一块正在成长的灵田' };
        if (this.isMature(plot)) return { ok: false, message: '该灵植已经成熟，直接收获即可' };
        const def = DataManager.inst.getPlant(plot.plantId);
        if (!def) return { ok: false, message: '未知灵植' };

        const adRes = await AdService.inst.showRewarded('ad_farm_accelerate');
        if (!adRes.ok || !adRes.rewarded) {
            return { ok: false, message: adRes.message };
        }

        const tier = this._getPlantTier(def);
        if (tier === 'common' || tier === 'spirit') {
            plot.growthProgress = def.growDays;
            plot.growthDays = def.growDays;
            app.persist('farm_ad_accel_instant');
            return { ok: true, message: `紧急催熟成功！${def.name}已瞬间成熟！` };
        }

        const curProg = typeof plot.growthProgress === 'number' ? plot.growthProgress : plot.growthDays;
        const nextProg = Math.min(def.growDays, curProg + 1);
        plot.growthProgress = Math.round(nextProg * 100) / 100;
        plot.growthDays = Math.min(def.growDays, Math.floor(plot.growthProgress + 1e-6));
        app.persist('farm_ad_accel_day');
        return { ok: true, message: `紧急催熟成功！${def.name}成长推进 +1 天（${plot.growthDays}/${def.growDays}）` };
    }

    /** 杂货铺金币直购草木灰肥等可购买催熟道具 */
    public buyAccelerator(acceleratorId = 'accel_wood_ash'): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const accel = DataManager.inst.getAccelerator(acceleratorId);
        if (!accel || accel.buyPrice <= 0) {
            return { ok: false, message: '该催熟道具无法直接购买' };
        }
        if (app.saveData.gold < accel.buyPrice) {
            return { ok: false, message: `金币不足（需要 ${accel.buyPrice} 金币）` };
        }
        app.addGold(-accel.buyPrice);
        app.addItem(accel.id, 1);
        app.persist('buy_accelerator');
        return { ok: true, message: `购入【${accel.name}】×1（-${accel.buyPrice} 金币）` };
    }

    public harvestPlot(plotId: number): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot || !plot.plantId) return { ok: false, message: '没有可收获的灵植' };
        const def = DataManager.inst.getPlant(plot.plantId);
        if (!def || plot.growthDays < def.growDays) {
            return { ok: false, message: '灵植还未完全成熟' };
        }

        const [minC, maxC] = def.harvestCount;
        let count = minC + Math.floor(Math.random() * (maxC - minC + 1));
        const qiBuff = SpiritQiSystem.inst.getBuffs();
        if (qiBuff.rareYieldBonus > 0 && Math.random() < qiBuff.rareYieldBonus) {
            count += 1;
        }

        app.addItem(def.id, count);
        CodexSystem.inst.unlock('plants', def.id, count);
        const qiGain = def.qiYield ?? (def.category === 'daily' ? 5 : 10);
        SpiritQiSystem.inst.addQi(qiGain, 'farm_harvest');

        if (def.multiHarvest) {
            const regrowBase = Math.max(0, def.growDays - 1);
            plot.growthDays = regrowBase;
            plot.growthProgress = regrowBase;
            plot.wateredOnDay = 0;
        } else {
            plot.plantId = null;
            plot.growthDays = 0;
            plot.growthProgress = 0;
            plot.wateredOnDay = 0;
            plot.lastFertilizedDay = 0;
            plot.ignoreSeasonPenalty = false;
        }

        app.persist('farm_harvest');
        return {
            ok: true,
            message: def.multiHarvest
                ? `多茬丰收 ${def.name} ×${count}（灵脉 +${qiGain}，宿根保留可续结）`
                : `收获 ${def.name} ×${count}（灵脉 +${qiGain}）`,
        };
    }

    /** 将背包中所有已收获灵植与林间山珍（春笋/冬笋/灵桃/桃花瓣等）通过出货亭卖出换金币 */
    public sellAllHarvest(): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        let earned = 0;
        let totalCount = 0;

        for (const def of DataManager.inst.getAllPlants()) {
            const count = app.saveData.inventory[def.id] ?? 0;
            if (count > 0) {
                earned += count * def.sellPrice;
                totalCount += count;
                app.addItem(def.id, -count);
            }
        }

        // V10 西岸竹海 & 桃坞山珍产物一并支持出货换金
        const groveSellPrices: Record<string, number> = {
            spring_bamboo_shoot: 26,
            bamboo_leaf: 14,
            peach_blossom: 22,
            spirit_peach: 38,
            immortal_peach: 88,
        };
        for (const [itemId, unitPrice] of Object.entries(groveSellPrices)) {
            const count = app.saveData.inventory[itemId] ?? 0;
            if (count > 0) {
                earned += count * unitPrice;
                totalCount += count;
                app.addItem(itemId, -count);
            }
        }

        if (totalCount === 0) {
            return { ok: false, message: '背包里还没有可出货的灵植或竹笋灵桃' };
        }
        app.addGold(earned);
        app.persist('farm_sell');
        return { ok: true, message: `丰年出货 ${totalCount} 份灵植山珍，获得 ${earned} 金币` };
    }

    /** V10 西岸幽篁竹海（挖笋）与十里桃坞（采桃花/摘灵桃）每日采摘记录查询 */
    public isGroveNodeForagedToday(nodeId: string): boolean {
        const app = GameApp.inst;
        if (!app?.ready) return false;
        const today = app.time.dayIndex;
        if (app.saveData.farm.foragedDay !== today) return false;
        return (app.saveData.farm.foragedNodeIds ?? []).includes(nodeId);
    }

    /** V10 执行竹林挖笋或桃林采摘（按当前四季节气与天气动态产出） */
    public forageGroveNode(nodeId: string, kind: 'bamboo_shoot' | 'peach_tree'): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const today = app.time.dayIndex;
        if (app.saveData.farm.foragedDay !== today) {
            app.saveData.farm.foragedDay = today;
            app.saveData.farm.foragedNodeIds = [];
        }
        const list = app.saveData.farm.foragedNodeIds ?? [];
        if (list.includes(nodeId)) {
            return { ok: false, message: kind === 'bamboo_shoot' ? '这处竹笋今天已经挖过啦，明早再来看' : '这棵桃树今天已经采过啦，明早再来摇一摇' };
        }

        const date = app.time.getDate();
        const season = date.season;
        list.push(nodeId);
        app.saveData.farm.foragedNodeIds = list;

        if (kind === 'bamboo_shoot') {
            if (season === 'spring') {
                const count = app.time.weather === 'rainy' ? 2 : 1 + (Math.random() < 0.45 ? 1 : 0);
                app.addItem('spring_bamboo_shoot', count);
                let extra = '';
                if (Math.random() < 0.28) {
                    app.addItem('cloud_bamboo_shoot', 1);
                    extra = ' + 珍稀【穿云笋】×1';
                }
                SpiritQiSystem.inst.addQi(4, 'forage_bamboo');
                app.persist('forage_bamboo_spring');
                return { ok: true, message: `破土挖出【春笋】×${count}${extra}（灵脉 +4）` };
            }
            if (season === 'winter') {
                const count = 1 + (Math.random() < 0.4 ? 1 : 0);
                app.addItem('winter_bamboo_shoot', count);
                SpiritQiSystem.inst.addQi(5, 'forage_bamboo');
                app.persist('forage_bamboo_winter');
                return { ok: true, message: `雪泥中掘出【冬笋】×${count}（可炖灵珍佛跳墙 · 灵脉 +5）` };
            }
            app.addItem('bamboo_leaf', 2);
            SpiritQiSystem.inst.addQi(3, 'forage_bamboo');
            app.persist('forage_bamboo_leaf');
            return { ok: true, message: `采得【清露竹叶】×2（可出货或赠予江老 · 灵脉 +3）` };
        }

        // 桃林采摘
        if (season === 'spring') {
            const count = 1 + (Math.random() < 0.5 ? 1 : 0);
            app.addItem('peach_blossom', count);
            SpiritQiSystem.inst.addQi(4, 'forage_peach');
            app.persist('forage_peach_blossom');
            return { ok: true, message: `轻摇花枝拾得【桃花瓣】×${count}（可酿桃花酿 · 灵脉 +4）` };
        }
        if (season === 'summer' || season === 'autumn') {
            const count = 1 + (Math.random() < 0.5 ? 1 : 0);
            app.addItem('spirit_peach', count);
            let extra = '';
            if (Math.random() < 0.16) {
                app.addItem('immortal_peach', 1);
                extra = ' + 暴击【千年蟠桃】×1';
            }
            SpiritQiSystem.inst.addQi(5, 'forage_peach');
            app.persist('forage_peach_fruit');
            return { ok: true, message: `树冠轻晃摘得【水蜜灵桃】×${count}${extra}（灵脉 +5）` };
        }
        return { ok: false, message: '冬日桃枝覆雪休养中，待立春再绽芳华' };
    }

    /** 购买基础春季种子（青露菜），确保前期不卡经济闭环 */
    public buyStarterSeed(plantId = 'spring_greens'): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const def = DataManager.inst.getPlant(plantId);
        if (!def) return { ok: false, message: '未知种子' };
        if (app.saveData.gold < def.seedCost) {
            return { ok: false, message: `金币不足（需要 ${def.seedCost} 金币）` };
        }
        app.addGold(-def.seedCost);
        app.addItem(`${def.id}_seed`, 1);
        app.persist('buy_seed');
        return { ok: true, message: `购入 ${def.name}种子 ×1（-${def.seedCost} 金币）` };
    }

    /** 清理开荒障碍物：成功后发放木材/石料，并解锁一块新耕地 */
    public clearObstacle(
        obstacleId: string,
        tier: 1 | 2 | 3,
        rewardItem: 'wood' | 'stone',
        rewardCount: number
    ): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        if (app.saveData.farm.clearedObstacleIds.includes(obstacleId)) {
            return { ok: false, message: '此处已清理' };
        }
        if (app.saveData.farm.unlockedTier < tier) {
            const need = tier === 2 ? '玄铁斧镐（幽篁古墟产玄铁升级）' : '高阶灵火工具';
            return { ok: false, message: `需要 ${need} 才能清理 ${tier} 阶荒地` };
        }

        app.saveData.farm.clearedObstacleIds.push(obstacleId);
        app.addItem(rewardItem, rewardCount);

        // 原地解锁一块新可耕种农田
        const nextPlotId = app.saveData.farm.plots.length;
        app.saveData.farm.plots.push({
            plotId: nextPlotId,
            plantId: null,
            growthDays: 0,
            growthProgress: 0,
            wateredOnDay: 0,
            lastFertilizedDay: 0,
            ignoreSeasonPenalty: false,
        });
        SpiritQiSystem.inst.addQi(6, 'farm_clear');
        app.persist('farm_clear');

        const matName = rewardItem === 'wood' ? '木材' : '青石';
        return { ok: true, message: `开荒成功！获得 ${matName} ×${rewardCount}，解锁新耕地 #${nextPlotId + 1}` };
    }

    /** V1.1 范围灵泉农具：对传入的邻近地块 ID 列表一键批量浇水 */
    public waterPlotsRange(plotIds: number[]): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        let count = 0;
        for (const pid of plotIds) {
            const p = this.getPlot(pid);
            if (p && p.plantId && !this.isMature(p) && !this.isWateredToday(p)) {
                p.wateredOnDay = app.time.dayIndex;
                count += 1;
            }
        }
        if (count === 0) return { ok: false, message: '附近作物今日均已浇水' };
        app.persist('farm_water_range');
        return { ok: true, message: count > 1 ? `灵泉范围浇水完成！一口气润泽 ${count} 块田` : '浇水完成，明早将推进成长' };
    }

    /** V1.1 范围灵泉农具：对邻近成熟地块一键批量收获 */
    public harvestPlotsRange(plotIds: number[]): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        let totalPlots = 0;
        let totalItems = 0;
        let qiGainTotal = 0;
        const qiBuff = SpiritQiSystem.inst.getBuffs();

        for (const pid of plotIds) {
            const plot = this.getPlot(pid);
            if (!plot || !plot.plantId || !this.isMature(plot)) continue;
            const def = DataManager.inst.getPlant(plot.plantId);
            if (!def) continue;
            const [minC, maxC] = def.harvestCount;
            let c = minC + Math.floor(Math.random() * (maxC - minC + 1));
            if (qiBuff.rareYieldBonus > 0 && Math.random() < qiBuff.rareYieldBonus) c += 1;
            app.addItem(def.id, c);
            CodexSystem.inst.unlock('plants', def.id, c);
            qiGainTotal += def.qiYield ?? (def.category === 'daily' ? 5 : 10);
            totalItems += c;
            totalPlots += 1;
            if (def.multiHarvest) {
                const regrowBase = Math.max(0, def.growDays - 1);
                plot.growthDays = regrowBase;
                plot.growthProgress = regrowBase;
                plot.wateredOnDay = 0;
            } else {
                plot.plantId = null;
                plot.growthDays = 0;
                plot.growthProgress = 0;
                plot.wateredOnDay = 0;
                plot.lastFertilizedDay = 0;
                plot.ignoreSeasonPenalty = false;
            }
        }
        if (totalPlots === 0) return { ok: false, message: '没有可收获的成熟灵植' };
        SpiritQiSystem.inst.addQi(qiGainTotal, 'farm_harvest_range');
        app.persist('farm_harvest_range');
        return {
            ok: true,
            message: totalPlots > 1
                ? `灵泉范围丰收！连收 ${totalPlots} 块田共 ${totalItems} 份灵植（灵脉 +${qiGainTotal}）`
                : `收获灵植 ×${totalItems}（灵脉 +${qiGainTotal}）`,
        };
    }

    /** V1.1/B-9 东北灵泉荷塘养鱼池：放入背包鲜鱼入池饲养（基础上限 4 尾，江老好感 ≥80 扩至 6 尾） */
    public addFishToPond(fishId: string): ActionResult {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        if (!app.saveData.farm.pondFishIds) app.saveData.farm.pondFishIds = [];
        const maxPond = Number(app.saveData.npcFlags['favor_jianglao'] ?? 0) >= 80 ? 6 : 4;
        if (app.saveData.farm.pondFishIds.length >= maxPond) {
            return { ok: false, message: `灵泉荷塘养鱼池已满（当前上限 ${maxPond} 尾）` };
        }
        if ((app.saveData.inventory[fishId] ?? 0) <= 0) {
            return { ok: false, message: '背包里没有这条鱼了' };
        }
        const def = DataManager.inst.getFish(fishId);
        app.addItem(fishId, -1);
        app.saveData.farm.pondFishIds.push(fishId);
        app.persist('pond_add_fish');
        return { ok: true, message: `已将【${def?.name ?? '灵鱼'}】放养进灵泉荷塘！明早起每日产金币与灵脉` };
    }
}
