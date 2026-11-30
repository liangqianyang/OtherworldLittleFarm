/**
 * 《异界小农场 2.0》（V3 第二期）：16 把农趣国风兵器库与品质系统
 */
export type WeaponId =
    | 'bamboo_sword' | 'wind_crossbow' | 'flame_shotgun' | 'thunder_staff'
    | 'frost_fan' | 'spirit_blade_box' | 'golden_hoe' | 'popcorn_cannon'
    | 'ink_judge_brush' | 'fuxi_guqin' | 'bagua_chakram' | 'lion_dance_hammer'
    | 'drunken_gourd' | 'tanghulu_repeater' | 'lotus_cannon' | 'christmas_pine_staff';

export type WeaponRarity = 0 | 1 | 2 | 3 | 4;

export interface WeaponDef {
    id: WeaponId; artKey: string; name: string; tag: string; desc: string;
    kind: 'melee' | 'arrow' | 'shotgun' | 'lightning' | 'frost' | 'homing';
    baseDamage: number; energyCost: number; cooldown: number; critChance: number;
    range: number; projSpeed: number; burstCount: number; spreadDeg: number;
    canSlashBullets: boolean; colorHex: string; accentHex: string;
}

export interface WeaponInstance { id: WeaponId; rarity: WeaponRarity; }

export const RARITY_NAMES: readonly string[] = ['凡铁', '青灵', '玄玉', '天罡', '仙器'];
export const RARITY_COLORS: readonly string[] = ['#E5E7EB', '#4ADE80', '#60A5FA', '#C084FC', '#FB923C'];
export const RARITY_DMG_MULT: readonly number[] = [1.0, 1.25, 1.55, 1.92, 2.38];
export const RARITY_CRIT_BONUS: readonly number[] = [0, 0.04, 0.08, 0.14, 0.22];

