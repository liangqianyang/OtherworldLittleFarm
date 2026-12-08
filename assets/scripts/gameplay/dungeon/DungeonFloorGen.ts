/**
 * 《异界小农场 2.0》元气骑士式整层无缝地牢生成器（去柱子化 + 6 大关专属可玩机关 + 许愿池/重铸炉事件房）
 * - 走廊两端向房间内深嵌 48px，彻底消除门洞卡顿
 * - 取消所有功能房与通用战房的机械四角柱，改为 6 大关专属生态可玩机关：
 *   1.幽篁古墟：可砍断竹丛掩体 + 幽潭 + 竹刺
 *   2.丹砂熔窟：周期十字喷火口 + 连锁火药罐 + 岩浆池
 *   3.寒玉冰宫：真·打滑冰面区 + 可打碎冰霜晶块（炸冰冻怪）
 *   4.墨瘴泽渊：全房瘴雾 + 驱雾古灯（点亮驱雾）+ 毒孢子囊（打破爆毒圈）
 *   5.雷纹古塔：成对导电铜柱（定时拉起闪电链）+ 雷纹疾行阵（加速+加攻速）
 *   6.裂隙天坛：成对双向时空传送阵 + 引力旋涡 + 悬浮星石碑
 * - 新增 2 种趣味事件房：灵泉许愿池（fountain）与玄铁重铸炉（reforge）
 */

import { ENEMY_STATS, type EnemyKind, type StageConfig } from './DungeonConfig';
import { type WeaponInstance, rollWeaponDrop } from './DungeonWeapons';

export type Dir4 = 'N' | 'S' | 'W' | 'E';
export type FloorRoomType =
    | 'start'
    | 'combat'
    | 'treasure'
    | 'altar'
    | 'shop'
    | 'fountain'
    | 'reforge'
    | 'boss'
    | 'portal';

export const CELL_W = 1240;
export const CELL_H = 880;
export const CORRIDOR_W = 156;

export interface RoomCrate {
    x: number;
    y: number;
    hp: number;
    kind: 'crate' | 'barrel';
    broken: boolean;
}

export interface RoomPillar {
    x: number;
    y: number;
    r: number;
}

