/**
 * 《异界小农场 2.0》（V3 第一期升级）：统一静态数据表与版本化存档切片 TypeScript 类型定义
 * 严格对齐 assets/resources/catalogs/ 下的 plants / fish / weapons / accelerators / ad_config
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherId = 'sunny' | 'rainy' | 'snowy';
export type RiverSegmentId = 'upstream_brook' | 'midstream_lotus' | 'downstream_estuary' | 'secret_deep_pool';
export type PlantCategory = 'daily' | 'amphibious' | 'combo';
export type WeaponClass = 'melee' | 'ranged' | 'laser' | 'plant_art';
export type RarityId = 'common' | 'uncommon' | 'rare' | 'solar_limited';

/** V3 四阶品阶：凡品(1-2天) / 灵品(3-4天) / 珍品(5-6天) / 绝品(7-9天) */
export type PlantTier = 'common' | 'spirit' | 'rare' | 'legend';

/** V3 主岛灵脉四档生态 */
export type SpiritQiTierId = 'abundant' | 'steady' | 'deficit' | 'depleted';

/** V3 激励广告标准点位 ID */
export type AdPlacementId =
    | 'ad_dungeon_revive'
    | 'ad_defense_revive'
    | 'ad_defense_bait'
    | 'ad_farm_accelerate'
    | 'ad_qi_emergency'
    | 'ad_altar_reroll'
    | 'ad_shop_heal'
    | 'ad_battle_double'
    | 'ad_merchant_refresh';

export type AdProviderMode = 'mock' | 'taptap' | 'wechat';

/** V3/V10：万物图鉴七大分册 ID（雅居志收录家具，农宝志收录催熟灵宝） */
export type CodexCategoryId = 'plants' | 'fish' | 'recipes' | 'weapons' | 'bosses' | 'decor' | 'tools';

/** V3 第三期：百关塔防 6 阶动态地形 ID */
export type DefenseBiomeId =
    | 'plain_3lane'
    | 'leyline_5lane'
    | 'jade_waterway'
    | 'mist_crag'
    | 'frost_conduit'
    | 'dual_rift_finale';

export type DefenseMobId =
    | 'imp'
    | 'golem'
    | 'fly_ink'
    | 'wall_jumper'
    | 'burrower'
    | 'cart_boar'
    | 'bell_shaman'
    | 'giant_carrier'
    | 'door_shield'
    | 'dew_thief'
    | 'catapult_cart'
    | 'bamboo_archer'
    | 'fire_taoist'
    | 'bomb_ember'
    | 'clock_bomb'
    | 'frost_guard'
    | 'coral_crab'
    | 'kelp_guard'
    | 'pearl_jelly'
    | 'venom_frog'
    | 'star_knight'
    | 'void_phoenix'
    | 'elite'
    | 'boss';

export interface DefenseWaveEntry {
    delay: number;
    kind: DefenseMobId;
    row: number;
    speedFactor?: number;
}

export interface DefenseWavePlan {
    rows: number[];
    fillPool: DefenseMobId[];
    fillAt: number;
    gap: number;
    restBefore?: number;
    spawns?: DefenseWaveEntry[];
}

export interface DefenseStageDef {
    mainline?: {
        scoutHp: number;
        scoutSpeed: number;
        wavePlans?: DefenseWavePlan[];
        waveCounts?: number[];
    };
    id: string;
    stageNumber: number;
    name: string;
    biomeId: DefenseBiomeId;
    biomeName: string;
    activeRows: number[];
    cardSlots: number;
    waves: number;
    hpMult: number;
    speedMult: number;
    monsterPreview: DefenseMobId[];
    waterRows: number[];
    rockCells: [number, number][];
    leylineCells: [number, number][];
    /** 四阶夜雾焦岩：右侧迷雾遮蔽列（如 [6, 7, 8]），种灯笼果/炎椒藤/青玉艾可驱散 */
    fogCols?: number[];
    /** 五阶玄冰导电径：结冰导电行（如 [1, 3]），滑行怪提速，冰雷攻击增伤+额外弹射 */
    iceRows?: number[];
    /** 六阶太虚共鸣星坪：星阵共鸣格，阵眼同种守卫共享攻速与护盾祝福 */
    starCells?: [number, number][];
    /** 本关破阵推荐克制守卫 ID（供战前沙盘提示、广告借卡优先推荐与败北复盘） */
    recommendCards?: string[];
    dualRift: boolean;
    rewardGold: number;
    rewardShards: number;
    firstClearAccelerator: string;
    description: string;
}