export const DUNGEON_WEAPONS: Record<WeaponId, WeaponDef> = {
    bamboo_sword: { id: 'bamboo_sword', artKey: 'wpn_bamboo_sword', name: '青竹斩灵剑', tag: '近战·劈弹幕', desc: '开局默认佩剑：0耗蓝大弧度剑气斩，可劈散敌方弹幕，第3段穿透月牙波', kind: 'melee', baseDamage: 14, energyCost: 0, cooldown: 0.30, critChance: 0.18, range: 132, projSpeed: 640, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#6EE7B7', accentHex: '#ECFDF5' },
    wind_crossbow: { id: 'wind_crossbow', artKey: 'wpn_wind_crossbow', name: '疾风竹连弩', tag: '速射·高暴击', desc: '低耗蓝高频连射青羽箭，弹道轻快、暴击率高', kind: 'arrow', baseDamage: 11, energyCost: 1, cooldown: 0.16, critChance: 0.26, range: 640, projSpeed: 840, burstCount: 1, spreadDeg: 5, canSlashBullets: false, colorHex: '#34D399', accentHex: '#FDE68A' },
    flame_shotgun: { id: 'flame_shotgun', artKey: 'wpn_flame_shotgun', name: '爆炎赤火铳', tag: '霰弹·贴脸爆发', desc: '扇形5发赤焰火弹齐射，命中炸出火焰冲击波并附带灼烧', kind: 'shotgun', baseDamage: 10, energyCost: 3, cooldown: 0.52, critChance: 0.16, range: 390, projSpeed: 680, burstCount: 5, spreadDeg: 36, canSlashBullets: false, colorHex: '#FB923C', accentHex: '#FEF08A' },
    thunder_staff: { id: 'thunder_staff', artKey: 'wpn_thunder_staff', name: '九天惊雷杖', tag: '连锁闪电·清场', desc: '瞬发锯齿天雷，命中后自动弹射附近3名敌人，清群怪极爽', kind: 'lightning', baseDamage: 24, energyCost: 4, cooldown: 0.48, critChance: 0.22, range: 520, projSpeed: 0, burstCount: 3, spreadDeg: 0, canSlashBullets: false, colorHex: '#93C5FD', accentHex: '#E0F2FE' },
    frost_fan: { id: 'frost_fan', artKey: 'wpn_frost_fan', name: '玄冰散华扇', tag: '穿透·冰冻控制', desc: '扇形挥出3枚穿透寒冰棱刃，命中减速并有概率冻结敌人', kind: 'frost', baseDamage: 13, energyCost: 2, cooldown: 0.36, critChance: 0.20, range: 560, projSpeed: 620, burstCount: 3, spreadDeg: 26, canSlashBullets: true, colorHex: '#67E8F9', accentHex: '#F0F9FF' },
    spirit_blade_box: { id: 'spirit_blade_box', artKey: 'wpn_spirit_blade_box', name: '青云飞剑匣', tag: '自动追踪·御剑', desc: '放出2柄青光追踪飞剑绕掩体穿刺敌人，操作省心流畅', kind: 'homing', baseDamage: 12, energyCost: 2, cooldown: 0.34, critChance: 0.22, range: 680, projSpeed: 540, burstCount: 2, spreadDeg: 32, canSlashBullets: false, colorHex: '#A78BFA', accentHex: '#EDE9FE' },
    golden_hoe: { id: 'golden_hoe', artKey: 'wpn_golden_hoe', name: '金箍灵锄', tag: '重击·破韧劈弹', desc: '0耗蓝重型农具神兵，挥砍范围广、自带破甲重击，专克霸体怪', kind: 'melee', baseDamage: 22, energyCost: 0, cooldown: 0.44, critChance: 0.22, range: 148, projSpeed: 600, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#FBBF24', accentHex: '#FEF3C7' },
    popcorn_cannon: { id: 'popcorn_cannon', artKey: 'wpn_popcorn_cannon', name: '爆米花玉米炮', tag: '农趣霰弹·清场', desc: '黄金玉米装填的爆裂重炮，4发炽热玉米花齐射清场爽快', kind: 'shotgun', baseDamage: 13, energyCost: 3, cooldown: 0.46, critChance: 0.18, range: 440, projSpeed: 660, burstCount: 4, spreadDeg: 30, canSlashBullets: false, colorHex: '#FACC15', accentHex: '#FEF9C3' },
    ink_judge_brush: { id: 'ink_judge_brush', artKey: 'wpn_ink_judge_brush', name: '泼墨判官笔', tag: '墨韵近战·斩弹', desc: '挥毫泼墨斩断弹幕，附带高暴击水墨剑气', kind: 'melee', baseDamage: 19, energyCost: 1, cooldown: 0.34, critChance: 0.24, range: 142, projSpeed: 680, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#94A3B8', accentHex: '#F1F5F9' },
    fuxi_guqin: { id: 'fuxi_guqin', artKey: 'wpn_fuxi_guqin', name: '伏羲古琴', tag: '音波穿透·冰缓', desc: '抚弦激荡3道寒音气刃，大范围穿透减速敌人', kind: 'frost', baseDamage: 17, energyCost: 3, cooldown: 0.42, critChance: 0.22, range: 620, projSpeed: 660, burstCount: 3, spreadDeg: 22, canSlashBullets: false, colorHex: '#5EEAD4', accentHex: '#CCFBF1' },
    bagua_chakram: { id: 'bagua_chakram', artKey: 'wpn_bagua_chakram', name: '八卦乾坤圈', tag: '回旋追踪·高暴', desc: '掷出2枚自动追踪的八卦金圈，持续追击掩体后目标', kind: 'homing', baseDamage: 16, energyCost: 2, cooldown: 0.32, critChance: 0.25, range: 700, projSpeed: 580, burstCount: 2, spreadDeg: 28, canSlashBullets: false, colorHex: '#F59E0B', accentHex: '#FEF3C7' },
    lion_dance_hammer: { id: 'lion_dance_hammer', artKey: 'wpn_lion_dance_hammer', name: '舞狮绣球锤', tag: '重锤·清弹幕', desc: '舞狮庆典重锤，大范围砸击劈碎弹幕并重创群怪', kind: 'melee', baseDamage: 28, energyCost: 2, cooldown: 0.56, critChance: 0.20, range: 158, projSpeed: 580, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#EF4444', accentHex: '#FEE2E2' },
    drunken_gourd: { id: 'drunken_gourd', artKey: 'wpn_drunken_gourd', name: '醉仙酒葫芦', tag: '烈酒火浪·范围', desc: '喷吐4股烈焰仙酿火弹，命中范围爆燃', kind: 'shotgun', baseDamage: 15, energyCost: 3, cooldown: 0.45, critChance: 0.19, range: 430, projSpeed: 640, burstCount: 4, spreadDeg: 32, canSlashBullets: false, colorHex: '#F97316', accentHex: '#FFEDD5' },
    tanghulu_repeater: { id: 'tanghulu_repeater', artKey: 'wpn_tanghulu_repeater', name: '糖葫芦连珠枪', tag: '双发速射·甜爆', desc: '极速双发糖果灵矢连珠齐射，手感轻快', kind: 'arrow', baseDamage: 12, energyCost: 1, cooldown: 0.20, critChance: 0.24, range: 640, projSpeed: 820, burstCount: 2, spreadDeg: 10, canSlashBullets: false, colorHex: '#FB7185', accentHex: '#FFE4E6' },
    lotus_cannon: { id: 'lotus_cannon', artKey: 'wpn_lotus_cannon', name: '莲藕连环炮', tag: '七孔齐射·爆发', desc: '莲藕重炮一次射出4发水雷弹，贴脸与中距皆强', kind: 'shotgun', baseDamage: 15, energyCost: 3, cooldown: 0.42, critChance: 0.21, range: 480, projSpeed: 700, burstCount: 4, spreadDeg: 28, canSlashBullets: false, colorHex: '#38BDF8', accentHex: '#E0F2FE' },
    christmas_pine_staff: { id: 'christmas_pine_staff', artKey: 'wpn_christmas_pine_staff', name: '圣诞星铃松枝杖', tag: '绝品雷链·终极', desc: '圣诞灵松锻造的终极法杖，4目标连锁星雷横扫全场', kind: 'lightning', baseDamage: 30, energyCost: 4, cooldown: 0.44, critChance: 0.28, range: 600, projSpeed: 0, burstCount: 4, spreadDeg: 0, canSlashBullets: false, colorHex: '#34D399', accentHex: '#FEF08A' },
};

export const STARTER_WEAPON_LIST: readonly WeaponId[] = [
    'bamboo_sword', 'wind_crossbow', 'flame_shotgun', 'thunder_staff',
    'frost_fan', 'spirit_blade_box', 'golden_hoe', 'popcorn_cannon',
    'ink_judge_brush', 'fuxi_guqin', 'bagua_chakram', 'lion_dance_hammer',
    'drunken_gourd', 'tanghulu_repeater', 'lotus_cannon', 'christmas_pine_staff',
];

export function getWeaponDef(id: WeaponId): WeaponDef { return DUNGEON_WEAPONS[id] ?? DUNGEON_WEAPONS.bamboo_sword; }
export function getWeaponDisplayName(inst: WeaponInstance): string { return `${RARITY_NAMES[inst.rarity]}·${getWeaponDef(inst.id).name}`; }
export function getWeaponDamage(inst: WeaponInstance, bonusMult = 1): number { return Math.max(1, Math.round(getWeaponDef(inst.id).baseDamage * RARITY_DMG_MULT[inst.rarity] * bonusMult)); }
export function getWeaponCrit(inst: WeaponInstance, bonusCrit = 0): number { return Math.min(0.85, getWeaponDef(inst.id).critChance + RARITY_CRIT_BONUS[inst.rarity] + bonusCrit); }

export function rollWeaponDrop(stageNum: number, excludeIds: WeaponId[] = []): WeaponInstance {
    const pool = STARTER_WEAPON_LIST.filter((id) => !excludeIds.includes(id));
    const pickPool = pool.length > 0 ? pool : STARTER_WEAPON_LIST;
    const id = pickPool[Math.floor(Math.random() * pickPool.length)];
    const r = Math.random();
    let rarity: WeaponRarity = 1;
    if (stageNum >= 40) rarity = r < 0.28 ? 4 : r < 0.72 ? 3 : 2;
    else if (stageNum >= 20) rarity = r < 0.15 ? 4 : r < 0.50 ? 3 : 2;
    else if (stageNum >= 6) rarity = r < 0.12 ? 3 : r < 0.55 ? 2 : 1;
    else rarity = r < 0.28 ? 2 : 1;
    return { id, rarity };
}
