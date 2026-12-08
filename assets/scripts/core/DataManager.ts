/**
 * 《异界小农场 2.0》（V3 第一期）：静态配置表加载器 + ContentRegistry 自动同步与引用完整性校验器
 * - 纯逻辑不强绑定 cc.resources，传入异步 JSON 加载器即可在 Cocos 3.8.8 与 Node 无头单测无缝运行。
 * - 启动时加载 plants / fish / weapons / accelerators / ad_config，自动注册至 ContentRegistry.inst。
 */

import type {
    AcceleratorDef,
    AcceleratorsCatalogFile,
    AdConfigFile,
    DefenseStageDef,
    DefenseStagesCatalogFile,
    FestivalEventDef,
    FestivalsCatalogFile,
    MiniBossDef,
    MiniBossesCatalogFile,
    RecipeDef,
    RecipesCatalogFile,
    FishCatalogFile,
    FishDef,
    PlantDef,
    PlantsCatalogFile,
    RiverSegmentDef,
    RiverSegmentId,
    SeasonId,
    WeaponDef,
    WeaponsCatalogFile,
    WeatherId,
} from './GameTypes';
import { ContentRegistry } from './ContentRegistry';

export type JsonLoader = <T>(path: string) => Promise<T>;

export class DataManager {
    private static _inst: DataManager | null = null;

    private readonly _plants = new Map<string, PlantDef>();
    private readonly _fish = new Map<string, FishDef>();
    private readonly _riverSegments = new Map<RiverSegmentId, RiverSegmentDef>();
    private readonly _weapons = new Map<string, WeaponDef>();
    private readonly _accelerators = new Map<string, AcceleratorDef>();
    private _adConfig: AdConfigFile | null = null;
    private _defenseStages: DefenseStageDef[] = [];
    private _defenseProtectionDays = 5;
    private _recipes: RecipeDef[] = [];
    private _festivals: FestivalEventDef[] = [];
    private _minibosses: MiniBossDef[] = [];
    private _debugFestivalOverrideId: string | null = null;
    private _loaded = false;

    public static get inst(): DataManager {
        if (!this._inst) this._inst = new DataManager();
        return this._inst;
    }

    public get isLoaded(): boolean {
        return this._loaded;
    }

    public async loadAll(loader: JsonLoader): Promise<void> {
        const [plantsFile, fishFile, weaponsFile, accelFile, adConfigFile, defenseFile, recipesFile, festivalsFile, miniBossFile] = await Promise.all([
            loader<PlantsCatalogFile>('catalogs/plants'),
            loader<FishCatalogFile>('catalogs/fish'),
            loader<WeaponsCatalogFile>('catalogs/weapons'),
            loader<AcceleratorsCatalogFile>('catalogs/accelerators').catch(() => null),
            loader<AdConfigFile>('catalogs/ad_config').catch(() => null),
            loader<DefenseStagesCatalogFile>('catalogs/defense_stages').catch(() => null),
            loader<RecipesCatalogFile>('catalogs/recipes').catch(() => null),
            loader<FestivalsCatalogFile>('catalogs/festivals').catch(() => null),
            loader<MiniBossesCatalogFile>('catalogs/minibosses').catch(() => null),
        ]);

        this._plants.clear();
        for (const p of plantsFile.plants) this._plants.set(p.id, p);

        this._riverSegments.clear();
        for (const s of fishFile.river_segments) this._riverSegments.set(s.id, s);

        this._fish.clear();
        for (const f of fishFile.fish) this._fish.set(f.id, f);

        this._weapons.clear();
        for (const w of weaponsFile.weapons) this._weapons.set(w.id, w);

        this._accelerators.clear();
        if (accelFile?.accelerators) {
            for (const a of accelFile.accelerators) this._accelerators.set(a.id, a);
        }

        this._adConfig = adConfigFile;
        this._defenseStages = defenseFile?.stages ?? [];
        this._defenseProtectionDays = defenseFile?.protectionDays ?? 5;
        this._recipes = recipesFile?.recipes ?? [];
        this._festivals = festivalsFile?.festivals ?? [];
        this._minibosses = miniBossFile?.minibosses ?? [];

        // 同步注册进全局 ContentRegistry，供未来资料片与图鉴统一查询
        const reg = ContentRegistry.inst;
        reg.registerPack('core_v3', 'plants', plantsFile.plants, plantsFile.$schema_version);
        reg.registerPack('core_v3', 'fish', fishFile.fish, fishFile.$schema_version);
        reg.registerPack('core_v3', 'weapons', weaponsFile.weapons, weaponsFile.$schema_version);
        if (accelFile?.accelerators) {
            reg.registerPack('core_v3', 'accelerators', accelFile.accelerators, accelFile.$schema_version);
        }
        if (adConfigFile?.placements) {
            reg.registerPack('core_v3', 'ad_placements', adConfigFile.placements, adConfigFile.$schema_version);
        }
        if (defenseFile?.stages) {
            reg.registerPack('core_v3', 'defense_stages', defenseFile.stages, defenseFile.$schema_version);
        }
        if (recipesFile?.recipes) {
            reg.registerPack('core_v3', 'recipes', recipesFile.recipes, recipesFile.$schema_version);
        }
        if (festivalsFile?.festivals) {
            reg.registerPack('core_v3', 'festivals', festivalsFile.festivals, festivalsFile.$schema_version);
        }
        if (miniBossFile?.minibosses) {
            reg.registerPack('core_v3', 'minibosses', miniBossFile.minibosses, miniBossFile.$schema_version);
        }

        this.validateIntegrity();
        this._loaded = true;
    }

