/**
 * 《异界小农场 2.0》（V3 第二期）：万物图鉴统一核心引擎（CodexSystem）
 */
import type { CodexCategoryId, CodexEntryState, PlantDef, FishDef, WeaponDef, AcceleratorDef } from './GameTypes';
import { DataManager } from './DataManager';
import { ENEMY_STATS } from '../gameplay/dungeon/DungeonConfig';
import { EventBus } from './EventBus';
import { AppRuntime } from '../app/AppRuntime';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';

export interface CodexDisplayItem {
    id: string;
    category: CodexCategoryId;
    name: string;
    tierLabel: string;
    state: 'locked' | 'heard' | 'unlocked';
    count: number;
    claimedReward: boolean;
    clue: string;
    detail: string;
    artKey?: string;
    rewardGold: number;
    rewardQi: number;
    /** B-8：现实动森派「岁时限定」标记——不计入常规 100% 里程碑分母 */
    isFestivalLimited?: boolean;
}

export interface CodexMilestone {
    percent: number;
    title: string;
    rewardGold: number;
    rewardItemId?: string;
    rewardItemName?: string;
    rewardItemCount?: number;
}

export const CODEX_MILESTONES: readonly CodexMilestone[] = [
    { percent: 15, title: '初识百草', rewardGold: 120, rewardItemId: 'accel_wood_ash', rewardItemName: '草木灰肥', rewardItemCount: 3 },
    { percent: 30, title: '农渔通晓', rewardGold: 220, rewardItemId: 'accel_spring_dew', rewardItemName: '春雨甘露壶', rewardItemCount: 2 },
    { percent: 50, title: '十洲博闻', rewardGold: 400, rewardItemId: 'accel_spirit_spring', rewardItemName: '千年灵泉水', rewardItemCount: 2 },
    { percent: 75, title: '灵界掌典', rewardGold: 680, rewardItemId: 'accel_gold_hourglass', rewardItemName: '金曦时光沙漏', rewardItemCount: 2 },
    { percent: 100, title: '万物宗师', rewardGold: 1200, rewardItemId: 'accel_gold_hourglass', rewardItemName: '金曦时光沙漏', rewardItemCount: 5 },
];

const SEASON_CN: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
const SEGMENT_CN: Record<string, string> = {
    upstream_brook: '上游寒溪',
    midstream_lotus: '中游荷塘',
    downstream_estuary: '下游入海口',
    secret_deep_pool: '秘境暗河(30关解锁)',
};
const TIER_CN: Record<string, string> = {
    common: '凡品', uncommon: '灵品', spirit: '灵品', rare: '珍品', solar_limited: '绝品', legend: '绝品',
};

const PREVIEW_RECIPES = [
    { id: 'dish_spring_greens', name: '清炒青露菜', clue: '室外灶棚用青露菜烹制', detail: '家常暖胃 · 享用后滋养主岛灵脉' },
    { id: 'dish_brook_soup', name: '寒溪鲜鱼汤', clue: '上游寒溪钓获鲜鱼后烹制', detail: '江河鱼鲜 · 提升地牢移速与翻滚手感' },
    { id: 'dish_lotus_soup', name: '白露莲鲫豆腐汤', clue: '中游荷塘钓获白露莲鲫后烹制', detail: '江河鱼鲜 · 地牢每房回血' },
    { id: 'dish_estuary_soup', name: '松江莼菜鲈鱼脍', clue: '下游入海口钓获灵鲈/石斑后烹制', detail: '江河鱼鲜 · 法器减耗蓝 30%' },
    { id: 'dish_corn_ribs', name: '黄金玉米排骨汤', clue: '收获黄金玉米后于灶棚解锁', detail: '家常暖胃 · 提升体力与灵气' },
    { id: 'dish_radish_stew', name: '雪玉萝卜牛腩煲', clue: '收获雪玉萝卜后于灶棚解锁', detail: '家常暖胃 · 寒宫防冻暖胃' },
    { id: 'dish_peach_mandarin', name: '清蒸桃花鳜', clue: '春雨上游寒溪钓获桃花鳜鱼', detail: '江河鱼鲜 · 地牢暴击 +12%' },
    { id: 'dish_spicy_crayfish', name: '十三香小龙虾', clue: '夏夜入海口钓获麻辣小龙虾', detail: '江河鱼鲜 · 地牢攻速 +20%' },
];

