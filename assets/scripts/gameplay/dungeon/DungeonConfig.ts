/**
 * 《异界小农场 2.0》100 关元气骑士式动作地牢 · 数据驱动配置表（1-1 ~ 10-10 十大生态）
 * - 10 大国风生态 × 10 关/大关（1-1 至 10-10，共 100 关）
 * - 6 大 AI 行为原型：rush（突进）、danmaku（弹幕）、shield（护盾反伤）、trail（地形留痕）、blink（潜行瞬移）、summoner（辅助召唤）
 * - 房间类型：combat（掩体战）、blessing（古碑三选一祝福）、chest（机关宝箱）、blacksmith（铁匠武器升阶）、elite_bounty（精英赏金）、mid_boss（X-5 中途首领）、final_boss（X-10 双阶段终极首领）
 */

export type BiomeId =
    | 'bamboo_ruins'
    | 'magma_cavern'
    | 'frost_palace'
    | 'mist_marsh'
    | 'thunder_pagoda'
    | 'rift_altar'
    | 'golden_desert'
    | 'coral_abyss'
    | 'crimson_clocktower'
    | 'celestial_sanctum';

/** V3 第四期：31 关起精英词缀 */
export type EliteAffixId = 'none' | 'iron_armor' | 'splitter' | 'mana_drain' | 'thorns';

export const ELITE_AFFIX_LABELS: Record<EliteAffixId, string> = {
    none: '',
    iron_armor: '霸体铁甲',
    splitter: '分裂妖傀',
    mana_drain: '吸灵妖雾',
    thorns: '反伤荆棘',
};

export type RoomKind =
    | 'combat'
    | 'blessing'
    | 'chest'
    | 'blacksmith'
    | 'elite_bounty'
    | 'mid_boss'
    | 'final_boss';

export type EnemyArchetype = 'rush' | 'danmaku' | 'shield' | 'trail' | 'blink' | 'summoner' | 'sniper';

export type EnemyKind =
    // 第 1 大关：幽篁古墟
    | 'bamboo_imp'
    | 'ink_spirit'
    | 'paper_golem'
    | 'bamboo_archer'
    | 'boss_giant_bamboo'
    | 'boss_stone_spirit'
    // 第 2 大关：丹砂熔窟
    | 'fire_bat'
    | 'magma_turtle'
    | 'fire_taoist'
    | 'boss_magma_furnace'
    | 'boss_magma_wyrm'
    // 第 3 大关：寒玉冰宫
    | 'ice_prism'
    | 'snow_puppet'
    | 'frost_mirror_guard'
    | 'boss_frost_crane'
    | 'boss_frost_turtle'
    // 第 4 大关：墨瘴泽渊
    | 'venom_frog'
    | 'miasma_flower'
    | 'shadow_ink_assassin'
    | 'boss_ink_lotus'
    | 'boss_ghost_spider'
    // 第 5 大关：雷纹古塔
    | 'thunder_drummer'
    | 'bronze_guardian'
    | 'arc_sparrow'
    | 'boss_thunder_lion'
    | 'boss_thunder_lord'
    // 第 6 大关：裂隙天坛
    | 'rift_walker'
    | 'star_puppet'
    | 'mana_eater'
    | 'boss_twin_melee'
    | 'boss_twin_ranged'
    | 'boss_rift_overlord'
    // 第 7 大关：流沙金墟
    | 'sand_scorpion'
    | 'dune_wraith'
    | 'sun_scarab'
    | 'boss_sand_emperor'
    // 第 8 大关：沧溟龙宫
    | 'coral_crab'
    | 'pearl_jelly'
    | 'kelp_guard'
    | 'boss_abyss_dragon'
    // 第 9 大关：赤铜机关城
    | 'gear_hound'
    | 'lantern_drone'
    | 'clock_knight'
    | 'boss_bronze_titan'
    // 第 10 大关：太虚星宫
    | 'star_knight'
    | 'void_phoenix'
    | 'astral_orb'
    | 'boss_star_emperor'
    // V3 第五期：五大节日临时 Boss
    | 'boss_fest_nian'
    | 'boss_fest_lantern'
    | 'boss_fest_dragonboat'
    | 'boss_fest_moon_rabbit'
    | 'boss_fest_christmas_deer'
    // 阶段 C：2-10 洲 9 只战术职能小怪（自爆/治疗/炮台）+ 7-10 洲 4 位独立 X-5 中 Boss
    | 'bomb_ember'
    | 'frost_priest'
    | 'venom_totem'
    | 'spark_orb'
    | 'rift_priest'
    | 'sand_obelisk'
    | 'coral_healer'
    | 'clock_bomb'
    | 'star_priest'
    | 'boss_ch7_mid_scarab'
    | 'boss_ch8_mid_kelp'
    | 'boss_ch9_mid_clock'
    | 'boss_ch10_mid_star';

export interface BiomeDef {
    chapter: number; // 1..6
    id: BiomeId;
    name: string;
    subtitle: string;
    implemented: boolean;
    floorRgb: [number, number, number];
    borderRgb: [number, number, number];
    runeRgb: [number, number, number];
    bgTintRgb: [number, number, number];
    hazardDesc: string;
    midBossName: string;
    finalBossName: string;
}

export interface EnemyStatDef {
    kind: EnemyKind;
    name: string;
    archetype: EnemyArchetype;
    isBoss: boolean;
    baseHp: number;
    radius: number;
    speed: number;
    fireCd: number;
    contactDmg: number;
    spritePrefix: string;
    spriteW: number;
    spriteH: number;
    frameSec: number;
    tintRgb?: [number, number, number];
    goldReward: number;
}

export interface BlessingDef {
    id: string;
    name: string;
    desc: string;
    tag: string;
}

export interface StageConfig {
    globalStage: number; // 1..100
    chapter: number;     // 1..10
    subStage: number;    // 1..10
    label: string;       // e.g. '1-1', '4-10'
    biome: BiomeDef;
    roomKind: RoomKind;
    hpMult: number;
    pillars: [number, number][];
    hasCrackedWall: boolean;
    spikeCount: number;
    magmaInterval: number; // 0 = disabled
    jarCount: number;
    hasIceFloor: boolean;
    frostWindInterval: number; // 0 = disabled
    hasMistFog: boolean;
    poisonPoolCount: number;
    copperPillarCount: number;
    hasReflectWalls: boolean;
    riftVortexCount: number;
    hasSealRing: boolean;
    spawns: { kind: EnemyKind; x: number; y: number; elite?: boolean }[];
}

export const DUNGEON_TOTAL_STAGES = 100;
export const DUNGEON_IMPLEMENTED_MAX_STAGE = 100;

export const WEAPON_TIER_NAMES = ['凡铁', '青灵', '玄玉', '天罡'] as const;
export const WEAPON_TIER_MULT = [1.0, 1.24, 1.52, 1.85] as const;
export const WEAPON_TIER_UPGRADE_COST = [35, 65, 100] as const;

