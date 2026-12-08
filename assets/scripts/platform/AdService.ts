/**
 * 《异界小农场 2.0》（V3 第一期）：可插拔激励视频广告服务（Mock -> 正式 SDK 零业务改动）
 * - 业务层（农田催熟/地牢复活/灵脉急救/战后翻倍/游商刷新）统一只调用 AdService.inst.showRewarded(placementId)。
 * - 测试期默认启用 MockAdProvider，支持在 DebugPanel 一键切换「成功 / 中途关闭 / 拉取失败」测试容错。
 * - 运行时按 TapTap / 微信平台自动选择真实 Provider，编辑器预览使用 Mock。
 */

import type { AdConfigFile, AdPlacementConfig, AdPlacementId } from '../core/GameTypes';
import { EventBus } from '../core/EventBus';
import { AppRuntime } from '../app/AppRuntime';

export type MockAdBehavior = 'success' | 'closed_early' | 'load_failed';

export interface AdShowResult {
    ok: boolean;
    rewarded: boolean;
    skippedByPass?: boolean;
    message: string;
}

export interface IAdProvider {
    readonly name: string;
    preload(placement: AdPlacementConfig): Promise<boolean>;
    showRewarded(placement: AdPlacementConfig): Promise<AdShowResult>;
}

/** 测试期默认模拟器：支持延迟与成功/中途关闭/拉取失败三种容错模式 */
export class MockAdProvider implements IAdProvider {
    public readonly name = 'mock';
    public behavior: MockAdBehavior = 'success';
    public delayMs: number;

    constructor(delayMs = 1200) {
        this.delayMs = delayMs;
    }

    public async preload(_placement: AdPlacementConfig): Promise<boolean> {
        return this.behavior !== 'load_failed';
    }

    public async showRewarded(placement: AdPlacementConfig): Promise<AdShowResult> {
        console.log(`[AdService:Mock] 触发点位 ${placement.id} (${placement.name}) | 模式=${this.behavior}`);
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000, Math.max(150, this.delayMs))));

        if (this.behavior === 'load_failed') {
            return { ok: false, rewarded: false, message: '灵契暂未就绪，请稍后再试' };
        }
        if (this.behavior === 'closed_early') {
            return { ok: false, rewarded: false, message: '未看完灵契映象，未能领取奖励' };
        }
        return { ok: true, rewarded: true, message: `【模拟广告】已完成，获得：${placement.rewardDesc}` };
    }
}

/** Tap 小游戏激励视频驱动。不同业务点位用独立 adUnitId 和多实例，奖励只由完整观看回调确认。 */
export class TapTapAdProvider implements IAdProvider {
    public readonly name = 'taptap';
    private readonly _ads = new Map<string, TapRewardedVideoAd>();
    private readonly _loadedUnitIds = new Set<string>();
    private _activeUnitId: string | null = null;

    private _getAd(placement: AdPlacementConfig): TapRewardedVideoAd | null {
        const adUnitId = placement.adUnitId?.trim();
        if (!adUnitId || /(placeholder|todo|your_.*_id)/i.test(adUnitId)) return null;

        const cached = this._ads.get(adUnitId);
        if (cached) return cached;

        const sdk = (globalThis as unknown as { tap?: TapAPI }).tap;
        if (!sdk || typeof sdk.createRewardedVideoAd !== 'function') return null;

        try {
            // Tap API 默认单例；项目有多个广告位，必须开启多例避免后创建的广告覆盖前一广告位。
            const ad = sdk.createRewardedVideoAd({ adUnitId, multiton: true });
            this._ads.set(adUnitId, ad);
            return ad;
        } catch (err) {
            console.error(`[AdService:TapTap] 创建广告位 ${adUnitId} 失败:`, err);
            return null;
        }
    }

    public async preload(_placement: AdPlacementConfig): Promise<boolean> {
        const ad = this._getAd(_placement);
        if (!ad) return false;
        const adUnitId = _placement.adUnitId.trim();
        if (this._loadedUnitIds.has(adUnitId)) return true;
        try {
            await ad.load();
            this._loadedUnitIds.add(adUnitId);
            return true;
        } catch (err) {
            console.warn(`[AdService:TapTap] 广告位 ${adUnitId} 预加载失败:`, err);
            return false;
        }
    }