    public validateIntegrity(): void {
        const errors: string[] = [];

        this._plants.forEach((p) => {
            if (p.defense?.synergies) {
                for (const s of p.defense.synergies) {
                    if (!this._plants.has(s.neighborId)) {
                        errors.push(`Plant "${p.id}" synergy references unknown plant "${s.neighborId}"`);
                    }
                }
            }
        });

        this._fish.forEach((f) => {
            for (const seg of f.riverSegments) {
                if (!this._riverSegments.has(seg)) {
                    errors.push(`Fish "${f.id}" references unknown riverSegment "${seg}"`);
                }
            }
        });

        this._weapons.forEach((w) => {
            for (const ench of w.recommendedEnchants) {
                if (!this._plants.has(ench)) {
                    errors.push(`Weapon "${w.id}" enchant references unknown plant "${ench}"`);
                }
            }
        });

        if (errors.length > 0) {
            throw new Error(`[DataManager] Integrity check failed:\n- ${errors.join('\n- ')}`);
        }
    }

    public getPlant(id: string): PlantDef | undefined {
        return ContentRegistry.inst.get<PlantDef>('plants', id) ?? this._plants.get(id);
    }

    public getAllPlants(): PlantDef[] {
        const fromReg = ContentRegistry.inst.getAll<PlantDef>('plants');
        return fromReg.length > 0 ? fromReg : Array.from(this._plants.values());
    }

    public getFish(id: string): FishDef | undefined {
        return ContentRegistry.inst.get<FishDef>('fish', id) ?? this._fish.get(id);
    }

    public getAllFish(): FishDef[] {
        const fromReg = ContentRegistry.inst.getAll<FishDef>('fish');
        return fromReg.length > 0 ? fromReg : Array.from(this._fish.values());
    }

    /** 按「河段 × 季节 × 天气 × 节气」筛选当前可钓出的鱼池 */
    public queryFishPool(
        segment: RiverSegmentId,
        season: SeasonId,
        weather: WeatherId,
        solarTermId: string
    ): FishDef[] {
        const pool: FishDef[] = [];
        for (const f of this.getAllFish()) {
            if (!f.riverSegments.includes(segment)) continue;
            if (!f.weather.includes(weather)) continue;
            if (f.solarTerms.length > 0) {
                if (!f.solarTerms.includes(solarTermId)) continue;
            } else if (!f.seasons.includes(season)) {
                continue;
            }
            pool.push(f);
        }
        return pool;
    }

    public getWeapon(id: string): WeaponDef | undefined {
        return ContentRegistry.inst.get<WeaponDef>('weapons', id) ?? this._weapons.get(id);
    }

    public getAllWeapons(): WeaponDef[] {
        const fromReg = ContentRegistry.inst.getAll<WeaponDef>('weapons');
        return fromReg.length > 0 ? fromReg : Array.from(this._weapons.values());
    }

    public getAccelerator(id: string): AcceleratorDef | undefined {
        return ContentRegistry.inst.get<AcceleratorDef>('accelerators', id) ?? this._accelerators.get(id);
    }

    public getAllAccelerators(): AcceleratorDef[] {
        const fromReg = ContentRegistry.inst.getAll<AcceleratorDef>('accelerators');
        return fromReg.length > 0 ? fromReg : Array.from(this._accelerators.values());
    }

    public getAdConfig(): AdConfigFile | null {
        return this._adConfig;
    }

    public getDefenseProtectionDays(): number {
        return this._defenseProtectionDays;
    }

    public getAllDefenseStages(): DefenseStageDef[] {
        const fromReg = ContentRegistry.inst.getAll<DefenseStageDef>('defense_stages');
        const list = fromReg.length > 0 ? fromReg : this._defenseStages;
        return list.slice().sort((a, b) => a.stageNumber - b.stageNumber);
    }

    public getDefenseStage(stageNumber: number): DefenseStageDef | undefined {
        const all = this.getAllDefenseStages();
        if (all.length === 0) return undefined;
        const clamped = Math.max(1, Math.min(all.length, Math.floor(stageNumber)));
        return all.find((s) => s.stageNumber === clamped) ?? all[0];
    }