export const DUNGEON_BIOMES: readonly BiomeDef[] = [
    {
        chapter: 1,
        id: 'bamboo_ruins',
        name: '幽篁古墟',
        subtitle: '1-1 ~ 1-10 · 石柱掩体与枯竹刺',
        implemented: true,
        floorRgb: [36, 56, 52],
        borderRgb: [96, 152, 138],
        runeRgb: [72, 122, 108],
        bgTintRgb: [18, 32, 30],
        hazardDesc: '石柱掩体 / 枯竹刺陷阱 / 北墙裂纹密室',
        midBossName: '巨竹妖王',
        finalBossName: '古墟石灵',
    },
    {
        chapter: 2,
        id: 'magma_cavern',
        name: '丹砂熔窟',
        subtitle: '2-1 ~ 2-10 · 熔岩火圈与火药陶罐',
        implemented: true,
        floorRgb: [58, 30, 26],
        borderRgb: [212, 108, 62],
        runeRgb: [168, 72, 42],
        bgTintRgb: [32, 16, 14],
        hazardDesc: '周期熔岩火圈 / 爆裂火药陶罐 / 火符路径',
        midBossName: '赤焰炉灵',
        finalBossName: '丹砂火蛟',
    },
    {
        chapter: 3,
        id: 'frost_palace',
        name: '寒玉冰宫',
        subtitle: '3-1 ~ 3-10 · 滑冰砖与极寒霜风',
        implemented: true,
        floorRgb: [28, 52, 68],
        borderRgb: [122, 206, 232],
        runeRgb: [86, 152, 186],
        bgTintRgb: [14, 26, 36],
        hazardDesc: '惯性滑冰面 / 周期霜风减速（鱼汤免疫）/ 冰墙',
        midBossName: '玄冰鹤使',
        finalBossName: '寒玉玄龟',
    },
    {
        chapter: 4,
        id: 'mist_marsh',
        name: '墨瘴泽渊',
        subtitle: '4-1 ~ 4-10 · 暗紫瘴雾与驱雾古灯',
        implemented: true,
        floorRgb: [36, 30, 48],
        borderRgb: [152, 120, 198],
        runeRgb: [112, 86, 148],
        bgTintRgb: [18, 16, 28],
        hazardDesc: '瘴雾遮罩（点亮 2 盏古灯驱雾）/ 毒沼泥潭',
        midBossName: '百目墨莲',
        finalBossName: '幽泽鬼面蛛',
    },
    {
        chapter: 5,
        id: 'thunder_pagoda',
        name: '雷纹古塔',
        subtitle: '5-1 ~ 5-10 · 导电铜雷柱与反射壁',
        implemented: true,
        floorRgb: [46, 40, 26],
        borderRgb: [232, 194, 84],
        runeRgb: [176, 144, 62],
        bgTintRgb: [26, 22, 14],
        hazardDesc: '定时放电铜雷柱 / 八卦反射壁 / 避雷针电网',
        midBossName: '镇塔雷狮',
        finalBossName: '九霄雷公傀',
    },
    {
        chapter: 6,
        id: 'rift_altar',
        name: '裂隙天坛',
        subtitle: '6-1 ~ 6-10 · 时空裂隙与三系终主',
        implemented: true,
        floorRgb: [22, 40, 44],
        borderRgb: [92, 232, 196],
        runeRgb: [64, 168, 146],
        bgTintRgb: [12, 22, 26],
        hazardDesc: '时空裂隙旋涡 / 旋转灵气封阵 / 三系终主',
        midBossName: '双生界卫',
        finalBossName: '古渊裂隙之主',
    },
    {
        chapter: 7,
        id: 'golden_desert',
        name: '流沙金墟',
        subtitle: '7-1 ~ 7-10 · 炽热流沙与金甲傀阵',
        implemented: true,
        floorRgb: [72, 54, 30],
        borderRgb: [232, 184, 86],
        runeRgb: [192, 144, 58],
        bgTintRgb: [36, 26, 14],
        hazardDesc: '炽热流沙减速 / 烈阳火圈（推荐清心苦瓜汤/雷火薯破甲）',
        midBossName: '烈阳金龟将',
        finalBossName: '沙海金王',
    },
    {
        chapter: 8,
        id: 'coral_abyss',
        name: '沧溟龙宫',
        subtitle: '8-1 ~ 8-10 · 深海暗流与龙宫妖潮',
        implemented: true,
        floorRgb: [18, 48, 62],
        borderRgb: [74, 210, 214],
        runeRgb: [52, 154, 168],
        bgTintRgb: [10, 24, 34],
        hazardDesc: '深海暗流推力 / 吸灵海雾（推荐松江鲈鱼脍减耗蓝）',
        midBossName: '玄藻海将',
        finalBossName: '沧溟古蛟',
    },
    {
        chapter: 9,
        id: 'crimson_clocktower',
        name: '赤铜机关城',
        subtitle: '9-1 ~ 9-10 · 齿轮雷阵与铜甲反伤',
        implemented: true,
        floorRgb: [56, 30, 28],
        borderRgb: [224, 122, 74],
        runeRgb: [176, 86, 52],
        bgTintRgb: [28, 16, 14],
        hazardDesc: '赤铜放电齿轮 / 荆棘反伤阵（推荐冬瓜盾/爆米花炮远程破局）',
        midBossName: '天工赤铜卫',
        finalBossName: '赤铜巨像',
    },
    {
        chapter: 10,
        id: 'celestial_sanctum',
        name: '太虚星宫',
        subtitle: '10-1 ~ 10-10 · 星穹终局与三阶星帝',
        implemented: true,
        floorRgb: [24, 26, 52],
        borderRgb: [246, 212, 118],
        runeRgb: [148, 126, 224],
        bgTintRgb: [12, 14, 30],
        hazardDesc: '星穹高耗蓝领域 / 裂隙星陨（推荐3号槽绝品清屏 + 满配鱼菜灵膳）',
        midBossName: '星辉天将',
        finalBossName: '太虚星帝',
    },
] as const;