const PREVIEW_BOSSES = [
    { id: 'boss_ch1_giant_bamboo', name: '古墟竹王', clue: '幽篁古墟 1-10 关底首领', detail: '一洲大首领 · 推荐雷火薯破防' },
    { id: 'boss_ch2_magma_wyrm', name: '赤焰熔蛟', clue: '丹砂熔窟 2-10 关底首领', detail: '二洲大首领 · 推荐寒泉雪鳟汤抗灼' },
    { id: 'boss_ch3_frost_crane', name: '玄冰霜鹤', clue: '寒玉冰宫 3-10 关底首领', detail: '三洲大首领 · 推荐老姜汤免疫霜冻' },
    { id: 'boss_ch4_ghost_spider', name: '墨瘴鬼蛛', clue: '墨瘴泽渊 4-10 关底首领', detail: '四洲大首领 · 推荐清明艾草驱瘴' },
    { id: 'boss_ch5_thunder_lord', name: '雷纹星君', clue: '雷纹古塔 5-10 关底首领', detail: '五洲大首领 · 推荐冬瓜盾挡雷链' },
    { id: 'boss_ch6_rift_overlord', name: '裂隙天魔', clue: '裂隙天坛 6-10 关底首领', detail: '六洲大首领 · 推荐 3 号槽绝品清屏' },
    { id: 'boss_sand_emperor', name: '沙海金王', clue: '流沙金墟 7-10 关底首领', detail: '七洲大首领 · 三阶狂暴，推荐金箍灵锄/雷火薯破甲' },
    { id: 'boss_abyss_dragon', name: '沧溟古蛟', clue: '沧溟龙宫 8-10 关底首领', detail: '八洲大首领 · 召唤海妖潮，推荐松江鲈鱼脍减耗蓝' },
    { id: 'boss_bronze_titan', name: '赤铜巨像', clue: '赤铜机关城 9-10 关底首领', detail: '九洲大首领 · 霸体反伤，推荐爆米花炮/冬瓜盾远程破局' },
    { id: 'boss_star_emperor', name: '太虚星帝', clue: '太虚星宫 10-10 终极大首领', detail: '十洲终极大首领 · 三阶星穹觉醒，满配灵植与灵膳决战' },
];

export class CodexSystem {
    private static _inst: CodexSystem | null = null;
    public static get inst(): CodexSystem {
        if (!this._inst) this._inst = new CodexSystem();
        return this._inst;
    }

    private _ensureMap(category: CodexCategoryId): Record<string, CodexEntryState> | null {
        const app = AppRuntime.app;
        if (!app?.ready) return null;
        if (!app.saveData.codexV3) app.saveData.codexV3 = {};
        if (!app.saveData.codexV3[category]) app.saveData.codexV3[category] = {};
        return app.saveData.codexV3[category];
    }

    public unlock(category: CodexCategoryId, id: string, addCount = 1): boolean {
        const app = AppRuntime.app;
        const map = this._ensureMap(category);
        if (!app || !map || !id) return false;
        const prev = map[id];
        const isFirst = !prev || prev.state !== 'unlocked';
        map[id] = { state: 'unlocked', count: (prev?.count ?? 0) + Math.max(1, addCount), claimedReward: prev?.claimedReward ?? false };
        if (category === 'plants' && !app.saveData.codex.plants.includes(id)) app.saveData.codex.plants.push(id);
        else if (category === 'fish' && !app.saveData.codex.fish.includes(id)) app.saveData.codex.fish.push(id);
        else if (category === 'weapons' && !app.saveData.codex.weapons.includes(id)) app.saveData.codex.weapons.push(id);
        if (isFirst) EventBus.inst.emit('codexUpdated', { category, id, state: 'unlocked' });
        return isFirst;
    }

