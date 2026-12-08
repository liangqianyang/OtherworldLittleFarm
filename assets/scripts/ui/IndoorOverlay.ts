import { _decorator, Color, Component, EventTouch, Graphics, Label, Layers, Node, Sprite, UIOpacity, UITransform, Vec3 } from 'cc';
import { GameApp } from '../app/GameApp';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { getAspectFillSize, getViewportMetrics, isTouchPlatform, sizeFullScreenMask } from '../core/ScreenLayout';
import { CodexSystem } from '../core/CodexSystem';
import { DataManager } from '../core/DataManager';
import { IndoorFurnitureSave } from '../core/GameTypes';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';

const { ccclass } = _decorator;

export type FurnitureLayer = 'floor' | 'carpet' | 'wall';
export type FurnitureTheme = '竹木雅室' | '水墨荷塘' | '丰收暖居' | '寒玉茶斋';

export interface FurnitureCatalogItem {
    id: string;
    name: string;
    price: number;
    comfort: number;
    color: [number, number, number];
    hasSideArt?: boolean;
    layer?: FurnitureLayer;
    theme?: FurnitureTheme;
    craftRecipe?: {
        gold: number;
        iron?: number;
        crops: { itemId: string; count: number }[];
    };
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
    { id: 'furn_bed_wood', name: '雕花木床', price: 0, comfort: 6, color: [164, 114, 78], hasSideArt: true, layer: 'floor', theme: '竹木雅室' },
    { id: 'furn_stove_clay', name: '暖炉火盆', price: 0, comfort: 4, color: [132, 124, 118], layer: 'floor', theme: '丰收暖居' },
    { id: 'furn_screen_ink', name: '山水屏风', price: 40, comfort: 8, color: [96, 134, 126], hasSideArt: true, layer: 'floor', theme: '寒玉茶斋' },
    { id: 'furn_lantern_rabbit', name: '玉兔花灯', price: 35, comfort: 5, color: [232, 178, 86], hasSideArt: true, layer: 'wall', theme: '丰收暖居' },
    { id: 'furn_aquarium_porcelain', name: '青瓷鱼缸', price: 50, comfort: 9, color: [72, 168, 162], layer: 'floor', theme: '水墨荷塘' },
    { id: 'furn_tea_table', name: '雅致茶案', price: 45, comfort: 7, color: [152, 116, 82], hasSideArt: true, layer: 'floor', theme: '寒玉茶斋', craftRecipe: { gold: 20, crops: [{ itemId: 'spirit_tea', count: 2 }] } },
    { id: 'furn_corn_lamp', name: '玉米暖光灯', price: 65, comfort: 6, color: [236, 186, 68], layer: 'floor', theme: '丰收暖居', craftRecipe: { gold: 25, crops: [{ itemId: 'golden_corn', count: 3 }] } },
    { id: 'furn_pumpkin_lantern', name: '南瓜雕花门灯', price: 75, comfort: 7, color: [224, 132, 48], layer: 'wall', theme: '丰收暖居', craftRecipe: { gold: 30, crops: [{ itemId: 'golden_pumpkin', count: 2 }] } },
    { id: 'furn_chili_string', name: '红椒喜庆门串', price: 60, comfort: 5, color: [204, 58, 46], layer: 'wall', theme: '丰收暖居', craftRecipe: { gold: 20, crops: [{ itemId: 'flame_pepper', count: 2 }] } },
    { id: 'furn_peach_screen', name: '十里桃花屏风', price: 0, comfort: 10, color: [236, 152, 168], layer: 'floor', theme: '寒玉茶斋' },
    { id: 'furn_christmas_pine', name: '圣诞灵松树', price: 180, comfort: 11, color: [48, 136, 86], layer: 'floor', theme: '寒玉茶斋' },
    // 18 件作物专属 DIY 家具（全部 AI 国风手绘 PNG）
    { id: 'furn_bamboo_shelf', name: '翠竹多宝阁', price: 0, comfort: 9, color: [88, 156, 98], layer: 'floor', theme: '竹木雅室', craftRecipe: { gold: 40, iron: 2, crops: [{ itemId: 'cloud_bamboo_shoot', count: 2 }, { itemId: 'sky_bamboo', count: 1 }] } },
    { id: 'furn_bamboo_mat', name: '竹编茶席', price: 0, comfort: 6, color: [176, 152, 92], layer: 'carpet', theme: '竹木雅室', craftRecipe: { gold: 30, crops: [{ itemId: 'sky_bamboo', count: 2 }, { itemId: 'spring_greens', count: 2 }] } },
    { id: 'furn_bamboo_table', name: '穿云竹几', price: 0, comfort: 7, color: [188, 154, 96], layer: 'floor', theme: '竹木雅室', craftRecipe: { gold: 30, crops: [{ itemId: 'cloud_bamboo_shoot', count: 2 }, { itemId: 'winter_bamboo_shoot', count: 1 }] } },
    { id: 'furn_jade_bonsai', name: '青露盆栽', price: 0, comfort: 5, color: [96, 178, 112], layer: 'floor', theme: '竹木雅室', craftRecipe: { gold: 18, crops: [{ itemId: 'spring_greens', count: 3 }, { itemId: 'sweet_pea', count: 2 }] } },
    { id: 'furn_bamboo_scroll', name: '竹影挂画', price: 0, comfort: 5, color: [128, 162, 124], layer: 'wall', theme: '竹木雅室', craftRecipe: { gold: 22, crops: [{ itemId: 'bamboo_leaf', count: 3 }, { itemId: 'sky_bamboo', count: 1 }] } },
    { id: 'furn_lotus_screen', name: '荷韵屏风', price: 0, comfort: 9, color: [108, 168, 146], layer: 'floor', theme: '水墨荷塘', craftRecipe: { gold: 50, iron: 2, crops: [{ itemId: 'water_lotus', count: 2 }, { itemId: 'jade_lotus_root', count: 1 }] } },
    { id: 'furn_lotus_cushion', name: '青莲团蒲', price: 0, comfort: 5, color: [122, 186, 168], layer: 'floor', theme: '水墨荷塘', craftRecipe: { gold: 20, crops: [{ itemId: 'water_lotus', count: 1 }, { itemId: 'golden_rice', count: 2 }] } },
    { id: 'furn_lotus_censer', name: '荷风香炉', price: 0, comfort: 6, color: [112, 174, 156], layer: 'floor', theme: '水墨荷塘', craftRecipe: { gold: 28, iron: 1, crops: [{ itemId: 'jade_lotus_root', count: 2 }, { itemId: 'bitter_melon', count: 1 }] } },
    { id: 'furn_lotus_lamp', name: '碧藕落地灯', price: 0, comfort: 7, color: [134, 196, 168], layer: 'floor', theme: '水墨荷塘', craftRecipe: { gold: 34, crops: [{ itemId: 'water_lotus', count: 2 }, { itemId: 'iron_wax_gourd', count: 1 }] } },
    { id: 'furn_brook_painting', name: '寒溪水墨挂轴', price: 0, comfort: 6, color: [104, 148, 156], layer: 'wall', theme: '水墨荷塘', craftRecipe: { gold: 28, crops: [{ itemId: 'jade_melon', count: 2 }, { itemId: 'jade_cabbage', count: 2 }] } },
    { id: 'furn_grain_vase', name: '金穗插花瓶', price: 0, comfort: 5, color: [212, 178, 84], layer: 'floor', theme: '丰收暖居', craftRecipe: { gold: 22, crops: [{ itemId: 'golden_rice', count: 2 }, { itemId: 'rapeseed_flower', count: 2 }] } },
    { id: 'furn_blossom_rug', name: '落英织锦毯', price: 0, comfort: 7, color: [228, 142, 138], layer: 'carpet', theme: '丰收暖居', craftRecipe: { gold: 40, crops: [{ itemId: 'peach_blossom', count: 3 }, { itemId: 'red_strawberry', count: 2 }] } },
    { id: 'furn_yam_jar', name: '甜薯陶罐摆件', price: 0, comfort: 4, color: [196, 118, 68], layer: 'floor', theme: '丰收暖居', craftRecipe: { gold: 16, crops: [{ itemId: 'honey_sweet_potato', count: 2 }, { itemId: 'iron_yam', count: 1 }] } },
    { id: 'furn_berry_stool', name: '草莓果篮小几', price: 0, comfort: 6, color: [216, 92, 86], layer: 'floor', theme: '丰收暖居', craftRecipe: { gold: 26, crops: [{ itemId: 'red_strawberry', count: 3 }, { itemId: 'fuji_spirit_apple', count: 1 }] } },
    { id: 'furn_peanut_tray', name: '花生干果茶盘', price: 0, comfort: 5, color: [168, 112, 68], layer: 'floor', theme: '丰收暖居', craftRecipe: { gold: 20, crops: [{ itemId: 'peanut', count: 3 }, { itemId: 'qianxi_chestnut', count: 1 }] } },
    { id: 'furn_frost_lamp', name: '霜露冰晶灯', price: 0, comfort: 8, color: [132, 198, 224], layer: 'floor', theme: '寒玉茶斋', craftRecipe: { gold: 38, iron: 1, crops: [{ itemId: 'frost_melon', count: 2 }, { itemId: 'frost_plum', count: 1 }] } },
    { id: 'furn_tea_rack', name: '紫砂茶具架', price: 0, comfort: 9, color: [148, 96, 68], layer: 'floor', theme: '寒玉茶斋', craftRecipe: { gold: 44, iron: 2, crops: [{ itemId: 'spirit_tea', count: 3 }, { itemId: 'kumquat', count: 1 }] } },
    { id: 'furn_mugwort_charm', name: '艾草祈福挂饰', price: 0, comfort: 5, color: [118, 162, 108], layer: 'wall', theme: '寒玉茶斋', craftRecipe: { gold: 18, crops: [{ itemId: 'qingming_mugwort', count: 2 }, { itemId: 'spring_chive', count: 2 }] } },
];

export interface ComfortBlessingProfile {
    comfort: number;
    tier: 0 | 1 | 2 | 3 | 4;
    tierName: string;
    dungeonShieldBonus: number;
    dungeonDodgeCdMult: number;
    dungeonGoldMult: number;
    dungeonManaFloorRatio: number;
    defenseStartDew: number;
    defenseCardCdMult: number;
    defensePrepBonusSec: number;
    defenseFoxStartDew: number;
    farmGrowthBonus: number;
    dailyTeaAvailable: boolean;
    dailySeedAvailable: boolean;
}

export function getComfortBlessings(comfortScore: number): ComfortBlessingProfile {
    const c = Math.max(0, Math.min(120, Math.round(comfortScore || 0)));
    const tier: 0 | 1 | 2 | 3 | 4 = c >= 120 ? 4 : c >= 80 ? 3 : c >= 50 ? 2 : c >= 25 ? 1 : 0;
    const tierNames = ['初入雅居', '雅室初成', '窗明几净', '满室生香', '洞天福地'];
    return {
        comfort: c,
        tier,
        tierName: tierNames[tier],
        dungeonShieldBonus: tier >= 1 ? 1 : 0,
        dungeonDodgeCdMult: tier >= 2 ? 0.92 : 1.0,
        dungeonGoldMult: tier >= 3 ? 1.12 : 1.0,
        dungeonManaFloorRatio: tier >= 4 ? 0.40 : 0.35,
        defenseStartDew: tier >= 1 ? 15 : 0,
        defenseCardCdMult: tier >= 2 ? 0.94 : 1.0,
        defensePrepBonusSec: tier >= 3 ? 3 : 0,
        defenseFoxStartDew: tier >= 4 ? 20 : 0,
        farmGrowthBonus: tier >= 3 ? 0.08 : 0,
        dailyTeaAvailable: tier >= 2,
        dailySeedAvailable: tier >= 4,
    };
}

export interface ParsedMealBuff {
    role: 'dungeon' | 'defense' | 'gift' | 'both';
    atkMult: number;
    speedBonus: number;
    attackSpeedBonus: number;
    hpBonus: number;
    energyBonus: number;
    critBonus: number;
    frostResist: boolean;
    poisonResist: boolean;
    damageTakenMult: number;
    manaCostMult: number;
    manaRegenMult: number;
    shieldMaxBonus: number;
    roomHeal: number;
    fireDamageMult: number;
    lightningDamageMult: number;
    chestChanceBonus: number;
    defenseDewBonus: number;
    defenseDmgMult: number;
    summary: string;
}

