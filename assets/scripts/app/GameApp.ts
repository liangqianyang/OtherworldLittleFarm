/**
 * 《异界小农场 2.0》（V3 第一期）：全局常驻启动入口与服务装配器
 * 挂载方式：在首场景（launch.scene）新建空节点 GameRoot，挂载本脚本即可。
 * 职责：
 * 1. 设为常驻节点（跨主岛 / 室内 / 地牢 / 外岛场景不销毁）。
 * 2. 按顺序初始化：TapAdapter → DataManager（加载配置并注册 ContentRegistry）→ SaveManager（经 SaveMigrator 迁移）→ SpiritQiSystem / AdService(Mock) / TimeSystem。
 * 3. 注册切后台 onHide 强制落盘，确保单机存档不丢失。
 * 4. 提供统一 Asset Bundle 按需加载入口，严守首包 ≤ 4 MB 红线。
 */

import { _decorator, assetManager, AssetManager, Component, director, dynamicAtlasManager, game, JsonAsset, macro, resources } from 'cc';
import type { SaveDataV2 } from '../core/GameTypes';
import { DataManager } from '../core/DataManager';
import { EventBus } from '../core/EventBus';
import { createNewSave, SaveManager } from '../core/SaveManager';
import { TimeSystem } from '../core/TimeSystem';
import { TapAdapter } from '../platform/TapAdapter';
import { AdService } from '../platform/AdService';
import { TapCloudSave } from '../platform/TapCloudSave';
import { FarmSystem } from '../gameplay/farm/FarmSystem';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { AppRuntime } from './AppRuntime';

const { ccclass, property } = _decorator;

// 在首个贴图加载前开启 Cocos 动态合图（默认因 CLEANUP_IMAGE_CACHE=true 被禁用），将散图自动合并为 2048 图集，大幅压低 Draw Call
macro.CLEANUP_IMAGE_CACHE = false;
dynamicAtlasManager.enabled = true;
dynamicAtlasManager.maxFrameSize = 512;

export type GameBundleName = 'bundle_dungeon' | 'bundle_islands' | 'bundle_decor' | 'bundle_audio';

@ccclass('GameApp')
export class GameApp extends Component {
    private static _inst: GameApp | null = null;

    @property({ tooltip: '初始化完成后自动跳转的主场景名（留空则停留在当前场景）' })
    public firstSceneName = '';

    public platform!: TapAdapter;
    public saveMgr!: SaveManager;
    public cloudSave!: TapCloudSave;
    public time!: TimeSystem;
    public saveData!: SaveDataV2;
    public ready = false;
    private _settlingOffline = false;

    private readonly _bundles = new Map<GameBundleName, AssetManager.Bundle>();

    public static get inst(): GameApp | null {
        return this._inst;
    }

    protected onLoad(): void {
        if (GameApp._inst && GameApp._inst !== this) {
            this.node.destroy();
            return;
        }
        GameApp._inst = this;
        AppRuntime.app = this;
        macro.CLEANUP_IMAGE_CACHE = false;
        dynamicAtlasManager.enabled = true;
        game.frameRate = 60;
        director.addPersistRootNode(this.node);
        void this._bootstrap();
    }