export interface DefenseStagesCatalogFile {
    $schema_version: string;
    protectionDays: number;
    totalStages: number;
    stages: DefenseStageDef[];
}

export interface PlantSynergyRule {
    neighborId: string;
    effect: string;
    bonusMult?: number;
    attackSpeedMult?: number;
}

export interface PlantDefenseConfig {
    role: string;
    perennialRegrowSec: number;
    damage?: number;
    attackIntervalSec?: number;
    rangeTiles?: number;
    aoeRadiusTiles?: number;
    knockback?: number;
    slowFactor?: number;
    allyAttackSpeedMult?: number;
    elevationLevel?: number;
    canHitAir?: boolean;
    canStackOn: boolean;
    allowsStackAbove: boolean;
    elevatedBonus?: {
        rangeMult: number;
        canHitAir: boolean;
        immuneGroundMelee: boolean;
    };
    adjacentAura?: string;
    burnDps?: number;
    burnSec?: number;
    wetGround?: boolean;
    chainTargets?: number;
    wetChainTargets?: number;
    synergies: PlantSynergyRule[];
}

export interface PlantDungeonUseConfig {
    type: 'throwable_grenade' | 'portable_turret' | 'throwable_frost_ring' | 'instant_elixir' | 'deployable_cover';
    damage?: number;
    attackIntervalSec?: number;
    durationSec?: number;
    aoeRadiusTiles?: number;
    breaksCrackedWall?: boolean;
    freezeSec?: number;
    restoreMana?: number;
    clearBulletsRadiusTiles?: number;
    blockBulletsSec?: number;
    cooldownSec: number;
    stackLimit: number;
}

export interface PlantWeaponEnchantConfig {
    element: 'fire' | 'frost' | 'lightning' | 'spirit';
    effect: string;
    durationRuns: number;
}

export interface PlantDef {
    id: string;
    name: string;
    category: PlantCategory;
    rarity: RarityId;
    /** V3 品阶（凡/灵/珍/绝），用于催熟道具权限与图鉴分层 */
    tier?: PlantTier;
    seasons: SeasonId[];
    solarTerms: string[];
    /** 1-9 天分级成长天数 */
    growDays: number;
    waterNeed: boolean;
    seedCost: number;
    sellPrice: number;
    harvestCount: [number, number];
    /** V3 收获时反哺主岛灵脉值 */
    qiYield?: number;
    /** V3 是否支持多茬再生（收获后保留根茎回退 1 天） */
    multiHarvest?: boolean;
    /** V3 第二期：随身灵植袋槽位归属（1=凡品保底 / 2=战术灵品 / 3=终极绝品） */
    battleSlot?: 1 | 2 | 3;
    source: string[];
    cookingTags: string[];
    defense: PlantDefenseConfig | null;
    dungeonUse: PlantDungeonUseConfig | null;
    weaponEnchant: PlantWeaponEnchantConfig | null;
    description: string;
}

/** V3 急守催熟道具配置 */
export interface AcceleratorDef {
    id: string;
    name: string;
    scope: 'single' | 'area3x3' | 'all';
    addDays: number;
    instant: boolean;
    /** 允许生效的最高作物阶位（如千年灵泉水仅限 rare 及以下） */
    maxTier: PlantTier;
    ignoreSeasonPenalty: boolean;
    /** true=受单株每日限施 1 次常规肥护栏约束；false=紧急道具可打破单日限制 */
    dailyLimited: boolean;
    buyPrice: number;
    sources: string[];
    description: string;
}