    public getAllRecipes(): RecipeDef[] {
        const fromReg = ContentRegistry.inst.getAll<RecipeDef>('recipes');
        return fromReg.length > 0 ? fromReg : this._recipes;
    }

    public getAllFestivals(): FestivalEventDef[] {
        const fromReg = ContentRegistry.inst.getAll<FestivalEventDef>('festivals');
        return fromReg.length > 0 ? fromReg : this._festivals;
    }

    /** B-6：纯粹动森派现实公/农历双轨节日判定（2025–2035 离线精准农历表，非现实节日严格隐藏；仅 DebugPanel 可测试覆盖） */
    public getActiveFestival(_solarTermId?: string, now: Date = new Date()): FestivalEventDef | undefined {
        const all = this.getAllFestivals();
        if (this._debugFestivalOverrideId) {
            return all.find((f) => f.id === this._debugFestivalOverrideId);
        }
        const y = now.getFullYear();
        const todayMs = Date.UTC(y, now.getMonth(), now.getDate());
        const dayMs = 24 * 60 * 60 * 1000;
        const inRange = (anchorY: number, m: number, d: number, beforeDays: number, afterDays: number): boolean => {
            const aMs = Date.UTC(anchorY, m - 1, d);
            return todayMs >= aMs - beforeDays * dayMs && todayMs <= aMs + afterDays * dayMs;
        };

        // 1. 圣诞节：每年公历 12 月 23 日 – 12 月 27 日
        if (inRange(y, 12, 25, 2, 2)) {
            return all.find((f) => f.id === 'fest_christmas');
        }

        // 2. 2025–2035 农历正月初一精准公历表（春节：腊月廿八~正月初八；元宵：正月十四~十六）
        const CNY_TABLE: Record<number, [number, number]> = {
            2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13],
            2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8],
        };
        const cny = CNY_TABLE[y];
        if (cny) {
            if (inRange(y, cny[0], cny[1], 3, 7)) return all.find((f) => f.id === 'fest_spring');
            const lanternMs = Date.UTC(y, cny[0] - 1, cny[1]) + 14 * dayMs;
            if (todayMs >= lanternMs - dayMs && todayMs <= lanternMs + dayMs) {
                return all.find((f) => f.id === 'fest_lantern');
            }
        }

        // 3. 2025–2035 农历五月初五（端午：五月初四~初六）
        const DBF_TABLE: Record<number, [number, number]> = {
            2025: [5, 31], 2026: [6, 19], 2027: [6, 9], 2028: [5, 28], 2029: [6, 16],
            2030: [6, 5], 2031: [6, 24], 2032: [6, 12], 2033: [6, 1], 2034: [6, 20], 2035: [6, 10],
        };
        const dbf = DBF_TABLE[y];
        if (dbf && inRange(y, dbf[0], dbf[1], 1, 1)) {
            return all.find((f) => f.id === 'fest_dragonboat');
        }

        // 4. 2025–2035 农历八月十五（中秋：八月十四~十六）
        const MAF_TABLE: Record<number, [number, number]> = {
            2025: [10, 6], 2026: [9, 25], 2027: [9, 15], 2028: [10, 3], 2029: [9, 22],
            2030: [9, 12], 2031: [10, 1], 2032: [9, 19], 2033: [9, 8], 2034: [9, 27], 2035: [9, 16],
        };
        const maf = MAF_TABLE[y];
        if (maf && inRange(y, maf[0], maf[1], 1, 1)) {
            return all.find((f) => f.id === 'fest_midautumn');
        }

        return undefined;
    }

    /** 供 DebugPanel 一键循环切换五大节日临时 Boss 进行测试 */
    public cycleDebugFestival(): FestivalEventDef | null {
        const all = this.getAllFestivals();
        if (all.length === 0) return null;
        if (!this._debugFestivalOverrideId) {
            this._debugFestivalOverrideId = all[0].id;
            return all[0];
        }
        const idx = all.findIndex((f) => f.id === this._debugFestivalOverrideId);
        if (idx + 1 < all.length) {
            this._debugFestivalOverrideId = all[idx + 1].id;
            return all[idx + 1];
        }
        this._debugFestivalOverrideId = null;
        return null;
    }

    public getAllMiniBosses(): MiniBossDef[] {
        const fromReg = ContentRegistry.inst.getAll<MiniBossDef>('minibosses');
        const list = fromReg.length > 0 ? fromReg : this._minibosses;
        return list.slice().sort((a, b) => a.globalStage - b.globalStage);
    }

    public getMiniBossByStage(globalStage: number): MiniBossDef | undefined {
        return this.getAllMiniBosses().find((m) => m.globalStage === globalStage);
    }
}
