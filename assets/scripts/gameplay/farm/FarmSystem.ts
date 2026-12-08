/**
 * 《异界小农场 2.0》（V3 第一期升级）：农场种植、1–9 天成长、灵脉四档联动、5 种急守催熟与开荒核心逻辑
 * - 严格读写 AppRuntime.app.saveData，不直接操作 UI 节点。
 * - 监听 dayAdvanced：按主岛灵脉四档倍率（大盛 1.25x / 平稳 1.0x / 亏空 0.85x / 枯竭 0.7x）推进作物成长；支持多茬再生。
 * - 实装 5 种急守催熟道具与「单株每日限施 1 次常规肥 + 紧急道具/广告破局」护栏。
 */

import type { FarmPlotSave, PlantDef, PlantTier } from '../../core/GameTypes';
import { DataManager } from '../../core/DataManager';
import { EventBus } from '../../core/EventBus';
import { AppRuntime } from '../../app/AppRuntime';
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
    private _pendingMorningReport: string | null = null;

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
        const app = AppRuntime.app;
        if (!app?.ready) return;
        const prevDay = ev.dayIndex - 1;
        const qiBuff = SpiritQiSystem.inst.getBuffs();
        let changed = false;
        let grownCount = 0;
        let rainWateredCount = 0;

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
                grownCount += 1;
                changed = true;
            }
            if (ev.weather === 'rainy' && !this.isMature(plot)) {
                plot.wateredOnDay = ev.dayIndex;
                plot.wateredSource = 'rain';
                rainWateredCount += 1;
                changed = true;
            }
        }

        // 伴生青云灵狐：前期仅滋养主岛灵脉，升级佩戴【金铃项圈】后解锁每日晨起自动浇水（最多 12 块田）
        let petWatered = 0;
        if (app.saveData.farm.petAdopted !== false) {
            const collar = !!app.saveData.farm.petCollarUpgraded;
            if (collar) {
                const maxWater = 12;
                for (const plot of app.saveData.farm.plots) {
                    if (plot.plantId && !this.isMature(plot) && plot.wateredOnDay !== ev.dayIndex) {
                        plot.wateredOnDay = ev.dayIndex;
                        plot.wateredSource = 'pet';
                        petWatered += 1;
                        changed = true;
                        if (petWatered >= maxWater) break;
                    }
                }
            }
            SpiritQiSystem.inst.addQi(collar ? 8 : 5, 'pet_fox');
            changed = true;
        }

        // V1.1 东北灵泉荷塘养鱼池：晨起自动产出金币与主岛灵脉
        const pondFish = app.saveData.farm.pondFishIds ?? [];
        const pondGold = pondFish.length * 10;
        if (pondFish.length > 0) {
            app.addGold(pondGold);
            SpiritQiSystem.inst.addQi(pondFish.length * 5, 'pond_fish');
            changed = true;
        }

        // B-9：陆伯好感达到 150 满级特权——每日晨起自动赠送 1 袋草木灰肥！
        let luboGift = false;
        if (Number(app.saveData.npcFlags['favor_lubo'] ?? 0) >= 150) {
            app.addItem('accel_wood_ash', 1);
            luboGift = true;
            changed = true;
        }

        // 组装晨报摘要（兼容离线结算先于 HUD 挂载的场景，进岛或实时跨天时统一弹出）
        const weatherCn = ev.weather === 'rainy' ? '细雨' : ev.weather === 'snowy' ? '飞雪' : '晴朗';
        const parts: string[] = [`晨报·第${ev.dayIndex}天(${weatherCn})`];
        if (grownCount > 0) parts.push(`${grownCount}株灵植成长`);
        if (ev.weather === 'rainy') {
            parts.push(rainWateredCount > 0 ? `细雨已润泽${rainWateredCount}块田` : '今日细雨自动润田');
        } else if (petWatered > 0) {
            parts.push(`金铃灵狐自动浇水${petWatered}块田`);
        }
        if (pondGold > 0) parts.push(`荷塘产金+${pondGold}`);
        if (luboGift) parts.push('陆伯赠草木灰×1');
        this._pendingMorningReport = parts.join(' · ');

        if (changed) {
            app.persist('farm_day_grow');
        }
    }

    /** 读取并清空最近一次跨天晨报（供主岛 HUD 在离线进岛或实时跨天时展示） */
    public consumeMorningReport(): string | null {
        const msg = this._pendingMorningReport;
        this._pendingMorningReport = null;
        return msg;
    }

    public getPlot(plotId: number): FarmPlotSave | undefined {
        return AppRuntime.app?.saveData.farm.plots.find((p) => p.plotId === plotId);
    }

    public isMature(plot: FarmPlotSave): boolean {
        if (!plot.plantId) return false;
        const def = DataManager.inst.getPlant(plot.plantId);
        return !!def && plot.growthDays >= def.growDays;
    }

    public isWateredToday(plot: FarmPlotSave): boolean {
        const app = AppRuntime.app;
        if (!app?.ready) return false;
        return plot.wateredOnDay === app.time.dayIndex;
    }

    /** 返回地块今日已浇水的原因（若今日未浇水则返回 null），兼容无字段旧档 */
    public getWateredReason(plot: FarmPlotSave): 'manual' | 'rain' | 'pet' | null {
        const app = AppRuntime.app;
        if (!app?.ready || plot.wateredOnDay !== app.time.dayIndex) return null;
        if (plot.wateredSource) return plot.wateredSource;
        return app.time.weather === 'rainy' ? 'rain' : 'manual';
    }

    /** 获取当前背包里所有有库存的灵植种子 */
    public getAvailableSeeds(): { plant: PlantDef; seedItemId: string; count: number }[] {
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot) return { ok: false, message: '未找到该地块' };
        if (plot.corrupted) return { ok: false, message: '这块地已被妖气灼为焦土，请先挥锄净化重垦！' };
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
        const isRainy = app.time.weather === 'rainy';
        plot.wateredOnDay = isRainy ? app.time.dayIndex : 0;
        plot.wateredSource = isRainy ? 'rain' : undefined;
        app.persist('farm_plant');
        return {
            ok: true,
            message: isRainy
                ? `已播下 ${def.name}（今日细雨已自动润泽，无需浇水）`
                : `已播下 ${def.name}（成长周期 ${def.growDays} 天）`,
        };
    }

    public waterPlot(plotId: number): ActionResult {
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot || !plot.plantId) return { ok: false, message: '空地无需浇水' };
        if (this.isMature(plot)) return { ok: false, message: '灵植已成熟，可以直接收获' };
        const reason = this.getWateredReason(plot);
        if (reason === 'rain') return { ok: false, message: '今日细雨已自动润泽灵田，无需重复浇水' };
        if (reason === 'pet') return { ok: false, message: '佩戴金铃项圈的青云灵狐今早已帮你浇过水了' };
        if (reason === 'manual') return { ok: false, message: '这块地今天已经亲手浇过水了' };

        plot.wateredOnDay = app.time.dayIndex;
        plot.wateredSource = 'manual';
        app.persist('farm_water');
        const mult = SpiritQiSystem.inst.getBuffs().growthRateMult;
        return {
            ok: true,
            message: mult > 1 ? `浇水完成！灵脉大盛加速中（×${mult}）` : '浇水完成，明早将推进成长',
        };
    }

    /** V3 使用 5 种急守催熟道具之一 */
    public useAccelerator(plotId: number, acceleratorId: string, areaPlotIds?: number[]): ActionResult {
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const defState = app.saveData.defense;
        let priceNote = '';
        if (defState.sealBroken) {
            earned = Math.max(1, Math.round(earned * 0.80));
            priceNote = '（⚠ 封印破损 -20%）';
        } else if ((defState.harvestBlessingUntilDay ?? 0) >= app.time.dayIndex) {
            earned = Math.round(earned * 1.25);
            priceNote = '（🌧 丰收灵雨 +25%）';
        }
        app.addGold(earned);
        app.persist('farm_sell');
        return { ok: true, message: `丰年出货 ${totalCount} 份灵植山珍，获得 ${earned} 金币${priceNote}` };
    }

    /** V10 西岸幽篁竹海（挖笋）与十里桃坞（采桃花/摘灵桃）每日采摘记录查询 */
    public isGroveNodeForagedToday(nodeId: string): boolean {
        const app = AppRuntime.app;
        if (!app?.ready) return false;
        const today = app.time.dayIndex;
        if (app.saveData.farm.foragedDay !== today) return false;
        return (app.saveData.farm.foragedNodeIds ?? []).includes(nodeId);
    }

    /** V10 执行竹林挖笋或桃林采摘（按当前四季节气与天气动态产出） */
    public forageGroveNode(nodeId: string, kind: 'bamboo_shoot' | 'peach_tree'): ActionResult {
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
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
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        let count = 0;
        let sawRain = false;
        let sawPet = false;
        for (const pid of plotIds) {
            const p = this.getPlot(pid);
            if (!p || !p.plantId || this.isMature(p)) continue;
            const reason = this.getWateredReason(p);
            if (reason) {
                if (reason === 'rain') sawRain = true;
                else if (reason === 'pet') sawPet = true;
                continue;
            }
            p.wateredOnDay = app.time.dayIndex;
            p.wateredSource = 'manual';
            count += 1;
        }
        if (count === 0) {
            if (sawRain) return { ok: false, message: '今日细雨已润泽附近灵田，无需重复浇水' };
            if (sawPet) return { ok: false, message: '金铃灵狐今早已帮附近灵田浇过水了' };
            return { ok: false, message: '附近作物今天已经浇过水了' };
        }
        app.persist('farm_water_range');
        return { ok: true, message: count > 1 ? `灵泉范围浇水完成！一口气润泽 ${count} 块田` : '浇水完成，明早将推进成长' };
    }

    /** V1.1 范围灵泉农具：对邻近成熟地块一键批量收获 */
    public harvestPlotsRange(plotIds: number[]): ActionResult {
        const app = AppRuntime.app;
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

    /** 方案 B：每通关 1 层地牢或 1 关塔防，自动推进全岛已浇水（或雨天润泽）灵植成长 +1 阶，彻底杜绝刷天作弊 */
    public advanceWateredCropsByBattle(reason: string): number {
        const app = AppRuntime.app;
        if (!app?.ready) return 0;
        const qiBuff = SpiritQiSystem.inst.getBuffs();
        const comfort = app.saveData.indoor?.comfortScore ?? 0;
        const comfortGrowthBonus = comfort >= 80 ? 0.08 : 0;
        const isRainy = app.time.weather === 'rainy';
        let grown = 0;

        for (const plot of app.saveData.farm.plots) {
            if (!plot.plantId) continue;
            const def = DataManager.inst.getPlant(plot.plantId);
            if (!def || plot.growthDays >= def.growDays) continue;
            const watered = plot.wateredOnDay > 0 || !def.waterNeed || isRainy;
            if (!watered) continue;

            const baseProg = typeof plot.growthProgress === 'number' ? plot.growthProgress : plot.growthDays;
            const rainBlessBonus = (app.saveData.defense.harvestBlessingUntilDay ?? 0) >= app.time.dayIndex ? 0.35 : 0;
            const step = qiBuff.growthRateMult + comfortGrowthBonus + rainBlessBonus;
            const nextProg = Math.min(def.growDays, baseProg + step);
            plot.growthProgress = Math.round(nextProg * 100) / 100;
            plot.growthDays = Math.min(def.growDays, Math.floor(plot.growthProgress + 1e-6));
            if (!isRainy) plot.wateredOnDay = 0;
            grown += 1;
        }
        if (grown > 0) {
            app.persist(`battle_grow_${reason}`);
        }
        this.tickSealPressure(reason === 'defense_win' ? 18 : 22);
        return grown;
    }

    /** Phase 3：主角挥锄净化「妖气焦土」重垦灵田 */
    public purifyCorruptedPlot(plotId: number): ActionResult {
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const plot = this.getPlot(plotId);
        if (!plot || !plot.corrupted) return { ok: false, message: '这块地无需净化' };
        plot.corrupted = false;
        SpiritQiSystem.inst.addQi(2, 'purify_plot');
        app.persist('purify_corrupted_plot');
        return { ok: true, message: '⛏ 已挥锄净化妖气焦土（灵脉 +2），这块灵田恢复可播种！' };
    }

    /** Phase 3：过了 5 天新手保护期后推进「镇印灵压」；超期不处理则触发破封反噬 */
    public tickSealPressure(delta: number): string | null {
        const app = AppRuntime.app;
        if (!app?.ready) return null;
        const limit = DataManager.inst.getDefenseProtectionDays();
        if (app.time.dayIndex <= limit) return null;
        const def = app.saveData.defense;
        if (def.sealBroken) return null;

        const prev = def.sealPressure ?? 0;
        const next = Math.min(100, prev + Math.max(0, Math.round(delta)));
        def.sealPressure = next;
        if (next >= 100) {
            if (!def.sealAlertDay) {
                def.sealAlertDay = app.time.dayIndex;
            } else if (app.time.dayIndex - def.sealAlertDay >= 2) {
                return this.triggerSealBreachBacklash('超期未镇压破封夜袭');
            }
        }
        app.persist('tick_seal_pressure');
        return null;
    }

    /** Phase 3：封印破碎真实反噬（克制在不劝退的度：2-3 块未熟田枯萎 + 1-2 块地化为妖气焦土 + 收成 -20%） */
    public triggerSealBreachBacklash(reason: string): string {
        const app = AppRuntime.app;
        if (!app?.ready) return '封印破碎！';
        const def = app.saveData.defense;
        def.sealBroken = true;
        def.sealPressure = 0;
        def.sealAlertDay = 0;

        // 优先挑未成熟且非珍稀限定的灵植枯萎（保护玩家辛辛苦苦种出的成熟/稀世作物）
        const immature = app.saveData.farm.plots.filter((pl) => {
            if (!pl.plantId) return false;
            const pd = DataManager.inst.getPlant(pl.plantId);
            if (!pd || pl.growthDays >= pd.growDays) return false;
            if (pd.rarity === 'solar_limited' || pd.tier === 'legend') return false;
            return true;
        });
        let withered = 0;
        const witherTarget = Math.min(immature.length, 2 + Math.floor(Math.random() * 2));
        for (let i = 0; i < witherTarget; i++) {
            const idx = Math.floor(Math.random() * immature.length);
            const victim = immature.splice(idx, 1)[0];
            if (victim) {
                victim.plantId = null;
                victim.growthDays = 0;
                victim.growthProgress = 0;
                victim.wateredOnDay = 0;
                withered += 1;
            }
        }

        // 随机将 1~2 块空地灼为「妖气焦土」，需主角挥锄净化
        const emptyPlots = app.saveData.farm.plots.filter((pl) => !pl.plantId && !pl.corrupted);
        let scorched = 0;
        const scorchTarget = Math.min(emptyPlots.length, 1 + Math.floor(Math.random() * 2));
        for (let i = 0; i < scorchTarget; i++) {
            const idx = Math.floor(Math.random() * emptyPlots.length);
            const target = emptyPlots.splice(idx, 1)[0];
            if (target) {
                target.corrupted = true;
                scorched += 1;
            }
        }

        app.persist(`seal_breach_${reason}`);
        return `⚠ 封印破碎反噬：${withered} 块未熟灵植枯萎、${scorched} 块田化为「妖气焦土」（需挥锄重垦），主岛出货暂 -20%，快去封印石碑重铸封印！`;
    }

    /** V1.1/B-9 东北灵泉荷塘养鱼池：放入背包鲜鱼入池饲养（基础上限 4 尾，江老好感 ≥80 扩至 6 尾） */
    public addFishToPond(fishId: string): ActionResult {
        const app = AppRuntime.app;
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