export interface AcceleratorsCatalogFile {
    $schema_version: string;
    accelerators: AcceleratorDef[];
}

/** V3 激励广告点位配置 */
export interface AdPlacementConfig {
    id: AdPlacementId;
    name: string;
    enabled: boolean;
    dailyLimit: number;
    runLimit: number;
    adUnitId: string;
    rewardDesc: string;
}

export interface AdConfigFile {
    $schema_version: string;
    provider: AdProviderMode;
    mockDelayMs: number;
    preloadRetries: number;
    placements: AdPlacementConfig[];
}

export interface RiverSegmentDef {
    id: RiverSegmentId;
    name: string;
    theme: string;
}

export interface FishDef {
    id: string;
    name: string;
    riverSegments: RiverSegmentId[];
    seasons: SeasonId[];
    solarTerms: string[];
    weather: WeatherId[];
    rarity: RarityId;
    difficulty: number;
    catchWindowMs: number;
    sellPrice: number;
    aquariumComfort: number;
    /** V3 第二期：放入鱼缸/荷塘每日产出主岛灵气 */
    aquariumQiDaily?: number;
    defenseBait: { attractsTag: string; holdSec: number } | null;
    soupBuff: { stat: string; value: number; durationRuns: number } | null;
    description: string;
}

export interface WeaponDef {
    artKey?: string;
    id: string;
    name: string;
    class: WeaponClass;
    rarity: RarityId;
    damage: number;
    attackIntervalSec: number;
    manaCost: number;
    rangeTiles: number;
    arcDeg?: number;
    canDestroyBullets?: boolean;
    canReflectBullets?: boolean;
    projectileSpeed?: number;
    projectilesPerShot?: number;
    spreadDeg?: number;
    pierce?: boolean;
    wallBounceCount?: number;
    beamWidthPx?: number;
    chainTargets?: number;
    chainRangeTiles?: number;
    rootChance?: number;
    rootDurationSec?: number;
    lobArc?: boolean;
    aoeRadiusTiles?: number;
    leaveBurnZoneSec?: number;
    critChance: number;
    unlockType: 'starter' | 'blueprint';
    craftGold?: number;
    craftRecipe: { itemId: string; count: number }[];
    recommendedEnchants: string[];
    description: string;
}

export interface PlantsCatalogFile {
    $schema_version: string;
    calendar_rule: {
        yearDays: number;
        seasons: SeasonId[];
        daysPerSeason: number;
        daysPerSolarTerm: number;
    };
    plants: PlantDef[];
}

export interface FishCatalogFile {
    $schema_version: string;
    river_segments: RiverSegmentDef[];
    fish: FishDef[];
}

export interface WeaponsCatalogFile {
    $schema_version: string;
    weapon_classes: WeaponClass[];
    weapons: WeaponDef[];
}

/** 2.0 / V3 纯数据存档切片（严禁序列化任何 Cocos 节点引用） */
export interface FarmPlotSave {
    plotId: number;
    plantId: string | null;
    /** 已完成的整数成长天数 */
    growthDays: number;
    /** V3 浮点成长进度（用于大盛 1.25x / 亏空 0.85x / 枯竭 0.7x 生态倍率） */
    growthProgress?: number;
    wateredOnDay: number;
    /** 今日浇水来源：手动 / 雨天自动润泽 / 金铃灵狐自动浇水（用于精准交互提示） */
    wateredSource?: 'manual' | 'rain' | 'pet';
    /** V3 单株常规肥每日限施 1 次护栏记录 */
    lastFertilizedDay?: number;
    /** V3 节气催生符生效标记：无视换季惩罚 */
    ignoreSeasonPenalty?: boolean;
    /** Phase 3：封印破碎反噬生成的「妖气焦土」，需主角挥锄净化后方可再种 */
    corrupted?: boolean;
}