    private async _bootstrap(): Promise<void> {
        this.platform = new TapAdapter();
        this.saveMgr = new SaveManager(this.platform);
        this.cloudSave = new TapCloudSave(this.platform, this.saveMgr);
        this.time = new TimeSystem(() => this.platform.nowMs());

        // 启动阶段不抢占首屏封面加载通道；主角与灵狐贴图待封面图渲染完成后自动预热
        const cloudRestore = this.cloudSave.restoreBeforeBoot();

        try {
            await DataManager.inst.loadAll(<T>(path: string) => this._loadResourceJson<T>(path));
        } catch (err) {
            console.error('[GameApp] Failed to load static catalogs:', err);
            return;
        }

        // 等待并行云档请求结束后再读取本地，避免新设备先生成空档覆盖已有云档。
        await cloudRestore;
        const loaded = this.saveMgr.load();
        this.saveData = loaded ?? createNewSave(this.platform.nowMs());
        this.time.restore(this.saveData.dayIndex, this.saveData.weather);
        SpiritQiSystem.inst.init();
        FarmSystem.inst.init();
        AdService.inst.init(DataManager.inst.getAdConfig());
        this.ready = true;

        // 重放日事件期间只改内存，避免中间存档刷新离线起点并覆盖备份。
        if (loaded) {
            let days = 0;
            this._settlingOffline = true;
            try {
                days = this.time.settleOffline(loaded.savedRealTimeMs);
            } finally {
                this._settlingOffline = false;
            }
            if (days > 0) this.persist('offline_settled');
        } else {
            this.persist('new_game');
        }
        if (loaded) this.cloudSave.requestSync();
        this.platform.onHide(() => {
            this.persist('on_hide');
            this.cloudSave.flushNow();
        });
        this.platform.onShow(() => {
            this.cloudSave.requestSync();
            this.cloudSave.flushNow();
        });
        const d = this.time.getDate();
        const qiBuff = SpiritQiSystem.inst.getBuffs();
        console.log(
            `[GameApp] Boot OK (${this.platform.platformName}) | 第${d.year}年 · ${d.solarTerm.name} · 第${d.dayIndex}天 | 金币:${this.saveData.gold} | 灵脉:${SpiritQiSystem.inst.getValue()}(${qiBuff.label})`
        );

        if (this.firstSceneName) {
            director.loadScene(this.firstSceneName);
        }
    }

    private _loadResourceJson<T>(path: string): Promise<T> {
        return new Promise((resolve, reject) => {
            resources.load(path, JsonAsset, (err, asset) => {
                if (err || !asset) {
                    reject(err ?? new Error(`Missing JsonAsset: ${path}`));
                    return;
                }
                resolve(asset.json as T);
            });
        });
    }

    /** 按需加载独立分包（地牢 / 外岛 / 节气家具 / 音频） */
    public loadBundle(name: GameBundleName): Promise<AssetManager.Bundle> {
        const cached = this._bundles.get(name);
        if (cached) return Promise.resolve(cached);
        return new Promise((resolve, reject) => {
            assetManager.loadBundle(name, (err, bundle) => {
                if (err || !bundle) {
                    reject(err ?? new Error(`Failed to load bundle: ${name}`));
                    return;
                }
                this._bundles.set(name, bundle);
                resolve(bundle);
            });
        });
    }

    public addGold(delta: number): void {
        if (!this.ready || delta === 0) return;
        this.saveData.gold = Math.max(0, this.saveData.gold + Math.floor(delta));
        EventBus.inst.emit('goldChanged', { delta, total: this.saveData.gold });
    }

    public addItem(itemId: string, delta: number): void {
        if (!this.ready || delta === 0) return;
        const next = Math.max(0, (this.saveData.inventory[itemId] ?? 0) + Math.floor(delta));
        if (next === 0) {
            delete this.saveData.inventory[itemId];
        } else {
            this.saveData.inventory[itemId] = next;
        }
        EventBus.inst.emit('inventoryChanged', { itemId, delta, total: next });
    }

    public endDayAndSave(): void {
        if (!this.ready) return;
        const next = this.time.endDay();
        this.saveData.dayIndex = next.dayIndex;
        this.saveData.weather = this.time.weather;
        this.persist('end_day');
    }

    public resetSave(): void {
        this.saveData = createNewSave(this.platform.nowMs());
        this.time.restore(this.saveData.dayIndex, this.saveData.weather);
        this.persist('debug_reset');
    }

    public persist(reason: string): boolean {
        if (this._settlingOffline) return false;
        if (!this.saveMgr || !this.saveData) return false;
        this.saveData.dayIndex = this.time.dayIndex;
        this.saveData.weather = this.time.weather;
        const saved = this.saveMgr.save(this.saveData, reason);
        if (saved) this.cloudSave?.requestSync();
        return saved;
    }
}