export const ENEMY_STATS: Record<EnemyKind, EnemyStatDef> = {
    // ===== 第 1 大关：幽篁古墟 =====
    bamboo_imp: {
        kind: 'bamboo_imp',
        name: '竹精',
        archetype: 'rush',
        isBoss: false,
        baseHp: 38,
        radius: 18,
        speed: 122,
        fireCd: 99,
        contactDmg: 10,
        spritePrefix: 'mob_ch1_bamboo_imp',
        spriteW: 54,
        spriteH: 56,
        frameSec: 0.14,
        goldReward: 8,
    },
    ink_spirit: {
        kind: 'ink_spirit',
        name: '墨灵',
        archetype: 'danmaku',
        isBoss: false,
        baseHp: 46,
        radius: 20,
        speed: 68,
        fireCd: 1.55,
        contactDmg: 9,
        spritePrefix: 'mob_ch1_ink_spirit',
        spriteW: 62,
        spriteH: 56,
        frameSec: 0.13,
        goldReward: 10,
    },
    paper_golem: {
        kind: 'paper_golem',
        name: '符纸傀儡',
        archetype: 'shield',
        isBoss: false,
        baseHp: 74,
        radius: 24,
        speed: 74,
        fireCd: 2.1,
        contactDmg: 12,
        spritePrefix: 'mob_ch1_paper_golem',
        spriteW: 68,
        spriteH: 70,
        frameSec: 0.2,
        goldReward: 13,
    },
    bamboo_archer: {
        kind: 'bamboo_archer',
        name: '竹影射手',
        archetype: 'sniper',
        isBoss: false,
        baseHp: 38,
        radius: 20,
        speed: 88,
        fireCd: 2.3,
        contactDmg: 1,
        spritePrefix: 'mob_ch1_bamboo_archer',
        spriteW: 62,
        spriteH: 64,
        frameSec: 0.22,
        goldReward: 8,
    },
    boss_giant_bamboo: {
        kind: 'boss_giant_bamboo',
        name: '巨竹妖王',
        archetype: 'rush',
        isBoss: true,
        baseHp: 240,
        radius: 38,
        speed: 86,
        fireCd: 1.8,
        contactDmg: 14,
        spritePrefix: 'boss_ch1_giant_bamboo',
        spriteW: 94,
        spriteH: 98,
        frameSec: 0.16,
        tintRgb: [248, 224, 132],
        goldReward: 55,
    },
    boss_stone_spirit: {
        kind: 'boss_stone_spirit',
        name: '古墟石灵',
        archetype: 'danmaku',
        isBoss: true,
        baseHp: 340,
        radius: 44,
        speed: 68,
        fireCd: 1.45,
        contactDmg: 16,
        spritePrefix: 'boss_ch1_stone_spirit',
        spriteW: 106,
        spriteH: 108,
        frameSec: 0.2,
        goldReward: 95,
    },

    // ===== 第 2 大关：丹砂熔窟 =====
    fire_bat: {
        kind: 'fire_bat',
        name: '赤炎蝙蝠',
        archetype: 'rush',
        isBoss: false,
        baseHp: 48,
        radius: 19,
        speed: 148,
        fireCd: 2.2,
        contactDmg: 11,
        spritePrefix: 'mob_ch2_fire_bat',
        spriteW: 60,
        spriteH: 54,
        frameSec: 0.1,
        tintRgb: [255, 132, 92],
        goldReward: 11,
    },
    magma_turtle: {
        kind: 'magma_turtle',
        name: '熔岩龟',
        archetype: 'shield',
        isBoss: false,
        baseHp: 96,
        radius: 25,
        speed: 62,
        fireCd: 2.4,
        contactDmg: 13,
        spritePrefix: 'mob_ch2_magma_turtle',
        spriteW: 70,
        spriteH: 66,
        frameSec: 0.22,
        tintRgb: [255, 148, 102],
        goldReward: 15,
    },
    fire_taoist: {
        kind: 'fire_taoist',
        name: '火符道童',
        archetype: 'trail',
        isBoss: false,
        baseHp: 64,
        radius: 21,
        speed: 106,
        fireCd: 1.75,
        contactDmg: 11,
        spritePrefix: 'mob_ch2_fire_taoist',
        spriteW: 62,
        spriteH: 64,
        frameSec: 0.15,
        tintRgb: [255, 166, 98],
        goldReward: 14,
    },
    boss_magma_furnace: {
        kind: 'boss_magma_furnace',
        name: '赤焰炉灵',
        archetype: 'danmaku',
        isBoss: true,
        baseHp: 390,
        radius: 40,
        speed: 44,
        fireCd: 1.35,
        contactDmg: 16,
        spritePrefix: 'boss_ch2_magma_furnace',
        spriteW: 98,
        spriteH: 100,
        frameSec: 0.18,
        tintRgb: [255, 120, 74],
        goldReward: 75,
    },
    boss_magma_wyrm: {
        kind: 'boss_magma_wyrm',
        name: '丹砂火蛟',
        archetype: 'trail',
        isBoss: true,
        baseHp: 520,
        radius: 46,
        speed: 96,
        fireCd: 1.4,
        contactDmg: 18,
        spritePrefix: 'boss_ch2_magma_wyrm',
        spriteW: 112,
        spriteH: 112,
        frameSec: 0.16,
        tintRgb: [255, 114, 78],
        goldReward: 140,
    },

    // ===== 第 3 大关：寒玉冰宫 =====
    ice_prism: {
        kind: 'ice_prism',
        name: '冰棱妖',
        archetype: 'danmaku',
        isBoss: false,
        baseHp: 56,
        radius: 20,
        speed: 78,
        fireCd: 1.5,
        contactDmg: 11,
        spritePrefix: 'mob_ch3_ice_prism',
        spriteW: 62,
        spriteH: 58,
        frameSec: 0.13,
        tintRgb: [132, 228, 255],
        goldReward: 14,
    },
    snow_puppet: {
        kind: 'snow_puppet',
        name: '雪绒傀',
        archetype: 'trail',
        isBoss: false,
        baseHp: 68,
        radius: 22,
        speed: 112,
        fireCd: 2.3,
        contactDmg: 12,
        spritePrefix: 'mob_ch3_snow_puppet',
        spriteW: 60,
        spriteH: 62,
        frameSec: 0.16,
        tintRgb: [204, 240, 255],
        goldReward: 15,
    },
    frost_mirror_guard: {
        kind: 'frost_mirror_guard',
        name: '寒镜侍',
        archetype: 'shield',
        isBoss: false,
        baseHp: 98,
        radius: 25,
        speed: 72,
        fireCd: 1.9,
        contactDmg: 14,
        spritePrefix: 'mob_ch3_frost_guard',
        spriteW: 72,
        spriteH: 74,
        frameSec: 0.2,
        tintRgb: [148, 212, 255],
        goldReward: 18,
    },
    boss_frost_crane: {
        kind: 'boss_frost_crane',
        name: '玄冰鹤使',
        archetype: 'blink',
        isBoss: true,
        baseHp: 430,
        radius: 38,
        speed: 92,
        fireCd: 1.45,
        contactDmg: 16,
        spritePrefix: 'boss_ch3_frost_crane',
        spriteW: 102,
        spriteH: 94,
        frameSec: 0.12,
        tintRgb: [150, 234, 255],
        goldReward: 105,
    },
    boss_frost_turtle: {
        kind: 'boss_frost_turtle',
        name: '寒玉玄龟',
        archetype: 'shield',
        isBoss: true,
        baseHp: 580,
        radius: 48,
        speed: 58,
        fireCd: 1.55,
        contactDmg: 19,
        spritePrefix: 'boss_ch3_frost_turtle',
        spriteW: 114,
        spriteH: 112,
        frameSec: 0.2,
        tintRgb: [122, 218, 255],
        goldReward: 175,
    },

    // ===== 第 4 大关：墨瘴泽渊 =====
    venom_frog: {
        kind: 'venom_frog',
        name: '毒蛙精',
        archetype: 'trail',
        isBoss: false,
        baseHp: 74,
        radius: 22,
        speed: 96,
        fireCd: 1.95,
        contactDmg: 13,
        spritePrefix: 'mob_ch4_venom_frog',
        spriteW: 66,
        spriteH: 62,
        frameSec: 0.16,
        tintRgb: [128, 234, 152],
        goldReward: 17,
    },
    miasma_flower: {
        kind: 'miasma_flower',
        name: '瘴雾花',
        archetype: 'summoner',
        isBoss: false,
        baseHp: 82,
        radius: 24,
        speed: 18,
        fireCd: 1.85,
        contactDmg: 12,
        spritePrefix: 'mob_ch4_miasma_flower',
        spriteW: 68,
        spriteH: 68,
        frameSec: 0.22,
        tintRgb: [198, 134, 255],
        goldReward: 18,
    },
    shadow_ink_assassin: {
        kind: 'shadow_ink_assassin',
        name: '影墨刺客',
        archetype: 'blink',
        isBoss: false,
        baseHp: 64,
        radius: 20,
        speed: 138,
        fireCd: 1.65,
        contactDmg: 15,
        spritePrefix: 'mob_ch4_shadow_assassin',
        spriteW: 64,
        spriteH: 66,
        frameSec: 0.12,
        tintRgb: [172, 138, 236],
        goldReward: 20,
    },
    boss_ink_lotus: {
        kind: 'boss_ink_lotus',
        name: '百目墨莲',
        archetype: 'summoner',
        isBoss: true,
        baseHp: 490,
        radius: 44,
        speed: 16,
        fireCd: 1.35,
        contactDmg: 17,
        spritePrefix: 'boss_ch4_ink_lotus',
        spriteW: 108,
        spriteH: 108,
        frameSec: 0.18,
        tintRgb: [194, 126, 255],
        goldReward: 135,
    },
    boss_ghost_spider: {
        kind: 'boss_ghost_spider',
        name: '幽泽鬼面蛛',
        archetype: 'blink',
        isBoss: true,
        baseHp: 640,
        radius: 46,
        speed: 104,
        fireCd: 1.4,
        contactDmg: 20,
        spritePrefix: 'boss_ch4_ghost_spider',
        spriteW: 116,
        spriteH: 112,
        frameSec: 0.15,
        tintRgb: [182, 118, 246],
        goldReward: 220,
    },

    // ===== 第 5 大关：雷纹古塔 =====
    thunder_drummer: {
        kind: 'thunder_drummer',
        name: '雷鼓童子',
        archetype: 'summoner',
        isBoss: false,
        baseHp: 82,
        radius: 22,
        speed: 64,
        fireCd: 2.05,
        contactDmg: 13,
        spritePrefix: 'mob_ch5_thunder_drummer',
        spriteW: 64,
        spriteH: 66,
        frameSec: 0.16,
        tintRgb: [255, 228, 108],
        goldReward: 21,
    },
    bronze_guardian: {
        kind: 'bronze_guardian',
        name: '铜甲力士',
        archetype: 'shield',
        isBoss: false,
        baseHp: 118,
        radius: 26,
        speed: 82,
        fireCd: 2.2,
        contactDmg: 16,
        spritePrefix: 'mob_ch5_bronze_guardian',
        spriteW: 74,
        spriteH: 76,
        frameSec: 0.19,
        tintRgb: [242, 196, 98],
        goldReward: 24,
    },
    arc_sparrow: {
        kind: 'arc_sparrow',
        name: '电弧灵雀',
        archetype: 'danmaku',
        isBoss: false,
        baseHp: 68,
        radius: 19,
        speed: 144,
        fireCd: 1.45,
        contactDmg: 13,
        spritePrefix: 'mob_ch5_arc_sparrow',
        spriteW: 62,
        spriteH: 56,
        frameSec: 0.1,
        tintRgb: [255, 238, 134],
        goldReward: 20,
    },
    boss_thunder_lion: {
        kind: 'boss_thunder_lion',
        name: '镇塔雷狮',
        archetype: 'rush',
        isBoss: true,
        baseHp: 560,
        radius: 44,
        speed: 98,
        fireCd: 1.45,
        contactDmg: 19,
        spritePrefix: 'boss_ch5_thunder_lion',
        spriteW: 108,
        spriteH: 106,
        frameSec: 0.14,
        tintRgb: [255, 218, 96],
        goldReward: 170,
    },
    boss_thunder_lord: {
        kind: 'boss_thunder_lord',
        name: '九霄雷公傀',
        archetype: 'summoner',
        isBoss: true,
        baseHp: 720,
        radius: 48,
        speed: 62,
        fireCd: 1.4,
        contactDmg: 21,
        spritePrefix: 'boss_ch5_thunder_lord',
        spriteW: 118,
        spriteH: 118,
        frameSec: 0.17,
        tintRgb: [255, 224, 102],
        goldReward: 260,
    },

    // ===== 第 6 大关：裂隙天坛 =====
    rift_walker: {
        kind: 'rift_walker',
        name: '裂隙行者',
        archetype: 'blink',
        isBoss: false,
        baseHp: 88,
        radius: 21,
        speed: 116,
        fireCd: 1.65,
        contactDmg: 15,
        spritePrefix: 'mob_ch6_rift_walker',
        spriteW: 66,
        spriteH: 68,
        frameSec: 0.12,
        tintRgb: [108, 246, 214],
        goldReward: 25,
    },
    star_puppet: {
        kind: 'star_puppet',
        name: '星辉法傀',
        archetype: 'summoner',
        isBoss: false,
        baseHp: 106,
        radius: 24,
        speed: 58,
        fireCd: 1.9,
        contactDmg: 14,
        spritePrefix: 'mob_ch6_star_puppet',
        spriteW: 72,
        spriteH: 74,
        frameSec: 0.18,
        tintRgb: [148, 248, 232],
        goldReward: 27,
    },
    mana_eater: {
        kind: 'mana_eater',
        name: '噬灵魔',
        archetype: 'rush',
        isBoss: false,
        baseHp: 94,
        radius: 22,
        speed: 132,
        fireCd: 1.8,
        contactDmg: 16,
        spritePrefix: 'mob_ch6_mana_eater',
        spriteW: 68,
        spriteH: 64,
        frameSec: 0.13,
        tintRgb: [132, 224, 244],
        goldReward: 26,
    },
    boss_twin_melee: {
        kind: 'boss_twin_melee',
        name: '界卫·曜刃',
        archetype: 'rush',
        isBoss: true,
        baseHp: 390,
        radius: 38,
        speed: 122,
        fireCd: 1.5,
        contactDmg: 20,
        spritePrefix: 'boss_ch6_twin_melee',
        spriteW: 96,
        spriteH: 96,
        frameSec: 0.12,
        tintRgb: [255, 168, 118],
        goldReward: 120,
    },
    boss_twin_ranged: {
        kind: 'boss_twin_ranged',
        name: '界卫·玄枢',
        archetype: 'danmaku',
        isBoss: true,
        baseHp: 370,
        radius: 38,
        speed: 74,
        fireCd: 1.25,
        contactDmg: 17,
        spritePrefix: 'boss_ch6_twin_ranged',
        spriteW: 96,
        spriteH: 92,
        frameSec: 0.12,
        tintRgb: [112, 248, 226],
        goldReward: 120,
    },
    boss_rift_overlord: {
        kind: 'boss_rift_overlord',
        name: '古渊裂隙之主',
        archetype: 'summoner',
        isBoss: true,
        baseHp: 880,
        radius: 52,
        speed: 74,
        fireCd: 1.25,
        contactDmg: 22,
        spritePrefix: 'boss_ch6_rift_overlord',
        spriteW: 128,
        spriteH: 126,
        frameSec: 0.16,
        tintRgb: [118, 252, 218],
        goldReward: 380,
    },
    // ===== 第 7 大关：流沙金墟 =====
    sand_scorpion: {
        kind: 'sand_scorpion', name: '流沙金蝎', archetype: 'rush', isBoss: false,
        baseHp: 112, radius: 22, speed: 128, fireCd: 1.9, contactDmg: 15,
        spritePrefix: 'mob_ch7_sand_scorpion', spriteW: 66, spriteH: 66, frameSec: 0.16, goldReward: 18,
    },
    dune_wraith: {
        kind: 'dune_wraith', name: '沙尘魅灵', archetype: 'blink', isBoss: false,
        baseHp: 98, radius: 21, speed: 110, fireCd: 1.45, contactDmg: 14,
        spritePrefix: 'mob_ch7_dune_wraith', spriteW: 66, spriteH: 66, frameSec: 0.16, goldReward: 19,
    },
    sun_scarab: {
        kind: 'sun_scarab', name: '烈阳金龟', archetype: 'shield', isBoss: false,
        baseHp: 148, radius: 25, speed: 82, fireCd: 1.85, contactDmg: 16,
        spritePrefix: 'mob_ch7_sun_scarab', spriteW: 70, spriteH: 70, frameSec: 0.18, goldReward: 22,
    },
    boss_sand_emperor: {
        kind: 'boss_sand_emperor', name: '沙海金王', archetype: 'danmaku', isBoss: true,
        baseHp: 980, radius: 38, speed: 96, fireCd: 1.15, contactDmg: 22,
        spritePrefix: 'boss_ch7_sand_emperor', spriteW: 128, spriteH: 128, frameSec: 0.2, goldReward: 140,
    },
    // ===== 第 8 大关：沧溟龙宫 =====
    coral_crab: {
        kind: 'coral_crab', name: '珊瑚铁蟹', archetype: 'shield', isBoss: false,
        baseHp: 162, radius: 25, speed: 88, fireCd: 1.75, contactDmg: 17,
        spritePrefix: 'mob_ch8_coral_crab', spriteW: 70, spriteH: 70, frameSec: 0.18, goldReward: 22,
    },
    pearl_jelly: {
        kind: 'pearl_jelly', name: '沧溟灵母', archetype: 'danmaku', isBoss: false,
        baseHp: 118, radius: 22, speed: 78, fireCd: 1.35, contactDmg: 15,
        spritePrefix: 'mob_ch8_pearl_jelly', spriteW: 66, spriteH: 66, frameSec: 0.15, goldReward: 21,
    },
    kelp_guard: {
        kind: 'kelp_guard', name: '玄藻海卫', archetype: 'rush', isBoss: false,
        baseHp: 138, radius: 23, speed: 122, fireCd: 1.6, contactDmg: 18,
        spritePrefix: 'mob_ch8_kelp_guard', spriteW: 68, spriteH: 68, frameSec: 0.16, goldReward: 23,
    },
    boss_abyss_dragon: {
        kind: 'boss_abyss_dragon', name: '沧溟古蛟', archetype: 'summoner', isBoss: true,
        baseHp: 1180, radius: 40, speed: 102, fireCd: 1.08, contactDmg: 24,
        spritePrefix: 'boss_ch8_abyss_dragon', spriteW: 132, spriteH: 132, frameSec: 0.2, goldReward: 165,
    },
    // ===== 第 9 大关：赤铜机关城 =====
    gear_hound: {
        kind: 'gear_hound', name: '机关铜犬', archetype: 'rush', isBoss: false,
        baseHp: 148, radius: 22, speed: 142, fireCd: 1.65, contactDmg: 19,
        spritePrefix: 'mob_ch9_gear_hound', spriteW: 68, spriteH: 68, frameSec: 0.14, goldReward: 24,
    },
    lantern_drone: {
        kind: 'lantern_drone', name: '天工灯傀', archetype: 'sniper', isBoss: false,
        baseHp: 132, radius: 22, speed: 94, fireCd: 1.4, contactDmg: 16,
        spritePrefix: 'mob_ch9_lantern_drone', spriteW: 66, spriteH: 66, frameSec: 0.16, goldReward: 24,
    },
    clock_knight: {
        kind: 'clock_knight', name: '赤铜卫傀', archetype: 'shield', isBoss: false,
        baseHp: 196, radius: 26, speed: 86, fireCd: 1.55, contactDmg: 20,
        spritePrefix: 'mob_ch9_clock_knight', spriteW: 72, spriteH: 72, frameSec: 0.18, goldReward: 28,
    },
    boss_bronze_titan: {
        kind: 'boss_bronze_titan', name: '赤铜巨像', archetype: 'shield', isBoss: true,
        baseHp: 1420, radius: 42, speed: 92, fireCd: 1.02, contactDmg: 26,
        spritePrefix: 'boss_ch9_bronze_titan', spriteW: 136, spriteH: 136, frameSec: 0.2, goldReward: 195,
    },
    // ===== 第 10 大关：太虚星宫 =====
    star_knight: {
        kind: 'star_knight', name: '星辉天卫', archetype: 'rush', isBoss: false,
        baseHp: 182, radius: 24, speed: 136, fireCd: 1.45, contactDmg: 22,
        spritePrefix: 'mob_ch10_star_knight', spriteW: 70, spriteH: 70, frameSec: 0.15, goldReward: 28,
    },
    void_phoenix: {
        kind: 'void_phoenix', name: '太虚灵鸾', archetype: 'blink', isBoss: false,
        baseHp: 164, radius: 23, speed: 126, fireCd: 1.25, contactDmg: 20,
        spritePrefix: 'mob_ch10_void_phoenix', spriteW: 70, spriteH: 70, frameSec: 0.15, goldReward: 29,
    },
    astral_orb: {
        kind: 'astral_orb', name: '星穹魔瞳', archetype: 'danmaku', isBoss: false,
        baseHp: 175, radius: 24, speed: 88, fireCd: 1.2, contactDmg: 20,
        spritePrefix: 'mob_ch10_astral_orb', spriteW: 68, spriteH: 68, frameSec: 0.16, goldReward: 30,
    },
    boss_star_emperor: {
        kind: 'boss_star_emperor', name: '太虚星帝', archetype: 'summoner', isBoss: true,
        baseHp: 1850, radius: 44, speed: 108, fireCd: 0.94, contactDmg: 28,
        spritePrefix: 'boss_ch10_star_emperor', spriteW: 142, spriteH: 142, frameSec: 0.2, goldReward: 280,
    },
    // ===== V3 第五期：五大节日临时 Boss =====
    boss_fest_nian: {
        kind: 'boss_fest_nian', name: '赤炎年兽(节日)', archetype: 'rush', isBoss: true,
        baseHp: 880, radius: 40, speed: 112, fireCd: 1.05, contactDmg: 22,
        spritePrefix: 'boss_fest_nian', spriteW: 136, spriteH: 136, frameSec: 0.2, goldReward: 220,
    },
    boss_fest_lantern: {
        kind: 'boss_fest_lantern', name: '百面走马灯妖(节日)', archetype: 'danmaku', isBoss: true,
        baseHp: 860, radius: 40, speed: 94, fireCd: 0.98, contactDmg: 20,
        spritePrefix: 'boss_fest_lantern', spriteW: 136, spriteH: 136, frameSec: 0.2, goldReward: 220,
    },
    boss_fest_dragonboat: {
        kind: 'boss_fest_dragonboat', name: '江底青鳞蛟(节日)', archetype: 'summoner', isBoss: true,
        baseHp: 940, radius: 42, speed: 104, fireCd: 1.02, contactDmg: 22,
        spritePrefix: 'boss_fest_dragonboat', spriteW: 140, spriteH: 140, frameSec: 0.2, goldReward: 240,
    },
    boss_fest_moon_rabbit: {
        kind: 'boss_fest_moon_rabbit', name: '广寒玉兔机甲(节日)', archetype: 'sniper', isBoss: true,
        baseHp: 980, radius: 40, speed: 108, fireCd: 0.95, contactDmg: 22,
        spritePrefix: 'boss_fest_moon_rabbit', spriteW: 138, spriteH: 138, frameSec: 0.2, goldReward: 260,
    },
    boss_fest_christmas_deer: {
        kind: 'boss_fest_christmas_deer', name: '雪橇麋鹿魔王(节日)', archetype: 'danmaku', isBoss: true,
        baseHp: 1120, radius: 42, speed: 110, fireCd: 0.92, contactDmg: 24,
        spritePrefix: 'boss_fest_christmas_deer', spriteW: 142, spriteH: 142, frameSec: 0.2, goldReward: 300,
    },
    // ===== 阶段 C：2-10 洲 9 只战术职能小怪 + 7-10 洲 4 位独立中 Boss =====
    bomb_ember: {
        kind: 'bomb_ember', name: '爆炎火灵', archetype: 'rush', isBoss: false,
        baseHp: 62, radius: 22, speed: 128, fireCd: 1.8, contactDmg: 16,
        spritePrefix: 'mob_ch2_bomb_ember', spriteW: 64, spriteH: 64, frameSec: 0.16, goldReward: 12,
    },
    frost_priest: {
        kind: 'frost_priest', name: '冰莲祭司', archetype: 'summoner', isBoss: false,
        baseHp: 88, radius: 23, speed: 78, fireCd: 2.3, contactDmg: 10,
        spritePrefix: 'mob_ch3_frost_priest', spriteW: 68, spriteH: 68, frameSec: 0.18, goldReward: 15,
    },
    venom_totem: {
        kind: 'venom_totem', name: '蛊毒图腾', archetype: 'danmaku', isBoss: false,
        baseHp: 132, radius: 26, speed: 0, fireCd: 2.1, contactDmg: 12,
        spritePrefix: 'mob_ch4_venom_totem', spriteW: 70, spriteH: 72, frameSec: 0.2, goldReward: 16,
    },
    spark_orb: {
        kind: 'spark_orb', name: '聚雷灯灵', archetype: 'rush', isBoss: false,
        baseHp: 86, radius: 22, speed: 124, fireCd: 1.9, contactDmg: 16,
        spritePrefix: 'mob_ch5_spark_orb', spriteW: 66, spriteH: 66, frameSec: 0.16, goldReward: 16,
    },
    rift_priest: {
        kind: 'rift_priest', name: '星阵祭司', archetype: 'summoner', isBoss: false,
        baseHp: 112, radius: 24, speed: 84, fireCd: 2.2, contactDmg: 12,
        spritePrefix: 'mob_ch6_rift_priest', spriteW: 70, spriteH: 70, frameSec: 0.18, goldReward: 18,
    },
    sand_obelisk: {
        kind: 'sand_obelisk', name: '流沙方尖碑', archetype: 'sniper', isBoss: false,
        baseHp: 168, radius: 28, speed: 0, fireCd: 1.95, contactDmg: 14,
        spritePrefix: 'mob_ch7_sand_obelisk', spriteW: 74, spriteH: 76, frameSec: 0.2, goldReward: 20,
    },
    coral_healer: {
        kind: 'coral_healer', name: '珊瑚灵医', archetype: 'summoner', isBoss: false,
        baseHp: 126, radius: 24, speed: 82, fireCd: 2.2, contactDmg: 12,
        spritePrefix: 'mob_ch8_coral_healer', spriteW: 68, spriteH: 68, frameSec: 0.18, goldReward: 20,
    },
    clock_bomb: {
        kind: 'clock_bomb', name: '发条自爆桶', archetype: 'rush', isBoss: false,
        baseHp: 110, radius: 24, speed: 138, fireCd: 1.7, contactDmg: 20,
        spritePrefix: 'mob_ch9_clock_bomb', spriteW: 68, spriteH: 68, frameSec: 0.15, goldReward: 21,
    },
    star_priest: {
        kind: 'star_priest', name: '星辉司命', archetype: 'summoner', isBoss: false,
        baseHp: 146, radius: 24, speed: 86, fireCd: 2.1, contactDmg: 14,
        spritePrefix: 'mob_ch10_star_priest', spriteW: 70, spriteH: 70, frameSec: 0.18, goldReward: 24,
    },
    boss_ch7_mid_scarab: {
        kind: 'boss_ch7_mid_scarab', name: '烈阳金龟将', archetype: 'shield', isBoss: true,
        baseHp: 780, radius: 38, speed: 94, fireCd: 1.15, contactDmg: 20,
        spritePrefix: 'boss_ch7_mid_scarab', spriteW: 128, spriteH: 128, frameSec: 0.2, goldReward: 165,
    },
    boss_ch8_mid_kelp: {
        kind: 'boss_ch8_mid_kelp', name: '玄藻海将', archetype: 'rush', isBoss: true,
        baseHp: 860, radius: 38, speed: 106, fireCd: 1.08, contactDmg: 21,
        spritePrefix: 'boss_ch8_mid_kelp', spriteW: 128, spriteH: 128, frameSec: 0.2, goldReward: 185,
    },
    boss_ch9_mid_clock: {
        kind: 'boss_ch9_mid_clock', name: '天工赤铜卫', archetype: 'shield', isBoss: true,
        baseHp: 940, radius: 40, speed: 90, fireCd: 1.12, contactDmg: 22,
        spritePrefix: 'boss_ch9_mid_clock', spriteW: 132, spriteH: 132, frameSec: 0.2, goldReward: 205,
    },
    boss_ch10_mid_star: {
        kind: 'boss_ch10_mid_star', name: '星辉天将', archetype: 'danmaku', isBoss: true,
        baseHp: 1040, radius: 40, speed: 104, fireCd: 1.02, contactDmg: 24,
        spritePrefix: 'boss_ch10_mid_star', spriteW: 134, spriteH: 134, frameSec: 0.2, goldReward: 230,
    },
};