export interface SpiritQiState {
    /** 0–100 主岛灵脉值 */
    value: number;
    /** 当日累计产出 */
    dailyGain: number;
    /** 当日累计消耗 */
    dailySpend: number;
    /** 上次结算每日衰减的游戏天数 */
    lastSettledDay: number;
    /** 当日是否已解除枯竭预警 */
    emergencyRecoveredDay: number;
}

export interface AdDailyState {
    dayIndex: number;
    dailyCounts: Record<string, number>;
    noAdPass?: boolean;
}

export interface CodexEntryState {
    state: 'locked' | 'heard' | 'unlocked';
    count: number;
    claimedReward?: boolean;
}

export interface DefenseSlotSave {
    gx: number;
    gy: number;
    basePlantId: string;
    stackedPlantId?: string;
}

export interface FishingSaveState {
    rodTier: 1 | 2 | 3 | 4;
    masteryLv: number;
    masteryExp: number;
    dailyCastsLeft: number;
    lastCastDate: string;
    selectedBait: 'none' | 'bait_grain' | 'bait_meat' | 'bait_lotus';
    bestCmByFish?: Record<string, number>;
    riverGoldSpot?: 'upstream_brook' | 'downstream_estuary' | null;
}

export interface IndoorFurnitureSave {
    uid: string;
    furnitureId: string;
    gx: number;
    gy: number;
    flipX?: boolean;
    rot?: 0 | 1 | 2 | 3;
    angleDeg?: number;
}

export interface SaveDataV2 {
    version: number;
    dayIndex: number;
    weather: WeatherId;
    savedRealTimeMs: number;
    gold: number;
    inventory: Record<string, number>;
    codex: {
        plants: string[];
        fish: string[];
        weapons: string[];
    };
    /** V3 字典化图鉴状态底座（供第二期万物图鉴六大分册与未来 DLC 扩展使用） */
    codexV3?: Record<string, Record<string, CodexEntryState>>;
    /** V3 第二期：已领取的图鉴总收集度里程碑百分比（15/30/50/75/100） */
    codexMilestonesClaimed?: number[];
    /** V3 主岛灵脉四档生态切片（0–100） */
    spiritQi?: SpiritQiState;
    /** V3 激励广告每日频次与权益卡状态 */
    adState?: AdDailyState;
    farm: {
        unlockedTier: 1 | 2 | 3;
        clearedObstacleIds: string[];
        plots: FarmPlotSave[];
        /** 与 spiritQi.value 保持同步，兼容既有 UI 与逻辑 */
        auraScore: number;
        toolLevel?: 1 | 2 | 3;
        petAdopted?: boolean;
        petCollarUpgraded?: boolean;
        pondFishIds?: string[];
        /** V10 西岸幽篁竹海与十里桃坞：当日已采摘/挖掘节点 ID 列表与对应游戏日 */
        foragedDay?: number;
        foragedNodeIds?: string[];
    };
    indoor: {
        roomLevel: 1 | 2 | 3;
        comfortScore: number;
        furniture: IndoorFurnitureSave[];
        aquariumFishIds: string[];
        roomMood?: 'day' | 'night';
        lastDailyTeaDate?: string;
        lastDailySeedDate?: string;
        activeDungeonMeal?: { recipeId: string; name: string; buffDesc: string } | null;
        activeDungeonMeals?: { recipeId: string; name: string; buffDesc: string; count?: number }[];
        activeDefenseMeal?: { recipeId: string; name: string; buffDesc: string } | null;
    };
    fishing?: FishingSaveState;
    defense: {
        awakened: boolean;
        sealRepairPct: number;
        altarHp: number;
        lastSettledDay: number;
        slots: DefenseSlotSave[];
        /** V3 第三期：百关塔防进度、选定关卡与 PvZ 选卡卡组 */
        highestClearedStage?: number;
        selectedStage?: number;
        selectedLoadout?: string[];
        loadoutInitialized?: boolean;
        borrowedTrialPlantId?: string | null;
        debugUnlockAllCards?: boolean;
        petAutoDew?: boolean;
        /** Phase 3：主岛镇印灵压(0-100)、告急日、破封减益、丰收灵雨祝福截止日与无尽最高波数 */
        sealPressure?: number;
        sealAlertDay?: number;
        sealBroken?: boolean;
        harvestBlessingUntilDay?: number;
        endlessBestWave?: number;
    };
    dungeon: {
        unlockedWeapons: string[];
        equippedWeapons: [string, string];
        deepestLayer: number;
        highestClearedStage?: number;
        unlockedAnchors?: number[];
        bestStreak?: number;
        grandCleared?: boolean;
        /** V3 第二期：3 槽随身灵植袋配置（[1号槽凡品, 2号槽战术灵品, 3号槽终极绝品]） */
        portableBag?: [string | null, string | null, string | null];
        /** 同洲远征快照（踩归岛阵回主岛时封存本洲神像赐福与副武器，下次续关原样带回；跨洲或阵亡清空） */
        activeSnapshot?: {
            chapter: number;
            nextStage: number;
            buffs: {
                dmgMult: number;
                critBonus: number;
                attackSpeedBonus?: number;
                shieldMaxBonus?: number;
                hpMaxBonus?: number;
                energyMaxBonus?: number;
                damageTakenMult?: number;
                manaCostMult?: number;
                manaRegenMult?: number;
                fireDamageMult?: number;
                lightningDamageMult?: number;
                frostResist?: boolean;
                poisonResist?: boolean;
                roomHeal?: number;
                chestChanceBonus?: number;
                meleeRangeBonus?: number;
                killEnergyBonus?: number;
                extraShot?: number;
                speedBonus?: number;
                bounceCount?: number;
                splashLevel?: number;
                pierceBonus?: number;
                dodgeChargeBonus?: number;
                dodgeCdMult?: number;
            };
            secondaryWeapon: string | null;
            blessingCount: number;
        } | null;
    };
    islands: {
        dockRepaired: boolean;
        unlockedIslands: string[];
        lastVoyageDay?: number;
        lastVoyageDate?: string;
        voyagesToday?: number;
        shipLevel?: number;
        totalVoyages?: number;
    };
    npcFlags: Record<string, number | boolean>;
    settings: {
        bgmVolume: number;
        sfxVolume: number;
        overworldBgmEnabled?: boolean;
        bossBgmEnabled?: boolean;
        defenseBgmEnabled?: boolean;
    };
}

