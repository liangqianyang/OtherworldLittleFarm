/**
 * 《异界小农场 2.0》（V3 第一期）：主岛灵脉四档动态生态（0–100）
 * - 重构旧版只增不减的 auraScore，建立「大盛(75-100) / 平稳(40-74) / 亏空(20-39) / 枯竭(0-19)」四档反馈。
 * - 有产有耗（种田/养鱼/烹饪/开荒/外岛产灵；每日自然微耗与高阶副本入场耗灵），枯竭期可急救且永不死档。
 * - 同步维护 saveData.spiritQi.value 与 saveData.farm.auraScore，保持对现有 UI 与逻辑 100% 兼容。
 */

import type { SpiritQiState, SpiritQiTierId } from '../../core/GameTypes';
import { EventBus } from '../../core/EventBus';
import { AppRuntime } from '../../app/AppRuntime';
import { AdService } from '../../platform/AdService';

export interface SpiritQiBuffs {
    tier: SpiritQiTierId;
    label: string;
    /** 作物日成长倍率：大盛 1.25 / 平稳 1.0 / 亏空 0.85 / 枯竭 0.7 */
    growthRateMult: number;
    /** 收获丰产/变异加成 */
    rareYieldBonus: number;
    /** 塔防开局带入的初始局内灵气 */
    defenseStartQi: number;
    /** 是否满足 61–100 关高层地牢灵脉门槛 */
    highDungeonUnlocked: boolean;
    /** 是否处于枯竭预警态 */
    isDepletedWarning: boolean;
}

export class SpiritQiSystem {
    private static _inst: SpiritQiSystem | null = null;
    private _bound = false;

    public static get inst(): SpiritQiSystem {
        if (!this._inst) this._inst = new SpiritQiSystem();
        return this._inst;
    }

    public init(): void {
        if (this._bound) return;
        this._bound = true;
        EventBus.inst.on('dayAdvanced', this._onDayAdvanced, this);
    }

    private _ensureState(): SpiritQiState | null {
        const app = AppRuntime.app;
        if (!app?.ready) return null;
        if (!app.saveData.spiritQi) {
            const initVal = Math.max(0, Math.min(100, Math.round(app.saveData.farm.auraScore || 55)));
            app.saveData.spiritQi = {
                value: initVal,
                dailyGain: 0,
                dailySpend: 0,
                lastSettledDay: app.time.dayIndex,
                emergencyRecoveredDay: 0,
            };
        }
        return app.saveData.spiritQi;
    }

    public getValue(): number {
        const st = this._ensureState();
        return st ? st.value : 55;
    }

    public getTier(value = this.getValue()): SpiritQiTierId {
        if (value >= 75) return 'abundant';
        if (value >= 40) return 'steady';
        if (value >= 20) return 'deficit';
        return 'depleted';
    }

    public getBuffs(value = this.getValue()): SpiritQiBuffs {
        const tier = this.getTier(value);
        switch (tier) {
            case 'abundant':
                return {
                    tier,
                    label: '大盛',
                    growthRateMult: 1.25,
                    rareYieldBonus: 0.2,
                    defenseStartQi: 150,
                    highDungeonUnlocked: true,
                    isDepletedWarning: false,
                };
            case 'steady':
                return {
                    tier,
                    label: '平稳',
                    growthRateMult: 1.0,
                    rareYieldBonus: 0,
                    defenseStartQi: 100,
                    highDungeonUnlocked: false,
                    isDepletedWarning: false,
                };
            case 'deficit':
                return {
                    tier,
                    label: '亏空',
                    growthRateMult: 0.85,
                    rareYieldBonus: 0,
                    defenseStartQi: 70,
                    highDungeonUnlocked: false,
                    isDepletedWarning: false,
                };
            default:
                return {
                    tier: 'depleted',
                    label: '枯竭',
                    growthRateMult: 0.7,
                    rareYieldBonus: 0,
                    defenseStartQi: 50,
                    highDungeonUnlocked: false,
                    isDepletedWarning: true,
                };
        }
    }