export const BLESSING_POOL: readonly BlessingDef[] = [
    { id: 'sword_mana', name: '剑气回灵', desc: '青竹剑每次挥砍命中或劈碎弹幕回复 +6 灵力，近战伤害 +25%', tag: '近战' },
    { id: 'double_talisman', name: '符箓连珠', desc: '连发符箓枪改为双发扇形符弹，清怪压制力翻倍', tag: '远程' },
    { id: 'focus_mirror', name: '聚能镜片', desc: '八卦聚光镜激光伤害 +35%，灵力消耗降低 25%', tag: '激光' },
    { id: 'double_potato', name: '连环雷火', desc: '雷火薯爆炸半径 +25%，并额外附赠 2 颗局内雷火薯', tag: '灵植' },
    { id: 'wind_step', name: '疾风步法', desc: '移动速度 +18%，翻滚冷却缩短 30%，走位更飘逸', tag: '机动' },
    { id: 'iron_body', name: '玄铁护体', desc: '最大生命 +35 并立刻回复 45 点生命值', tag: '生存' },
    { id: 'vamp_sprout', name: '灵芽汲血', desc: '每击杀 1 只妖灵回复 +4 生命，续航拉满', tag: '续航' },
    { id: 'hazard_ward', name: '避火镇印', desc: '熔岩、冰刺、毒沼与枯竹刺等地形机关伤害减半', tag: '抗性' },
    { id: 'frost_ward', name: '暖阳护心', desc: '免疫寒玉冰宫霜风减速与墨瘴泽渊蛛网定身，移速 +8%', tag: '破局' },
    { id: 'crit_thunder', name: '九霄引雷', desc: '所有攻击有 22% 概率额外降下 38 伤天雷劈击目标', tag: '雷法' },
    { id: 'mana_spring', name: '灵源回涌', desc: '每秒额外回复 +5 灵力，并免疫噬灵魔的灵力吸取', tag: '灵源' },
    { id: 'shield_breaker', name: '破阵星芒', desc: '对护盾、避雷针与裂隙核心法球造成 +65% 额外伤害', tag: '破阵' },
] as const;