    public getEntryState(category: CodexCategoryId, id: string): CodexEntryState {
        const app = AppRuntime.app;
        if (!app?.ready) return { state: 'locked', count: 0, claimedReward: false };
        const st = app.saveData.codexV3?.[category]?.[id];
        if (st) return st;
        if (category === 'plants' && app.saveData.codex.plants.includes(id)) return { state: 'unlocked', count: 1, claimedReward: false };
        if (category === 'fish' && app.saveData.codex.fish.includes(id)) return { state: 'unlocked', count: 1, claimedReward: false };
        if (category === 'weapons' && (app.saveData.dungeon.unlockedWeapons.includes(id) || app.saveData.codex.weapons.includes(id))) {
            return { state: 'unlocked', count: 1, claimedReward: false };
        }
        if (category === 'decor' && (app.saveData.inventory[id] ?? 0) > 0) {
            return { state: 'unlocked', count: app.saveData.inventory[id] ?? 1, claimedReward: false };
        }
        return { state: 'locked', count: 0, claimedReward: false };
    }

    public getCategoryItems(category: CodexCategoryId): CodexDisplayItem[] {
        const app = AppRuntime.app;
        if (category === 'plants') {
            return DataManager.inst.getAllPlants().map((p: PlantDef) => {
                const st = this.getEntryState('plants', p.id);
                const seasonsText = p.seasons.map((s) => SEASON_CN[s] ?? s).join('/');
                const tier = TIER_CN[p.tier ?? p.rarity] ?? '凡品';
                const slotText = p.battleSlot ? ` · 随身${p.battleSlot}号槽` : '';
                const stock = app?.saveData.inventory[p.id] ?? 0;
                return {
                    id: p.id, category: 'plants', name: p.name, tierLabel: `${tier} · ${p.growDays}天`,
                    state: st.state, count: st.count, claimedReward: !!st.claimedReward,
                    clue: `适种：${seasonsText}季${p.solarTerms.length > 0 ? '（节气/节日限定）' : ''} · 种子 ${p.seedCost} 金`,
                    detail: `${p.description}（仓库存量 ${stock}${slotText}）`,
                    artKey: ({
                        spring_greens: 'crop_spring_greens', golden_rice: 'crop_golden_rice', jade_melon: 'crop_jade_melon',
                        winter_radish: 'crop_winter_radish', thunder_potato: 'plant_thunder_potato', cloud_bamboo_shoot: 'def_cloud_shoot',
                        frost_melon: 'crop_frost_melon', spirit_tea: 'def_rain_tea', sky_bamboo: 'def_sky_bamboo',
                        flame_pepper: 'def_flame_vine', water_lotus: 'def_lotus_pad', thunder_grass: 'crop_thunder_grass',
                        spring_chive: 'crop_spring_chive', sweet_pea: 'crop_sweet_pea', red_strawberry: 'crop_red_strawberry',
                        rapeseed_flower: 'crop_rapeseed_flower', qingming_mugwort: 'crop_qingming_mugwort', golden_corn: 'crop_golden_corn',
                        peanut: 'crop_peanut', jade_lotus_root: 'crop_jade_lotus_root', bitter_melon: 'crop_bitter_melon',
                        edamame: 'crop_edamame', autumn_rice: 'crop_autumn_rice', honey_sweet_potato: 'crop_honey_sweet_potato',
                        golden_pumpkin: 'crop_golden_pumpkin', qianxi_chestnut: 'crop_qianxi_chestnut', iron_yam: 'crop_iron_yam',
                        agate_pomegranate: 'crop_agate_pomegranate', fuji_spirit_apple: 'crop_fuji_spirit_apple',
                        venom_mushroom: 'crop_venom_mushroom', frost_plum: 'crop_frost_plum', jade_cabbage: 'crop_jade_cabbage',
                        winter_bamboo_shoot: 'crop_winter_bamboo_shoot', aged_ginger: 'crop_aged_ginger', purple_garlic: 'crop_purple_garlic',
                        iron_wax_gourd: 'def_iron_melon', mystic_ice_lotus: 'crop_mystic_ice_lotus', kumquat: 'crop_kumquat',
                        purple_thunder_bamboo: 'crop_purple_thunder_bamboo', taixu_star_orchid: 'crop_taixu_star_orchid',
                        fest_spring_plum: 'crop_fest_spring_plum', fest_lantern_fruit: 'crop_fest_lantern_fruit',
                        fest_qingming_jade_ai: 'crop_fest_qingming_jade_ai', fest_dragon_calamus: 'crop_fest_dragon_calamus',
                        fest_qixi_star_vine: 'crop_fest_qixi_star_vine', fest_midautumn_osmanthus: 'crop_fest_midautumn_osmanthus',
                        fest_chongyang_chrysanthemum: 'crop_fest_chongyang_chrysanthemum', fest_christmas_pine: 'crop_fest_christmas_pine',
                    } as Record<string, string>)[p.id] ?? (p.category === 'combo' ? 'plant_sky_bamboo_combo' : 'crop_spring_greens'),
                    rewardGold: p.tier === 'legend' ? 50 : p.tier === 'rare' ? 30 : 15, rewardQi: 3,
                };
            });
        }
        if (category === 'fish') {
            return DataManager.inst.getAllFish().map((f: FishDef) => {
                const st = this.getEntryState('fish', f.id);
                const segs = f.riverSegments.map((s) => SEGMENT_CN[s] ?? s).join('/');
                const seasons = f.seasons.map((s) => SEASON_CN[s] ?? s).join('/');
                return {
                    id: f.id, category: 'fish', name: f.name, tierLabel: `${TIER_CN[f.rarity] ?? '凡品'} · 舒心+${f.aquariumComfort}`,
                    state: st.state, count: st.count, claimedReward: !!st.claimedReward,
                    clue: `水域：${segs} · ${seasons}季`,
                    detail: `${f.description}（售价 ${f.sellPrice} 金）`,
                    artKey: ({
            jade_minnow: 'fish_jade_minnow',
            silver_trout: 'fish_brook_trout',
            thunder_eel: 'fish_thunder_eel',
            frost_char: 'fish_frost_char',
            amber_loach: 'fish_brook_loach',
            crimson_koi: 'fish_lotus_koi',
            lotus_crucian: 'fish_lotus_crucian',
            moon_carp: 'fish_moon_carp',
            silver_whitebait: 'fish_silver_whitebait',
            tide_grouper: 'fish_estuary_perch',
            moon_jelly: 'fish_moon_jelly',
            storm_bass: 'fish_estuary_dragon',
            peach_mandarin_fish: 'fish_peach_mandarin_fish',
            mountain_stone_loach: 'fish_mountain_stone_loach',
            dongting_wuchang: 'fish_dongting_wuchang',
            yangcheng_crab: 'fish_yangcheng_crab',
            yangtze_saury: 'fish_yangtze_saury',
            spicy_crayfish: 'fish_spicy_crayfish',
            taihu_whitefish: 'fish_taihu_whitefish',
            wujiang_snakehead: 'fish_wujiang_snakehead',
            bighead_carp: 'fish_bighead_carp',
            golden_shell_turtle: 'fish_golden_shell_turtle',
            snow_naked_carp: 'fish_snow_naked_carp',
            dragon_leap_koi: 'fish_dragon_leap_koi',
            brook_loach: 'fish_brook_loach',
            brook_trout: 'fish_brook_trout',
            lotus_koi: 'fish_lotus_koi',
            estuary_perch: 'fish_estuary_perch',
            estuary_dragon: 'fish_estuary_dragon',
        } as Record<string, string>)[f.id] ?? 'fish_lotus_koi',
                    rewardGold: f.rarity === 'solar_limited' ? 50 : f.rarity === 'rare' ? 30 : 15, rewardQi: 3,
                };
            });
        }
        if (category === 'weapons') {
            return DataManager.inst.getAllWeapons().map((w: WeaponDef) => {
                const st = this.getEntryState('weapons', w.id);
                const recipeStr = w.craftRecipe.length === 0
                    ? '开局默认佩剑'
                    : w.craftRecipe.map((r) => `${this._itemLabel(r.itemId)}×${r.count}`).join(' + ') + (w.craftGold ? ` + ${w.craftGold}金` : '');
                return {
                    id: w.id, category: 'weapons', name: w.name, tierLabel: `${TIER_CN[w.rarity] ?? '凡品'} · 伤${w.damage}`,
                    state: st.state, count: st.count, claimedReward: !!st.claimedReward,
                    clue: `锻造配方：${recipeStr}`, detail: w.description, artKey: w.artKey ?? `wpn_${w.id}`, rewardGold: 35, rewardQi: 4,
                };
            });
        }
        if (category === 'tools') {
            return DataManager.inst.getAllAccelerators().map((a: AcceleratorDef) => {
                const st = this.getEntryState('tools', a.id);
                const legacySt = this.getEntryState('decor', a.id);
                const stock = app?.saveData.inventory[a.id] ?? 0;
                const unlocked = stock > 0 || st.state === 'unlocked' || legacySt.state === 'unlocked';
                return {
                    id: a.id, category: 'tools', name: a.name, tierLabel: a.instant ? '急守瞬熟' : `推进+${a.addDays}天`,
                    state: unlocked ? 'unlocked' : st.state, count: Math.max(st.count, legacySt.count, stock),
                    claimedReward: !!(st.claimedReward || legacySt.claimedReward),
                    clue: a.buyPrice > 0 ? `陆伯商铺 / 农耕百宝箱催熟页签施用` : '地牢首领/塔防首通/图鉴里程碑获取',
                    detail: `${a.description}（当前库存 ${stock}，靠近农田点「农耕匣→催熟灵宝」即可施用）`, artKey: a.id, rewardGold: 20, rewardQi: 2,
                };
            });
        }
        if (category === 'decor') {
            const FURNS: { id: string; name: string; comfort: number; clue: string; fest?: boolean }[] = [
                { id: 'furn_bed_wood', name: '雕花木床', comfort: 6, clue: '主角雅居默认卧榻' },
                { id: 'furn_stove_clay', name: '暖炉火盆', comfort: 4, clue: '主角雅居默认暖炉' },
                { id: 'furn_screen_ink', name: '山水屏风', comfort: 10, clue: '南岸码头阿棠商铺购入' },
                { id: 'furn_lantern_rabbit', name: '玉兔花灯', comfort: 8, clue: '南岸码头阿棠商铺购入' },
                { id: 'furn_aquarium_porcelain', name: '青瓷鱼缸', comfort: 12, clue: '南岸码头阿棠商铺购入' },
                { id: 'furn_tea_table', name: '雅致茶案', comfort: 9, clue: '南岸码头阿棠商铺购入' },
                { id: 'furn_corn_lamp', name: '玉米暖光灯', comfort: 12, clue: '阿棠商铺 / 现实元宵庆典' },
                { id: 'furn_pumpkin_lantern', name: '南瓜雕花门灯', comfort: 14, clue: '阿棠商铺 / 现实端午中秋庆典' },
                { id: 'furn_chili_string', name: '红椒喜庆门串', comfort: 11, clue: '阿棠商铺 / 现实春节庆典' },
                { id: 'furn_peach_screen', name: '十里桃花屏风', comfort: 18, clue: '阿棠好感度达到 150 专属赠予' },
                { id: 'furn_christmas_pine', name: '圣诞灵松树', comfort: 28, clue: '现实圣诞庆典（12/23–12/27）限定绝品', fest: true },
            ];
            return FURNS.map((f) => {
                const st = this.getEntryState('decor', f.id);
                const placed = !!app?.saveData.indoor.furniture.some((x) => x.furnitureId === f.id);
                const inBag = (app?.saveData.inventory[f.id] ?? 0) > 0;
                const unlocked = placed || inBag || st.state === 'unlocked';
                return {
                    id: f.id, category: 'decor', name: f.name,
                    tierLabel: f.fest ? `岁时限定 · 舒心+${f.comfort}` : `雅居摆件 · 舒心+${f.comfort}`,
                    state: unlocked ? 'unlocked' : st.state,
                    count: unlocked ? Math.max(1, st.count) : 0,
                    claimedReward: !!st.claimedReward,
                    clue: f.clue,
                    detail: `摆放于主角农舍雅居可提升舒心度 +${f.comfort}，增益垂钓判定与晨起状态。`,
                    artKey: f.id, rewardGold: 25, rewardQi: 3,
                    isFestivalLimited: !!f.fest,
                };
            });
        }
        if (category === 'recipes') {
            const list = DataManager.inst.getAllRecipes();
            if (list.length > 0) {
                const grpCn: Record<string, string> = { home: '家常暖胃', eight_cuisines: '八大菜系', fish_feast: '江河鱼鲜', festival: '节气佳节' };
                return list.map((r) => {
                    const st = this.getEntryState('recipes', r.id);
                    const ingTxt = r.ingredients.map((i) => `${this._itemLabel(i.itemId)}×${i.count}`).join(' + ');
                    return {
                        id: r.id, category: 'recipes', name: r.name, tierLabel: `${grpCn[r.group] ?? '灵膳'} · 灵脉+${r.qiGain}`,
                        state: st.state, count: st.count, claimedReward: !!st.claimedReward,
                        clue: `灶棚食材：${ingTxt}`, detail: `${r.buffDesc}｜${r.description}`, artKey: r.id, rewardGold: 25, rewardQi: 3,
                    };
                });
            }
            return PREVIEW_RECIPES.map((r) => {
                const st = this.getEntryState('recipes', r.id);
                const fbDishMap: Record<string, string> = { dish_brook_soup: 'dish_crucian_tofu', dish_lotus_soup: 'dish_crucian_tofu', dish_estuary_soup: 'dish_songjiang_bass' };
                return { id: r.id, category: 'recipes', name: r.name, tierLabel: '中华灵膳', state: st.state, count: st.count, claimedReward: !!st.claimedReward, clue: r.clue, detail: r.detail, artKey: fbDishMap[r.id] ?? r.id, rewardGold: 25, rewardQi: 3 };
            });
        }
        const baseBosses = PREVIEW_BOSSES.map((b) => {
            const st = this.getEntryState('bosses', b.id);
            const grandArt: Record<string, string> = {
                boss_ch1_giant_bamboo: 'boss_ch1_stone_spirit', boss_ch2_magma_wyrm: 'boss_ch2_magma_wyrm',
                boss_ch3_frost_crane: 'boss_ch3_frost_crane', boss_ch4_ghost_spider: 'boss_ch4_ghost_spider',
                boss_ch5_thunder_lord: 'boss_ch5_thunder_lord', boss_ch6_rift_overlord: 'boss_ch6_rift_overlord',
                boss_sand_emperor: 'boss_ch7_sand_emperor', boss_abyss_dragon: 'boss_ch8_abyss_dragon',
                boss_bronze_titan: 'boss_ch9_bronze_titan', boss_star_emperor: 'boss_ch10_star_emperor',
            };
            return { id: b.id, category: 'bosses' as CodexCategoryId, name: b.name, tierLabel: '十洲大首领', state: st.state, count: st.count, claimedReward: !!st.claimedReward, clue: b.clue, detail: b.detail, artKey: grandArt[b.id] ?? ENEMY_STATS[b.id as keyof typeof ENEMY_STATS]?.spritePrefix, rewardGold: 45, rewardQi: 5 };
        });
        const festBosses = DataManager.inst.getAllFestivals().map((f) => {
            const st = this.getEntryState('bosses', f.bossKind);
            return { id: f.bossKind, category: 'bosses' as CodexCategoryId, name: f.bossName, tierLabel: '岁时限定 · 现实佳节Boss', state: st.state, count: st.count, claimedReward: !!st.claimedReward, clue: f.name, detail: f.description, artKey: ENEMY_STATS[f.bossKind as keyof typeof ENEMY_STATS]?.spritePrefix ?? f.bossKind, rewardGold: 60, rewardQi: 6, isFestivalLimited: true };
        });
        const miniBosses = DataManager.inst.getAllMiniBosses().map((m) => {
            const st = this.getEntryState('bosses', m.id);
            const aff = m.affix !== 'none' ? ` · ${m.affixLabel}` : '';
            return {
                id: m.id,
                category: 'bosses' as CodexCategoryId,
                name: `${m.label} ${m.title}`,
                tierLabel: `${m.biomeName}小Boss${aff}`,
                state: st.state,
                count: st.count,
                claimedReward: !!st.claimedReward,
                clue: `${m.biomeName} ${m.label} 终房守关小首领`,
                detail: `${m.mechanic}｜克制：${m.counterTip}`,
                artKey: m.artKey ?? ENEMY_STATS[m.baseKind as keyof typeof ENEMY_STATS]?.spritePrefix,
                rewardGold: 20,
                rewardQi: 2,
            };
        });
        return [...baseBosses, ...festBosses, ...miniBosses];
    }