type MealTarget = 'dungeon' | 'defense';
type MealEffectValues = Partial<Omit<ParsedMealBuff, 'role' | 'summary'>>;
interface MealEffectPreset {
    role: ParsedMealBuff['role'];
    dungeon: MealEffectValues;
    defense?: MealEffectValues;
    dungeonSummary: string;
    defenseSummary?: string;
}

const MEAL_EFFECTS: Record<string, MealEffectPreset> = {
    dish_corn_ribs: { role: 'dungeon', dungeon: { roomHeal: 2 }, dungeonSummary: '地牢每清理一间战斗房回复 2 生命' },
    dish_radish_stew: { role: 'dungeon', dungeon: { frostResist: true }, dungeonSummary: '抵御寒宫霜冻伤害与打滑' },
    dish_spring_greens: { role: 'dungeon', dungeon: { speedBonus: 22 }, dungeonSummary: '移动速度提升' },
    dish_spicy_potato: { role: 'dungeon', dungeon: { speedBonus: 26 }, dungeonSummary: '移动速度 +10%' },
    dish_garlic_chive: { role: 'dungeon', dungeon: { atkMult: 1.08 }, dungeonSummary: '武器伤害 +8%' },
    dish_sweet_potato_porridge: { role: 'dungeon', dungeon: { hpBonus: 1 }, dungeonSummary: '生命上限 +1' },
    dish_kungpao_peanut: { role: 'dungeon', dungeon: { critBonus: 0.08 }, dungeonSummary: '暴击率 +8%' },
    dish_yam_duck_soup: { role: 'dungeon', dungeon: { hpBonus: 2 }, dungeonSummary: '生命上限 +2' },
    dish_mapo_tofu: { role: 'dungeon', dungeon: { fireDamageMult: 1.18 }, dungeonSummary: '火系武器伤害 +18%' },
    dish_osmanthus_lotus: { role: 'dungeon', dungeon: { energyBonus: 30 }, dungeonSummary: '灵力上限 +30' },
    dish_chestnut_chicken: { role: 'dungeon', dungeon: { atkMult: 1.12 }, dungeonSummary: '武器伤害 +12%' },
    dish_buddha_jumps: { role: 'dungeon', dungeon: { atkMult: 1.12, critBonus: 0.08, hpBonus: 1, energyBonus: 15, speedBonus: 18 }, dungeonSummary: '伤害、暴击、生命、灵力与移速综合提升' },
    dish_dongpo_pork: { role: 'dungeon', dungeon: { shieldMaxBonus: 2 }, dungeonSummary: '护盾上限 +2' },
    dish_drypot_mushroom: { role: 'dungeon', dungeon: { atkMult: 1.15 }, dungeonSummary: '对敌伤害 +15%' },
    dish_sweet_sour_ribs: { role: 'dungeon', dungeon: { attackSpeedBonus: 0.12 }, dungeonSummary: '武器攻速 +12%' },
    dish_wax_gourd_soup: { role: 'dungeon', dungeon: { damageTakenMult: 0.85 }, dungeonSummary: '受到伤害 -15%' },
    dish_peach_mandarin: { role: 'both', dungeon: { critBonus: 0.12 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.10 }, dungeonSummary: '暴击率 +12%', defenseSummary: '开局灵露 +25，守卫伤害 +10%' },
    dish_perilla_eel: { role: 'both', dungeon: { lightningDamageMult: 1.25 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.10 }, dungeonSummary: '雷系武器伤害 +25%', defenseSummary: '开局灵露 +25，守卫伤害 +10%' },
    dish_crucian_tofu: { role: 'both', dungeon: { roomHeal: 10 }, defense: { defenseDewBonus: 40 }, dungeonSummary: '每清理一间战斗房回复 10 生命', defenseSummary: '开局灵露 +40' },
    dish_yangcheng_crab: { role: 'both', dungeon: { shieldMaxBonus: 3 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.10 }, dungeonSummary: '护盾上限 +3', defenseSummary: '开局灵露 +25，守卫伤害 +10%' },
    dish_songjiang_bass: { role: 'both', dungeon: { manaCostMult: 0.70 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.10 }, dungeonSummary: '法器耗蓝 -30%', defenseSummary: '开局灵露 +25，守卫伤害 +10%' },
    dish_spicy_crayfish: { role: 'both', dungeon: { attackSpeedBonus: 0.20 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.10 }, dungeonSummary: '武器攻速 +20%', defenseSummary: '开局灵露 +25，守卫伤害 +10%' },
    dish_chopped_chili_fish: { role: 'both', dungeon: { atkMult: 1.22 }, defense: { defenseDewBonus: 25, defenseDmgMult: 1.15 }, dungeonSummary: '武器伤害 +22%', defenseSummary: '开局灵露 +25，守卫伤害 +15%' },
    dish_westlake_fish: { role: 'both', dungeon: { chestChanceBonus: 0.15 }, defense: { defenseDewBonus: 50 }, dungeonSummary: '秘境宝箱额外种子概率 +15%', defenseSummary: '开局灵露 +50' },
    dish_spring_rolls: { role: 'dungeon', dungeon: { speedBonus: 30 }, dungeonSummary: '移动速度 +12%' },
    dish_lantern_tangyuan: { role: 'dungeon', dungeon: { manaRegenMult: 2 }, dungeonSummary: '低灵力应急回复速度翻倍' },
    dish_qingming_qingtuan: { role: 'dungeon', dungeon: { poisonResist: true }, dungeonSummary: '免疫墨瘴毒雾伤害' },
    dish_dragon_zongzi: { role: 'dungeon', dungeon: { atkMult: 1.20 }, dungeonSummary: '武器伤害 +20%' },
    dish_midautumn_mooncake: { role: 'dungeon', dungeon: { critBonus: 0.18 }, dungeonSummary: '暴击率 +18%' },
    dish_chongyang_cake: { role: 'dungeon', dungeon: { shieldMaxBonus: 3 }, dungeonSummary: '护盾上限 +3' },
    dish_solstice_dumplings: { role: 'dungeon', dungeon: { frostResist: true }, dungeonSummary: '免疫霜冻区域伤害' },
    dish_christmas_wine: { role: 'dungeon', dungeon: { atkMult: 1.25 }, dungeonSummary: '武器伤害 +25%' },
    dish_braised_bamboo: { role: 'gift', dungeon: { atkMult: 1.05, energyBonus: 15 }, dungeonSummary: '地牢伤害 +5%，灵力上限 +15' },
    dish_peach_pastry: { role: 'gift', dungeon: { atkMult: 1.05, energyBonus: 15 }, dungeonSummary: '地牢伤害 +5%，灵力上限 +15' },
    dish_peach_wine: { role: 'gift', dungeon: { atkMult: 1.05, energyBonus: 15 }, dungeonSummary: '地牢伤害 +5%，灵力上限 +15' },
    dish_brook_soup: { role: 'both', dungeon: { speedBonus: 22 }, defense: { defenseDewBonus: 25 }, dungeonSummary: '地牢移动速度提升', defenseSummary: '开局灵露 +25' },
    bait_lotus: { role: 'defense', dungeon: {}, defense: { defenseDewBonus: 50 }, dungeonSummary: '秘制鱼饵', defenseSummary: '开局灵露 +50' },
};

const MEAL_NEUTRAL: Omit<ParsedMealBuff, 'role' | 'summary'> = {
    atkMult: 1, speedBonus: 0, attackSpeedBonus: 0, hpBonus: 0, energyBonus: 0,
    critBonus: 0, frostResist: false, poisonResist: false, damageTakenMult: 1,
    manaCostMult: 1, manaRegenMult: 1, shieldMaxBonus: 0, roomHeal: 0,
    fireDamageMult: 1, lightningDamageMult: 1, chestChanceBonus: 0,
    defenseDewBonus: 0, defenseDmgMult: 1,
};

export function parseMealEffect(recipeId: string, _buffDesc = '', _group?: string, target?: MealTarget): ParsedMealBuff {
    const preset = MEAL_EFFECTS[recipeId];
    if (!preset) {
        return { ...MEAL_NEUTRAL, role: 'dungeon', summary: '此菜谱尚未配置战斗增益' };
    }
    const values = target === 'defense' ? preset.defense : preset.dungeon;
    const summary = target === 'defense'
        ? (preset.defenseSummary ?? '此菜谱不能作为防线食盒')
        : preset.dungeonSummary;
    return {
        ...MEAL_NEUTRAL,
        ...values,
        role: target ?? preset.role,
        summary,
    };
}

/** 室内摆放真实比例尺寸（适配 1280×720 全屏木屋空间） */
const FURN_ART_SIZE: Record<string, [number, number]> = {
    furn_bed_wood: [152, 128],
    furn_bed_wood_side: [122, 138],
    furn_stove_clay: [82, 88],
    furn_screen_ink: [148, 124],
    furn_screen_ink_side: [96, 126],
    furn_lantern_rabbit: [78, 96],
    furn_lantern_rabbit_side: [78, 96],
    furn_aquarium_porcelain: [108, 104],
    furn_tea_table: [132, 88],
    furn_tea_table_side: [102, 102],
    furn_corn_lamp: [86, 98],
    furn_pumpkin_lantern: [84, 88],
    furn_chili_string: [86, 106],
    furn_peach_screen: [148, 124],
    furn_christmas_pine: [118, 132],
    furn_bamboo_shelf: [136, 136],
    furn_bamboo_mat: [174, 114],
    furn_lotus_screen: [148, 132],
    furn_lotus_cushion: [92, 74],
    furn_grain_vase: [96, 108],
    furn_blossom_rug: [176, 118],
    furn_bamboo_table: [134, 96],
    furn_jade_bonsai: [96, 98],
    furn_bamboo_scroll: [84, 116],
    furn_lotus_censer: [88, 92],
    furn_lotus_lamp: [96, 128],
    furn_brook_painting: [96, 114],
    furn_yam_jar: [84, 94],
    furn_berry_stool: [104, 96],
    furn_peanut_tray: [112, 86],
    furn_frost_lamp: [96, 108],
    furn_tea_rack: [134, 126],
    furn_mugwort_charm: [84, 108],
};

const GROVE_ITEM_NAMES: Record<string, string> = {
    spring_bamboo_shoot: '春笋',
    winter_bamboo_shoot: '冬笋',
    bamboo_leaf: '清露竹叶',
    peach_blossom: '桃花瓣',
    spirit_peach: '水蜜灵桃',
    immortal_peach: '千年蟠桃',
    xuan_iron: '玄铁',
    iron_ore: '玄铁矿',
};

const GRID_COLS = 8;
const GRID_ROWS = 5; // gy=0..3 为暖阳木地板区，gy=4 为水平后墙挂饰区
const CELL_W = 144;
const CELL_H = 84;
const GRID_CENTER_Y = -126;
const WALL_ROW_OFFSET_Y = 96;
const ROT_LABELS = ['正面', '左向', '镜像', '右向'];

type KitchenTab = 'owned' | 'craftable' | 'home' | 'eight_cuisines' | 'fish_feast' | 'festival';

interface UnifiedKitchenRecipe {
    id: string;
    name: string;
    group: 'home' | 'eight_cuisines' | 'fish_feast' | 'festival';
    artKey: string;
    ingredients: { itemId: string; count: number; isFishSegment?: 'upstream_brook' | 'midstream_lotus' }[];
    qiGain: number;
    buffDesc: string;
    customOutputId?: string;
}

@ccclass('IndoorOverlay')
export class IndoorOverlay extends Component {
    private static _inst: IndoorOverlay | null = null;

    private _panel!: Node;
    private _roomView!: Node;
    private _kitchenView!: Node;

    // 全屏雅居 UI
    private _nightTintNode!: Node;
    private _headerLbl!: Label;
    private _editBtnLbl!: Label;
    private _moodBtnLbl!: Label;
    private _roomToastNode!: Node;
    private _roomToastLbl!: Label;
    private _roomToastTimer = 0;
    private _gridRoot!: Node;
    private _dragHoverGfx!: Graphics;
    private _dragGhost!: Node;
    private _actionBar!: Node;
    private _actionTitleLbl!: Label;

    // 右侧可折叠大卡片装修栏（绝不平移地板网格，保证所见即所得 0 错位）
    private _drawerNode!: Node;
    private _drawerToggleBtn!: Node;
    private _drawerGrid!: Node;
    private _drawerOpen = false;
    private _drawerTab: 'bag' | 'workshop' = 'bag';
    private _drawerPage = 0;
    private _drawerPageLbl!: Label;
    private _drawerTabBagBtn!: Node;
    private _drawerTabWorkBtn!: Node;