    public async showRewarded(placement: AdPlacementConfig): Promise<AdShowResult> {
        const ad = this._getAd(placement);
        if (!ad) {
            return {
                ok: false,
                rewarded: false,
                message: placement.adUnitId?.trim()
                    ? '广告暂不可用，请确认 TapADN 广告位配置'
                    : '广告暂不可用，尚未配置 TapADN 广告位 ID',
            };
        }
        if (this._activeUnitId) {
            return { ok: false, rewarded: false, message: '另一条灵契映象正在播放，请稍后再试' };
        }

        const adUnitId = placement.adUnitId.trim();
        this._activeUnitId = adUnitId;
        return new Promise((resolve) => {
            let settled = false;
            let retrying = false;
            const timeout = setTimeout(() => finish({
                ok: false,
                rewarded: false,
                message: '广告响应超时，请稍后再试',
            }), 120_000);

            const cleanup = (): void => {
                clearTimeout(timeout);
                ad.offClose?.(onClose);
                ad.offError?.(onError);
                this._loadedUnitIds.delete(adUnitId);
                this._activeUnitId = null;
            };

            const finish = (result: AdShowResult): void => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve(result);
            };

            const onClose = (res?: { isEnded?: boolean }): void => {
                this._loadedUnitIds.delete(adUnitId);
                if (res?.isEnded === true) {
                    finish({ ok: true, rewarded: true, message: `已领取：${placement.rewardDesc}` });
                } else {
                    finish({ ok: false, rewarded: false, message: '未完整观看，未能发放奖励' });
                }
            };

            const onError = (err: { errMsg?: string; errCode?: number }): void => {
                console.warn(`[AdService:TapTap] 广告位 ${adUnitId} 播放错误:`, err);
                if (retrying) {
                    finish({ ok: false, rewarded: false, message: '灵契暂未就绪，请稍后再试' });
                } else {
                    retry();
                }
            };

            const retry = (): void => {
                if (retrying || settled) return;
                retrying = true;
                this._loadedUnitIds.delete(adUnitId);
                void (async () => {
                    try {
                        await ad.load();
                        if (settled) return;
                        await ad.show();
                        this._loadedUnitIds.delete(adUnitId);
                    } catch (err) {
                        console.warn(`[AdService:TapTap] 广告位 ${adUnitId} 重试失败:`, err);
                        finish({ ok: false, rewarded: false, message: '灵契暂未就绪，请稍后再试' });
                    }
                })();
            };

            try {
                ad.onClose?.(onClose);
                ad.onError?.(onError);
                ad.show().then(() => {
                    this._loadedUnitIds.delete(adUnitId);
                }).catch(() => retry());
            } catch (err) {
                console.warn(`[AdService:TapTap] 广告位 ${adUnitId} 启动失败:`, err);
                finish({ ok: false, rewarded: false, message: '灵契暂未就绪，请稍后再试' });
            }
        });
    }
}

/** 预留微信小游戏激励视频驱动槽位 */
export class WeChatAdProvider implements IAdProvider {
    public readonly name = 'wechat';

    public async preload(_placement: AdPlacementConfig): Promise<boolean> {
        const g = globalThis as Record<string, any>;
        return typeof g.wx?.createRewardedVideoAd === 'function';
    }

    public async showRewarded(placement: AdPlacementConfig): Promise<AdShowResult> {
        const g = globalThis as Record<string, any>;
        if (typeof g.wx?.createRewardedVideoAd !== 'function') {
            return { ok: false, rewarded: false, message: '灵契暂未就绪（微信广告组件未挂载）' };
        }
        return new Promise((resolve) => {
            const ad = g.wx.createRewardedVideoAd({ adUnitId: placement.adUnitId });
            const onClose = (res?: { isEnded?: boolean }) => {
                ad.offClose?.(onClose);
                if (!res || res.isEnded) {
                    resolve({ ok: true, rewarded: true, message: `已领取：${placement.rewardDesc}` });
                } else {
                    resolve({ ok: false, rewarded: false, message: '未完整观看，未能发放奖励' });
                }
            };
            ad.onClose?.(onClose);
            ad.show().catch(() => {
                ad.offClose?.(onClose);
                resolve({ ok: false, rewarded: false, message: '灵契暂未就绪，请稍后再试' });
            });
        });
    }
}

export class AdService {
    private static _inst: AdService | null = null;

    private _config: AdConfigFile | null = null;
    private readonly _placements = new Map<AdPlacementId, AdPlacementConfig>();
    private _provider: IAdProvider = new MockAdProvider();
    private _mockProvider: MockAdProvider = new MockAdProvider();
    private readonly _runCounts = new Map<AdPlacementId, number>();

    public static get inst(): AdService {
        if (!this._inst) this._inst = new AdService();
        return this._inst;
    }

    public init(config?: AdConfigFile | null): void {
        this._config = config ?? null;
        this._placements.clear();
        if (config?.placements) {
            for (const p of config.placements) {
                this._placements.set(p.id, p);
            }
        }
        this._mockProvider = new MockAdProvider(config?.mockDelayMs ?? 1200);
        const platformName = AppRuntime.app?.platform?.platformName;
        if (platformName === 'taptap') {
            this._provider = new TapTapAdProvider();
        } else if (platformName === 'wechat') {
            this._provider = new WeChatAdProvider();
        } else {
            // 即使配置误选了真实 Provider，也不能让普通浏览器预览因此失去 Mock 测试能力。
            this._provider = this._mockProvider;
        }
        void this.preloadAll();
    }