    public claimEntryReward(category: CodexCategoryId, id: string): { ok: boolean; message: string } {
        const app = AppRuntime.app;
        const map = this._ensureMap(category);
        if (!app || !map) return { ok: false, message: '系统初始化中' };
        const item = this.getCategoryItems(category).find((x) => x.id === id);
        if (!item) return { ok: false, message: '未找到该图鉴条目' };
        if (item.state !== 'unlocked') return { ok: false, message: '尚未解锁，无法领取首解奖励' };
        if (item.claimedReward) return { ok: false, message: '已领取过该条目首解奖励' };
        map[id] = { state: 'unlocked', count: Math.max(1, item.count), claimedReward: true };
        app.addGold(item.rewardGold);
        SpiritQiSystem.inst.addQi(item.rewardQi, 'codex_first_unlock');
        app.persist(`codex_claim_${id}`);
        EventBus.inst.emit('codexUpdated', { category, id, state: 'unlocked' });
        return { ok: true, message: `领取【${item.name}】首解赏：金币 +${item.rewardGold}、灵脉 +${item.rewardQi}！` };
    }

    public getOverallProgress(): { unlocked: number; total: number; percent: number } {
        const cats: CodexCategoryId[] = ['plants', 'fish', 'weapons', 'decor', 'tools', 'recipes', 'bosses'];
        let unlocked = 0;
        let total = 0;
        for (const c of cats) {
            // B-8：纯粹动森派解耦——现实「岁时限定」条目作为荣耀收藏，不卡常规 100% 里程碑分母！
            const list = this.getCategoryItems(c).filter((i) => !i.isFestivalLimited && !i.id.startsWith('fest_'));
            total += list.length;
            unlocked += list.filter((i) => i.state === 'unlocked').length;
        }
        return { unlocked, total, percent: total > 0 ? Math.floor((unlocked / total) * 100) : 0 };
    }