/** Continuous 100-stage HP progression; chapter changes no longer reset the multiplier. */
export function calcStageHpMult(globalStage: number): number {
    const s = Math.max(1, Math.min(DUNGEON_TOTAL_STAGES, globalStage));
    const finalMultiplier = Math.pow(1.22, 9) * Math.pow(1.08, 9);
    const progress = (s - 1) / (DUNGEON_TOTAL_STAGES - 1);
    return Number(Math.pow(finalMultiplier, progress).toFixed(2));
}

/** 根据全局关卡号（1..100）生成该关的完整数据驱动配置 */
export function getStageConfig(globalStage: number): StageConfig {
    const clamped = Math.max(1, Math.min(DUNGEON_IMPLEMENTED_MAX_STAGE, globalStage));
    const chapter = Math.ceil(clamped / 10);
    const subStage = ((clamped - 1) % 10) + 1;
    const biome = DUNGEON_BIOMES[chapter - 1];
    const hpMult = calcStageHpMult(clamped);

    // 7 类房间节奏：X-3 祝福、X-4 宝箱、X-5 中途首领、X-7 铁匠升阶、X-8 精英赏金、X-10 关底双阶段首领
    let roomKind: RoomKind = 'combat';
    if (subStage === 3) roomKind = 'blessing';
    else if (subStage === 4) roomKind = 'chest';
    else if (subStage === 5) roomKind = 'mid_boss';
    else if (subStage === 7) roomKind = 'blacksmith';
    else if (subStage === 8) roomKind = 'elite_bounty';
    else if (subStage === 10) roomKind = 'final_boss';

    // 按房号轮换石柱掩体布局
    const pillarTemplates: [number, number][][] = [
        [[-140, 100], [-140, -100], [140, 0]],
        [[-150, 0], [80, 110], [80, -110]],
        [[-135, 105], [-135, -105], [120, 105], [120, -105]],
        [[-180, 100], [-180, -100]],
    ];
    let pillars: [number, number][] = [];
    if (roomKind === 'combat' || roomKind === 'elite_bounty') {
        pillars = pillarTemplates[(clamped - 1) % 3];
    } else if (roomKind === 'mid_boss' || roomKind === 'final_boss') {
        pillars = pillarTemplates[3];
    }

    const isFightRoom = roomKind === 'combat' || roomKind === 'elite_bounty' || roomKind === 'mid_boss' || roomKind === 'final_boss';
    const hasCrackedWall = roomKind === 'combat' && (subStage === 1 || subStage === 2 || subStage === 6 || subStage === 9);
    const spikeCount = chapter === 1 && roomKind === 'combat' && subStage >= 2 ? (subStage >= 6 ? 3 : 2) : 0;
    const magmaInterval = chapter === 2 && isFightRoom
        ? (roomKind === 'final_boss' ? 2.4 : subStage >= 6 ? 2.8 : 3.4)
        : 0;
    const jarCount = chapter === 2 && (roomKind === 'combat' || roomKind === 'elite_bounty') ? 2 : 0;
    const hasIceFloor = chapter === 3 && roomKind !== 'blessing' && roomKind !== 'blacksmith';
    const frostWindInterval = chapter === 3 && isFightRoom ? (roomKind === 'final_boss' ? 5.2 : 6.4) : 0;
    const hasMistFog = chapter === 4 && isFightRoom;
    const poisonPoolCount = chapter === 4 && (roomKind === 'combat' || roomKind === 'elite_bounty') ? (subStage >= 6 ? 3 : 2) : 0;
    const copperPillarCount = chapter === 5 && isFightRoom ? (subStage >= 6 ? 3 : 2) : 0;
    const hasReflectWalls = chapter === 5 && isFightRoom;
    const riftVortexCount = chapter === 6 && isFightRoom ? (subStage >= 6 ? 2 : 1) : 0;
    const hasSealRing = chapter === 6 && isFightRoom && subStage >= 5;

    const spawns: StageConfig['spawns'] = [];
    if (chapter === 1) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'bamboo_imp', x: 140, y: 110 },
                { kind: 'bamboo_imp', x: 180, y: -110 },
                { kind: 'ink_spirit', x: 320, y: 40 },
                { kind: 'ink_spirit', x: 300, y: -90 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'paper_golem', x: 130, y: 115 },
                { kind: 'bamboo_imp', x: 200, y: 0 },
                { kind: 'bamboo_imp', x: 180, y: -120 },
                { kind: 'ink_spirit', x: 330, y: 120 },
                { kind: 'ink_spirit', x: 330, y: -120 },
            );
        } else if (subStage === 5) {
            spawns.push(
                { kind: 'boss_giant_bamboo', x: 240, y: 0 },
                { kind: 'bamboo_imp', x: 340, y: 130 },
                { kind: 'bamboo_imp', x: 340, y: -130 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'paper_golem', x: 130, y: 120, elite: true },
                { kind: 'paper_golem', x: 130, y: -120 },
                { kind: 'ink_spirit', x: 320, y: 95 },
                { kind: 'ink_spirit', x: 320, y: -95 },
                { kind: 'bamboo_imp', x: 240, y: 0 },
            );
        } else if (subStage === 8) {
            // 精英赏金房
            spawns.push(
                { kind: 'paper_golem', x: 160, y: 110, elite: true },
                { kind: 'ink_spirit', x: 310, y: -105, elite: true },
                { kind: 'bamboo_imp', x: 250, y: 15, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'paper_golem', x: 120, y: 130, elite: true },
                { kind: 'paper_golem', x: 120, y: -130, elite: true },
                { kind: 'bamboo_imp', x: 230, y: 90 },
                { kind: 'bamboo_imp', x: 230, y: -90 },
                { kind: 'ink_spirit', x: 360, y: 130 },
                { kind: 'ink_spirit', x: 360, y: -130 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_stone_spirit', x: 260, y: 0 },
                { kind: 'ink_spirit', x: 360, y: 145 },
                { kind: 'ink_spirit', x: 360, y: -145 },
            );
        }
    } else if (chapter === 2) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'fire_bat', x: 170, y: 120 },
                { kind: 'fire_bat', x: 190, y: -120 },
                { kind: 'magma_turtle', x: 260, y: 0 },
                { kind: 'bomb_ember', x: 350, y: 80 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'magma_turtle', x: 150, y: 115 },
                { kind: 'magma_turtle', x: 150, y: -115 },
                { kind: 'fire_bat', x: 290, y: 130 },
                { kind: 'fire_bat', x: 290, y: -130 },
                { kind: 'fire_taoist', x: 340, y: 0 },
            );
        } else if (subStage === 5) {
            spawns.push(
                { kind: 'boss_magma_furnace', x: 230, y: 0 },
                { kind: 'fire_bat', x: 350, y: 140 },
                { kind: 'fire_bat', x: 350, y: -140 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'magma_turtle', x: 140, y: 120, elite: true },
                { kind: 'fire_taoist', x: 270, y: 110 },
                { kind: 'fire_taoist', x: 270, y: -110 },
                { kind: 'fire_bat', x: 350, y: 60 },
                { kind: 'fire_bat', x: 350, y: -60 },
            );
        } else if (subStage === 8) {
            spawns.push(
                { kind: 'magma_turtle', x: 160, y: 115, elite: true },
                { kind: 'fire_taoist', x: 300, y: -110, elite: true },
                { kind: 'bomb_ember', x: 280, y: 10, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'magma_turtle', x: 130, y: 125, elite: true },
                { kind: 'magma_turtle', x: 130, y: -125, elite: true },
                { kind: 'fire_taoist', x: 250, y: 100 },
                { kind: 'fire_taoist', x: 250, y: -100 },
                { kind: 'fire_bat', x: 360, y: 135 },
                { kind: 'fire_bat', x: 360, y: -135 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_magma_wyrm', x: 250, y: 0 },
                { kind: 'fire_taoist', x: 360, y: 145 },
                { kind: 'fire_bat', x: 360, y: -145 },
            );
        }
    } else if (chapter === 3) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'ice_prism', x: 210, y: 120 },
                { kind: 'ice_prism', x: 210, y: -120 },
                { kind: 'snow_puppet', x: 160, y: 0 },
                { kind: 'frost_priest', x: 320, y: 50 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'frost_mirror_guard', x: 140, y: 110 },
                { kind: 'frost_mirror_guard', x: 140, y: -110 },
                { kind: 'ice_prism', x: 330, y: 120 },
                { kind: 'ice_prism', x: 330, y: -120 },
                { kind: 'frost_priest', x: 240, y: 0 },
            );
        } else if (subStage === 5) {
            spawns.push(
                { kind: 'boss_frost_crane', x: 240, y: 0 },
                { kind: 'ice_prism', x: 350, y: 135 },
                { kind: 'snow_puppet', x: 350, y: -135 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'frost_mirror_guard', x: 140, y: 120, elite: true },
                { kind: 'snow_puppet', x: 240, y: 105 },
                { kind: 'snow_puppet', x: 240, y: -105 },
                { kind: 'ice_prism', x: 350, y: 75 },
                { kind: 'ice_prism', x: 350, y: -75 },
            );
        } else if (subStage === 8) {
            spawns.push(
                { kind: 'frost_mirror_guard', x: 160, y: 115, elite: true },
                { kind: 'ice_prism', x: 320, y: -110, elite: true },
                { kind: 'snow_puppet', x: 260, y: 15, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'frost_mirror_guard', x: 130, y: 125, elite: true },
                { kind: 'frost_mirror_guard', x: 130, y: -125, elite: true },
                { kind: 'snow_puppet', x: 250, y: 95 },
                { kind: 'snow_puppet', x: 250, y: -95 },
                { kind: 'ice_prism', x: 360, y: 135 },
                { kind: 'ice_prism', x: 360, y: -135 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_frost_turtle', x: 250, y: 0 },
                { kind: 'ice_prism', x: 360, y: 145 },
                { kind: 'ice_prism', x: 360, y: -145 },
            );
        }
    } else if (chapter === 4) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'venom_totem', x: 320, y: 0 },
                { kind: 'venom_frog', x: 170, y: 115 },
                { kind: 'venom_frog', x: 170, y: -115 },
                { kind: 'miasma_flower', x: 340, y: 80 },
                { kind: 'miasma_flower', x: 340, y: -80 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'shadow_ink_assassin', x: 220, y: 120 },
                { kind: 'shadow_ink_assassin', x: 220, y: -120 },
                { kind: 'venom_frog', x: 150, y: 0 },
                { kind: 'miasma_flower', x: 350, y: 110 },
                { kind: 'miasma_flower', x: 350, y: -110 },
            );
        } else if (subStage === 5) {
            spawns.push(
                { kind: 'boss_ink_lotus', x: 220, y: 0 },
                { kind: 'venom_frog', x: 340, y: 135 },
                { kind: 'venom_frog', x: 340, y: -135 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'venom_totem', x: 330, y: 0 },
                { kind: 'shadow_ink_assassin', x: 200, y: 120, elite: true },
                { kind: 'venom_frog', x: 150, y: -110 },
                { kind: 'miasma_flower', x: 350, y: 120 },
                { kind: 'miasma_flower', x: 350, y: -120 },
                { kind: 'shadow_ink_assassin', x: 290, y: 0 },
            );
        } else if (subStage === 8) {
            spawns.push(
                { kind: 'shadow_ink_assassin', x: 200, y: 115, elite: true },
                { kind: 'miasma_flower', x: 340, y: -110, elite: true },
                { kind: 'venom_frog', x: 240, y: 10, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'shadow_ink_assassin', x: 170, y: 125, elite: true },
                { kind: 'shadow_ink_assassin', x: 170, y: -125, elite: true },
                { kind: 'venom_frog', x: 260, y: 95 },
                { kind: 'venom_frog', x: 260, y: -95 },
                { kind: 'miasma_flower', x: 360, y: 135 },
                { kind: 'miasma_flower', x: 360, y: -135 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_ghost_spider', x: 250, y: 0 },
                { kind: 'shadow_ink_assassin', x: 360, y: 140 },
                { kind: 'miasma_flower', x: 360, y: -140 },
            );
        }
    } else if (chapter === 5) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'spark_orb', x: 320, y: 0 },
                { kind: 'arc_sparrow', x: 220, y: 120 },
                { kind: 'arc_sparrow', x: 220, y: -120 },
                { kind: 'thunder_drummer', x: 340, y: 65 },
                { kind: 'bronze_guardian', x: 160, y: 0 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'bronze_guardian', x: 145, y: 115 },
                { kind: 'bronze_guardian', x: 145, y: -115 },
                { kind: 'arc_sparrow', x: 310, y: 125 },
                { kind: 'arc_sparrow', x: 310, y: -125 },
                { kind: 'thunder_drummer', x: 350, y: 0 },
            );
        } else if (subStage === 5) {
            spawns.push(
                { kind: 'boss_thunder_lion', x: 240, y: 0 },
                { kind: 'arc_sparrow', x: 355, y: 135 },
                { kind: 'arc_sparrow', x: 355, y: -135 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'spark_orb', x: 330, y: 0 },
                { kind: 'bronze_guardian', x: 150, y: 115, elite: true },
                { kind: 'thunder_drummer', x: 345, y: 115 },
                { kind: 'thunder_drummer', x: 345, y: -115 },
                { kind: 'arc_sparrow', x: 260, y: 60 },
                { kind: 'arc_sparrow', x: 260, y: -60 },
            );
        } else if (subStage === 8) {
            spawns.push(
                { kind: 'bronze_guardian', x: 165, y: 115, elite: true },
                { kind: 'thunder_drummer', x: 335, y: -110, elite: true },
                { kind: 'arc_sparrow', x: 265, y: 10, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'bronze_guardian', x: 140, y: 125, elite: true },
                { kind: 'bronze_guardian', x: 140, y: -125, elite: true },
                { kind: 'thunder_drummer', x: 345, y: 115 },
                { kind: 'thunder_drummer', x: 345, y: -115 },
                { kind: 'arc_sparrow', x: 255, y: 80 },
                { kind: 'arc_sparrow', x: 255, y: -80 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_thunder_lord', x: 255, y: 0 },
                { kind: 'arc_sparrow', x: 360, y: 145 },
                { kind: 'thunder_drummer', x: 360, y: -145 },
            );
        }
    } else if (chapter === 6) {
        if (subStage === 1) {
            spawns.push(
                { kind: 'rift_priest', x: 320, y: 0 },
                { kind: 'rift_walker', x: 210, y: 115 },
                { kind: 'rift_walker', x: 210, y: -115 },
                { kind: 'mana_eater', x: 165, y: 0 },
                { kind: 'star_puppet', x: 345, y: 60 },
            );
        } else if (subStage === 2) {
            spawns.push(
                { kind: 'mana_eater', x: 155, y: 115 },
                { kind: 'mana_eater', x: 155, y: -115 },
                { kind: 'rift_walker', x: 275, y: 120 },
                { kind: 'star_puppet', x: 350, y: 90 },
                { kind: 'star_puppet', x: 350, y: -90 },
            );
        } else if (subStage === 5) {
            // 6-5 双生界卫同场
            spawns.push(
                { kind: 'boss_twin_melee', x: 220, y: 95 },
                { kind: 'boss_twin_ranged', x: 290, y: -95 },
            );
        } else if (subStage === 6) {
            spawns.push(
                { kind: 'rift_priest', x: 330, y: 0 },
                { kind: 'mana_eater', x: 160, y: 120, elite: true },
                { kind: 'rift_walker', x: 260, y: 100 },
                { kind: 'rift_walker', x: 260, y: -100 },
                { kind: 'star_puppet', x: 355, y: 115 },
                { kind: 'star_puppet', x: 355, y: -115 },
            );
        } else if (subStage === 8) {
            spawns.push(
                { kind: 'mana_eater', x: 165, y: 115, elite: true },
                { kind: 'rift_walker', x: 270, y: 15, elite: true },
                { kind: 'star_puppet', x: 345, y: -110, elite: true },
            );
        } else if (subStage === 9) {
            spawns.push(
                { kind: 'mana_eater', x: 150, y: 125, elite: true },
                { kind: 'mana_eater', x: 150, y: -125, elite: true },
                { kind: 'rift_walker', x: 255, y: 95, elite: true },
                { kind: 'rift_walker', x: 255, y: -95 },
                { kind: 'star_puppet', x: 355, y: 125 },
                { kind: 'star_puppet', x: 355, y: -125 },
            );
        } else if (subStage === 10) {
            spawns.push(
                { kind: 'boss_rift_overlord', x: 250, y: 0 },
                { kind: 'rift_walker', x: 360, y: 145 },
                { kind: 'star_puppet', x: 360, y: -145 },
            );
        }
    } else if (chapter >= 7 && chapter <= 10) {
        const chPools: Record<number, { mobs: [EnemyKind, EnemyKind, EnemyKind, EnemyKind]; midBoss: EnemyKind; boss: EnemyKind }> = {
            7: { mobs: ['sand_scorpion', 'dune_wraith', 'sun_scarab', 'sand_obelisk'], midBoss: 'boss_ch7_mid_scarab', boss: 'boss_sand_emperor' },
            8: { mobs: ['coral_crab', 'pearl_jelly', 'kelp_guard', 'coral_healer'], midBoss: 'boss_ch8_mid_kelp', boss: 'boss_abyss_dragon' },
            9: { mobs: ['gear_hound', 'lantern_drone', 'clock_knight', 'clock_bomb'], midBoss: 'boss_ch9_mid_clock', boss: 'boss_bronze_titan' },
            10: { mobs: ['star_knight', 'void_phoenix', 'astral_orb', 'star_priest'], midBoss: 'boss_ch10_mid_star', boss: 'boss_star_emperor' },
        };
        const p = chPools[chapter];
        if (subStage === 10) {
            spawns.push(
                { kind: p.boss, x: 255, y: 0 },
                { kind: p.mobs[0], x: 360, y: 140 },
                { kind: p.mobs[3], x: 360, y: -140 },
            );
        } else if (subStage === 5) {
            // 阶段 C：7-5 ~ 10-5 独立手绘中 Boss 登场！
            spawns.push(
                { kind: p.midBoss, x: 245, y: 0 },
                { kind: p.mobs[0], x: 355, y: 135 },
                { kind: p.mobs[3], x: 355, y: -135 },
            );
        } else {
            // 每小关终房必刷关底小首领 + 含第 4 种战术职能怪的 4 怪组合
            spawns.push(
                { kind: p.mobs[subStage % 4], x: 245, y: 0, elite: true },
                { kind: p.mobs[(subStage + 1) % 4], x: 345, y: 120, elite: subStage >= 5 },
                { kind: p.mobs[(subStage + 2) % 4], x: 345, y: -120 },
                { kind: p.mobs[(subStage + 3) % 4], x: 170, y: subStage % 2 === 0 ? 110 : -110 },
            );
        }
    }

    return {
        globalStage: clamped,
        chapter,
        subStage,
        label: `${chapter}-${subStage}`,
        biome,
        roomKind,
        hpMult,
        pillars,
        hasCrackedWall,
        spikeCount,
        magmaInterval,
        jarCount,
        hasIceFloor,
        frostWindInterval,
        hasMistFog,
        poisonPoolCount,
        copperPillarCount,
        hasReflectWalls,
        riftVortexCount,
        hasSealRing,
        spawns,
    };
}