    /** 增减主岛灵脉值（自动钳位 0–100，并同步 farm.auraScore） */
    public addQi(delta: number, reason = 'gameplay'): number {
        const app = AppRuntime.app;
        const st = this._ensureState();
        if (!app || !st || delta === 0) return st?.value ?? 55;

        const prev = st.value;
        const next = Math.max(0, Math.min(100, Math.round(prev + delta)));
        st.value = next;
        app.saveData.farm.auraScore = next;

        if (delta > 0) {
            st.dailyGain += Math.round(delta);
        } else {
            st.dailySpend += Math.round(Math.abs(delta));
        }

        const buffs = this.getBuffs(next);
        EventBus.inst.emit('spiritQiChanged', {
            value: next,
            delta: next - prev,
            tier: buffs.tier,
            label: buffs.label,
            reason,
        });
        return next;
    }

    /** 消耗灵气（支持检查门槛，例如高层地牢入场；1-30 关免灵气保证新手顺滑） */
    public spendQi(cost: number, reason = 'spend'): { ok: boolean; message: string } {
        if (cost <= 0) return { ok: true, message: '本次无需消耗灵气' };
        const cur = this.getValue();
        if (cur < cost) {
            return { ok: false, message: `主岛灵脉不足（当前 ${cur}，需要 ${cost}），请先种田、钓鱼或烹饪补灵` };
        }
        this.addQi(-cost, reason);
        return { ok: true, message: `消耗主岛灵气 ${cost}` };
    }

    /** 检查地牢入场门槛：1-10 免费；11-30 分段提升；31-60 需70灵脉；61-100 需75灵脉。 */
    public checkDungeonGate(stageIndex: number): { ok: boolean; cost: number; message: string } {
        // 逐洲门槛让灵脉系统参与中后期准备，同时与“大盛”档位（75）保持一致。
        if (stageIndex <= 10) {
            return { ok: true, cost: 0, message: '第1洲新手秘境免灵气入场' };
        }
        const cur = this.getValue();
        const ch = Math.ceil(stageIndex / 10);
        const need = ch === 2 ? 20 : ch === 3 ? 45 : ch <= 6 ? 70 : 75;
        const cost = ch === 2 ? 3 : ch === 3 ? 5 : ch <= 6 ? 7 : 10;
        if (cur < need) {
            return {
                ok: false,
                cost,
                message: `第 ${ch} 洲秘境需主岛灵脉 ≥${need}（当前 ${cur}），请回主岛种田收获、钓鱼或布置小屋提升灵脉！`,
            };
        }
        return { ok: true, cost, message: `灵脉达标（${cur}），入场消耗 ${cost} 灵气` };
    }

    /** 枯竭期急救：通过激励广告（测试期走 Mock）立即 +30 灵气并解除当日枯竭预警 */
    public async triggerEmergencyRecovery(): Promise<{ ok: boolean; message: string }> {
        const app = AppRuntime.app;
        const st = this._ensureState();
        if (!app || !st) return { ok: false, message: '系统初始化中' };
        if (st.value >= 40) {
            return { ok: false, message: `当前主岛灵脉为 ${st.value}（${this.getBuffs(st.value).label}），无需枯竭急救` };
        }
        const res = await AdService.inst.showRewarded('ad_qi_emergency');
        if (!res.ok || !res.rewarded) {
            return { ok: false, message: res.message };
        }
        st.emergencyRecoveredDay = app.time.dayIndex;
        const nextVal = this.addQi(30, 'ad_qi_emergency');
        app.persist('qi_emergency_recovery');
        return { ok: true, message: `灵脉急救成功！主岛灵气 +30（当前 ${nextVal} · ${this.getBuffs(nextVal).label}）` };
    }

    /** 每日换天结算：新的一天重置日统计，并按主岛状态执行温和自然耗散（新手 5 天保护期不衰减） */
    private _onDayAdvanced(ev: { dayIndex: number }): void {
        const app = AppRuntime.app;
        const st = this._ensureState();
        if (!app || !st) return;
        if (st.lastSettledDay >= ev.dayIndex) return;

        st.lastSettledDay = ev.dayIndex;
        st.dailyGain = 0;
        st.dailySpend = 0;

        // 5 天新手保护期不扣除自然维持灵气
        if (ev.dayIndex <= 5) return;

        // 室内舒心度越高，每日灵脉维系损耗越低（保底 2 点，最高 6 点）
        const comfort = app.saveData.indoor?.comfortScore ?? 0;
        const drain = Math.max(2, 6 - Math.floor(comfort / 25));
        if (st.value > 0) {
            this.addQi(-drain, 'daily_maintain');
        }
    }
}