export interface RoomWall {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface RoomPit {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface RoomSpike {
    x: number;
    y: number;
    r: number;
    phaseOffset: number;
}

export type BiomeMechanicKind =
    | 'bamboo_clump'
    | 'lava_vent'
    | 'ice_crystal'
    | 'ice_floor'
    | 'poison_pod'
    | 'mist_lamp'
    | 'thunder_coil'
    | 'thunder_pad'
    | 'rift_portal'
    | 'rift_vortex'
    | 'celestial_pad'
    | 'clock_switch'
    | 'spirit_ore';

export interface RoomMechanic {
    id: number;
    kind: BiomeMechanicKind;
    x: number;
    y: number;
    r: number;
    w?: number;
    h?: number;
    hp: number;
    broken: boolean;
    lit: boolean;
    pairId: number;
    phaseOffset: number;
}

export interface WaveSpawnEntry {
    kind: EnemyKind;
    elite?: boolean;
}

export type WeaponModId = 'bounce' | 'splash' | 'pierce';

export interface ShopOffer {
    id: string;
    label: string;
    cost: number;
    kind: 'heal' | 'weapon' | 'upgrade' | 'mod';
    weapon?: WeaponInstance;
    modId?: WeaponModId;
    bought: boolean;
}

export interface FloorRoomData {
    key: string;
    gx: number;
    gy: number;
    worldX: number;
    worldY: number;
    halfW: number;
    halfH: number;
    shapeTag: string;
    type: FloorRoomType;
    templateName: string;
    doors: Record<Dir4, string | null>;
    visited: boolean;
    cleared: boolean;
    waves: WaveSpawnEntry[][];
    pillars: RoomPillar[];
    walls: RoomWall[];
    pits: RoomPit[];
    crates: RoomCrate[];
    spikes: RoomSpike[];
    mechanics: RoomMechanic[];
    chestOpened: boolean;
    chestWeapon: WeaponInstance | null;
    altarUsed: boolean;
    fountainWishesLeft: number;
    reforgeUsesLeft: number;
    shopOffers: ShopOffer[];
    portalActive: boolean;
}

export interface FloorCorridor {
    fromKey: string;
    toKey: string;
    x: number;
    y: number;
    w: number;
    h: number;
    horizontal: boolean;
}

export interface DungeonFloorMap {
    stageNum: number;
    rooms: Map<string, FloorRoomData>;
    corridors: FloorCorridor[];
    startKey: string;
    endKey: string;
}

export const OPPOSITE_DIR: Record<Dir4, Dir4> = { N: 'S', S: 'N', W: 'E', E: 'W' };

const DIR_DELTA: Record<Dir4, [number, number]> = {
    N: [0, 1],
    S: [0, -1],
    W: [-1, 0],
    E: [1, 0],
};

function keyOf(gx: number, gy: number): string {
    return `${gx},${gy}`;
}

interface RoomTemplateDef {
    name: string;
    shapeTag: string;
    halfW: number;
    halfH: number;
    walls: RoomWall[];
    pits: RoomPit[];
    crates: { x: number; y: number; kind: 'crate' | 'barrel' }[];
    spikes: { x: number; y: number; r: number; phaseOffset: number }[];
}

/** 10 套去通用柱子化的多尺寸/异形战房蓝图（内部掩体与可玩机关由各大关生态动态注入！） */
const TACTICAL_ROOM_TEMPLATES: readonly RoomTemplateDef[] = [
    {
        name: '双桥孤岛阵',
        shapeTag: '双岛断崖',
        halfW: 480,
        halfH: 270,
        walls: [],
        pits: [
            { x: -175, y: 0, w: 76, h: 205 },
            { x: 175, y: 0, w: 76, h: 205 },
        ],
        crates: [
            { x: 0, y: 84, kind: 'barrel' }, { x: 0, y: -84, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '双角石垣巷战阵',
        shapeTag: 'L形拐角厅',
        halfW: 460,
        halfH: 260,
        walls: [
            { x: -230, y: 95, w: 150, h: 34 }, { x: -288, y: 18, w: 34, h: 120 },
            { x: 230, y: -95, w: 150, h: 34 }, { x: 288, y: -18, w: 34, h: 120 },
        ],
        pits: [],
        crates: [
            { x: -145, y: -105, kind: 'barrel' }, { x: 145, y: 105, kind: 'barrel' },
        ],
        spikes: [{ x: 0, y: -135, r: 30, phaseOffset: 0 }],
    },
    {
        name: '火药连锁爆破厅',
        shapeTag: '宽阔广场',
        halfW: 520,
        halfH: 290,
        walls: [{ x: 0, y: 148, w: 176, h: 34 }, { x: 0, y: -148, w: 176, h: 34 }],
        pits: [],
        crates: [
            { x: -195, y: 82, kind: 'barrel' }, { x: -65, y: 28, kind: 'barrel' },
            { x: 65, y: -28, kind: 'barrel' }, { x: 195, y: -82, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '断桥深壑狙击廊',
        shapeTag: '窄长通道',
        halfW: 510,
        halfH: 210,
        walls: [{ x: -260, y: -92, w: 130, h: 32 }, { x: 260, y: -92, w: 130, h: 32 }],
        pits: [
            { x: 0, y: 105, w: 220, h: 58 },
            { x: 0, y: -105, w: 220, h: 58 },
        ],
        crates: [
            { x: -165, y: 0, kind: 'barrel' }, { x: 165, y: 0, kind: 'barrel' },
        ],
        spikes: [{ x: 0, y: 0, r: 30, phaseOffset: 1.4 }],
    },
    {
        name: '十字圣殿机关阵',
        shapeTag: '十字圣殿',
        halfW: 480,
        halfH: 280,
        walls: [
            { x: -345, y: 185, w: 170, h: 90 },
            { x: 345, y: 185, w: 170, h: 90 },
            { x: -345, y: -185, w: 170, h: 90 },
            { x: 345, y: -185, w: 170, h: 90 },
            { x: 0, y: 0, w: 72, h: 72 },
        ],
        pits: [],
        crates: [
            { x: -195, y: 0, kind: 'barrel' }, { x: 195, y: 0, kind: 'barrel' },
        ],
        spikes: [
            { x: -140, y: 90, r: 28, phaseOffset: 0 },
            { x: 140, y: 90, r: 28, phaseOffset: 2.0 },
        ],
    },
    {
        name: '回字石城迷阵',
        shapeTag: '标准战房',
        halfW: 430,
        halfH: 250,
        walls: [
            { x: -155, y: 92, w: 130, h: 32 }, { x: 155, y: 92, w: 130, h: 32 },
            { x: -155, y: -92, w: 130, h: 32 }, { x: 155, y: -92, w: 130, h: 32 },
        ],
        pits: [],
        crates: [
            { x: 0, y: 0, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '双沟狭道伏击厅',
        shapeTag: '纵深狭长厅',
        halfW: 360,
        halfH: 295,
        walls: [],
        pits: [
            { x: -190, y: 125, w: 130, h: 66 },
            { x: 190, y: -125, w: 130, h: 66 },
        ],
        crates: [
            { x: -190, y: -125, kind: 'barrel' }, { x: 190, y: 125, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '凹字烽火壁垒',
        shapeTag: '凹字战厅',
        halfW: 480,
        halfH: 270,
        walls: [
            { x: -165, y: 0, w: 34, h: 140 },
            { x: 165, y: 0, w: 34, h: 140 },
            { x: 0, y: 155, w: 190, h: 36 },
        ],
        pits: [],
        crates: [
            { x: -330, y: 135, kind: 'barrel' }, { x: 330, y: 135, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '宽阔回廊大殿',
        shapeTag: '宽阔广场',
        halfW: 520,
        halfH: 285,
        walls: [{ x: 0, y: 0, w: 136, h: 34 }],
        pits: [{ x: -315, y: -135, w: 112, h: 68 }, { x: 315, y: 135, w: 112, h: 68 }],
        crates: [
            { x: 0, y: 125, kind: 'barrel' }, { x: 0, y: -125, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '秘境首领大殿',
        shapeTag: '首领大殿',
        halfW: 530,
        halfH: 295,
        walls: [],
        pits: [],
        crates: [
            { x: -200, y: 175, kind: 'barrel' }, { x: 200, y: -175, kind: 'barrel' },
        ],
        spikes: [],
    },
    {
        name: '折光回廊',
        shapeTag: '折光回廊',
        halfW: 515,
        halfH: 275,
        walls: [
            { x: -175, y: 92, w: 148, h: 32 },
            { x: 175, y: -92, w: 148, h: 32 },
            { x: 0, y: 0, w: 32, h: 112 },
        ],
        pits: [],
        crates: [
            { x: -175, y: -120, kind: 'barrel' },
            { x: 175, y: 120, kind: 'barrel' },
            { x: 0, y: 140, kind: 'crate' },
        ],
        spikes: [],
    },
    {
        name: '灵晶斗室',
        shapeTag: '灵晶斗室',
        halfW: 485,
        halfH: 265,
        walls: [
            { x: -210, y: 0, w: 32, h: 128 },
            { x: 210, y: 0, w: 32, h: 128 },
        ],
        pits: [],
        crates: [
            { x: 0, y: 118, kind: 'barrel' },
            { x: 0, y: -118, kind: 'barrel' },
            { x: -310, y: 120, kind: 'crate' },
            { x: 310, y: -120, kind: 'crate' },
        ],
        spikes: [],
    },
];

let _nextMechId = 1;

/** 按 6 大关生态注入真正改变玩法的专属可玩机关（彻底告别千篇一律的通用柱子！） */
function buildBiomeMechanics(
    chapter: number,
    worldX: number,
    worldY: number,
    halfW: number,
    halfH: number,
    isBoss: boolean
): { mechanics: RoomMechanic[]; pillars: RoomPillar[] } {
    const mechanics: RoomMechanic[] = [];
    const pillars: RoomPillar[] = [];
    const ox = Math.min(260, halfW - 110);
    const oy = Math.min(135, halfH - 80);

    if (chapter === 1) {
        // 第 1 关幽篁古墟：4 簇可砍断的茂密竹丛掩体（挡子弹，挥剑 2-3 下劈开开辟路线！）
        const pts: [number, number][] = [[-ox, oy], [ox, oy], [-ox, -oy], [ox, -oy]];
        for (const [dx, dy] of pts) {
            mechanics.push({ id: _nextMechId++, kind: 'bamboo_clump', x: worldX + dx, y: worldY + dy, r: 28, hp: 28, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        }
    } else if (chapter === 2) {
        // 第 2 关丹砂熔窟：周期十字喷火口（预警后向四向喷射炙热火柱！）
        const pts: [number, number, number][] = isBoss
            ? [[-ox, oy, 0], [ox, -oy, 1.8], [-ox, -oy, 0.9], [ox, oy, 2.7]]
            : [[-ox * 0.72, oy * 0.65, 0], [ox * 0.72, -oy * 0.65, 1.8]];
        for (const [dx, dy, ph] of pts) {
            mechanics.push({ id: _nextMechId++, kind: 'lava_vent', x: worldX + dx, y: worldY + dy, r: 30, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: ph });
        }
    } else if (chapter === 3) {
        // 第 3 关寒玉冰宫：大面积真·打滑冰砖区 + 可打碎的寒冰晶块（打碎爆冰环冻结附近敌人！）
        mechanics.push({
            id: _nextMechId++, kind: 'ice_floor', x: worldX, y: worldY,
            r: 0, w: Math.round(halfW * 1.12), h: Math.round(halfH * 0.92),
            hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0,
        });
        const pts: [number, number][] = [[-ox, oy], [ox, oy], [-ox, -oy], [ox, -oy]];
        for (const [dx, dy] of pts) {
            mechanics.push({ id: _nextMechId++, kind: 'ice_crystal', x: worldX + dx, y: worldY + dy, r: 26, hp: 22, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        }
    } else if (chapter === 4) {
        // 第 4 关墨瘴泽渊：2 盏可点亮驱雾古灯 + 3 个可打爆毒孢子囊（打破爆出毒圈！）
        mechanics.push({ id: _nextMechId++, kind: 'mist_lamp', x: worldX - ox * 0.85, y: worldY + oy * 0.72, r: 30, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'mist_lamp', x: worldX + ox * 0.85, y: worldY - oy * 0.72, r: 30, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        const pods: [number, number][] = [[ox * 0.82, oy * 0.75], [-ox * 0.82, -oy * 0.75], [0, oy * 0.45]];
        for (const [dx, dy] of pods) {
            mechanics.push({ id: _nextMechId++, kind: 'poison_pod', x: worldX + dx, y: worldY + dy, r: 26, hp: 20, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        }
    } else if (chapter === 5) {
        // 第 5 关雷纹古塔：成对导电铜柱（仅雷塔独有！定时拉起高压闪电链封路）+ 雷纹疾行阵（踩上加速+加攻速）
        mechanics.push({ id: _nextMechId++, kind: 'thunder_coil', x: worldX - ox * 0.75, y: worldY + oy * 0.72, r: 24, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'thunder_coil', x: worldX + ox * 0.75, y: worldY + oy * 0.72, r: 24, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'thunder_coil', x: worldX - ox * 0.75, y: worldY - oy * 0.72, r: 24, hp: 999, broken: false, lit: false, pairId: 2, phaseOffset: 1.9 });
        mechanics.push({ id: _nextMechId++, kind: 'thunder_coil', x: worldX + ox * 0.75, y: worldY - oy * 0.72, r: 24, hp: 999, broken: false, lit: false, pairId: 2, phaseOffset: 1.9 });
        mechanics.push({ id: _nextMechId++, kind: 'thunder_pad', x: worldX, y: worldY - oy * 0.15, r: 38, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
    } else if (chapter === 7) {
        // 第 7 关流沙金墟：双炙热沙泉喷口 + 砂岩掩体柱
        mechanics.push({ id: _nextMechId++, kind: 'lava_vent', x: worldX - ox * 0.72, y: worldY + oy * 0.65, r: 30, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0.4 });
        mechanics.push({ id: _nextMechId++, kind: 'lava_vent', x: worldX + ox * 0.72, y: worldY - oy * 0.65, r: 30, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 2.0 });
        pillars.push({ x: worldX - ox * 0.78, y: worldY - oy * 0.65, r: 24 });
        pillars.push({ x: worldX + ox * 0.78, y: worldY + oy * 0.65, r: 24 });
    } else if (chapter === 8) {
        // 第 8 关沧溟龙宫：潮汐滑水区 + 深海毒孢囊
        mechanics.push({ id: _nextMechId++, kind: 'ice_floor', x: worldX, y: worldY, r: 0, w: Math.round(halfW * 1.05), h: Math.round(halfH * 0.86), hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'poison_pod', x: worldX - ox * 0.80, y: worldY + oy * 0.72, r: 26, hp: 22, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'poison_pod', x: worldX + ox * 0.80, y: worldY - oy * 0.72, r: 26, hp: 22, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
    } else if (chapter === 9) {
        // 第 9 关赤铜机关城：中央赤铜齿轮踏板（踩踏触发青铜冲击波震晕妖傀并关闭本房地刺）+ 机械石柱阵
        mechanics.push({ id: _nextMechId++, kind: 'clock_switch', x: worldX, y: worldY, r: 34, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        pillars.push({ x: worldX - ox * 0.72, y: worldY + oy * 0.62, r: 24 });
        pillars.push({ x: worldX + ox * 0.72, y: worldY - oy * 0.62, r: 24 });
        if (!isBoss) {
            pillars.push({ x: worldX - ox * 0.72, y: worldY - oy * 0.62, r: 24 });
            pillars.push({ x: worldX + ox * 0.72, y: worldY + oy * 0.62, r: 24 });
        }
    } else if (chapter === 10) {
        // 第 10 关太虚星宫：专属淡金太虚聚灵阵（踩踏回蓝加速）+ 悬浮星石碑掩体（告别突兀紫圈！）
        mechanics.push({ id: _nextMechId++, kind: 'celestial_pad', x: worldX, y: worldY, r: 42, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        pillars.push({ x: worldX - ox * 0.74, y: worldY - oy * 0.64, r: 24 });
        pillars.push({ x: worldX + ox * 0.74, y: worldY + oy * 0.64, r: 24 });
    } else if (chapter === 6) {
        // 第 6 关裂隙天坛：成对双向时空传送阵 + 稀疏柔和星风旋涡（约 40% 房间出现，不再满地扎眼紫圈）
        mechanics.push({ id: _nextMechId++, kind: 'rift_portal', x: worldX - ox * 0.92, y: worldY + oy * 0.72, r: 34, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        mechanics.push({ id: _nextMechId++, kind: 'rift_portal', x: worldX + ox * 0.92, y: worldY - oy * 0.72, r: 34, hp: 999, broken: false, lit: false, pairId: 1, phaseOffset: 0 });
        if ((_nextMechId % 5) === 1 || (_nextMechId % 5) === 3) {
            mechanics.push({ id: _nextMechId++, kind: 'rift_vortex', x: worldX, y: worldY, r: 40, hp: 999, broken: false, lit: false, pairId: 0, phaseOffset: 0 });
        }
        pillars.push({ x: worldX - ox * 0.7, y: worldY - oy * 0.65, r: 24 });
        pillars.push({ x: worldX + ox * 0.7, y: worldY + oy * 0.65, r: 24 });
    }

    // 农趣地牢联动：普通战斗房生成 1 处可击碎采集的「秘境灵脉矿簇」（爆玄铁 + 回蓝球！）
    if (!isBoss) {
        const oreX = worldX + (chapter % 2 === 0 ? -ox * 0.92 : ox * 0.92);
        const oreY = worldY + (chapter % 3 === 0 ? -oy * 0.82 : oy * 0.82);
        mechanics.push({
            id: _nextMechId++, kind: 'spirit_ore', x: oreX, y: oreY,
            r: 26, hp: 24, broken: false, lit: false, pairId: 0, phaseOffset: 0,
        });
    }

    return { mechanics, pillars };
}

function createRoomLayout(
    type: FloorRoomType,
    seed: number,
    stage: StageConfig,
    worldX: number,
    worldY: number
): {
    templateName: string;
    shapeTag: string;
    halfW: number;
    halfH: number;
    pillars: RoomPillar[];
    walls: RoomWall[];
    pits: RoomPit[];
    crates: RoomCrate[];
    spikes: RoomSpike[];
    mechanics: RoomMechanic[];
} {
    // 全部功能房彻底移除无意义四角柱！改用主题中心陈设 + 开阔呼吸感
    if (type === 'start' || type === 'treasure' || type === 'altar' || type === 'shop' || type === 'fountain' || type === 'reforge') {
        const halfW = type === 'start' ? 320 : 275;
        const halfH = type === 'start' ? 210 : 190;
        const crates: RoomCrate[] = type === 'start'
            ? [
                { x: worldX - 185, y: worldY + 110, hp: 16, kind: 'crate', broken: false },
                { x: worldX + 185, y: worldY - 110, hp: 16, kind: 'crate', broken: false },
            ]
            : [];
        const shapeMap: Record<string, string> = {
            start: '出征石厅',
            treasure: '袖珍宝库',
            altar: '灵泉圣坛',
            shop: '铁匠工坊',
            fountain: '灵泉许愿池',
            reforge: '玄铁重铸炉',
        };
        const shapeTag = shapeMap[type] ?? '秘境密室';
        return { templateName: shapeTag, shapeTag, halfW, halfH, pillars: [], walls: [], pits: [], crates, spikes: [], mechanics: [] };
    }

    let tpl: RoomTemplateDef;
    if (type === 'boss') {
        tpl = TACTICAL_ROOM_TEMPLATES[9];
    } else {
        const biomePools: Record<number, number[][]> = {
            1: [[2, 5, 10, 0], [1, 3, 11, 7], [4, 10, 3, 7]],
            2: [[0, 2, 10, 6], [2, 3, 11, 8], [3, 4, 10, 0]],
            3: [[5, 1, 11, 3], [1, 3, 5, 10], [4, 3, 1, 11]],
            4: [[6, 0, 10, 3], [0, 6, 4, 11], [3, 6, 10, 0]],
            5: [[7, 4, 10, 1], [4, 7, 11, 2], [4, 7, 10, 1]],
            6: [[3, 0, 10, 1], [0, 3, 11, 4], [4, 3, 10, 7]],
            7: [[2, 10, 3, 8], [10, 4, 11, 7], [4, 11, 3, 10]],
            8: [[5, 11, 6, 3], [1, 10, 5, 8], [11, 3, 10, 6]],
            9: [[10, 4, 11, 2], [4, 10, 1, 11], [11, 4, 10, 3]],
            10: [[11, 0, 10, 4], [10, 3, 11, 6], [4, 11, 10, 7]],
        };
        const tiers = biomePools[stage.chapter] ?? biomePools[1];
        const tierIdx = stage.subStage <= 3 ? 0 : stage.subStage <= 7 ? 1 : 2;
        const basePool = tiers[tierIdx];
        // 扩充为 5 套不重复战术房型池（回字柱阵 / 双桥沟壑 / 中央环岛 / 爆桶仓房 / 纵深长廊），同层按房间序号轮换绝不撞模板
        const fullPool = Array.from(new Set([...basePool, 0, 2, 4, 6, 8, 10, 11])).slice(0, 5);
        tpl = TACTICAL_ROOM_TEMPLATES[fullPool[Math.abs(seed) % fullPool.length]];
    }

    const rawWalls: RoomWall[] = tpl.walls.map((w) => ({ x: worldX + w.x, y: worldY + w.y, w: w.w, h: w.h }));
    const rawPits: RoomPit[] = tpl.pits.map((p) => ({ x: worldX + p.x, y: worldY + p.y, w: p.w, h: p.h }));
    const rawCrates: RoomCrate[] = tpl.crates.map((c) => ({
        x: worldX + c.x,
        y: worldY + c.y,
        hp: c.kind === 'barrel' ? 14 : 18,
        kind: c.kind,
        broken: false,
    }));
    // X-3 / X-8 巧借地形阵：在终点小 Boss 房围绕中场放置 3 枚可引爆火药桶，供玩家拉怪爆破破防
    if (type === 'boss' && (stage.subStage === 3 || stage.subStage === 8)) {
        const bOffsets: [number, number][] = [[-135, 78], [135, 78], [0, -96]];
        for (const [bx, by] of bOffsets) {
            rawCrates.push({ x: worldX + bx, y: worldY + by, hp: 14, kind: 'barrel', broken: false });
        }
    }
    const { mechanics: rawMechs, pillars: rawPillars } = buildBiomeMechanics(stage.chapter, worldX, worldY, tpl.halfW, tpl.halfH, type === 'boss');

    // V5：全局防重叠安全半径校验（优先级：门洞安全区 > 墙体/坑洞 > 生态机关 > 掩体柱 > 木箱火药罐）
    const doorClearZones = [
        { x: worldX, y: worldY + tpl.halfH, r: 108 },
        { x: worldX, y: worldY - tpl.halfH, r: 108 },
        { x: worldX - tpl.halfW, y: worldY, r: 108 },
        { x: worldX + tpl.halfW, y: worldY, r: 108 },
    ];
    const placedCircles: { x: number; y: number; r: number }[] = [];

    const isSpotClear = (cx: number, cy: number, cr: number): boolean => {
        if (Math.abs(cx - worldX) > tpl.halfW - cr - 34) return false;
        if (Math.abs(cy - worldY) > tpl.halfH - cr - 34) return false;
        for (const dz of doorClearZones) {
            if (Math.hypot(cx - dz.x, cy - dz.y) < dz.r + cr) return false;
        }
        for (const w of rawWalls) {
            if (Math.abs(cx - w.x) < w.w * 0.5 + cr + 18 && Math.abs(cy - w.y) < w.h * 0.5 + cr + 18) return false;
        }
        for (const pit of rawPits) {
            if (Math.abs(cx - pit.x) < pit.w * 0.5 + cr + 22 && Math.abs(cy - pit.y) < pit.h * 0.5 + cr + 22) return false;
        }
        for (const oc of placedCircles) {
            if (Math.hypot(cx - oc.x, cy - oc.y) < oc.r + cr + 18) return false;
        }
        return true;
    };

    const tryFindClearPos = (cx: number, cy: number, cr: number): { x: number; y: number } | null => {
        if (isSpotClear(cx, cy, cr)) return { x: cx, y: cy };
        const nudges: [number, number][] = [
            [0, 72], [0, -72], [84, 0], [-84, 0],
            [76, 62], [-76, 62], [76, -62], [-76, -62],
            [0, 128], [0, -128], [136, 0], [-136, 0],
        ];
        for (const [dx, dy] of nudges) {
            if (isSpotClear(cx + dx, cy + dy, cr)) return { x: cx + dx, y: cy + dy };
        }
        return null;
    };

    const mechanics: RoomMechanic[] = [];
    for (const m of rawMechs) {
        if (m.kind === 'ice_floor') {
            mechanics.push(m);
            continue;
        }
        const safeR = Math.max(24, m.r);
        const pos = tryFindClearPos(m.x, m.y, safeR);
        if (pos) {
            m.x = pos.x;
            m.y = pos.y;
            mechanics.push(m);
            placedCircles.push({ x: m.x, y: m.y, r: safeR });
        }
    }
    const pairCounts = new Map<string, number>();
    for (const m of mechanics) {
        if ((m.kind === 'thunder_coil' || m.kind === 'rift_portal') && m.pairId > 0) {
            const pk = `${m.kind}_${m.pairId}`;
            pairCounts.set(pk, (pairCounts.get(pk) ?? 0) + 1);
        }
    }
    const cleanMechanics = mechanics.filter((m) => {
        if ((m.kind === 'thunder_coil' || m.kind === 'rift_portal') && m.pairId > 0) {
            return (pairCounts.get(`${m.kind}_${m.pairId}`) ?? 0) >= 2;
        }
        return true;
    });

    const pillars: RoomPillar[] = [];
    for (const pil of rawPillars) {
        const pos = tryFindClearPos(pil.x, pil.y, pil.r);
        if (pos) {
            pillars.push({ x: pos.x, y: pos.y, r: pil.r });
            placedCircles.push({ x: pos.x, y: pos.y, r: pil.r });
        }
    }

    const crates: RoomCrate[] = [];
    for (const cr of rawCrates) {
        const pos = tryFindClearPos(cr.x, cr.y, 24);
        if (pos) {
            cr.x = pos.x;
            cr.y = pos.y;
            crates.push(cr);
            placedCircles.push({ x: cr.x, y: cr.y, r: 24 });
        }
    }

    // 只有第 1 大关保留竹刺，其他大关用各自专属可玩机关替代地刺！
    const useSpikes = stage.chapter === 1 ? tpl.spikes : [];

    return {
        templateName: tpl.name,
        shapeTag: tpl.shapeTag,
        halfW: tpl.halfW,
        halfH: tpl.halfH,
        pillars,
        walls: rawWalls,
        pits: rawPits,
        crates,
        spikes: useSpikes.map((s) => ({ x: worldX + s.x, y: worldY + s.y, r: s.r, phaseOffset: s.phaseOffset })),
        mechanics: cleanMechanics,
    };
}

const CH1_ENCOUNTER_SCRIPTS: readonly WaveSpawnEntry[][][] = [
    [
        [{ kind: 'bamboo_imp' }, { kind: 'bamboo_imp' }, { kind: 'bamboo_archer' }, { kind: 'ink_spirit' }],
        [{ kind: 'paper_golem', elite: true }, { kind: 'bamboo_archer' }, { kind: 'ink_spirit' }, { kind: 'bamboo_imp' }],
    ],
    [
        [{ kind: 'paper_golem' }, { kind: 'bamboo_archer' }, { kind: 'bamboo_archer' }, { kind: 'bamboo_imp' }],
        [{ kind: 'bamboo_imp', elite: true }, { kind: 'ink_spirit' }, { kind: 'ink_spirit' }, { kind: 'bamboo_archer' }],
    ],
    [
        [{ kind: 'ink_spirit' }, { kind: 'bamboo_imp' }, { kind: 'bamboo_archer' }, { kind: 'bamboo_imp' }],
        [{ kind: 'paper_golem' }, { kind: 'ink_spirit', elite: true }, { kind: 'bamboo_archer' }],
        [{ kind: 'bamboo_imp' }, { kind: 'paper_golem' }, { kind: 'bamboo_archer' }, { kind: 'ink_spirit' }],
    ],
    [
        [{ kind: 'bamboo_imp' }, { kind: 'bamboo_imp' }, { kind: 'bamboo_archer' }, { kind: 'ink_spirit' }],
        [{ kind: 'bamboo_archer', elite: true }, { kind: 'paper_golem' }, { kind: 'bamboo_imp' }, { kind: 'ink_spirit' }],
    ],
];

function buildCombatWaves(stage: StageConfig, roomIndex: number, isEndRoom: boolean): WaveSpawnEntry[][] {
    const basePool: EnemyKind[] = [];
    const bossKinds: EnemyKind[] = [];
    for (const sp of stage.spawns) {
        if (ENEMY_STATS[sp.kind]?.isBoss) {
            bossKinds.push(sp.kind);
        } else if (!basePool.includes(sp.kind)) {
            basePool.push(sp.kind);
        }
    }

    const CHAPTER_MOB_POOLS: Record<number, EnemyKind[]> = {
        1: ['bamboo_imp', 'bamboo_archer', 'ink_spirit', 'paper_golem'],
        2: ['fire_bat', 'magma_turtle', 'fire_taoist', 'bomb_ember'],
        3: ['ice_prism', 'snow_puppet', 'frost_mirror_guard', 'frost_priest'],
        4: ['venom_frog', 'miasma_flower', 'shadow_ink_assassin', 'venom_totem'],
        5: ['arc_sparrow', 'bronze_guardian', 'thunder_drummer', 'spark_orb'],
        6: ['rift_walker', 'star_puppet', 'mana_eater', 'rift_priest'],
        7: ['sand_scorpion', 'dune_wraith', 'sun_scarab', 'sand_obelisk'],
        8: ['coral_crab', 'pearl_jelly', 'kelp_guard', 'coral_healer'],
        9: ['gear_hound', 'lantern_drone', 'clock_knight', 'clock_bomb'],
        10: ['star_knight', 'void_phoenix', 'astral_orb', 'star_priest'],
    };
    const pool: EnemyKind[] = basePool.length > 0 ? basePool : (CHAPTER_MOB_POOLS[stage.chapter] ?? CHAPTER_MOB_POOLS[1]);

    if (isEndRoom && bossKinds.length === 0 && pool.length > 0) {
        const sub = stage.subStage;
        const miniBossKind = pool[sub % pool.length];
        if (sub === 2 || sub === 7) {
            // X-2 / X-7 双子协战阵：1 近战/突进精锐 + 1 远程/弹幕精锐双首领搭档
            const twinA = pool[0];
            const twinB = pool[pool.length - 1] !== twinA ? pool[pool.length - 1] : pool[1 % pool.length];
            return [[{ kind: twinA, elite: true }, { kind: twinB, elite: true }]];
        }
        if (sub === 3 || sub === 8) {
            // X-3 / X-8 巧借地形阵：小 Boss + 1 护卫，配合房间内 3 枚火药桶引爆破防
            return [[{ kind: miniBossKind, elite: true }, { kind: pool[0] }]];
        }
        // X-1 / X-6 护法破盾阵 & X-4 / X-9 词缀统领战：首领 + 2 护法小怪
        return [[{ kind: miniBossKind, elite: true }, { kind: pool[0] }, { kind: pool[pool.length - 1] }]];
    }
    if (isEndRoom && bossKinds.length > 0) {
        const bossEntries: WaveSpawnEntry[] = bossKinds.map((bk) => ({ kind: bk }));
        if (bossKinds.length >= 2) {
            // 双子 Boss（如 6-5 双生界卫）：双首领同屏登场 + 1 名本洲护卫
            return [[...bossEntries, { kind: pool[0] }]];
        }
        if (stage.chapter === 1) {
            return stage.subStage <= 5
                ? [[...bossEntries, { kind: 'bamboo_imp' }, { kind: 'bamboo_archer' }]]
                : [[...bossEntries, { kind: 'paper_golem' }, { kind: 'ink_spirit' }]];
        }
        return [[...bossEntries, { kind: pool[0] }, { kind: pool[pool.length - 1] }]];
    }

    if (stage.chapter === 1) {
        const script = CH1_ENCOUNTER_SCRIPTS[(stage.globalStage + roomIndex) % CH1_ENCOUNTER_SCRIPTS.length];
        const allowElite = stage.globalStage >= 2 || isEndRoom;
        return script.map((w) => w.map((e) => ({ kind: e.kind, elite: allowElite && !!e.elite })));
    }
    const waveCount = isEndRoom ? 2 : (roomIndex % 2 === 0 ? 2 : 3);
    const waves: WaveSpawnEntry[][] = [];
    for (let w = 0; w < waveCount; w++) {
        const cnt = Math.min(7, 5 + w);
        const list: WaveSpawnEntry[] = [];
        for (let i = 0; i < cnt; i++) {
            list.push({
                kind: pool[(roomIndex * 3 + w * 2 + i) % pool.length],
                elite: w === waveCount - 1 && i === 0,
            });
        }
        waves.push(list);
    }
    return waves;
}

export function generateDungeonFloor(stage: StageConfig): DungeonFloorMap {
    const isBossStage = true; // V3 第四期：100 关全部终房设守关首领（90 小 Boss + 10 大 Boss）
    const isMajorMilestone = stage.subStage === 4 || stage.subStage === 5 || stage.subStage === 9 || stage.subStage === 10;
    // Batch A 精修：常规小关回调至 6~7 房（3 战斗房 + 1~2 隔离支路），精英/大Boss关 5~6 房，单关紧凑在 90~120 秒
    const targetRooms = isMajorMilestone
        ? (stage.subStage === 5 || stage.subStage === 10 ? 5 : 6)
        : (stage.subStage % 2 === 1 ? 6 : 7);
    const rooms = new Map<string, FloorRoomData>();

    const makeRoom = (gx: number, gy: number, type: FloorRoomType): FloorRoomData => ({
        key: keyOf(gx, gy),
        gx,
        gy,
        worldX: (gx - 2) * CELL_W,
        worldY: (gy - 2) * CELL_H,
        halfW: 420,
        halfH: 250,
        shapeTag: '标准战房',
        type,
        templateName: '',
        doors: { N: null, S: null, W: null, E: null },
        visited: type === 'start',
        cleared: type === 'start',
        waves: [],
        pillars: [],
        walls: [],
        pits: [],
        crates: [],
        spikes: [],
        mechanics: [],
        chestOpened: false,
        chestWeapon: null,
        altarUsed: false,
        fountainWishesLeft: 3,
        reforgeUsesLeft: 2,
        shopOffers: [],
        portalActive: false,
    });

    const startKey = keyOf(2, 2);
    rooms.set(startKey, makeRoom(2, 2, 'start'));
    const coords: [number, number][] = [[2, 2]];

    const dirs: Dir4[] = ['N', 'S', 'W', 'E'];
    let guard = 0;
    while (coords.length < targetRooms && guard < 120) {
        guard++;
        const baseIdx = coords.length <= 2 ? 0 : Math.floor(Math.random() * coords.length);
        const [bx, by] = coords[baseIdx];
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        const [dx, dy] = DIR_DELTA[d];
        const nx = bx + dx;
        const ny = by + dy;
        if (nx < 0 || nx > 4 || ny < 0 || ny > 4) continue;
        const nk = keyOf(nx, ny);
        if (rooms.has(nk)) continue;

        const nr = makeRoom(nx, ny, 'combat');
        rooms.set(nk, nr);
        coords.push([nx, ny]);

        const bk = keyOf(bx, by);
        rooms.get(bk)!.doors[d] = nk;
        nr.doors[OPPOSITE_DIR[d]] = bk;
    }

    const dist = new Map<string, number>();
    const parentMap = new Map<string, string | null>();
    const queue: string[] = [startKey];
    dist.set(startKey, 0);
    parentMap.set(startKey, null);
    while (queue.length > 0) {
        const cur = queue.shift()!;
        const r = rooms.get(cur)!;
        const cd = dist.get(cur)!;
        for (const d of dirs) {
            const nxt = r.doors[d];
            if (nxt && !dist.has(nxt)) {
                dist.set(nxt, cd + 1);
                parentMap.set(nxt, cur);
                queue.push(nxt);
            }
        }
    }

    let endKey = startKey;
    let maxD = -1;
    for (const [k, d] of dist.entries()) {
        if (k !== startKey && d > maxD) {
            maxD = d;
            endKey = k;
        }
    }

    // 标记「起点 -> 终点」最短主干道：主干道严格保留纯战斗房，功能房一律挂侧翼支路且两两不相邻！
    const mainPath = new Set<string>();
    let trace: string | null = endKey;
    while (trace) {
        mainPath.add(trace);
        trace = parentMap.get(trace) ?? null;
    }

    const endRoom = rooms.get(endKey)!;
    endRoom.type = isBossStage ? 'boss' : 'portal';

    const farCandidates = Array.from(rooms.values())
        .filter((r) => r.key !== startKey && r.key !== endKey && (dist.get(r.key) ?? 0) >= 2)
        .sort((a, b) => {
            const onMainA = mainPath.has(a.key) ? 1 : 0;
            const onMainB = mainPath.has(b.key) ? 1 : 0;
            if (onMainA !== onMainB) return onMainA - onMainB; // 侧翼支路绝对优先
            const degA = dirs.filter((d) => !!a.doors[d]).length;
            const degB = dirs.filter((d) => !!b.doors[d]).length;
            if (degA !== degB) return degA - degB; // 死胡同支路优先
            return (dist.get(b.key) ?? 0) - (dist.get(a.key) ?? 0);
        });

    const usedSpecial = new Set<string>();
    const isAdjToSpecial = (r: FloorRoomData): boolean => {
        for (const d of dirs) {
            const nk = r.doors[d];
            if (nk && (usedSpecial.has(nk) || nk === endKey)) return true;
        }
        return false;
    };
    const pickIsolatedSpecial = (allowAdjEnd = false): FloorRoomData | undefined => {
        // 优先选：不在主干道 + 不与任何已放功能房相邻（且非必要不贴 Boss 门）
        let hit = farCandidates.find((r) => !usedSpecial.has(r.key) && !mainPath.has(r.key) && !isAdjToSpecial(r));
        if (!hit && allowAdjEnd) {
            hit = farCandidates.find((r) => {
                if (usedSpecial.has(r.key) || mainPath.has(r.key)) return false;
                for (const d of dirs) {
                    const nk = r.doors[d];
                    if (nk && usedSpecial.has(nk)) return false;
                }
                return true;
            });
        }
        if (hit) usedSpecial.add(hit.key);
        return hit;
    };

    const fillShopOffers = (shopRoom: FloorRoomData): void => {
        const shopWeapon = rollWeaponDrop(stage.globalStage + 4, [], stage.globalStage);
        const modPool: { modId: WeaponModId; label: string; cost: number }[] = [
            { modId: 'bounce', label: '弹射灵石 (子弹/雷链折跃+2)', cost: 28 },
            { modId: 'splash', label: '溅射灵石 (命中45%范围爆裂)', cost: 30 },
            { modId: 'pierce', label: '贯穿灵石 (弹道额外穿透+1)', cost: 26 },
        ];
        const pickedMod = modPool[stage.globalStage % modPool.length];
        shopRoom.shopOffers = [
            { id: 'heal', label: '灵泉大血瓶 (+4生命)', cost: 25, kind: 'heal', bought: false },
            { id: 'weapon', label: '铁匠锻造武器', cost: 34, kind: 'weapon', weapon: shopWeapon, bought: false },
            { id: 'upgrade', label: '铁匠升阶当前武器', cost: 38, kind: 'upgrade', bought: false },
            { id: `mod_${pickedMod.modId}`, label: pickedMod.label, cost: pickedMod.cost, kind: 'mod', modId: pickedMod.modId, bought: false },
        ];
    };

    // Batch A：每洲固定 3 次神像（X-2/5/8）+ 3 次铁匠（X-3/6/9，X-10 补给）+ 轻奇遇，严格挂侧翼且绝不相邻
    const sub = stage.subStage;
    const primaryType: FloorRoomType =
        (sub === 2 || sub === 5 || sub === 8) ? 'altar'
            : (sub === 3 || sub === 6 || sub === 9 || sub === 10) ? 'shop'
                : (sub === 1 ? 'treasure' : (stage.chapter % 2 === 1 ? 'fountain' : 'reforge'));

    const primaryRoom = pickIsolatedSpecial(true);
    if (primaryRoom) {
        primaryRoom.type = primaryType;
        primaryRoom.cleared = true;
        if (primaryType === 'shop') fillShopOffers(primaryRoom);
    }

    // 常规 8~9 房关卡再挂 1 个隔离宝箱支路（确保整层 4~5 个战斗房，功能房最多 2 个且永不相邻）
    if (!isMajorMilestone) {
        const treasureRoom = pickIsolatedSpecial(false);
        if (treasureRoom) {
            treasureRoom.type = 'treasure';
            treasureRoom.cleared = true;
            treasureRoom.chestWeapon = rollWeaponDrop(stage.globalStage);
        }
    }

    let idx = 0;
    let combatRoomSerial = 0;
    for (const room of rooms.values()) {
        idx++;
        const seed = room.type === 'combat'
            ? stage.globalStage * 5 + (combatRoomSerial++)
            : stage.globalStage * 11;
        const layout = createRoomLayout(room.type, seed, stage, room.worldX, room.worldY);
        room.templateName = layout.templateName;
        room.shapeTag = layout.shapeTag;
        room.halfW = layout.halfW;
        room.halfH = layout.halfH;
        room.pillars = layout.pillars;
        room.walls = layout.walls;
        room.pits = layout.pits;
        room.crates = layout.crates;
        room.spikes = layout.spikes;
        room.mechanics = layout.mechanics;
        if (room.type === 'combat' || room.type === 'boss' || room.type === 'portal') {
            room.waves = buildCombatWaves(stage, idx, room.key === endKey);
            room.cleared = false;
        }
    }

    // 地图拓扑升级：在非终点、非功能支路的相邻房间间补连 1 条局部回环走廊，打破纯死胡同树状走法！
    let loopAdded = false;
    for (const rA of rooms.values()) {
        if (loopAdded) break;
        if (rA.key === endKey || (rA.type !== 'combat' && rA.type !== 'start')) continue;
        for (const d of dirs) {
            if (rA.doors[d]) continue;
            const [dx, dy] = DIR_DELTA[d];
            const nbKey = keyOf(rA.gx + dx, rA.gy + dy);
            const rB = rooms.get(nbKey);
            if (!rB || rB.key === endKey) continue;
            if (rB.type !== 'combat' && rB.type !== 'start') continue;
            rA.doors[d] = nbKey;
            rB.doors[OPPOSITE_DIR[d]] = rA.key;
            loopAdded = true;
            break;
        }
    }

    // 走廊两端向房间内部深嵌 48px，与房间可行走区域充分重叠，彻底消除门洞 4px 卡顿！
    const corridors: FloorCorridor[] = [];
    const seenEdge = new Set<string>();
    const OVERLAP = 48;
    for (const room of rooms.values()) {
        for (const d of dirs) {
            const nbKey = room.doors[d];
            if (!nbKey) continue;
            const edgeId = room.key < nbKey ? `${room.key}|${nbKey}` : `${nbKey}|${room.key}`;
            if (seenEdge.has(edgeId)) continue;
            seenEdge.add(edgeId);
            const nb = rooms.get(nbKey)!;
            if (d === 'E' || d === 'W') {
                const leftR = room.worldX < nb.worldX ? room : nb;
                const rightR = room.worldX < nb.worldX ? nb : room;
                const x1 = leftR.worldX + leftR.halfW - OVERLAP;
                const x2 = rightR.worldX - rightR.halfW + OVERLAP;
                corridors.push({
                    fromKey: leftR.key,
                    toKey: rightR.key,
                    x: (x1 + x2) * 0.5,
                    y: leftR.worldY,
                    w: Math.max(60, x2 - x1),
                    h: CORRIDOR_W,
                    horizontal: true,
                });
            } else {
                const botR = room.worldY < nb.worldY ? room : nb;
                const topR = room.worldY < nb.worldY ? nb : room;
                const y1 = botR.worldY + botR.halfH - OVERLAP;
                const y2 = topR.worldY - topR.halfH + OVERLAP;
                corridors.push({
                    fromKey: botR.key,
                    toKey: topR.key,
                    x: botR.worldX,
                    y: (y1 + y2) * 0.5,
                    w: CORRIDOR_W,
                    h: Math.max(60, y2 - y1),
                    horizontal: false,
                });
            }
        }
    }

    return {
        stageNum: stage.globalStage,
        rooms,
        corridors,
        startKey,
        endKey,
    };
}