/** V3 第五期：32 道中华全席食谱 */
export type RecipeGroupId = 'home' | 'eight_cuisines' | 'fish_feast' | 'festival';

export interface RecipeDef {
    id: string;
    name: string;
    group: RecipeGroupId;
    ingredients: { itemId: string; count: number }[];
    qiGain: number;
    buffDesc: string;
    description: string;
}

export interface RecipesCatalogFile {
    $schema_version: string;
    totalRecipes: number;
    recipes: RecipeDef[];
}

/** V3 第五期：五大节日临时 Boss 配置 */
export interface FestivalEventDef {
    id: string;
    name: string;
    solarTerms: string[];
    bossKind: string;
    bossName: string;
    dropSeedId: string;
    dropDecorId: string;
    rewardGold: number;
    description: string;
}

export interface FestivalsCatalogFile {
    $schema_version: string;
    festivals: FestivalEventDef[];
}

/** V3 扩展：90 场关底小 Boss 独立称号与词缀配置 */
export interface MiniBossDef {
    id: string;
    globalStage: number;
    chapter: number;
    subStage: number;
    label: string;
    biomeName: string;
    title: string;
    baseKind: string;
    artKey?: string;
    affix: 'none' | 'iron_armor' | 'splitter' | 'mana_drain' | 'thorns';
    affixLabel: string;
    hpMult: number;
    mechanic: string;
    counterTip: string;
    dropHint: string;
}

export interface MiniBossesCatalogFile {
    $schema_version: string;
    totalMiniBosses: number;
    minibosses: MiniBossDef[];
}