    // 厨房 UI（全套国风手绘双栏宣纸食谱台）
    private _kMealBadgeLbl!: Label;
    private _kListNode!: Node;
    private _kPageLbl!: Label;
    private _kDetailIco!: Node;
    private _kDetailName!: Label;
    private _kDetailRole!: Label;
    private _kDetailIngs!: Label;
    private _kDetailEffect!: Label;
    private _kMsgLbl!: Label;
    private _kServeBtn!: Node;
    private _kServeBtnLbl!: Label;
    private _kDefenseServeBtn!: Node;
    private _kTabBtns = new Map<KitchenTab, Node>();

    private _open = false;
    private _editMode = false;
    private _placingFurnId: string | null = null;
    private _selectedUid: string | null = null;

    private _dragUid: string | null = null;
    private _dragStartLocal = new Vec3();
    private _isDragging = false;
    private _hoverCell: { gx: number; gy: number } | null = null;

    private _kTab: KitchenTab = 'craftable';
    private _kPage = 0;
    private _kSelectedId: string | null = null;
    private _kLeftW = 780;
    private _kRightW = 380;

    private _onToast: ((msg: string) => void) | null = null;

    public static get inst(): IndoorOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._open;
    }

    private _built = false;

    protected onLoad(): void {
        IndoorOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._buildUI();
        this._panel.active = false;
    }

    protected update(dt: number): void {
        if (this._roomToastTimer > 0) {
            this._roomToastTimer = Math.max(0, this._roomToastTimer - dt);
            if (this._roomToastTimer <= 0 && this._roomToastNode?.isValid) {
                this._roomToastNode.active = false;
            }
        }
    }

    protected onDestroy(): void {
        if (IndoorOverlay._inst === this) IndoorOverlay._inst = null;
    }

    private _destroyChildrenSafe(parent: Node | null | undefined): void {
        if (!parent || !parent.isValid) return;
        const kids = parent.children.slice();
        for (const k of kids) {
            if (k && k.isValid) { k.removeFromParent(); k.destroy(); }
        }
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _showRoomNotice(msg: string): void {
        if (!this._roomToastNode || !this._roomToastLbl) {
            this._onToast?.(msg);
            return;
        }
        this._roomToastLbl.string = msg;
        this._roomToastNode.active = true;
        this._roomToastTimer = 3.2;
    }

    private _todayDateStr(): string {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    private _getItemName(itemId: string): string {
        if (GROVE_ITEM_NAMES[itemId]) return GROVE_ITEM_NAMES[itemId];
        return DataManager.inst.getPlant(itemId)?.name
            ?? DataManager.inst.getFish(itemId)?.name
            ?? DataManager.inst.getAllRecipes().find((r) => r.id === itemId)?.name
            ?? itemId;
    }

    private _getItemSourceHint(itemId: string): string {
        if (itemId === 'xuan_iron' || itemId === 'iron_ore') return '地牢矿簇/掉落';
        if (GROVE_ITEM_NAMES[itemId]) return '西岸竹海/桃坞';
        if (DataManager.inst.getFish(itemId)) return '溪流/荷塘垂钓';
        if (DataManager.inst.getPlant(itemId)) return '主岛灵田种植';
        return '主岛探索';
    }

    private _getRot(item: IndoorFurnitureSave): 0 | 1 | 2 | 3 {
        if (typeof item.rot === 'number') return (((item.rot % 4) + 4) % 4) as 0 | 1 | 2 | 3;
        return item.flipX ? 2 : 0;
    }

    private _resolveArtForRot(furnId: string, rot: 0 | 1 | 2 | 3): { artKey: string; w: number; h: number; flipX: boolean } {
        const def = FURNITURE_CATALOG.find((c) => c.id === furnId);
        const useSide = !!def?.hasSideArt && (rot === 1 || rot === 3);
        const key = useSide ? `${furnId}_side` : furnId;
        const [w, h] = FURN_ART_SIZE[key] ?? [104, 96];
        const flipX = useSide ? rot === 3 : (rot === 1 || rot === 2);
        return { artKey: key, w, h, flipX };
    }

    /** 按原始宽高比等比缩放到 maxBox 内，绝不把细长挂饰/宽屏风压扁变形 */
    private _fitThumbSize(artKey: string, maxBox: number): [number, number] {
        const [rw, rh] = FURN_ART_SIZE[artKey] ?? [100, 100];
        const sc = Math.min(maxBox / rw, maxBox / rh);
        return [Math.max(24, Math.round(rw * sc)), Math.max(24, Math.round(rh * sc))];
    }

    /** 国风手绘贴图按钮（拦截冒泡并带按下微缩反馈，防止手机端边缘误触无响应） */
    private _makeArtBtn(text: string, w: number, h: number, artKey: string, onTap: () => void, fontSize = 14): Node {
        const n = new Node(`ArtBtn_${text.slice(0, 6)}`);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w, h);
        ArtLoader.applySprite(n, artKey, w, h);
        const l = this._uiNode('Lbl', n).addComponent(Label);
        l.string = text;
        l.fontSize = fontSize;
        l.color = new Color(255, 248, 232, 255);
        n.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            e.propagationStopped = true;
            n.setScale(0.95, 0.95, 1);
        }, this);
        n.on(Node.EventType.TOUCH_CANCEL, () => {
            n.setScale(1, 1, 1);
        }, this);
        n.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            e.propagationStopped = true;
            n.setScale(1, 1, 1);
            onTap();
        }, this);
        return n;
    }

    private _buildUI(): void {
        this._panel = this._uiNode('IndoorPanel', this.node);
        const mask = this._panel.addComponent(Graphics);
        mask.fillColor = new Color(42, 30, 22, 248);
        sizeFullScreenMask(this._panel, mask);
        this._panel.on(Node.EventType.TOUCH_START, () => {}, this);

        this._buildRoomView();
        this._buildKitchenView();
    }

    // =========================================================================
    // 一、全屏铺满沉浸式国风雅居 + 右侧大卡片装修侧栏
    // =========================================================================

    private _buildRoomView(): void {
        const vp = getViewportMetrics();
        this._roomView = this._uiNode('RoomFrame', this._panel);
        this._roomView.addComponent(UITransform).setContentSize(vp.width, vp.height);

        // 全屏沉浸式正交平视木屋场景（铺满任意宽屏，彻底消除黑边与斜角错位）
        const roomBg = this._uiNode('RoomBg', this._roomView);
        roomBg.setPosition(0, 0, 0);
        const fill = getAspectFillSize(1280, 720);
        ArtLoader.applySprite(roomBg, 'bg_indoor_room', fill.width, fill.height);

        // 暖夜氛围柔和光影层
        this._nightTintNode = this._uiNode('RoomNightTint', this._roomView);
        this._nightTintNode.setPosition(0, 0, 0);
        const ng = this._nightTintNode.addComponent(Graphics);
        ng.fillColor = new Color(18, 24, 52, 88);
        sizeFullScreenMask(this._nightTintNode, ng);
        this._nightTintNode.active = false;

        // 8×5 地板+后墙交互层（严格对齐水平木地板与后墙区域）
        this._gridRoot = this._uiNode('GridRoot', this._roomView);
        this._gridRoot.setPosition(0, GRID_CENTER_Y, 0);
        this._gridRoot.addComponent(UITransform).setContentSize(GRID_COLS * CELL_W, GRID_ROWS * CELL_H + WALL_ROW_OFFSET_Y + 60);

        this._dragHoverGfx = this._uiNode('DragHoverGfx', this._roomView).addComponent(Graphics);
        this._dragHoverGfx.node.setPosition(0, GRID_CENTER_Y, 0);

        this._dragGhost = this._uiNode('DragGhost', this._roomView);
        this._dragGhost.active = false;

        this._gridRoot.on(Node.EventType.TOUCH_START, this._onFloorTouchStart, this);
        this._gridRoot.on(Node.EventType.TOUCH_MOVE, this._onFloorTouchMove, this);
        this._gridRoot.on(Node.EventType.TOUCH_END, this._onFloorTouchEnd, this);
        this._gridRoot.on(Node.EventType.TOUCH_CANCEL, this._onFloorTouchEnd, this);

        // 左上角统一温润胡桃木舒心度木牌（动态贴左安全区，下移避开顶部状态栏手势区）
        const badge = this._uiNode('ComfortBadge', this._roomView);
        badge.setPosition(-vp.halfW + 186, 306, 0);
        ArtLoader.applySprite(badge, 'ui_btn_wood_warm', 332, 54);
        const cIco = this._uiNode('CIco', badge);
        cIco.setPosition(-132, 0, 0);
        ArtLoader.applySprite(cIco, 'ui_icon_comfort', 30, 30);

        const hNode = this._uiNode('Header', badge);
        hNode.setPosition(16, 0, 0);
        hNode.addComponent(UITransform).setContentSize(254, 28);
        this._headerLbl = hNode.addComponent(Label);
        this._headerLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this._headerLbl.overflow = Label.Overflow.SHRINK;
        this._headerLbl.fontSize = 15;
        this._headerLbl.color = new Color(255, 245, 224, 255);

        // 右上角 4 颗统一胡桃木/暖朱砂木牌按钮（动态避让 TapTap 胶囊并下移远离顶部系统下滑手势区）
        const rightSafe = isTouchPlatform() ? 174 : 24;
        const exitX = vp.halfW - rightSafe - 56;
        const editBtn = this._makeArtBtn('装修布局', 114, 50, 'ui_btn_wood_accent', () => this._toggleEditMode(), 15);
        editBtn.parent = this._roomView;
        editBtn.setPosition(exitX - 350, 306, 0);
        this._editBtnLbl = editBtn.getChildByName('Lbl')!.getComponent(Label)!;

        const moodBtn = this._makeArtBtn('暖夜氛围', 110, 50, 'ui_btn_wood_warm', () => this._toggleRoomMood(), 15);
        moodBtn.parent = this._roomView;
        moodBtn.setPosition(exitX - 234, 306, 0);
        this._moodBtnLbl = moodBtn.getChildByName('Lbl')!.getComponent(Label)!;

        const restBtn = this._makeArtBtn('小憩存档', 110, 50, 'ui_btn_wood_warm', () => this._cozyRestAndSave(), 15);
        restBtn.parent = this._roomView;
        restBtn.setPosition(exitX - 118, 306, 0);

        const exitBtn = this._makeArtBtn('出门回院', 110, 50, 'ui_btn_wood_accent', () => this.close(), 15);
        exitBtn.parent = this._roomView;
        exitBtn.setPosition(exitX, 306, 0);

        // 顶部偏左温润木牌轻提示条（避开正中内部测试浮标与右侧装修栏）
        this._roomToastNode = this._uiNode('RoomToast', this._roomView);
        this._roomToastNode.setPosition(-210, 246, 0);
        ArtLoader.applySprite(this._roomToastNode, 'ui_btn_wood_warm', 540, 42);
        this._roomToastLbl = this._uiNode('ToastLbl', this._roomToastNode).addComponent(Label);
        this._roomToastLbl.node.addComponent(UITransform).setContentSize(506, 28);
        this._roomToastLbl.overflow = Label.Overflow.SHRINK;
        this._roomToastLbl.fontSize = 15;
        this._roomToastLbl.color = new Color(255, 246, 224, 255);
        this._roomToastNode.active = false;

        // 选中家具底部统一胡桃木浮牌（居中显示，右侧栏自动收起不遮挡）
        this._actionBar = this._uiNode('FurnActionBar', this._roomView);
        this._actionBar.setPosition(0, -312, 0);
        ArtLoader.applySprite(this._actionBar, 'ui_btn_wood_warm', 640, 62);

        this._actionTitleLbl = this._uiNode('ActTitle', this._actionBar).addComponent(Label);
        this._actionTitleLbl.node.setPosition(-196, 0, 0);
        this._actionTitleLbl.node.addComponent(UITransform).setContentSize(210, 28);
        this._actionTitleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this._actionTitleLbl.overflow = Label.Overflow.SHRINK;
        this._actionTitleLbl.fontSize = 15;
        this._actionTitleLbl.color = new Color(255, 245, 224, 255);

        const rot90Btn = this._makeArtBtn('旋转 90°', 108, 42, 'ui_btn_wood_warm', () => this._rotateSelected90(), 14);
        rot90Btn.parent = this._actionBar;
        rot90Btn.setPosition(0, 0, 0);

        const storeBtn = this._makeArtBtn('收进背包', 102, 42, 'ui_btn_wood_accent', () => this._storeSelected(), 14);
        storeBtn.parent = this._actionBar;
        storeBtn.setPosition(112, 0, 0);

        const doneBtn = this._makeArtBtn('取消选中', 94, 42, 'ui_btn_wood_warm', () => this._clearSelection(), 14);
        doneBtn.parent = this._actionBar;
        doneBtn.setPosition(218, 0, 0);
        this._actionBar.active = false;

        // 右侧滑出式大卡片装修侧栏（贴右边缘）
        this._buildRightDrawer();
    }

    private _buildRightDrawer(): void {
        const vp = getViewportMetrics();
        this._drawerNode = this._uiNode('RightDecorDrawer', this._roomView);
        this._drawerNode.setPosition(vp.halfW - 204, -30, 0);
        this._drawerNode.addComponent(UITransform).setContentSize(372, 588);
        ArtLoader.applySlicedSprite(this._drawerNode, 'ui_panel_paper', 376, 592);
        // 拦截点击防止穿透到后面的木屋地板
        this._drawerNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; }, this);

        this._drawerTabBagBtn = this._makeArtBtn('装扮背包', 124, 42, 'ui_btn_wood_warm', () => {
            this._drawerTab = 'bag';
            this._drawerPage = 0;
            this._refreshDrawer();
        }, 14);
        this._drawerTabBagBtn.parent = this._drawerNode;
        this._drawerTabBagBtn.setPosition(-106, 256, 0);

        this._drawerTabWorkBtn = this._makeArtBtn('木作工坊', 124, 42, 'ui_btn_wood_accent', () => {
            this._drawerTab = 'workshop';
            this._drawerPage = 0;
            this._refreshDrawer();
        }, 14);
        this._drawerTabWorkBtn.parent = this._drawerNode;
        this._drawerTabWorkBtn.setPosition(28, 256, 0);

        const foldBtn = this._makeArtBtn('收起', 68, 42, 'ui_btn_wood_warm', () => {
            this._drawerOpen = false;
            this._refreshRoomView();
        }, 13);
        foldBtn.parent = this._drawerNode;
        foldBtn.setPosition(136, 256, 0);

        // 侧栏收起时贴右边缘悬浮「背包/工坊」展开钮，点开随时选家具，收起可操作右侧全部格子
        this._drawerToggleBtn = this._makeArtBtn('背包/工坊', 112, 46, 'ui_btn_wood_accent', () => {
            this._drawerOpen = true;
            this._refreshRoomView();
        }, 14);
        this._drawerToggleBtn.parent = this._roomView;
        this._drawerToggleBtn.setPosition(vp.halfW - 72, 232, 0);
        this._drawerToggleBtn.active = false;

        const tip = this._uiNode('DrawerTip', this._drawerNode).addComponent(Label);
        tip.node.setPosition(0, 218, 0);
        tip.fontSize = 13;
        tip.color = new Color(116, 74, 42, 245);
        tip.string = '点家具再点空位可移动 · 同主题3件+10舒心';

        this._drawerGrid = this._uiNode('DrawerGrid', this._drawerNode);
        this._drawerGrid.setPosition(0, -4, 0);

        const dPrev = this._makeArtBtn('上一页', 96, 38, 'ui_btn_wood_warm', () => {
            if (this._drawerPage > 0) { this._drawerPage--; this._refreshDrawer(); }
        }, 14);
        dPrev.parent = this._drawerNode;
        dPrev.setPosition(-102, -256, 0);

        this._drawerPageLbl = this._uiNode('DrawerPageLbl', this._drawerNode).addComponent(Label);
        this._drawerPageLbl.node.setPosition(0, -256, 0);
        this._drawerPageLbl.fontSize = 14;
        this._drawerPageLbl.color = new Color(76, 48, 28, 255);

        const dNext = this._makeArtBtn('下一页', 96, 38, 'ui_btn_wood_warm', () => {
            this._drawerPage++;
            this._refreshDrawer();
        }, 14);
        dNext.parent = this._drawerNode;
        dNext.setPosition(102, -256, 0);

        this._drawerNode.active = false;
    }

    private _toggleEditMode(): void {
        this._editMode = !this._editMode;
        this._drawerOpen = this._editMode;
        this._placingFurnId = null;
        this._selectedUid = null;
        this._actionBar.active = false;
        this._dragHoverGfx.clear();
        // 地板网格始终居中固定在 (0, GRID_CENTER_Y)，装修与预览坐标 100% 一致，完成装修后家具绝不偏移！
        this._gridRoot.setPosition(0, GRID_CENTER_Y, 0);
        this._dragHoverGfx.node.setPosition(0, GRID_CENTER_Y, 0);
        if (this._editMode) {
            this._showRoomNotice('装修模式：点选家具再点空位即可移动，右侧栏可随时收起查看全屋');
        }
        this._refreshRoomView();
    }

    private _toggleRoomMood(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.indoor.roomMood = app.saveData.indoor.roomMood === 'night' ? 'day' : 'night';
        app.persist('indoor_mood');
        this._refreshRoomView();
    }

    private _computeComfortAndThemes(): { total: number; base: number; themeBonus: number; activeThemes: string[] } {
        const app = GameApp.inst;
        if (!app?.ready) return { total: 0, base: 0, themeBonus: 0, activeThemes: [] };
        let base = 0;
        const seenIds = new Set<string>();
        const themeCounts = new Map<string, number>();
        for (const f of app.saveData.indoor.furniture) {
            if (seenIds.has(f.furnitureId)) continue;
            seenIds.add(f.furnitureId);
            const def = FURNITURE_CATALOG.find((c) => c.id === f.furnitureId);
            if (!def) continue;
            base += def.comfort;
            if (def.theme) themeCounts.set(def.theme, (themeCounts.get(def.theme) ?? 0) + 1);
        }
        const activeThemes: string[] = [];
        for (const [theme, cnt] of themeCounts.entries()) {
            if (cnt >= 3) activeThemes.push(theme);
        }
        const themeBonus = activeThemes.length > 0 ? 10 : 0;
        return { total: base + themeBonus, base, themeBonus, activeThemes };
    }

    private _refreshRoomView(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const { total } = this._computeComfortAndThemes();
        app.saveData.indoor.comfortScore = total;
        const b = getComfortBlessings(total);

        const nextThreshold = total < 25 ? 25 : total < 50 ? 50 : total < 80 ? 80 : total < 120 ? 120 : 120;
        const tierStr = b.tier >= 4 ? `满档·${b.tierName}` : `${b.tierName} (下档${nextThreshold})`;
        this._headerLbl.string = `舒心度 ${total} · ${tierStr}`;

        const isNight = app.saveData.indoor.roomMood === 'night';
        this._nightTintNode.active = isNight;
        this._moodBtnLbl.string = isNight ? '日光氛围' : '暖夜氛围';
        this._editBtnLbl.string = this._editMode ? '完成装修' : '装修布局';
        this._drawerNode.active = this._editMode && this._drawerOpen;
        if (this._drawerToggleBtn?.isValid) {
            this._drawerToggleBtn.active = this._editMode && !this._drawerOpen;
        }

        if (this._editMode && this._selectedUid) {
            const sel = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
            if (sel) {
                const def = FURNITURE_CATALOG.find((c) => c.id === sel.furnitureId);
                this._actionTitleLbl.string = `${def?.name ?? '家具'}（${ROT_LABELS[this._getRot(sel)]}）`;
                this._actionBar.active = true;
            } else {
                this._selectedUid = null;
                this._actionBar.active = false;
            }
        } else {
            this._actionBar.active = false;
        }

        this._rebuildGrid();
        if (this._editMode && this._drawerOpen) this._refreshDrawer();
    }

    private _refreshDrawer(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._drawerGrid) return;
        this._destroyChildrenSafe(this._drawerGrid);

        // 页签视觉区分（透明度与缩放微调）
        const bagOp = this._drawerTabBagBtn.getComponent(UIOpacity) ?? this._drawerTabBagBtn.addComponent(UIOpacity);
        const workOp = this._drawerTabWorkBtn.getComponent(UIOpacity) ?? this._drawerTabWorkBtn.addComponent(UIOpacity);
        bagOp.opacity = this._drawerTab === 'bag' ? 255 : 175;
        workOp.opacity = this._drawerTab === 'workshop' ? 255 : 175;

        const pageSize = 6; // 2列 × 3行 竖版大卡片（158×134）
        if (this._drawerTab === 'bag') {
            const owned = FURNITURE_CATALOG.filter((f) => (app.saveData.inventory[f.id] ?? 0) > 0);
            if (owned.length === 0) {
                this._drawerPageLbl.string = '1 / 1';
                const empty = this._uiNode('EmptyBag', this._drawerGrid).addComponent(Label);
                empty.node.addComponent(UITransform).setContentSize(300, 80);
                empty.overflow = Label.Overflow.SHRINK;
                empty.string = '装扮背包暂空\n点右上【木作工坊】\n可用农场作物亲手打造家具！';
                empty.fontSize = 15;
                empty.lineHeight = 24;
                empty.color = new Color(118, 76, 44, 245);
                return;
            }
            const totalPages = Math.max(1, Math.ceil(owned.length / pageSize));
            this._drawerPage = Math.max(0, Math.min(this._drawerPage, totalPages - 1));
            this._drawerPageLbl.string = `${this._drawerPage + 1} / ${totalPages}`;

            owned.slice(this._drawerPage * pageSize, (this._drawerPage + 1) * pageSize).forEach((f, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const qty = app.saveData.inventory[f.id] ?? 0;
                const selected = this._placingFurnId === f.id;

                const card = this._uiNode(`BagCard_${f.id}`, this._drawerGrid);
                card.setPosition(col === 0 ? -84 : 84, 140 - row * 142, 0);
                card.addComponent(UITransform).setContentSize(158, 134);
                ArtLoader.applySlicedSprite(card, 'ui_card_paper', 158, 134);

                if (selected) {
                    const hl = this._uiNode('SelBorder', card).addComponent(Graphics);
                    hl.strokeColor = new Color(46, 158, 112, 255);
                    hl.lineWidth = 3;
                    hl.roundRect(-78, -66, 156, 132, 10);
                    hl.stroke();
                }

                const [tw, th] = this._fitThumbSize(f.id, 66);
                const ico = this._uiNode('Ico', card);
                ico.setPosition(0, 22, 0);
                ArtLoader.applySprite(ico, f.id, tw, th);

                const nm = this._uiNode('Nm', card).addComponent(Label);
                nm.node.setPosition(0, -28, 0);
                nm.node.addComponent(UITransform).setContentSize(144, 22);
                nm.overflow = Label.Overflow.SHRINK;
                nm.string = `${f.name} ×${qty}`;
                nm.fontSize = 14;
                nm.color = new Color(52, 34, 22, 255);

                const sub = this._uiNode('Sub', card).addComponent(Label);
                sub.node.setPosition(0, -49, 0);
                const layerTag = f.layer === 'carpet' ? '地毯' : f.layer === 'wall' ? '墙饰' : '地面';
                sub.string = `舒心 +${f.comfort} · ${layerTag}`;
                sub.fontSize = 12;
                sub.color = new Color(44, 124, 86, 255);

                card.on(Node.EventType.TOUCH_END, () => {
                    this._placingFurnId = f.id;
                    this._selectedUid = null;
                    this._drawerOpen = false;
                    this._showRoomNotice(`已选中【${f.name}】，轻点房间任意空位即可摆放`);
                    this._refreshRoomView();
                }, this);
            });
            return;
        }

        // 木作工坊（2×3 竖版大卡，清晰展示 14px 名字 + 66px 等比大图 + 12px 原料）
        const allCraft = FURNITURE_CATALOG.filter((f) => !!f.craftRecipe);
        const totalPages = Math.max(1, Math.ceil(allCraft.length / pageSize));
        this._drawerPage = Math.max(0, Math.min(this._drawerPage, totalPages - 1));
        this._drawerPageLbl.string = `${this._drawerPage + 1} / ${totalPages}`;

        allCraft.slice(this._drawerPage * pageSize, (this._drawerPage + 1) * pageSize).forEach((f, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const rec = f.craftRecipe!;
            let canCraft = app.saveData.gold >= rec.gold;
            if (rec.iron && (app.saveData.inventory['xuan_iron'] ?? 0) < rec.iron) canCraft = false;
            const costParts: string[] = [];
            for (const c of rec.crops) {
                const have = app.saveData.inventory[c.itemId] ?? 0;
                if (have < c.count) canCraft = false;
                costParts.push(`${this._getItemName(c.itemId)}${have}/${c.count}`);
            }

            const card = this._uiNode(`WorkCard_${f.id}`, this._drawerGrid);
            card.setPosition(col === 0 ? -84 : 84, 140 - row * 142, 0);
            card.addComponent(UITransform).setContentSize(158, 134);
            ArtLoader.applySlicedSprite(card, 'ui_card_paper', 158, 134);

            if (canCraft) {
                const hl = this._uiNode('ReadyBorder', card).addComponent(Graphics);
                hl.strokeColor = new Color(46, 158, 112, 245);
                hl.lineWidth = 2.6;
                hl.roundRect(-78, -66, 156, 132, 10);
                hl.stroke();
            }

            const [tw, th] = this._fitThumbSize(f.id, 64);
            const ico = this._uiNode('Ico', card);
            ico.setPosition(0, 26, 0);
            ArtLoader.applySprite(ico, f.id, tw, th);

            const nm = this._uiNode('Nm', card).addComponent(Label);
            nm.node.setPosition(0, -18, 0);
            nm.node.addComponent(UITransform).setContentSize(146, 22);
            nm.overflow = Label.Overflow.SHRINK;
            nm.string = `${f.name} (+${f.comfort})`;
            nm.fontSize = 13;
            nm.color = new Color(50, 32, 20, 255);

            const costLbl = this._uiNode('Cost', card).addComponent(Label);
            costLbl.node.setPosition(0, -45, 0);
            costLbl.node.addComponent(UITransform).setContentSize(146, 30);
            costLbl.overflow = Label.Overflow.SHRINK;
            costLbl.string = `${costParts.join(' ')}\n${rec.gold}金${rec.iron ? ` · 玄铁${rec.iron}` : ''}`;
            costLbl.fontSize = 11;
            costLbl.lineHeight = 14;
            costLbl.color = canCraft ? new Color(34, 122, 78, 255) : new Color(152, 76, 54, 245);

            card.on(Node.EventType.TOUCH_END, () => this._craftFurniture(f), this);
        });
    }

    private _craftFurniture(def: FurnitureCatalogItem): void {
        const app = GameApp.inst;
        if (!app?.ready || !def.craftRecipe) return;
        const rec = def.craftRecipe;
        if (app.saveData.gold < rec.gold) {
            this._showRoomNotice(`金币不足：打造【${def.name}】需要 ${rec.gold} 金币`);
            return;
        }
        if (rec.iron && (app.saveData.inventory['xuan_iron'] ?? 0) < rec.iron) {
            this._showRoomNotice(`玄铁不足：打造【${def.name}】需要 玄铁×${rec.iron}`);
            return;
        }
        for (const c of rec.crops) {
            if ((app.saveData.inventory[c.itemId] ?? 0) < c.count) {
                this._showRoomNotice(`作物不足：打造【${def.name}】需要 ${this._getItemName(c.itemId)}×${c.count}`);
                return;
            }
        }
        app.addGold(-rec.gold);
        if (rec.iron) app.addItem('xuan_iron', -rec.iron);
        for (const c of rec.crops) app.addItem(c.itemId, -c.count);
        app.addItem(def.id, 1);
        SpiritQiSystem.inst.addQi(6, `craft_${def.id}`);
        app.persist(`craft_${def.id}`);
        AudioManager.inst.playSfx('coin');
        this._placingFurnId = def.id;
        this._drawerTab = 'bag';
        this._drawerPage = 0;
        this._drawerOpen = false;
        this._showRoomNotice(`✦ 打造成功！【${def.name}】已选中，轻点房间任意空位即可摆放`);
        this._refreshRoomView();
    }

    private _rebuildGrid(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._destroyChildrenSafe(this._gridRoot);

        const totalW = GRID_COLS * CELL_W;
        const totalH = GRID_ROWS * CELL_H;
        const startX = -totalW / 2 + CELL_W / 2;
        const startY = -totalH / 2 + CELL_H / 2;

        // 编辑模式下仅在木地板区 (gy=0..3) 绘制极轻柔参考格线，墙饰区仅在选中墙饰时高亮
        if (this._editMode) {
            const placingWall = this._placingFurnId
                ? (FURNITURE_CATALOG.find((c) => c.id === this._placingFurnId)?.layer === 'wall')
                : (this._selectedUid
                    ? (FURNITURE_CATALOG.find((c) => c.id === app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid)?.furnitureId)?.layer === 'wall')
                    : false);
            const gg = this._uiNode('EditGridLines', this._gridRoot).addComponent(Graphics);
            for (let gx = 0; gx < GRID_COLS; gx++) {
                for (let gy = 0; gy < GRID_ROWS; gy++) {
                    const isWallRow = gy === GRID_ROWS - 1;
                    if (isWallRow && !placingWall) continue;
                    const cx = startX + gx * CELL_W;
                    const cy = startY + gy * CELL_H + (isWallRow ? WALL_ROW_OFFSET_Y : 0);
                    gg.fillColor = isWallRow ? new Color(255, 232, 168, 48) : new Color(255, 248, 224, 24);
                    gg.strokeColor = isWallRow ? new Color(242, 192, 92, 165) : new Color(148, 102, 58, 92);
                    gg.lineWidth = 1.6;
                    gg.roundRect(cx - CELL_W * 0.46, cy - CELL_H * 0.44, CELL_W * 0.92, CELL_H * 0.88, 8);
                    gg.fill();
                    gg.stroke();
                }
            }
        }

        // 三层纵深渲染：地毯 -> 墙饰 -> 地面家具（按 gy 从后往前）
        const list = app.saveData.indoor.furniture.slice().sort((a, b) => {
            const defA = FURNITURE_CATALOG.find((c) => c.id === a.furnitureId);
            const defB = FURNITURE_CATALOG.find((c) => c.id === b.furnitureId);
            const rank = (l?: FurnitureLayer) => (l === 'carpet' ? 0 : l === 'wall' ? 1 : 2);
            const ra = rank(defA?.layer);
            const rb = rank(defB?.layer);
            if (ra !== rb) return ra - rb;
            return b.gy - a.gy;
        });

        for (const placed of list) {
            const def = FURNITURE_CATALOG.find((c) => c.id === placed.furnitureId);
            if (!def) continue;
            const cx = startX + placed.gx * CELL_W;
            const cy = startY + placed.gy * CELL_H;
            const isSelected = this._editMode && this._selectedUid === placed.uid;
            const isBeingDragged = this._isDragging && this._dragUid === placed.uid;
            const layer = def.layer ?? 'floor';

            const itemNode = this._uiNode(`Furn_${placed.uid}`, this._gridRoot);
            itemNode.setPosition(cx, layer === 'wall' ? cy + WALL_ROW_OFFSET_Y : cy, 0);
            if (isBeingDragged) itemNode.addComponent(UIOpacity).opacity = 95;

            if (isSelected) {
                const sg = itemNode.addComponent(Graphics);
                sg.fillColor = new Color(255, 234, 152, 58);
                sg.strokeColor = new Color(246, 184, 58, 255);
                sg.lineWidth = 3.0;
                sg.roundRect(-CELL_W * 0.46, -CELL_H * 0.44, CELL_W * 0.92, CELL_H * 0.88, 10);
                sg.fill();
                sg.stroke();
            }

            const rot = this._getRot(placed);
            const { artKey, w, h, flipX } = this._resolveArtForRot(placed.furnitureId, rot);
            const furnArt = this._uiNode('FurnArt', itemNode);
            furnArt.setPosition(0, layer === 'carpet' ? 0 : 14, 0);
            furnArt.angle = 0;
            furnArt.setScale(flipX ? -1 : 1, 1, 1);
            ArtLoader.applySprite(furnArt, artKey, w, h);
        }
    }

    /** 将触摸屏幕 UI 坐标直接按动态可视视口换算到 _gridRoot 本地坐标（彻底消除宽屏 Canvas=640 偏移导致的左列点不到问题） */
    private _uiTouchToGridLocal(e: EventTouch): { localX: number; localY: number } {
        const uiPos = e.getUILocation();
        const vp = getViewportMetrics();
        const gp = this._gridRoot.position;
        return {
            localX: (uiPos.x - vp.halfW) - gp.x,
            localY: (uiPos.y - vp.halfH) - gp.y,
        };
    }

    private _touchToCell(e: EventTouch): { gx: number; gy: number; localX: number; localY: number } | null {
        const { localX, localY } = this._uiTouchToGridLocal(e);
        const totalW = GRID_COLS * CELL_W;
        const totalH = GRID_ROWS * CELL_H;
        const gx = Math.floor((localX + totalW / 2) / CELL_W);
        // 支持点击上方水平后墙区域（gy = 4）
        const wallRowCenterY = -totalH / 2 + CELL_H / 2 + (GRID_ROWS - 1) * CELL_H + WALL_ROW_OFFSET_Y;
        let gy = Math.floor((localY + totalH / 2) / CELL_H);
        if (localY >= wallRowCenterY - CELL_H * 0.6 && localY <= wallRowCenterY + CELL_H * 0.7) {
            gy = GRID_ROWS - 1;
        } else if (gy >= GRID_ROWS - 1) {
            gy = GRID_ROWS - 2;
        }
        if (gx < 0 || gx >= GRID_COLS || gy < 0 || gy >= GRID_ROWS) return null;
        return { gx, gy, localX, localY };
    }

    /** 按实际家具可视范围命中（解决点击床/高柜上半身时点歪到上一格导致拖不动的问题） */
    private _findFurnitureHitAtLocal(localX: number, localY: number, fallbackGx: number, fallbackGy: number): IndoorFurnitureSave | undefined {
        const app = GameApp.inst;
        if (!app?.ready) return undefined;
        const totalW = GRID_COLS * CELL_W;
        const totalH = GRID_ROWS * CELL_H;
        const startX = -totalW / 2 + CELL_W / 2;
        const startY = -totalH / 2 + CELL_H / 2;
        // 反向按渲染层级检测（前景优先，地毯最后）
        const list = app.saveData.indoor.furniture.slice().sort((a, b) => {
            const defA = FURNITURE_CATALOG.find((c) => c.id === a.furnitureId);
            const defB = FURNITURE_CATALOG.find((c) => c.id === b.furnitureId);
            const rank = (l?: FurnitureLayer) => (l === 'carpet' ? 0 : l === 'wall' ? 1 : 2);
            const ra = rank(defA?.layer);
            const rb = rank(defB?.layer);
            if (ra !== rb) return rb - ra;
            return a.gy - b.gy;
        });
        for (const item of list) {
            const def = FURNITURE_CATALOG.find((c) => c.id === item.furnitureId);
            const layer = def?.layer ?? 'floor';
            const cx = startX + item.gx * CELL_W;
            const cy = startY + item.gy * CELL_H + (layer === 'wall' ? WALL_ROW_OFFSET_Y : 0) + (layer === 'carpet' ? 0 : 14);
            const { w, h } = this._resolveArtForRot(item.furnitureId, this._getRot(item));
            const halfW = Math.max(CELL_W * 0.46, w * 0.52);
            const halfH = Math.max(CELL_H * 0.48, h * 0.52);
            if (Math.abs(localX - cx) <= halfW && Math.abs(localY - cy) <= halfH) {
                return item;
            }
        }
        return this._findTopFurnitureAt(fallbackGx, fallbackGy);
    }

    private _findTopFurnitureAt(gx: number, gy: number): IndoorFurnitureSave | undefined {
        const app = GameApp.inst;
        if (!app?.ready) return undefined;
        const matches = app.saveData.indoor.furniture.filter((f) => f.gx === gx && f.gy === gy);
        if (matches.length <= 1) return matches[0];
        return matches.find((f) => (FURNITURE_CATALOG.find((c) => c.id === f.furnitureId)?.layer ?? 'floor') !== 'carpet') ?? matches[0];
    }

    private _canPlaceAt(furnId: string, gx: number, gy: number, ignoreUid?: string): { ok: boolean; reason?: string } {
        const app = GameApp.inst;
        if (!app?.ready) return { ok: false };
        const def = FURNITURE_CATALOG.find((c) => c.id === furnId);
        const layer = def?.layer ?? 'floor';
        if (layer === 'wall' && gy !== GRID_ROWS - 1) {
            return { ok: false, reason: '墙面挂饰请挂在最上方墙面区域' };
        }
        if (layer !== 'wall' && gy === GRID_ROWS - 1) {
            return { ok: false, reason: '地面家具请摆放在木地板区域内' };
        }
        const conflict = app.saveData.indoor.furniture.find((f) => {
            if (ignoreUid && f.uid === ignoreUid) return false;
            if (f.gx !== gx || f.gy !== gy) return false;
            const otherLayer = FURNITURE_CATALOG.find((c) => c.id === f.furnitureId)?.layer ?? 'floor';
            return otherLayer === layer;
        });
        if (conflict) return { ok: false, reason: '该格同层已有其他家具' };
        return { ok: true };
    }

    private _onFloorTouchStart(e: EventTouch): void {
        e.propagationStopped = true;
        const app = GameApp.inst;
        if (!app?.ready) return;
        const hit = this._touchToCell(e);
        if (!hit) return;

        if (!this._editMode) {
            const existing = this._findFurnitureHitAtLocal(hit.localX, hit.localY, hit.gx, hit.gy);
            if (existing) this._interactFurniture(existing);
            return;
        }
        if (this._placingFurnId) return;

        const existing = this._findFurnitureHitAtLocal(hit.localX, hit.localY, hit.gx, hit.gy);
        if (existing) {
            this._dragUid = existing.uid;
            this._dragStartLocal.set(hit.localX, hit.localY, 0);
            this._isDragging = false;
            this._hoverCell = { gx: existing.gx, gy: existing.gy };
        } else {
            this._dragUid = null;
            this._isDragging = false;
        }
    }

    private _interactFurniture(item: IndoorFurnitureSave): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const def = FURNITURE_CATALOG.find((c) => c.id === item.furnitureId);
        if (item.furnitureId === 'furn_bed_wood') {
            this._cozyRestAndSave();
            return;
        }
        if (item.furnitureId === 'furn_tea_table') {
            const b = getComfortBlessings(app.saveData.indoor.comfortScore);
            const today = this._todayDateStr();
            if (b.dailyTeaAvailable && app.saveData.indoor.lastDailyTeaDate !== today) {
                app.saveData.indoor.lastDailyTeaDate = today;
                app.addItem('dish_spring_greens', 1);
                SpiritQiSystem.inst.addQi(6, 'indoor_daily_tea');
                app.persist('indoor_daily_tea');
                AudioManager.inst.playSfx('coin');
                this._showRoomNotice('🍵 品茗小憩：获赠【清炒青露菜】×1 与灵脉 +6（每日限1次）');
            } else if (!b.dailyTeaAvailable) {
                this._showRoomNotice('🍵 舒心度达 50 后，每日可在此茶案领取 1 次回体茶礼');
            } else {
                this._showRoomNotice('🍵 今日已在茶案品茗领礼，明早再来泡一壶吧');
            }
            return;
        }
        if (item.furnitureId === 'furn_aquarium_porcelain') {
            this._showRoomNotice('🐟 青瓷鱼缸波光粼粼，屋舍更添几分清幽雅趣');
            return;
        }
        this._showRoomNotice(`✦ 【${def?.name ?? '雅居摆件'}】（舒心 +${def?.comfort ?? 0}）· 点右上「装修布局」可自由移动`);
    }

    private _onFloorTouchMove(e: EventTouch): void {
        if (!this._editMode || !this._dragUid) return;
        e.propagationStopped = true;
        const app = GameApp.inst;
        if (!app?.ready) return;
        const { localX, localY } = this._uiTouchToGridLocal(e);

        if (!this._isDragging) {
            if (Math.hypot(localX - this._dragStartLocal.x, localY - this._dragStartLocal.y) < 10) return;
            this._isDragging = true;
            this._selectedUid = this._dragUid;
            if (this._drawerOpen) {
                this._drawerOpen = false;
                this._drawerNode.active = false;
                if (this._drawerToggleBtn?.isValid) this._drawerToggleBtn.active = true;
            }
            const dragItem = app.saveData.indoor.furniture.find((f) => f.uid === this._dragUid);
            if (dragItem) {
                this._destroyChildrenSafe(this._dragGhost);
                const rot = this._getRot(dragItem);
                const { artKey, w, h, flipX } = this._resolveArtForRot(dragItem.furnitureId, rot);
                const gArt = this._uiNode('GhostArt', this._dragGhost);
                gArt.setScale(flipX ? -1 : 1, 1, 1);
                ArtLoader.applySprite(gArt, artKey, w, h);
                const op = this._dragGhost.getComponent(UIOpacity) ?? this._dragGhost.addComponent(UIOpacity);
                op.opacity = 215;
                this._dragGhost.active = true;
            }
            // 仅降低原节点透明度，绝不在拖拽中途销毁重建 _gridRoot 子节点，保证手机端拖拽不断触
            const origNode = this._gridRoot.getChildByName(`Furn_${this._dragUid}`);
            if (origNode) {
                const origOp = origNode.getComponent(UIOpacity) ?? origNode.addComponent(UIOpacity);
                origOp.opacity = 95;
            }
        }

        if (this._isDragging) {
            const gp = this._gridRoot.position;
            this._dragGhost.setPosition(localX + gp.x, localY + gp.y + 14, 0);
            const hit = this._touchToCell(e);
            this._hoverCell = hit ? { gx: hit.gx, gy: hit.gy } : null;
            this._drawDragHover();
        }
    }

    private _drawDragHover(): void {
        const g = this._dragHoverGfx;
        g.clear();
        const app = GameApp.inst;
        if (!this._isDragging || !this._hoverCell || !app?.ready || !this._dragUid) return;
        const dragItem = app.saveData.indoor.furniture.find((f) => f.uid === this._dragUid);
        if (!dragItem) return;

        const { gx, gy } = this._hoverCell;
        const check = this._canPlaceAt(dragItem.furnitureId, gx, gy, this._dragUid);
        const totalW = GRID_COLS * CELL_W;
        const totalH = GRID_ROWS * CELL_H;
        const cx = -totalW / 2 + CELL_W / 2 + gx * CELL_W;
        const cy = -totalH / 2 + CELL_H / 2 + gy * CELL_H + (gy === GRID_ROWS - 1 ? WALL_ROW_OFFSET_Y : 0);

        g.fillColor = check.ok ? new Color(72, 186, 124, 96) : new Color(214, 72, 62, 110);
        g.strokeColor = check.ok ? new Color(118, 242, 174, 245) : new Color(255, 118, 108, 245);
        g.lineWidth = 2.6;
        g.roundRect(cx - CELL_W * 0.46, cy - CELL_H * 0.44, CELL_W * 0.92, CELL_H * 0.88, 8);
        g.fill();
        g.stroke();
    }

    private _onFloorTouchEnd(e: EventTouch): void {
        if (!this._editMode) return;
        e.propagationStopped = true;
        const app = GameApp.inst;
        if (this._isDragging && this._dragUid && app?.ready) {
            const dragUid = this._dragUid;
            const targetCell = this._hoverCell;
            this._isDragging = false;
            this._dragUid = null;
            this._dragGhost.active = false;
            this._dragHoverGfx.clear();

            const dragItem = app.saveData.indoor.furniture.find((f) => f.uid === dragUid);
            if (dragItem && targetCell) {
                const check = this._canPlaceAt(dragItem.furnitureId, targetCell.gx, targetCell.gy, dragUid);
                if (check.ok) {
                    dragItem.gx = targetCell.gx;
                    dragItem.gy = targetCell.gy;
                    app.persist('indoor_drag_move');
                    AudioManager.inst.playSfx('coin');
                } else if (check.reason) {
                    this._showRoomNotice(check.reason);
                }
            }
            this._hoverCell = null;
            this._refreshRoomView();
            return;
        }

        this._dragUid = null;
        this._isDragging = false;
        this._hoverCell = null;
        this._dragHoverGfx.clear();

        const hit = this._touchToCell(e);
        if (hit) this._onEditCellTap(hit.gx, hit.gy, hit.localX, hit.localY);
    }

    private _onEditCellTap(gx: number, gy: number, localX: number, localY: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        if (this._placingFurnId) {
            const check = this._canPlaceAt(this._placingFurnId, gx, gy);
            if (!check.ok) {
                this._showRoomNotice(check.reason ?? '此处无法摆放该家具');
                return;
            }
            const qty = app.saveData.inventory[this._placingFurnId] ?? 0;
            if (qty <= 0) {
                this._placingFurnId = null;
                this._refreshRoomView();
                return;
            }
            app.addItem(this._placingFurnId, -1);
            const newUid = `f_${Date.now()}_${Math.floor(Math.random() * 999)}`;
            app.saveData.indoor.furniture.push({ uid: newUid, furnitureId: this._placingFurnId, gx, gy, rot: 0 });
            const placedDef = FURNITURE_CATALOG.find((c) => c.id === this._placingFurnId);
            if ((app.saveData.inventory[this._placingFurnId] ?? 0) <= 0) this._placingFurnId = null;
            this._selectedUid = newUid;
            app.persist('indoor_place');
            AudioManager.inst.playSfx('coin');
            this._showRoomNotice(`✦ 已摆放【${placedDef?.name ?? '家具'}】，点任意空位可移动，或点下方旋转 90°`);
            this._refreshRoomView();
            return;
        }

        const existing = this._findFurnitureHitAtLocal(localX, localY, gx, gy);
        if (existing) {
            this._selectedUid = existing.uid;
            this._drawerOpen = false;
            const def = FURNITURE_CATALOG.find((c) => c.id === existing.furnitureId);
            this._showRoomNotice(`已选中【${def?.name ?? '家具'}】，点击任意空位即可移动，也支持直接拖拽`);
            this._refreshRoomView();
            return;
        }

        // 支持手机端「先点家具选中 → 再点目标空格」一键移动！
        if (this._selectedUid) {
            const sel = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
            if (sel) {
                const check = this._canPlaceAt(sel.furnitureId, gx, gy, sel.uid);
                if (check.ok) {
                    sel.gx = gx;
                    sel.gy = gy;
                    app.persist('indoor_tap_move');
                    AudioManager.inst.playSfx('coin');
                    const def = FURNITURE_CATALOG.find((c) => c.id === sel.furnitureId);
                    this._showRoomNotice(`✦ 已移动【${def?.name ?? '家具'}】到新位置`);
                } else if (check.reason) {
                    this._showRoomNotice(check.reason);
                }
                this._refreshRoomView();
                return;
            }
        }

        this._selectedUid = null;
        this._refreshRoomView();
    }

    private _rotateSelected90(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._selectedUid) return;
        const item = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
        if (!item) return;
        const nextRot = ((this._getRot(item) + 1) % 4) as 0 | 1 | 2 | 3;
        item.rot = nextRot;
        item.angleDeg = 0;
        item.flipX = nextRot === 2 || nextRot === 3;
        app.persist('indoor_rotate90');
        AudioManager.inst.playSfx('coin');
        this._refreshRoomView();
    }

    private _storeSelected(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._selectedUid) return;
        const idx = app.saveData.indoor.furniture.findIndex((f) => f.uid === this._selectedUid);
        if (idx < 0) return;
        const removed = app.saveData.indoor.furniture.splice(idx, 1)[0];
        app.addItem(removed.furnitureId, 1);
        this._selectedUid = null;
        app.persist('indoor_remove');
        this._refreshRoomView();
    }

    private _clearSelection(): void {
        this._selectedUid = null;
        this._placingFurnId = null;
        this._actionBar.active = false;
        this._refreshRoomView();
    }

    private _cozyRestAndSave(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const b = getComfortBlessings(app.saveData.indoor.comfortScore);
        const today = this._todayDateStr();
        let extra = '';
        if (b.dailySeedAvailable && app.saveData.indoor.lastDailySeedDate !== today) {
            app.saveData.indoor.lastDailySeedDate = today;
            const spiritPlants = DataManager.inst.getAllPlants().filter((p) => p.tier === 'spirit' || p.tier === 'rare');
            if (spiritPlants.length > 0) {
                const picked = spiritPlants[Math.floor(Math.random() * spiritPlants.length)];
                app.addItem(`${picked.id}_seed`, 1);
                extra = ` · 洞天福地每日赠种：【${picked.name}种子】×1！`;
            }
        }
        app.persist('indoor_cozy_rest');
        AudioManager.inst.playSfx('coin');
        this._showRoomNotice(`🛏 小憩存档成功！当前【${b.tierName}】祝福实时生效中${extra}`);
    }

    // =========================================================================
    // 二、室外灶棚（全套国风手绘按钮与卡片的双栏宣纸食谱台）
    // =========================================================================

    private _getAllKitchenRecipes(): UnifiedKitchenRecipe[] {
        const list: UnifiedKitchenRecipe[] = [
            {
                id: 'dish_brook_soup',
                name: '寒溪鲜鱼汤',
                group: 'fish_feast',
                artKey: 'dish_crucian_tofu',
                ingredients: [{ itemId: 'fish_brook_minnow', count: 1, isFishSegment: 'upstream_brook' }],
                qiGain: 6,
                buffDesc: '塔防防线食盒 · 亦可用于远航/地牢移速灵膳',
                customOutputId: 'dish_brook_soup',
            },
            {
                id: 'bait_lotus',
                name: '荷塘秘制诱饵',
                group: 'fish_feast',
                artKey: 'bait_lotus_jar',
                ingredients: [{ itemId: 'fish_lotus_crucian', count: 1, isFishSegment: 'midstream_lotus' }],
                qiGain: 5,
                buffDesc: '封印防线诱敌鱼饵 · 防线食盒开局灵露+25',
                customOutputId: 'bait_lotus',
            },
        ];
        for (const r of DataManager.inst.getAllRecipes()) {
            list.push({
                id: r.id,
                name: r.name,
                group: r.group,
                artKey: r.id,
                ingredients: r.ingredients.map((i) => ({ itemId: i.itemId, count: i.count })),
                qiGain: r.qiGain,
                buffDesc: r.buffDesc,
            });
        }
        return list;
    }

    private _getHaveCountForIng(ing: { itemId: string; isFishSegment?: 'upstream_brook' | 'midstream_lotus' }): number {
        const app = GameApp.inst;
        if (!app?.ready) return 0;
        if (ing.isFishSegment) {
            let sum = 0;
            for (const f of DataManager.inst.getAllFish()) {
                if (f.riverSegments.includes(ing.isFishSegment)) sum += app.saveData.inventory[f.id] ?? 0;
            }
            return sum;
        }
        return app.saveData.inventory[ing.itemId] ?? 0;
    }

    private _canCookRecipe(r: UnifiedKitchenRecipe, times = 1): boolean {
        for (const ing of r.ingredients) {
            if (this._getHaveCountForIng(ing) < ing.count * times) return false;
        }
        return true;
    }

    private _buildKitchenView(): void {
        const vp = getViewportMetrics();
        const panelW = Math.min(Math.round(vp.width - 36), 1420);
        const panelH = 674;
        const padX = 36;
        const gapX = 22;
        const rightW = Math.min(416, Math.max(368, Math.round(panelW * 0.305)));
        const leftW = panelW - padX * 2 - rightW - gapX;
        const leftCenterX = -panelW / 2 + padX + leftW / 2;
        const rightCenterX = panelW / 2 - padX - rightW / 2;
        this._kLeftW = leftW;
        this._kRightW = rightW;

        this._kitchenView = this._uiNode('KitchenFrame', this._panel);
        this._kitchenView.addComponent(UITransform).setContentSize(panelW, panelH);
        ArtLoader.applySlicedSprite(this._kitchenView, 'ui_panel_paper', panelW + 16, panelH + 16);

        const title = this._uiNode('KTitle', this._kitchenView).addComponent(Label);
        title.node.addComponent(UITransform).setContentSize(340, 34);
        title.horizontalAlign = Label.HorizontalAlign.LEFT;
        title.node.setPosition(-panelW / 2 + padX + 170, 290, 0);
        title.string = '室外灶棚 · 暖火灵膳';
        title.fontSize = 26;
        title.isBold = true;
        title.color = new Color(56, 36, 24, 255);

        const mealBadge = this._uiNode('KMealBadge', this._kitchenView);
        mealBadge.setPosition(leftCenterX, 252, 0);
        mealBadge.addComponent(UITransform).setContentSize(leftW, 26);
        this._kMealBadgeLbl = mealBadge.addComponent(Label);
        this._kMealBadgeLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this._kMealBadgeLbl.overflow = Label.Overflow.SHRINK;
        this._kMealBadgeLbl.fontSize = 15;
        this._kMealBadgeLbl.color = new Color(36, 114, 84, 255);

        const closeBtn = this._makeArtBtn('离开灶棚', 124, 46, 'ui_btn_wood_accent', () => this.close(), 15);
        closeBtn.parent = this._kitchenView;
        const closeX = isTouchPlatform()
            ? Math.min(panelW / 2 - padX - 66, vp.halfW - 188 - 62)
            : panelW / 2 - padX - 66;
        closeBtn.setPosition(closeX, 280, 0);

        const tabs: { id: KitchenTab; label: string }[] = [
            { id: 'owned', label: '已做好' },
            { id: 'craftable', label: '可烹制' },
            { id: 'home', label: '家常小炒' },
            { id: 'eight_cuisines', label: '八大菜系' },
            { id: 'fish_feast', label: '江河鱼鲜' },
            { id: 'festival', label: '节气佳节' },
        ];
        const tabGap = 10;
        const tabW = Math.floor((leftW - tabGap * (tabs.length - 1)) / tabs.length);
        const tabStartX = -panelW / 2 + padX + tabW / 2;
        tabs.forEach((t, idx) => {
            const tb = this._makeArtBtn(t.label, tabW, 40, idx === 0 ? 'ui_btn_wood_accent' : 'ui_btn_wood_warm', () => {
                this._kTab = t.id;
                this._kPage = 0;
                this._refreshKitchenView();
            }, 14);
            tb.parent = this._kitchenView;
            tb.setPosition(tabStartX + idx * (tabW + tabGap), 202, 0);
            this._kTabBtns.set(t.id, tb);
        });

        this._kListNode = this._uiNode('KRecipeList', this._kitchenView);
        this._kListNode.setPosition(leftCenterX, -20, 0);

        const prevBtn = this._makeArtBtn('上一页', 106, 40, 'ui_btn_wood_warm', () => {
            if (this._kPage > 0) { this._kPage--; this._refreshKitchenView(); }
        }, 15);
        prevBtn.parent = this._kitchenView;
        prevBtn.setPosition(leftCenterX - 138, -264, 0);

        this._kPageLbl = this._uiNode('KPageLbl', this._kitchenView).addComponent(Label);
        this._kPageLbl.node.setPosition(leftCenterX, -264, 0);
        this._kPageLbl.fontSize = 15;
        this._kPageLbl.color = new Color(86, 62, 42, 255);

        const nextBtn = this._makeArtBtn('下一页', 106, 40, 'ui_btn_wood_warm', () => {
            this._kPage++;
            this._refreshKitchenView();
        }, 15);
        nextBtn.parent = this._kitchenView;
        nextBtn.setPosition(leftCenterX + 138, -264, 0);

        // 右侧菜品详情台（宽敞宣纸卡底，防底部双按钮重叠）
        const rightBox = this._uiNode('KRightPane', this._kitchenView);
        rightBox.setPosition(rightCenterX, -26, 0);
        ArtLoader.applySlicedSprite(rightBox, 'ui_card_paper', rightW, 516);

        this._kDetailIco = this._uiNode('DetailIco', rightBox);
        this._kDetailIco.setPosition(0, 178, 0);

        this._kDetailName = this._uiNode('DetailName', rightBox).addComponent(Label);
        this._kDetailName.node.setPosition(0, 108, 0);
        this._kDetailName.fontSize = 22;
        this._kDetailName.isBold = true;
        this._kDetailName.color = new Color(54, 34, 22, 255);

        this._kDetailRole = this._uiNode('DetailRole', rightBox).addComponent(Label);
        this._kDetailRole.node.addComponent(UITransform).setContentSize(rightW - 32, 26);
        this._kDetailRole.overflow = Label.Overflow.SHRINK;
        this._kDetailRole.node.setPosition(0, 78, 0);
        this._kDetailRole.fontSize = 14;
        this._kDetailRole.color = new Color(40, 118, 86, 255);

        const ingNode = this._uiNode('DetailIngs', rightBox);
        ingNode.setPosition(0, 6, 0);
        ingNode.addComponent(UITransform).setContentSize(rightW - 36, 104);
        this._kDetailIngs = ingNode.addComponent(Label);
        this._kDetailIngs.overflow = Label.Overflow.SHRINK;
        this._kDetailIngs.fontSize = 15;
        this._kDetailIngs.lineHeight = 23;
        this._kDetailIngs.color = new Color(82, 52, 32, 255);

        const effNode = this._uiNode('DetailEff', rightBox);
        effNode.setPosition(0, -82, 0);
        effNode.addComponent(UITransform).setContentSize(rightW - 36, 72);
        this._kDetailEffect = effNode.addComponent(Label);
        this._kDetailEffect.overflow = Label.Overflow.SHRINK;
        this._kDetailEffect.fontSize = 14;
        this._kDetailEffect.lineHeight = 21;
        this._kDetailEffect.color = new Color(32, 98, 74, 255);

        const cook1Btn = this._makeArtBtn('生火烹制 ×1', 176, 46, 'ui_btn_wood_accent', () => this._cookSelected(1), 15);
        cook1Btn.parent = rightBox;
        cook1Btn.setPosition(-58, -154, 0);

        const cook5Btn = this._makeArtBtn('批量 ×5', 100, 46, 'ui_btn_wood_warm', () => this._cookSelected(5), 15);
        cook5Btn.parent = rightBox;
        cook5Btn.setPosition(90, -154, 0);

        const dualBtnW = Math.floor((rightW - 44) / 2);
        this._kServeBtn = this._makeArtBtn('备入地牢', dualBtnW, 46, 'ui_btn_wood_warm', () => this._serveSelectedMeal(), 14);
        this._kServeBtn.parent = rightBox;
        this._kServeBtn.setPosition(0, -212, 0);
        this._kServeBtnLbl = this._kServeBtn.getChildByName('Lbl')!.getComponent(Label)!;
        this._kDefenseServeBtn = this._makeArtBtn('装入防线', dualBtnW, 46, 'ui_btn_wood_accent', () => this._serveSelectedMeal('defense'), 14);
        this._kDefenseServeBtn.parent = rightBox;
        this._kDefenseServeBtn.setPosition(0, -212, 0);
        this._kDefenseServeBtn.active = false;

        const msgNode = this._uiNode('KMsg', this._kitchenView);
        msgNode.setPosition(0, -306, 0);
        msgNode.addComponent(UITransform).setContentSize(panelW - 72, 26);
        this._kMsgLbl = msgNode.addComponent(Label);
        this._kMsgLbl.overflow = Label.Overflow.SHRINK;
        this._kMsgLbl.fontSize = 14;
        this._kMsgLbl.color = new Color(36, 98, 76, 255);
    }

    private _refreshKitchenView(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        const dMeals = app.saveData.indoor.activeDungeonMeals ?? [];
        const legacyMeal = app.saveData.indoor.activeDungeonMeal;
        const dungeonMeals = legacyMeal ? [...dMeals, { ...legacyMeal, count: 1 }] : dMeals;
        const fMeal = app.saveData.indoor.activeDefenseMeal;
        const mealCounts = new Map<string, number>();
        for (const meal of dungeonMeals) {
            mealCounts.set(meal.name, (mealCounts.get(meal.name) ?? 0) + Math.max(1, meal.count ?? 1));
        }
        const mealSummary = mealCounts.size > 0
            ? Array.from(mealCounts, ([name, count]) => count > 1 ? `${name}×${count}` : name).join('、')
            : '未享用';
        this._kMealBadgeLbl.string = `⚔ 地牢灵膳：${mealSummary}   |   🛡 防线食盒：${fMeal ? fMeal.name : '未享用'}`;

        this._kTabBtns.forEach((btn, id) => {
            const op = btn.getComponent(UIOpacity) ?? btn.addComponent(UIOpacity);
            op.opacity = id === this._kTab ? 255 : 175;
        });

        const all = this._getAllKitchenRecipes();
        let filtered = this._kTab === 'owned'
            ? all.filter((r) => (app.saveData.inventory[r.customOutputId ?? r.id] ?? 0) > 0)
            : this._kTab === 'craftable'
                ? all.filter((r) => this._canCookRecipe(r, 1))
                : all.filter((r) => r.group === this._kTab);
        if (this._kTab === 'craftable' && filtered.length === 0) filtered = all;

        const pageSize = 8; // 2列 × 4行 宽敞大卡片，手机端图文清晰易读
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        this._kPage = Math.max(0, Math.min(this._kPage, totalPages - 1));
        this._kPageLbl.string = `${this._kPage + 1} / ${totalPages}（共 ${filtered.length} 道）`;

        const slice = filtered.slice(this._kPage * pageSize, (this._kPage + 1) * pageSize);
        if (!this._kSelectedId || !filtered.some((r) => r.id === this._kSelectedId)) {
            this._kSelectedId = slice[0]?.id ?? all[0]?.id ?? null;
        }

        const cardGapX = 16;
        const cardW = Math.floor((this._kLeftW - cardGapX) / 2);
        const cardH = 94;
        const rowStep = 104;
        const icoSize = 68;
        const textW = cardW - icoSize - 38;
        const textCenterX = -cardW / 2 + icoSize + 26 + textW / 2;

        this._destroyChildrenSafe(this._kListNode);
        slice.forEach((r, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const canCook = this._canCookRecipe(r, 1);
            const isSel = r.id === this._kSelectedId;
            const outKey = r.customOutputId ?? r.id;
            const owned = app.saveData.inventory[outKey] ?? 0;
            const parsed = parseMealEffect(r.id, r.buffDesc, r.group);
            const roleTag = parsed.role === 'defense' ? '防线' : parsed.role === 'both' ? '地牢/防线' : parsed.role === 'gift' ? '赠礼' : '地牢';

            const card = this._uiNode(`KCard_${r.id}`, this._kListNode);
            const colOffset = (cardW + cardGapX) * 0.5;
            card.setPosition(col === 0 ? -colOffset : colOffset, 146 - row * rowStep, 0);
            card.addComponent(UITransform).setContentSize(cardW, cardH);
            ArtLoader.applySlicedSprite(card, 'ui_card_paper', cardW, cardH);

            if (isSel) {
                const hl = this._uiNode('SelBorder', card).addComponent(Graphics);
                hl.strokeColor = new Color(204, 108, 42, 255);
                hl.lineWidth = 3;
                hl.roundRect(-cardW / 2 + 2, -cardH / 2 + 2, cardW - 4, cardH - 4, 10);
                hl.stroke();
            }

            const ico = this._uiNode('Ico', card);
            ico.setPosition(-cardW / 2 + 14 + icoSize / 2, 0, 0);
            if (!canCook && owned <= 0) ico.addComponent(UIOpacity).opacity = 165;
            ArtLoader.applySprite(ico, r.artKey, icoSize, icoSize);

            const nm = this._uiNode('Nm', card).addComponent(Label);
            nm.node.setPosition(textCenterX, 24, 0);
            nm.node.addComponent(UITransform).setContentSize(textW, 24);
            nm.horizontalAlign = Label.HorizontalAlign.LEFT;
            nm.overflow = Label.Overflow.SHRINK;
            nm.string = `${r.name}${owned > 0 ? `（有${owned}）` : ''}`;
            nm.fontSize = 18;
            nm.isBold = true;
            nm.color = canCook || owned > 0 ? new Color(44, 28, 18, 255) : new Color(118, 96, 78, 235);

            // 第二行直接显示菜品核心作用（手机端无需逐一点开即可看清效果）
            const eff = this._uiNode('Eff', card).addComponent(Label);
            eff.node.setPosition(textCenterX, -1, 0);
            eff.node.addComponent(UITransform).setContentSize(textW, 22);
            eff.horizontalAlign = Label.HorizontalAlign.LEFT;
            eff.overflow = Label.Overflow.SHRINK;
            eff.string = parsed.summary;
            eff.fontSize = 14;
            eff.color = new Color(36, 98, 76, 255);

            const sub = this._uiNode('Sub', card).addComponent(Label);
            sub.node.setPosition(textCenterX, -25, 0);
            sub.node.addComponent(UITransform).setContentSize(textW, 20);
            sub.horizontalAlign = Label.HorizontalAlign.LEFT;
            sub.overflow = Label.Overflow.SHRINK;
            sub.string = `${roleTag} · ${canCook ? '食材齐全' : '缺料'}`;
            sub.fontSize = 13;
            sub.color = canCook ? new Color(36, 128, 84, 255) : new Color(156, 92, 68, 235);

            card.on(Node.EventType.TOUCH_END, () => {
                this._kSelectedId = r.id;
                this._refreshKitchenView();
            }, this);
        });

        this._refreshKitchenDetail(all.find((r) => r.id === this._kSelectedId) ?? null);
    }

    private _refreshKitchenDetail(r: UnifiedKitchenRecipe | null): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if (!r) return;
        this._destroyChildrenSafe(this._kDetailIco);
        ArtLoader.applySprite(this._kDetailIco, r.artKey, 96, 96);

        const outKey = r.customOutputId ?? r.id;
        const owned = app.saveData.inventory[outKey] ?? 0;
        const parsed = parseMealEffect(r.id, r.buffDesc, r.group);
        this._kDetailName.string = `${r.name}${owned > 0 ? ` ×${owned}` : ''}`;
        this._kDetailRole.string = parsed.role === 'defense'
            ? '塔防防线食盒（每场生效1份）'
            : parsed.role === 'both'
                ? '可备入地牢，或装入防线（二选一）'
                : parsed.role === 'gift'
                    ? 'NPC赠礼 / 地牢轻膳（每趟地牢限1份）'
                    : '地牢战前灵膳（每趟地牢限1份）';

        const ingLines: string[] = [];
        for (const ing of r.ingredients) {
            const have = this._getHaveCountForIng(ing);
            const okMark = have >= ing.count ? '✓' : '✗';
            const nm = ing.isFishSegment === 'upstream_brook'
                ? '寒溪鱼(任意)'
                : ing.isFishSegment === 'midstream_lotus'
                    ? '荷塘鱼(任意)'
                    : this._getItemName(ing.itemId);
            const src = ing.isFishSegment ? '溪流/荷塘垂钓' : this._getItemSourceHint(ing.itemId);
            ingLines.push(`${okMark} ${nm}  ${have}/${ing.count}（${src}）`);
        }
        this._kDetailIngs.string = ingLines.join('\n');
        const defenseEffect = parsed.role === 'both' || parsed.role === 'defense'
            ? `\n塔防：${parseMealEffect(r.id, r.buffDesc, r.group, 'defense').summary}`
            : '';
        this._kDetailEffect.string = `${parsed.summary}${defenseEffect}\n每次烹制灵脉 +${r.qiGain}`;
        const canServe = owned > 0;
        const offersBoth = parsed.role === 'both';
        const dualHalfOffset = Math.floor((this._kRightW - 44) / 4) + 6;
        this._kDefenseServeBtn.active = offersBoth;
        this._kServeBtn.setPosition(offersBoth ? -dualHalfOffset : 0, -212, 0);
        this._kDefenseServeBtn.setPosition(offersBoth ? dualHalfOffset : 0, -212, 0);
        this._kServeBtnLbl.string = !canServe
            ? '请先烹制'
            : parsed.role === 'defense' ? `装入防线 (余${owned})` : `备入地牢 (余${owned})`;
        const defenseLbl = this._kDefenseServeBtn.getChildByName('Lbl')?.getComponent(Label);
        if (defenseLbl) defenseLbl.string = canServe ? `装入防线 (余${owned})` : '请先烹制';
    }

    private _cookSelected(times: number): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._kSelectedId) return;
        const r = this._getAllKitchenRecipes().find((x) => x.id === this._kSelectedId);
        if (!r) return;

        let maxMake = 0;
        for (let t = 1; t <= times; t++) {
            if (this._canCookRecipe(r, t)) maxMake = t;
            else break;
        }
        if (maxMake <= 0) {
            this._kMsgLbl.string = `食材不足：无法烹制【${r.name}】，可查看右侧缺料来源提示`;
            return;
        }

        for (const ing of r.ingredients) {
            let need = ing.count * maxMake;
            if (ing.isFishSegment) {
                for (const f of DataManager.inst.getAllFish()) {
                    if (!f.riverSegments.includes(ing.isFishSegment) || need <= 0) continue;
                    const have = app.saveData.inventory[f.id] ?? 0;
                    const take = Math.min(have, need);
                    if (take > 0) {
                        app.addItem(f.id, -take);
                        need -= take;
                    }
                }
            } else {
                app.addItem(ing.itemId, -need);
            }
        }

        const outKey = r.customOutputId ?? r.id;
        app.addItem(outKey, maxMake);
        SpiritQiSystem.inst.addQi(r.qiGain * maxMake, `cook_${r.id}`);
        if (!r.customOutputId) CodexSystem.inst.unlock('recipes', r.id, maxMake);
        app.persist(`cook_${r.id}`);
        AudioManager.inst.playSfx('coin');
        this._kMsgLbl.string = `🔥 锅气腾腾！烹成【${r.name}】×${maxMake}（灵脉 +${r.qiGain * maxMake}），可点击右下「享用上阵」`;
        this._refreshKitchenView();
    }

    private _serveSelectedMeal(target?: MealTarget): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._kSelectedId) return;
        const r = this._getAllKitchenRecipes().find((x) => x.id === this._kSelectedId);
        if (!r) return;
        const outKey = r.customOutputId ?? r.id;
        const owned = app.saveData.inventory[outKey] ?? 0;
        if (owned <= 0) {
            this._kMsgLbl.string = `背包里还没有【${r.name}】，先点击上方「生火烹制」吧`;
            return;
        }
        const preset = parseMealEffect(r.id, r.buffDesc, r.group);
        const useTarget = target ?? (preset.role === 'defense' ? 'defense' : 'dungeon');
        if (useTarget === 'defense' && preset.role !== 'defense' && preset.role !== 'both') {
            this._kMsgLbl.string = '这道灵膳只能用于地牢';
            return;
        }
        const parsed = parseMealEffect(r.id, r.buffDesc, r.group, useTarget);
        if (useTarget === 'defense' && app.saveData.indoor.activeDefenseMeal) {
            this._kMsgLbl.string = `防线食盒已装入【${app.saveData.indoor.activeDefenseMeal.name}】，本场结束前不能更换，避免浪费。`;
            return;
        }
        app.addItem(outKey, -1);
        if (useTarget === 'defense') {
            app.saveData.indoor.activeDefenseMeal = { recipeId: r.id, name: r.name, buffDesc: r.buffDesc };
            this._kMsgLbl.string = `🛡 已装入塔防防线食盒【${r.name}】！下场防线自动生效（${parsed.summary}）`;
        } else {
            const pendingMeals = [...(app.saveData.indoor.activeDungeonMeals ?? [])];
            if (app.saveData.indoor.activeDungeonMeal) {
                pendingMeals.unshift(app.saveData.indoor.activeDungeonMeal);
                app.saveData.indoor.activeDungeonMeal = null;
            }
            const existing = pendingMeals.find((meal) => meal.recipeId === r.id);
            if (existing) existing.count = Math.max(1, existing.count ?? 1) + 1;
            else pendingMeals.push({ recipeId: r.id, name: r.name, buffDesc: r.buffDesc, count: 1 });
            app.saveData.indoor.activeDungeonMeals = pendingMeals;
            const pendingCount = pendingMeals.reduce((total, meal) => total + Math.max(1, meal.count ?? 1), 0);
            this._kMsgLbl.string = `🍽 已为下一趟地牢准备【${r.name}】1份，队列共${pendingCount}份；每趟限用1份（${parsed.summary}）`;
        }
        app.persist('serve_meal');
        AudioManager.inst.playSfx('coin');
        this._refreshKitchenView();
    }

    public open(onToast?: (msg: string) => void, focusMode: 'room' | 'kitchen' = 'room'): void {
        this._ensureBuilt();
        this._onToast = onToast ?? null;
        this._open = true;
        this._editMode = false;
        this._drawerOpen = false;
        if (this._drawerToggleBtn?.isValid) this._drawerToggleBtn.active = false;
        this._placingFurnId = null;
        this._selectedUid = null;
        this._dragUid = null;
        this._isDragging = false;
        this._hoverCell = null;
        this._dragGhost.active = false;
        this._dragHoverGfx.clear();
        this._gridRoot.setPosition(0, GRID_CENTER_Y, 0);
        this._dragHoverGfx.node.setPosition(0, GRID_CENTER_Y, 0);
        if (this._roomToastNode) this._roomToastNode.active = false;
        this._panel.active = true;

        if (focusMode === 'kitchen') {
            this._roomView.active = false;
            this._kitchenView.active = true;
            this._kTab = 'craftable';
            this._kPage = 0;
            this._kMsgLbl.string = '炉火正旺，点选左侧食谱查看原料与战前增益，烹成后可直接享用上阵';
            this._refreshKitchenView();
        } else {
            this._roomView.active = true;
            this._kitchenView.active = false;
            this._refreshRoomView();
        }
    }

    public close(): void {
        this._open = false;
        this._editMode = false;
        this._drawerOpen = false;
        if (this._drawerToggleBtn?.isValid) this._drawerToggleBtn.active = false;
        this._placingFurnId = null;
        this._selectedUid = null;
        this._dragGhost.active = false;
        this._dragHoverGfx.clear();
        this._gridRoot.setPosition(0, GRID_CENTER_Y, 0);
        this._dragHoverGfx.node.setPosition(0, GRID_CENTER_Y, 0);
        if (this._roomToastNode) this._roomToastNode.active = false;
        this._panel.active = false;
    }
}