    public claimNextMilestone(): { ok: boolean; message: string } {
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, message: '系统初始化中' };
        const claimed = app.saveData.codexMilestonesClaimed ?? (app.saveData.codexMilestonesClaimed = []);
        const prog = this.getOverallProgress();
        const target = CODEX_MILESTONES.find((m) => prog.percent >= m.percent && !claimed.includes(m.percent));
        if (!target) return { ok: false, message: `当前总收集度 ${prog.percent}%，暂无可领取的里程碑奖励` };
        claimed.push(target.percent);
        app.addGold(target.rewardGold);
        if (target.rewardItemId && target.rewardItemCount) app.addItem(target.rewardItemId, target.rewardItemCount);
        app.persist(`codex_milestone_${target.percent}`);
        EventBus.inst.emit('codexUpdated', { category: 'milestone', id: String(target.percent), state: 'unlocked' });
        return { ok: true, message: `达成里程碑【${target.title} ${target.percent}%】！金币 +${target.rewardGold}${target.rewardItemName ? `、${target.rewardItemName}×${target.rewardItemCount}` : ''}` };
    }

    public claimAllRewards(): { ok: boolean; count: number; totalGold: number; totalQi: number; message: string } {
        const app = AppRuntime.app;
        if (!app?.ready) return { ok: false, count: 0, totalGold: 0, totalQi: 0, message: '存档尚未就绪' };
        const cats: CodexCategoryId[] = ['plants', 'fish', 'weapons', 'decor', 'tools', 'recipes', 'bosses'];
        let count = 0;
        let totalGold = 0;
        let totalQi = 0;
        for (const c of cats) {
            for (const item of this.getCategoryItems(c)) {
                if (item.state === 'unlocked' && !item.claimedReward) {
                    const res = this.claimEntryReward(c, item.id);
                    if (res.ok) {
                        count += 1;
                        totalGold += item.rewardGold;
                        totalQi += item.rewardQi;
                    }
                }
            }
        }
        let mCount = 0;
        while (this.claimNextMilestone().ok) mCount += 1;
        if (count === 0 && mCount === 0) {
            return { ok: false, count: 0, totalGold: 0, totalQi: 0, message: '当前暂无可领取的图鉴奖励' };
        }
        const mTxt = mCount > 0 ? ` + ${mCount} 档里程碑大赏` : '';
        return {
            ok: true,
            count: count + mCount,
            totalGold,
            totalQi,
            message: `一键领赏成功：${count} 项首解（+${totalGold}金 +${totalQi}灵脉）${mTxt}！`,
        };
    }

    public getClaimableRedDotCount(): number {
        const app = AppRuntime.app;
        if (!app?.ready) return 0;
        const cats: CodexCategoryId[] = ['plants', 'fish', 'weapons', 'decor', 'tools', 'recipes', 'bosses'];
        let cnt = 0;
        for (const c of cats) {
            for (const item of this.getCategoryItems(c)) {
                if (item.state === 'unlocked' && !item.claimedReward) cnt += 1;
            }
        }
        const prog = this.getOverallProgress();
        const claimed = app.saveData.codexMilestonesClaimed ?? [];
        for (const m of CODEX_MILESTONES) {
            if (prog.percent >= m.percent && !claimed.includes(m.percent)) cnt += 1;
        }
        return cnt;
    }

    private _itemLabel(itemId: string): string {
        if (itemId === 'iron_ore' || itemId === 'xuan_iron') return '玄铁';
        if (itemId === 'wood') return '木材';
        if (itemId === 'stone') return '青石';
        if (itemId === 'spring_bamboo_shoot') return '春笋';
        if (itemId === 'winter_bamboo_shoot') return '冬笋';
        if (itemId === 'bamboo_leaf') return '清露竹叶';
        if (itemId === 'peach_blossom') return '桃花瓣';
        if (itemId === 'spirit_peach') return '水蜜灵桃';
        if (itemId === 'immortal_peach') return '千年蟠桃';
        return DataManager.inst.getPlant(itemId)?.name ?? DataManager.inst.getFish(itemId)?.name ?? itemId;
    }
}
