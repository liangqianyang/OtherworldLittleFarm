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
    tier: 1 | 2 | 3; unlockChapter: number;
    kind: 'melee' | 'arrow' | 'shotgun' | 'lightning' | 'frost' | 'homing' | 'sonic';
    baseDamage: number; energyCost: number; cooldown: number; critChance: number;
    range: number; projSpeed: number; burstCount: number; spreadDeg: number;
    canSlashBullets: boolean; colorHex: string; accentHex: string;
}

export interface WeaponInstance { id: WeaponId; rarity: WeaponRarity; upgradesUsed?: number; }

export const RARITY_NAMES: readonly string[] = ['凡铁', '青灵', '玄玉', '天罡', '仙器'];
export const RARITY_COLORS: readonly string[] = ['#E5E7EB', '#4ADE80', '#60A5FA', '#C084FC', '#FB923C'];
// 二期数值收口：品质倍率平滑收敛，杜绝单把仙器碾压整洲数值
export const RARITY_DMG_MULT: readonly number[] = [1.0, 1.25, 1.55, 1.95, 2.40];
export const RARITY_CRIT_BONUS: readonly number[] = [0, 0.03, 0.06, 0.10, 0.15];

export const DUNGEON_WEAPONS: Record<WeaponId, WeaponDef> = {
    bamboo_sword: { id: 'bamboo_sword', artKey: 'wpn_bamboo_sword', name: '青竹斩灵剑', tier: 1, unlockChapter: 1, tag: 'T1近战·劈弹幕', desc: '0耗蓝大弧度剑气斩，可劈散弹幕，第3段挥出穿透月牙波', kind: 'melee', baseDamage: 16, energyCost: 0, cooldown: 0.35, critChance: 0.18, range: 136, projSpeed: 660, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#6EE7B7', accentHex: '#ECFDF5' },
    wind_crossbow: { id: 'wind_crossbow', artKey: 'wpn_wind_crossbow', name: '疾风竹连弩', tier: 1, unlockChapter: 1, tag: 'T1速射·低耗高暴', desc: '1耗蓝高频连射青羽箭，弹道轻快、暴击率高，续航极佳', kind: 'arrow', baseDamage: 13, energyCost: 1, cooldown: 0.16, critChance: 0.28, range: 640, projSpeed: 860, burstCount: 1, spreadDeg: 5, canSlashBullets: false, colorHex: '#34D399', accentHex: '#FDE68A' },
    flame_shotgun: { id: 'flame_shotgun', artKey: 'wpn_flame_shotgun', name: '爆炎赤火铳', tier: 1, unlockChapter: 1, tag: 'T1霰弹·贴脸灼烧', desc: '扇形3发赤焰火弹齐射（高阶/祝福增弹），贴脸爆发并灼烧', kind: 'shotgun', baseDamage: 14, energyCost: 3, cooldown: 0.50, critChance: 0.16, range: 400, projSpeed: 680, burstCount: 3, spreadDeg: 30, canSlashBullets: false, colorHex: '#FB923C', accentHex: '#FEF08A' },
    golden_hoe: { id: 'golden_hoe', artKey: 'wpn_golden_hoe', name: '金箍灵锄', tier: 1, unlockChapter: 2, tag: 'T1重击·破韧震晕', desc: '0耗蓝重型农具神兵，挥砍范围广、自带破甲重击与概率震晕', kind: 'melee', baseDamage: 24, energyCost: 0, cooldown: 0.44, critChance: 0.22, range: 150, projSpeed: 600, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#FBBF24', accentHex: '#FEF3C7' },
    frost_fan: { id: 'frost_fan', artKey: 'wpn_frost_fan', name: '玄冰散华扇', tier: 2, unlockChapter: 3, tag: 'T2冰系·冰封控场', desc: '挥出2枚穿透寒冰棱刃（高阶增弹），命中减速并概率冰封', kind: 'frost', baseDamage: 17, energyCost: 2, cooldown: 0.36, critChance: 0.20, range: 560, projSpeed: 640, burstCount: 2, spreadDeg: 22, canSlashBullets: true, colorHex: '#67E8F9', accentHex: '#F0F9FF' },
    fuxi_guqin: { id: 'fuxi_guqin', artKey: 'wpn_fuxi_guqin', name: '伏羲古琴', tier: 2, unlockChapter: 3, tag: 'T2音波·震慑破防', desc: '抚弦激荡穿透青玉音波（高阶进化多弦齐鸣），触发音律破防与震慑', kind: 'sonic', baseDamage: 24, energyCost: 2, cooldown: 0.40, critChance: 0.22, range: 640, projSpeed: 680, burstCount: 1, spreadDeg: 20, canSlashBullets: false, colorHex: '#5EEAD4', accentHex: '#CCFBF1' },
    spirit_blade_box: { id: 'spirit_blade_box', artKey: 'wpn_spirit_blade_box', name: '青云飞剑匣', tier: 2, unlockChapter: 3, tag: 'T2御剑·追踪穿刺', desc: '放出青光追踪飞剑绕掩体穿刺（高阶御剑成阵），操作省心流畅', kind: 'homing', baseDamage: 20, energyCost: 2, cooldown: 0.34, critChance: 0.22, range: 520, projSpeed: 580, burstCount: 1, spreadDeg: 26, canSlashBullets: false, colorHex: '#A78BFA', accentHex: '#EDE9FE' },
    popcorn_cannon: { id: 'popcorn_cannon', artKey: 'wpn_popcorn_cannon', name: '爆米花玉米炮', tier: 2, unlockChapter: 4, tag: 'T2农趣·溅射清场', desc: '双发炽热玉米花齐射（高阶增弹），命中炸出范围奶白溅射', kind: 'shotgun', baseDamage: 19, energyCost: 3, cooldown: 0.45, critChance: 0.18, range: 450, projSpeed: 660, burstCount: 2, spreadDeg: 24, canSlashBullets: false, colorHex: '#FACC15', accentHex: '#FEF9C3' },
    ink_judge_brush: { id: 'ink_judge_brush', artKey: 'wpn_ink_judge_brush', name: '泼墨判官笔', tier: 2, unlockChapter: 4, tag: 'T2墨韵·斩弹迟缓', desc: '高速水墨挥毫斩断弹幕，附带墨韵迟缓与高暴击水墨剑浪', kind: 'melee', baseDamage: 21, energyCost: 1, cooldown: 0.33, critChance: 0.25, range: 144, projSpeed: 700, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#94A3B8', accentHex: '#F1F5F9' },
    drunken_gourd: { id: 'drunken_gourd', artKey: 'wpn_drunken_gourd', name: '醉仙酒葫芦', tier: 2, unlockChapter: 4, tag: 'T2酒火·铺场持续', desc: '喷吐炽烈灵酒火弹（高阶增弹），命中或落地均留下持续灼烧酒火池', kind: 'shotgun', baseDamage: 26, energyCost: 3, cooldown: 0.46, critChance: 0.19, range: 420, projSpeed: 620, burstCount: 1, spreadDeg: 24, canSlashBullets: false, colorHex: '#F97316', accentHex: '#FFEDD5' },
    tanghulu_repeater: { id: 'tanghulu_repeater', artKey: 'wpn_tanghulu_repeater', name: '糖葫芦连珠枪', tier: 2, unlockChapter: 5, tag: 'T2连珠·3层脆爆', desc: '高速糖果灵矢连射（高阶增弹），同一目标叠满3层触发冰糖脆爆', kind: 'arrow', baseDamage: 15, energyCost: 2, cooldown: 0.17, critChance: 0.24, range: 640, projSpeed: 860, burstCount: 1, spreadDeg: 14, canSlashBullets: false, colorHex: '#FB7185', accentHex: '#FFE4E6' },
    thunder_staff: { id: 'thunder_staff', artKey: 'wpn_thunder_staff', name: '九天惊雷杖', tier: 3, unlockChapter: 6, tag: 'T3天雷·连锁感电', desc: '瞬发锯齿天雷自动弹射3名敌人并附带短暂感电麻痹', kind: 'lightning', baseDamage: 26, energyCost: 3, cooldown: 0.46, critChance: 0.22, range: 520, projSpeed: 0, burstCount: 3, spreadDeg: 0, canSlashBullets: false, colorHex: '#93C5FD', accentHex: '#E0F2FE' },
    bagua_chakram: { id: 'bagua_chakram', artKey: 'wpn_bagua_chakram', name: '八卦乾坤圈', tier: 3, unlockChapter: 6, tag: 'T3回旋·暴击震波', desc: '掷出反弹追踪八卦金圈（高阶多圈齐飞），暴击触发乾坤震荡波', kind: 'homing', baseDamage: 24, energyCost: 3, cooldown: 0.35, critChance: 0.26, range: 540, projSpeed: 620, burstCount: 1, spreadDeg: 24, canSlashBullets: false, colorHex: '#F59E0B', accentHex: '#FEF3C7' },
    lion_dance_hammer: { id: 'lion_dance_hammer', artKey: 'wpn_lion_dance_hammer', name: '舞狮绣球锤', tier: 3, unlockChapter: 7, tag: 'T3重锤·震地清弹', desc: '大范围砸击劈碎弹幕，第3段触发全屏震地冲击波重创群怪', kind: 'melee', baseDamage: 30, energyCost: 1, cooldown: 0.52, critChance: 0.22, range: 162, projSpeed: 580, burstCount: 1, spreadDeg: 0, canSlashBullets: true, colorHex: '#EF4444', accentHex: '#FEE2E2' },
    lotus_cannon: { id: 'lotus_cannon', artKey: 'wpn_lotus_cannon', name: '莲藕连环炮', tier: 3, unlockChapter: 7, tag: 'T3水雷·击退溅射', desc: '双发碧波水雷弹齐射（高阶增弹），命中引发水雷二次爆裂与击退', kind: 'shotgun', baseDamage: 22, energyCost: 3, cooldown: 0.42, critChance: 0.22, range: 490, projSpeed: 720, burstCount: 2, spreadDeg: 24, canSlashBullets: false, colorHex: '#38BDF8', accentHex: '#E0F2FE' },
    christmas_pine_staff: { id: 'christmas_pine_staff', artKey: 'wpn_christmas_pine_staff', name: '圣诞星铃松枝杖', tier: 3, unlockChapter: 8, tag: 'T3绝品·星雷回蓝', desc: '4目标连锁星雷横扫全场，每次弹射回复3点灵力，越打越爽', kind: 'lightning', baseDamage: 32, energyCost: 4, cooldown: 0.44, critChance: 0.28, range: 540, projSpeed: 0, burstCount: 4, spreadDeg: 0, canSlashBullets: false, colorHex: '#34D399', accentHex: '#FEF08A' },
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

export function rollWeaponDrop(stageNum: number, excludeIds: WeaponId[] = [], weaponProgressStage = stageNum): WeaponInstance {
    const chapter = Math.max(1, Math.ceil(weaponProgressStage / 10));
    const available = STARTER_WEAPON_LIST.filter((id) => DUNGEON_WEAPONS[id].unlockChapter <= chapter);
    const pool = available.filter((id) => !excludeIds.includes(id));
    const pickPool = pool.length > 0 ? pool : available.length > 0 ? available : ['bamboo_sword' as WeaponId];
    const id = pickPool[Math.floor(Math.random() * pickPool.length)];
    const r = Math.random();
    let rarity: WeaponRarity = 1;
    if (stageNum >= 40) rarity = r < 0.28 ? 4 : r < 0.72 ? 3 : 2;
    else if (stageNum >= 20) rarity = r < 0.15 ? 4 : r < 0.50 ? 3 : 2;
    else if (stageNum >= 6) rarity = r < 0.12 ? 3 : r < 0.55 ? 2 : 1;
    else rarity = r < 0.28 ? 2 : 1;
    return { id, rarity };
}