    public setProvider(provider: IAdProvider): void {
        this._provider = provider;
    }

    public get mockBehavior(): MockAdBehavior {
        return this._mockProvider.behavior;
    }

    /** 供测试面板一键切换 Mock 容错状态 */
    public cycleMockBehavior(): MockAdBehavior {
        const order: MockAdBehavior[] = ['success', 'closed_early', 'load_failed'];
        const nextIdx = (order.indexOf(this._mockProvider.behavior) + 1) % order.length;
        this._mockProvider.behavior = order[nextIdx];
        return this._mockProvider.behavior;
    }

    /** 每次进入新地牢/新塔防局时重置单局频次 */
    public resetRunCounters(): void {
        this._runCounts.clear();
    }

    public getPlacement(placementId: AdPlacementId): AdPlacementConfig | undefined {
        return this._placements.get(placementId);
    }

    public getRemainingToday(placementId: AdPlacementId): number {
        const cfg = this._placements.get(placementId);
        if (!cfg || !cfg.enabled) return 0;
        if (cfg.dailyLimit <= 0) return 99;
        const used = this._getDailyCount(placementId);
        return Math.max(0, cfg.dailyLimit - used);
    }

    public canShow(placementId: AdPlacementId): { ok: boolean; reason?: string } {
        const cfg = this._placements.get(placementId);
        if (!cfg || !cfg.enabled) {
            return { ok: false, reason: '该激励点位当前已关闭' };
        }
        if (cfg.dailyLimit > 0 && this._getDailyCount(placementId) >= cfg.dailyLimit) {
            return { ok: false, reason: `今日「${cfg.name}」次数已用完（上限 ${cfg.dailyLimit} 次）` };
        }
        if (cfg.runLimit > 0 && (this._runCounts.get(placementId) ?? 0) >= cfg.runLimit) {
            return { ok: false, reason: `本局「${cfg.name}」已达上限（${cfg.runLimit} 次）` };
        }
        return { ok: true };
    }

    public async preloadAll(): Promise<void> {
        // Tap 广告组件创建时会自动请求广告；按需创建可避免启动阶段同时请求多个业务广告位。
        if (this._provider.name === 'taptap') return;
        const retries = Math.max(1, this._config?.preloadRetries ?? 3);
        const list = Array.from(this._placements.values());
        for (const cfg of list) {
            if (!cfg.enabled) continue;
            for (let i = 0; i < retries; i++) {
                const ok = await this._provider.preload(cfg);
                if (ok) break;
            }
        }
    }

    public async showRewarded(placementId: AdPlacementId): Promise<AdShowResult> {
        const check = this.canShow(placementId);
        if (!check.ok) {
            return { ok: false, rewarded: false, message: check.reason ?? '当前不可使用激励广告' };
        }

        const cfg = this._placements.get(placementId)!;
        const app = AppRuntime.app;

        // 支持未来平台「免广告畅玩权益卡」直接跳过视频发奖
        if (app?.saveData?.adState?.noAdPass) {
            this._recordUsage(placementId);
            EventBus.inst.emit('adRewardGranted', { placementId, provider: 'no_ad_pass' });
            return {
                ok: true,
                rewarded: true,
                skippedByPass: true,
                message: `免广告权益生效：已领取 ${cfg.rewardDesc}`,
            };
        }

        const res = await this._provider.showRewarded(cfg);
        if (res.ok && res.rewarded) {
            this._recordUsage(placementId);
            EventBus.inst.emit('adRewardGranted', { placementId, provider: this._provider.name });
        }
        return res;
    }

    private _ensureDailyState(): void {
        const app = AppRuntime.app;
        if (!app?.ready) return;
        const today = app.time.dayIndex;
        if (!app.saveData.adState) {
            app.saveData.adState = { dayIndex: today, dailyCounts: {}, noAdPass: false };
            return;
        }
        if (app.saveData.adState.dayIndex !== today) {
            app.saveData.adState.dayIndex = today;
            app.saveData.adState.dailyCounts = {};
        }
    }

    private _getDailyCount(placementId: AdPlacementId): number {
        const app = AppRuntime.app;
        if (!app?.ready) return 0;
        this._ensureDailyState();
        return app.saveData.adState?.dailyCounts[placementId] ?? 0;
    }

    private _recordUsage(placementId: AdPlacementId): void {
        const app = AppRuntime.app;
        if (app?.ready) {
            this._ensureDailyState();
            const counts = app.saveData.adState!.dailyCounts;
            counts[placementId] = (counts[placementId] ?? 0) + 1;
            app.persist(`ad_${placementId}`);
        }
        this._runCounts.set(placementId, (this._runCounts.get(placementId) ?? 0) + 1);
    }
}