/** 阶段 B：怪物 8 大专属攻击形态（告别全员吐圆球） */
export type EnemyAttackPattern =
    | 'bamboo_arrow'
    | 'flame_breath'
    | 'thunder_strike'
    | 'ice_spike'
    | 'heavy_cleave'
    | 'poison_lob'
    | 'tidal_wave'
    | 'solar_beam'
    | 'star_beam'
    | 'default';

export function getEnemyAttackPattern(kind: EnemyKind): EnemyAttackPattern {
    switch (kind) {
        case 'bamboo_archer':
        case 'lantern_drone':
        case 'boss_fest_moon_rabbit':
        case 'boss_twin_ranged':
            return 'bamboo_arrow';
        case 'fire_taoist':
        case 'fire_bat':
        case 'magma_turtle':
        case 'boss_magma_furnace':
        case 'boss_magma_wyrm':
        case 'boss_fest_nian':
        case 'bomb_ember':
            return 'flame_breath';
        case 'thunder_drummer':
        case 'arc_sparrow':
        case 'boss_thunder_lion':
        case 'boss_thunder_lord':
        case 'boss_bronze_titan':
        case 'boss_fest_lantern':
        case 'spark_orb':
            return 'thunder_strike';
        case 'ice_prism':
        case 'snow_puppet':
        case 'frost_mirror_guard':
        case 'boss_frost_crane':
        case 'boss_frost_turtle':
        case 'boss_fest_christmas_deer':
        case 'frost_priest':
            return 'ice_spike';
        case 'paper_golem':
        case 'bronze_guardian':
        case 'clock_knight':
        case 'star_knight':
        case 'sand_scorpion':
        case 'sun_scarab':
        case 'gear_hound':
        case 'boss_giant_bamboo':
        case 'boss_stone_spirit':
        case 'boss_twin_melee':
        case 'clock_bomb':
        case 'boss_ch7_mid_scarab':
        case 'boss_ch9_mid_clock':
            return 'heavy_cleave';
        case 'venom_frog':
        case 'miasma_flower':
        case 'shadow_ink_assassin':
        case 'dune_wraith':
        case 'boss_ink_lotus':
        case 'boss_ghost_spider':
        case 'venom_totem':
            return 'poison_lob';
        case 'coral_crab':
        case 'pearl_jelly':
        case 'kelp_guard':
        case 'boss_abyss_dragon':
        case 'boss_fest_dragonboat':
        case 'coral_healer':
        case 'boss_ch8_mid_kelp':
            return 'tidal_wave';
        case 'sand_obelisk':
        case 'boss_sand_emperor':
            return 'solar_beam';
        case 'star_puppet':
        case 'astral_orb':
        case 'void_phoenix':
        case 'rift_walker':
        case 'mana_eater':
        case 'boss_rift_overlord':
        case 'boss_star_emperor':
        case 'rift_priest':
        case 'star_priest':
        case 'boss_ch10_mid_star':
            return 'star_beam';
        default:
            return 'default';
    }
}
