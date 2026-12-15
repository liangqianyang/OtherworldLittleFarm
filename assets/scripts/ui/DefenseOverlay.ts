/**
 * 《异界小农场 2.0》V6 终极精修版：国风绘本 PvZ 封印防线
 * 1. 左侧守护核心重构为正对右侧草坪的「青玉镇印结界台」（def_sanctuary_barrier），彻底消除正面白牌坊违和感。
 * 2. 中央 5×9 净空修剪双色灵茵草坪，零杂草丛生，植物与妖物轮廓极度清晰。
 * 3. 顶部卡包直显灵植短名，且下方紧贴檐边配备「即时技能提示铭牌」（点击/悬停即显费用、冷却与完整技能连携）。
 * 4. 封印防线专属 8 种破阵妖物（偷菜竹篓妖、顶锅铁甲妖、撑杆跃墙狸、提灯纸鸢妖、遁地土拨妖、推车狂猪妖、摇铃催雾巫、背篓子母妖）
 *    + 六大阶段 6 位独立真名与特技的「镇关大妖王」（震山石甲王/覆水玄甲龟王/赤焰吞丹蛟王/紫电狂雷狮王/镇陵青铜巨神/归墟裂隙魔尊）。
 * 5. 三栖伴生灵宠「青云灵狐」局内自动欢跃跑动衔取灵露球（支持顶栏一键开关）。
 * 6. 选卡玄关支持「清空重配」，卸空槽位严格保持 0/N，绝不再强塞前 4 卡；全流程零 cameraPriority 崩溃。
 */

import {
    _decorator,
    Color,
    Component,
    EventMouse,
    EventTouch,
    Graphics,
    Label,
    LabelOutline,
    Layers,
    Node,
    Sprite,
    SpriteFrame,
    UIOpacity,
    UITransform,
} from 'cc';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { getViewportMetrics, sizeFullScreenMask } from '../core/ScreenLayout';
import { MonsterRigView, SpiritFoxRigView } from '../core/RigAnimator';
import type { DefenseMobId, DefenseStageDef, DefenseWaveEntry } from '../core/GameTypes';
import type { EnemyArchetype, EnemyKind } from '../gameplay/dungeon/DungeonConfig';
import { DataManager } from '../core/DataManager';
import { GameApp } from '../app/GameApp';
import { FarmSystem } from '../gameplay/farm/FarmSystem';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { grantBattleFishingBonus } from './FishingOverlay';
import { getComfortBlessings, parseMealEffect } from './IndoorOverlay';
import { DefenseStageSystem, ALL_DEFENSE_CARD_IDS } from '../gameplay/defense/DefenseStageSystem';
import { AdService } from '../platform/AdService';

const { ccclass } = _decorator;

type CellTerrain = 'normal' | 'water' | 'rock' | 'leyline' | 'locked';
type PickerTabId = 'all' | 'offense' | 'bastion' | 'tactic';
type DefenseMobKind = DefenseMobId;

interface PlantCardDef {
    id: string;
    name: string;
    tab: Exclude<PickerTabId, 'all'>;
    roleBadge: string;
    roleColor: [number, number, number];
    shortDesc: string;
    detailTip: string;
    spiritCost: number;
    cooldownSec: number;
    maxHp: number;
    artKey: string;
    artW: number;
    artH: number;
    amphibiousWater?: boolean;
    isPlatform?: boolean;
    isOuterShell?: boolean;
    isInstant?: boolean;
    isSpikeweed?: boolean;
    canStackOnPlatform?: boolean;
}

const PLANT_CARDS: readonly PlantCardDef[] = [
    // ==================== 灵韵/奇袭/瞬发/陷阱系 ('tactic', 10 种) ====================
    {
        id: 'spirit_tea',
        name: '谷雨灵茶',
        tab: 'tactic',
        roleBadge: '灵',
        roleColor: [212, 158, 42],
        shortDesc: '吐25灵露 · 邻战攻速+',
        detailTip: '约每12秒吐出25点天罡灵露，并令上下左右相邻战斗守卫攻速+22%',
        spiritCost: 50,
        cooldownSec: 5.0,
        maxHp: 130,
        artKey: 'def_unit_tea_fairy',
        artW: 66,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'qingming_mugwort',
        name: '清明艾草',
        tab: 'tactic',
        roleBadge: '医',
        roleColor: [68, 168, 108],
        shortDesc: '九宫群疗 · 逼潜地妖现形',
        detailTip: '持续治疗周围3×3受损灵植，并迫使路过的遁地土拨妖提前破土现形',
        spiritCost: 75,
        cooldownSec: 7.5,
        maxHp: 150,
        artKey: 'def_unit_qingming_mugwort',
        artW: 66,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_lantern_fruit',
        name: '灯笼果',
        tab: 'tactic',
        roleBadge: '灯',
        roleColor: [228, 132, 46],
        shortDesc: '吐50大灵露 · 邻格暴击+',
        detailTip: '节庆高产灵植：每13.5秒吐出50点大灵露，周围3×3友军获22%概率1.5倍暴击',
        spiritCost: 75,
        cooldownSec: 7.5,
        maxHp: 150,
        artKey: 'def_unit_fest_lantern_fruit',
        artW: 68,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_qingming_jade_ai',
        name: '青玉艾',
        tab: 'tactic',
        roleBadge: '净',
        roleColor: [56, 178, 158],
        shortDesc: '全行回血清风 · 震退群妖',
        detailTip: '周期吹出贯通整行的青玉清风：全行友军回血+38，并震退本行妖物',
        spiritCost: 125,
        cooldownSec: 11.0,
        maxHp: 165,
        artKey: 'def_unit_fest_qingming_jade_ai',
        artW: 68,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_midautumn_osmanthus',
        name: '广寒丹桂',
        tab: 'tactic',
        roleBadge: '月',
        roleColor: [218, 166, 54],
        shortDesc: '全图增伤光环 · 落月华露',
        detailTip: '在场时全场所有守卫伤害+18%，且每14.5秒额外凝落25点月华灵露',
        spiritCost: 150,
        cooldownSec: 14.0,
        maxHp: 190,
        artKey: 'def_unit_fest_midautumn_osmanthus',
        artW: 70,
        artH: 70,
        canStackOnPlatform: false,
    },
    {
        id: 'thunder_potato',
        name: '雷火薯',
        tab: 'tactic',
        roleBadge: '爆',
        roleColor: [214, 92, 42],
        shortDesc: '宿根地雷 · 炸后留芽再生',
        detailTip: '踩踏（含地下土拨妖）触发大范围破甲爆破，炸后留宿根小芽8.5秒免费重生',
        spiritCost: 50,
        cooldownSec: 9.0,
        maxHp: 110,
        artKey: 'def_unit_thunder_potato',
        artW: 64,
        artH: 62,
        canStackOnPlatform: false,
    },
    {
        id: 'frost_melon',
        name: '霜露瓜',
        tab: 'tactic',
        roleBadge: '霜',
        roleColor: [64, 158, 214],
        shortDesc: '寒雾群缓 · 邻荷冰冻脉冲',
        detailTip: '持续展开2.4格寒霜减速；若邻接聚水荷或种水路，每5.5秒爆发冰封定身脉冲',
        spiritCost: 125,
        cooldownSec: 9.0,
        maxHp: 160,
        artKey: 'def_unit_frost_melon',
        artW: 68,
        artH: 66,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_qixi_star_vine',
        name: '鹊桥星藤',
        tab: 'tactic',
        roleBadge: '刺',
        roleColor: [146, 98, 214],
        shortDesc: '免咬地刺 · 扎爆推车定身',
        detailTip: '贴地荆棘不被啃咬，持续扎伤经过妖物并概率缠绕定身；直接扎爆推车狂猪妖木轮！',
        spiritCost: 100,
        cooldownSec: 8.5,
        maxHp: 220,
        artKey: 'def_unit_fest_qixi_star_vine',
        artW: 74,
        artH: 52,
        isSpikeweed: true,
        canStackOnPlatform: false,
    },
    {
        id: 'fest_spring_plum',
        name: '爆竹红梅',
        tab: 'tactic',
        roleBadge: '炸',
        roleColor: [218, 56, 48],
        shortDesc: '瞬发九宫大爆破 · 清场神卡',
        detailTip: '种下0.55秒后引爆3×3九宫格420点巨额无视护甲伤害，专秒重甲怪潮与大妖王',
        spiritCost: 150,
        cooldownSec: 18.0,
        maxHp: 999,
        artKey: 'def_unit_fest_spring_plum',
        artW: 70,
        artH: 68,
        isInstant: true,
        canStackOnPlatform: true,
    },
    {
        id: 'mystic_ice_lotus',
        name: '玄冰莲',
        tab: 'tactic',
        roleBadge: '封',
        roleColor: [72, 174, 232],
        shortDesc: '瞬发全屏冰封4秒 · 救场控图',
        detailTip: '种下0.45秒绽放极寒冰环：全屏所有妖物冰封定身4秒并附加长效减速（克赤焰蛟王）',
        spiritCost: 125,
        cooldownSec: 20.0,
        maxHp: 999,
        artKey: 'def_unit_mystic_ice_lotus',
        artW: 70,
        artH: 66,
        amphibiousWater: true,
        isInstant: true,
        canStackOnPlatform: true,
    },

    // ==================== 射手/投手/追踪/重炮系 ('offense', 10 种) ====================
    {
        id: 'cloud_bamboo_shoot',
        name: '穿云笋',
        tab: 'offense',
        roleBadge: '射',
        roleColor: [56, 158, 92],
        shortDesc: '挽弓连射 · 融竹台化哨塔',
        detailTip: '主力竹箭手；叠在撑天竹/紫霄竹上融合为【穿云哨塔】：双发连矢+3路跨行防空暴击+越障透雾！',
        spiritCost: 100,
        cooldownSec: 5.0,
        maxHp: 135,
        artKey: 'def_unit_bamboo_archer',
        artW: 66,
        artH: 66,
        canStackOnPlatform: true,
    },
    {
        id: 'golden_corn',
        name: '黄金玉米',
        tab: 'offense',
        roleBadge: '投',
        roleColor: [216, 162, 38],
        shortDesc: '越障抛投 · 概率黄油定身',
        detailTip: '抛物线越过焦岩与前排盾怪精准打击；28%概率投出黄油块糊住妖物定身2.8秒',
        spiritCost: 100,
        cooldownSec: 5.5,
        maxHp: 145,
        artKey: 'def_unit_golden_corn',
        artW: 68,
        artH: 70,
        canStackOnPlatform: true,
    },
    {
        id: 'peanut',
        name: '落花生',
        tab: 'offense',
        roleBadge: '连',
        roleColor: [184, 128, 62],
        shortDesc: '厚甲半肉 · 双发连吐花生弹',
        detailTip: '拥有310高血量的半肉双发射手，每次攻击连射2发花生弹（可被炎椒藤点燃）',
        spiritCost: 125,
        cooldownSec: 6.5,
        maxHp: 310,
        artKey: 'def_unit_peanut',
        artW: 66,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'venom_mushroom',
        name: '幽毒菇',
        tab: 'offense',
        roleBadge: '毒',
        roleColor: [138, 78, 192],
        shortDesc: '穿透毒雾 · 无视铁锅重甲',
        detailTip: '向前喷射3.5格穿透毒雾，同时伤害范围内所有妖物并叠加无视铁锅护甲的剧毒',
        spiritCost: 125,
        cooldownSec: 6.5,
        maxHp: 150,
        artKey: 'def_unit_venom_mushroom',
        artW: 66,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'jade_lotus_root',
        name: '碧玉莲藕',
        tab: 'offense',
        roleBadge: '炮',
        roleColor: [52, 166, 142],
        shortDesc: '水陆重炮 · 莲弹三连穿透',
        detailTip: '水陆两栖重炮（可直接种在水路），发射穿透并重创前3名妖物的破甲莲子炮弹',
        spiritCost: 175,
        cooldownSec: 7.5,
        maxHp: 165,
        artKey: 'def_unit_jade_lotus_root',
        artW: 70,
        artH: 66,
        amphibiousWater: true,
        canStackOnPlatform: true,
    },
    {
        id: 'thunder_grass',
        name: '引雷草',
        tab: 'offense',
        roleBadge: '电',
        roleColor: [118, 92, 218],
        shortDesc: '防空落雷 · 邻荷链式感电',
        detailTip: '召唤无视护甲的对空对地天雷；种在水路或聚水荷旁进化为3目标高伤闪电链',
        spiritCost: 175,
        cooldownSec: 7.5,
        maxHp: 145,
        artKey: 'def_unit_thunder_grass',
        artW: 66,
        artH: 66,
        canStackOnPlatform: true,
    },
    {
        id: 'frost_plum',
        name: '寒霜梅',
        tab: 'offense',
        roleBadge: '冰',
        roleColor: [68, 148, 212],
        shortDesc: '重型冰梅投手 · 越障冰溅射',
        detailTip: '越过焦岩对空对地抛投寒梅冰弹，造成范围溅射高伤与冰缓（对赤焰蛟王双倍克制）',
        spiritCost: 200,
        cooldownSec: 8.0,
        maxHp: 160,
        artKey: 'def_unit_frost_plum',
        artW: 68,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'taixu_star_orchid',
        name: '太虚星兰',
        tab: 'offense',
        roleBadge: '星',
        roleColor: [92, 102, 216],
        shortDesc: '五向星芒齐射 · 跨行清空陆',
        detailTip: '每次激发向正前、斜上下、正上下5个方向齐射星芒弹，跨路覆盖飞行与多线妖潮',
        spiritCost: 200,
        cooldownSec: 8.5,
        maxHp: 155,
        artKey: 'def_unit_taixu_star_orchid',
        artW: 68,
        artH: 68,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_dragon_calamus',
        name: '驱邪香蒲',
        tab: 'offense',
        roleBadge: '追',
        roleColor: [58, 162, 98],
        shortDesc: '水陆全屏追踪刺 · 专克飞妖',
        detailTip: '水陆两栖追踪射手，发射全屏制导艾叶飞刺，优先猎杀提灯纸鸢妖与漏网怪',
        spiritCost: 225,
        cooldownSec: 9.5,
        maxHp: 175,
        artKey: 'def_unit_fest_dragon_calamus',
        artW: 70,
        artH: 68,
        amphibiousWater: true,
        canStackOnPlatform: true,
    },
    {
        id: 'fest_christmas_pine',
        name: '圣诞灵松',
        tab: 'offense',
        roleBadge: '皇',
        roleColor: [198, 68, 62],
        shortDesc: '终极巨塔 · 全图星雪礼炮轰炸',
        detailTip: '终极重炮：自动锁定全场最强妖物抛射大范围星雪礼炮，兼顾巨额轰炸与冰霜减速',
        spiritCost: 300,
        cooldownSec: 14.0,
        maxHp: 260,
        artKey: 'def_unit_fest_christmas_pine',
        artW: 72,
        artH: 74,
        canStackOnPlatform: false,
    },

    // ==================== 阵地/护盾/高台/催化系 ('bastion', 7 种) ====================
    {
        id: 'iron_melon',
        name: '铁壳冬瓜',
        tab: 'bastion',
        roleBadge: '盾',
        roleColor: [74, 124, 108],
        shortDesc: '460血玄甲肉盾 · 稳扛前排',
        detailTip: '50露低费460血坚果肉盾，稳稳挡住群妖啃咬并撞碎推车狂猪妖的木车',
        spiritCost: 50,
        cooldownSec: 11.0,
        maxHp: 460,
        artKey: 'def_iron_melon',
        artW: 66,
        artH: 56,
        canStackOnPlatform: false,
    },
    {
        id: 'golden_pumpkin',
        name: '金丝南瓜',
        tab: 'bastion',
        roleBadge: '罩',
        roleColor: [218, 142, 36],
        shortDesc: '外圈金钟护罩 · 套在灵植外层',
        detailTip: '可直接套在任意守卫外层提供+380独立护甲壳，保护后排脆皮免遭土拨妖与投掷小妖偷袭',
        spiritCost: 125,
        cooldownSec: 11.0,
        maxHp: 380,
        artKey: 'def_unit_golden_pumpkin',
        artW: 76,
        artH: 64,
        isOuterShell: true,
        canStackOnPlatform: false,
    },
    {
        id: 'fest_chongyang_chrysanthemum',
        name: '九瓣金菊',
        tab: 'bastion',
        roleBadge: '罡',
        roleColor: [212, 156, 38],
        shortDesc: '反伤震退盾卫 · 邻格套金盾',
        detailTip: '400血金罡武士，受咬时反弹26点伤害并震退近战妖，且每6.5秒为四邻友军套金光护盾',
        spiritCost: 150,
        cooldownSec: 11.5,
        maxHp: 400,
        artKey: 'def_unit_fest_chongyang_chrysanthemum',
        artW: 68,
        artH: 68,
        canStackOnPlatform: false,
    },
    {
        id: 'sky_bamboo',
        name: '撑天竹',
        tab: 'bastion',
        roleBadge: '台',
        roleColor: [48, 148, 116],
        shortDesc: '拦跃墙 · 融穿云笋成哨塔',
        detailTip: '高竹青莲台可拦跃墙狸妖；叠种【穿云笋】直接融合为一体【穿云翠竹哨塔】，双发连射+3路防空！',
        spiritCost: 75,
        cooldownSec: 7.0,
        maxHp: 290,
        artKey: 'def_unit_sky_bamboo',
        artW: 58,
        artH: 76,
        isPlatform: true,
        canStackOnPlatform: false,
    },
    {
        id: 'purple_thunder_bamboo',
        name: '紫霄竹',
        tab: 'bastion',
        roleBadge: '霄',
        roleColor: [138, 76, 214],
        shortDesc: '神雷高台 · 融穿云笋链雷',
        detailTip: '高阶神雷竹台：拦跃墙+落雷轰击；叠种【穿云笋】融合为【紫霄雷羽哨塔】，双发雷箭链状弹射+3路防空！',
        spiritCost: 150,
        cooldownSec: 9.5,
        maxHp: 350,
        artKey: 'def_unit_purple_thunder_bamboo',
        artW: 62,
        artH: 78,
        isPlatform: true,
        canStackOnPlatform: false,
    },
    {
        id: 'water_lotus',
        name: '聚水荷',
        tab: 'bastion',
        roleBadge: '水',
        roleColor: [52, 162, 178],
        shortDesc: '水路承载莲盘 · 润泽雷冰连携',
        detailTip: '铺在碧玉水路可承载陆地灵植，并润湿四周触发引雷草闪电链与霜露瓜冰封脉冲',
        spiritCost: 25,
        cooldownSec: 4.5,
        maxHp: 140,
        artKey: 'def_lotus_pad',
        artW: 68,
        artH: 52,
        amphibiousWater: true,
        canStackOnPlatform: false,
    },
    {
        id: 'flame_pepper',
        name: '炎椒藤',
        tab: 'bastion',
        roleBadge: '火',
        roleColor: [224, 72, 52],
        shortDesc: '跨3行火炬桩 · 点燃箭弹灼烧',
        detailTip: '跨上下3行点燃穿过它的竹箭、花生弹与莲子炮，化作+38%伤害的破甲溅射烈焰弹',
        spiritCost: 125,
        cooldownSec: 7.5,
        maxHp: 165,
        artKey: 'def_unit_flame_torch',
        artW: 66,
        artH: 68,
        canStackOnPlatform: true,
    },
];

const CARD_MAP = new Map<string, PlantCardDef>(PLANT_CARDS.map((c) => [c.id, c]));

interface NightEventDef {
    id: 'calm' | 'mist_rush' | 'thunder' | 'burrow_tide' | 'blood_moon';
    title: string;
    desc: string;
}

const NIGHT_EVENTS: readonly NightEventDef[] = [
    { id: 'calm', title: '清朗星夜', desc: '星月澄明，天降灵露平稳充沛，适合从容布阵。' },
    { id: 'mist_rush', title: '灵泉涌动', desc: '谷雨灵茶与灯笼果产露翻倍，防线灵韵盎然！' },
    { id: 'thunder', title: '惊雷夜雨', desc: '提灯纸鸢妖移速略增，但引雷草与紫霄竹伤害 +35%！' },
    { id: 'burrow_tide', title: '地脉震颤', desc: '遁地土拨妖频繁出没，雷火薯宿根再生速度大幅加快！' },
    { id: 'blood_moon', title: '赤月妖潮', desc: '破印群妖气血 +18%，守胜额外赏赐 +35 金币！' },
];

interface BossStageProfile {
    name: string;
    trait: string;
    enemyKind: EnemyKind;
    rigPrefix: string;
    weakToFrost?: boolean;
    knockbackImmune?: boolean;
    skillType: 'quake_slow' | 'tidal_shell' | 'fireball' | 'thunder_stun' | 'titan_march' | 'rift_summon';
}

interface RuntimePlant {
    uid: number;
    gx: number;
    gy: number;
    baseId: string;
    topId: string | null;
    hp: number;
    maxHp: number;
    shellHp: number;
    shellMaxHp: number;
    tempShieldHp: number;
    stunnedTimer: number;
    cd: number;
    auxCd: number;
    burstRem: number;
    burstTimer: number;
    fuseTimer: number;
    fuseMax: number;
    regrowTimer: number;
    regrowMax: number;
    actionAnim: number;
    hurtAnim: number;
    rootNode: Node;
    baseSprNode: Node;
    topSprNode: Node | null;
    sproutSprNode: Node | null;
    shellSprNode: Node | null;
}

interface LaneMonster {
    id: number;
    kind: DefenseMobKind;
    row: number;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    flying: boolean;
    hasJumped: boolean;
    jumpArcTimer: number;
    burrowed: boolean;
    submerged: boolean;
    cartIntact: boolean;
    hasThrownImp: boolean;
    skillCd: number;
    shieldShellTimer: number;
    slowTimer: number;
    hasteTimer: number;
    burnTimer: number;
    poisonTimer: number;
    stunTimer: number;
    stunStyle: 'none' | 'butter' | 'ice' | 'vine';
    biteCd: number;
    biteAnim: number;
    flashTimer: number;
    isMoving?: boolean;
    rangedWindup?: number;
    isBaited?: boolean;
}

interface DefenseProj {
    id: number;
    style: 'arrow' | 'peanut' | 'lotus_shell' | 'star' | 'homing_dart' | 'corn_lob' | 'butter_lob' | 'plum_lob' | 'pine_artillery';
    x: number;
    y: number;
    vx: number;
    vy: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    arcHeight: number;
    flightT: number;
    flightDur: number;
    row: number;
    dmg: number;
    isFrost: boolean;
    canHitAir: boolean;
    ignited: boolean;
    shockBonus: boolean;
    pierceLeft: number;
    hitIds: Set<number>;
    life: number;
    node: Node;
}

interface ThrownImpArc {
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    row: number;
    t: number;
    dur: number;
    node: Node;
}

interface SpiritDewOrb {
    id: number;
    x: number;
    y: number;
    targetY: number;
    value: number;
    life: number;
    collecting: boolean;
    node: Node;
}

interface RowSwordMower {
    row: number;
    armed: boolean;
    sweeping: boolean;
    x: number;
    y: number;
    hitIds: Set<number>;
    boxNode: Node;
    swordNode: Node;
}

interface FxCircle {
    x: number;
    y: number;
    r: number;
    maxR: number;
    color: Color;
    life: number;
    maxLife: number;
}

interface FxLine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: Color;
    width: number;
    life: number;
    maxLife: number;
}

interface FlipbookFx {
    node: Node;
    prefix: string;
    frames: number;
    fps: number;
    elapsed: number;
    lastIdx: number;
}

interface SeedCardView {
    id: string;
    node: Node;
    borderGfx: Graphics;
    cdMaskGfx: Graphics;
    costLbl: Label;
}

interface PreviewMobEntry {
    rig: MonsterRigView;
    baseY: number;
    phase: number;
}

const COLS = 9;
const ROWS = 5;
const CELL_W = 92;
const CELL_H = 104;
const ORIGIN_X = -348;
const ORIGIN_Y = 172;
const MOWER_X = -434;
const BREACH_X = -472;
const SPAWN_X = 528;
const HEADER_Y = 319;
const SPIRIT_ORB_TARGET_X = -582;
const SPIRIT_ORB_TARGET_Y = 319;

const REGULAR_MOB_META: Record<Exclude<DefenseMobKind, 'boss' | 'elite'>, { name: string; trait: string }> = {
    imp: { name: '偷菜竹篓妖', trait: '轻步竹篓小妖 · 基础前锋炮灰' },
    golem: { name: '顶锅铁甲妖', trait: '铁锅减免平射箭 · 惧幽毒菇/雷火薯破锅' },
    fly_ink: { name: '提灯纸鸢妖', trait: '悬空飞越矮植 · 需双竹高台/香蒲/落雷防空' },
    wall_jumper: { name: '撑杆跃墙狸', trait: '撑竿翻越首株矮植 · 撑天竹/紫霄竹可死拦' },
    burrower: { name: '遁地土拨妖', trait: '潜地绕至后排破土 · 雷火薯可炸/艾草逼现形' },
    cart_boar: { name: '推车狂猪妖', trait: '推木车高速冲撞 · 鹊桥星藤地刺直接扎爆车轮！' },
    bell_shaman: { name: '摇铃催雾巫', trait: '摇铃为群妖回血提速 · 宜用玉米/寒梅越障狙杀' },
    giant_carrier: { name: '背篓子母妖', trait: '重锤巨妖 · 半血将背篓小鬼抛投进我方后排！' },
    door_shield: { name: '门板盾牌妖', trait: '木门重盾挡平射箭 · 幽毒菇毒雾与玉米投手可绕盾直伤！' },
    dew_thief: { name: '偷灵布袋妖', trait: '牵引地面未捡灵露 · 击毙爆出+50大灵露球！' },
    catapult_cart: { name: '投石机关车', trait: '远距抛石砸第1列后排 · 金丝南瓜套壳或香蒲追踪可克！' },
    bamboo_archer: { name: '翠竹弓妖', trait: '中距驻足射竹箭消耗前排 · 铁壳冬瓜+投手轻松反制' },
    fire_taoist: { name: '赤火符师', trait: '远程掷火符灼烧灵植 · 霜露瓜/寒霜梅冰雾可灭火控杀' },
    bomb_ember: { name: '自爆火炭妖', trait: '怀抱烈火贴脸自爆 · 霜露瓜/寒霜梅冰霜可直接浇灭引信！' },
    clock_bomb: { name: '发条自爆兵', trait: '疾行机关自爆兵 · 黄油/冰封/星藤定身可阻断引爆' },
    frost_guard: { name: '寒玉镜盾卫', trait: '冰镜弹开普通平射箭 · 惧幽毒菇/抛投/烈焰火箭融盾！' },
    coral_crab: { name: '珊瑚重甲蟹', trait: '水路重钳厚甲水妖 · 宜铺聚水荷配莲藕/引雷草贯通' },
    kelp_guard: { name: '潜泳海藻卫', trait: '水路潜泳躲避平射箭 · 需聚水荷阻拦或引雷草/投手轰击！' },
    pearl_jelly: { name: '珍珠水母', trait: '漂浮触电短暂麻痹灵植 · 宜用远程射手提前点杀' },
    venom_frog: { name: '剧毒跳蛙妖', trait: '两栖蛙跳突进 · 高竹台与寒霜减速可断其跳跃' },
    star_knight: { name: '星辉重骑', trait: '太虚重骑冲锋破阵 · 鹊桥星藤或铁壳冬瓜可折断骑枪' },
    void_phoenix: { name: '虚空冥凤', trait: '高阶太虚飞禽 · 需紫霄雷竹/香蒲/太虚星兰防空集火' },
};

@ccclass('DefenseOverlay')
export class DefenseOverlay extends Component {
    private static _inst: DefenseOverlay | null = null;
    public static get inst(): DefenseOverlay | null {
        return this._inst;
    }

    private _open = false;
    private _inBattle = false;
    private _onToast: ((msg: string) => void) | null = null;

    private _stageNum = 1;
    private _stageCfg!: DefenseStageDef;
    private _activeLoadout: string[] = [];
    private _selectedTool: string = 'spirit_tea';
    private _hoveredTool: string | null = null;
    private _pickerTab: PickerTabId = 'all';
    private _pickerPage = 0;
    private _inspectedCardId: string | null = null;
    private _battleMode: 'stage' | 'seal_raid' | 'endless' = 'stage';
    private _endlessRewardGold = 0;
    private _endlessRewardIron = 0;
    private _defenseMealDmgMult = 1.0;

    private _pendingPickerRefresh = false;
    private _pendingEnterField = false;
    private _pendingReopenPicker = false;

    private _spiritEnergy = 150;
    private _altarHpBattle = 100;
    private _speedMult: 1 | 2 = 1;
    private _prepTimer = 0;
    private _skyDewTimer = 4.2;
    private _cardCooldowns = new Map<string, number>();

    private _wave = 0;
    private _maxWaves = 3;
    private _totalStageEnemies = 1;
    private _spawnedStageEnemies = 0;
    private _spawnQueue: DefenseWaveEntry[] = [];
    private _spawnTimer = 0;
    private _intermitTimer = 0;
    private _nightEvent: NightEventDef = NIGHT_EVENTS[0];

    private _baitRow = -1;
    private _baitX = 0;
    private _baitActiveTimer = 0;
    private _baitMaxDur = 6.5;
    private _baitCd = 0;
    private _baitUsedThisBattle = 0;
    private _baitMaxUsesThisBattle = 2;
    private _baitAdExtraUsedThisBattle = false;
    private _baitPropNode: Node | null = null;
    private _baitTimerLbl: Label | null = null;
    private _baitPillLbl!: Label;
    private _baitPillGfx: Graphics | null = null;

    private _leakedFlying = 0;
    private _leakedGround = 0;
    private _leakedSpecial = 0;
    private _lastBattleWon = false;
    private _lastRewardGold = 0;
    private _doubleClaimedThisBattle = false;
    private _reviveUsedThisBattle = false;

    // 场景节点层
    private _panel!: Node;
    private _courtyardBg!: Node;
    private _gridLayer!: Node;
    private _sanctuaryLayer!: Node;
    private _riftLayer!: Node;
    private _plantLayer!: Node;
    private _mobLayer!: Node;
    private _projLayer!: Node;
    private _fxGfx!: Graphics;
    private _fxSpriteLayer!: Node;
    private _dewLayer!: Node;
    private _hudLayer!: Node;

    // 防线伴生灵宠「青云灵狐」
    private _petFoxNode!: Node;
    private _petFoxRig!: SpiritFoxRigView;
    private _petFoxX = -512;
    private _petFoxY = -182;
    private _petFoxVx = 0;
    private _petFoxVy = 0;
    private _petToggleLbl!: Label;

    // 顶部双联等高 HUD + 技能提示铭牌
    private _spiritLbl!: Label;
    private _seedCardsContainer!: Node;
    private _seedCardViews: SeedCardView[] = [];
    private _shovelBtn!: Node;
    private _shovelBorderGfx!: Graphics;
    private _cardTipBar!: Node;
    private _cardTipLbl!: Label;
    private _hoveredTerrainTip: string | null = null;
    private _stageBadgeLbl!: Label;
    private _waveFillGfx!: Graphics;
    private _waveHeadNode!: Node;
    private _waveTextLbl!: Label;
    private _speedBtnLbl!: Label;
    private _altarHpLbl!: Label;
    private _bannerNode!: Node;
    private _bannerLbl!: Label;
    private _bannerTimer = 0;

    // 弹窗（对称三按钮凯旋/破阵复盘卷）
    private _reportNode!: Node;
    private _reportTitleLbl!: Label;
    private _reportLbl!: Label;
    private _reportPrimaryLbl!: Label;
    private _reportPrimaryBtn!: Node;
    private _doubleAdBtn!: Node;
    private _reviveAdBtn!: Node;
    private _reportBackBtn!: Node;
    private _reportBackLbl!: Label;

    private _pickerNode!: Node;
    private _pickerContent!: Node;
    private _previewMobEntries: PreviewMobEntry[] = [];

    // 局内实体池
    private _nextUid = 1;
    private _terrain = new Map<string, CellTerrain>();
    private _iceRowSet = new Set<number>();
    private _fogColSet = new Set<number>();
    private _starCellSet = new Set<string>();
    private _cellHighlightGfx = new Map<string, Graphics>();
    private _runtimePlants: RuntimePlant[] = [];
    private _monsters: LaneMonster[] = [];
    private _mobRigs = new Map<number, MonsterRigView>();
    private _burrowMounds = new Map<number, Node>();
    private _nightMistSprites: { node: Node; baseX: number; baseY: number; phase: number; speed: number; amp: number; baseScale: number; op: UIOpacity; baseOp: number }[] = [];
    private _plantGlowNodes = new Map<number, Node>();
    private _mobStatusViews = new Map<number, { root: Node; butter: Node; ice: Node; vine: Node; baitWrap: Node }>();
    private _projectiles: DefenseProj[] = [];
    private _thrownImps: ThrownImpArc[] = [];
    private _dewOrbs: SpiritDewOrb[] = [];
    private _mowers: RowSwordMower[] = [];
    private _riftPortalNodes: Node[] = [];
    private _fxCircles: FxCircle[] = [];
    private _fxLines: FxLine[] = [];
    private _enemyShots: { sx: number; sy: number; tx: number; ty: number; arc: number; t: number; dur: number; kind: 'arrow' | 'fire' | 'boulder'; dmg: number; target: RuntimePlant; attacker: LaneMonster }[] = [];
    private _flipbooks: FlipbookFx[] = [];
    private _vfxFrames: Record<string, SpriteFrame[]> = {};
    private _animClock = 0;
    private _courtyardBgRevision = 0;
    private _built = false;

    public get isOpen(): boolean {
        return this._open;
    }

    protected onLoad(): void {
        DefenseOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._preloadBattleFrames();
        this._buildUI();
        this._panel.active = false;
    }

    protected onDestroy(): void {
        if (DefenseOverlay._inst === this) DefenseOverlay._inst = null;
    }

    // =========================================================================
    // 安全节点销毁（根绝 cameraPriority 空指针崩溃）
    // =========================================================================

    private _offNodeTreeEvents(n: Node): void {
        if (!n || !n.isValid) return;
        n.off(Node.EventType.TOUCH_START);
        n.off(Node.EventType.TOUCH_MOVE);
        n.off(Node.EventType.TOUCH_END);
        n.off(Node.EventType.TOUCH_CANCEL);
        n.off(Node.EventType.MOUSE_ENTER);
        n.off(Node.EventType.MOUSE_LEAVE);
        n.off(Node.EventType.MOUSE_MOVE);
        n.off(Node.EventType.MOUSE_WHEEL);
        for (const ch of n.children) this._offNodeTreeEvents(ch);
    }

    private _destroyChildrenSafe(container: Node | null | undefined): void {
        if (!container || !container.isValid) return;
        const snapshot = [...container.children];
        for (const child of snapshot) {
            this._offNodeTreeEvents(child);
            child.destroy();
        }
        container.removeAllChildren();
    }

    private _preloadBattleFrames(): void {
        for (const k of [
            'bg_defense_courtyard', 'bg_def_water', 'bg_def_lava', 'bg_def_rift', 'ui_panel_scroll', 'ui_card_paper', 'ui_card_teak',
            'wpn_spirit_blade_box', 'fx_proj_flying_sword', 'fx_rift_vortex_soft',
            'def_spirit_dew', 'def_unit_potato_sprout', 'fx_proj_bamboo_arrow', 'fx_proj_fire',
            'fx_proj_lotus', 'fx_proj_popcorn', 'fx_proj_frost', 'fx_star_beam', 'fx_proj_ink_wave',
            'def_prop_fish_bait', 'def_tile_leyline_rune', 'def_tile_ice_track', 'def_tile_water', 'def_tile_star_link', 'def_fx_burrow_mound',
            'fx_mist_cloud', 'fx_soft_glow', 'def_fx_butter', 'def_fx_ice_block', 'def_fx_vine_snare', 'fish_lotus_crucian',
            'def_unit_bamboo_watchtower', 'def_unit_thunder_watchtower',
            'rig_fox_tail', 'rig_fox_leg_bf', 'rig_fox_leg_ff', 'rig_fox_torso', 'rig_fox_leg_bn', 'rig_fox_leg_fn', 'rig_fox_head',
            'rig2_def_basket_imp_base', 'rig2_def_basket_imp_upper',
            'rig2_def_pot_head_base', 'rig2_def_pot_head_upper',
            'rig2_def_kite_spirit_base', 'rig2_def_kite_spirit_upper',
            'rig2_def_leap_fox_base', 'rig2_def_leap_fox_upper',
            'rig2_def_burrow_mole_base', 'rig2_def_burrow_mole_upper',
            'rig2_def_wheelbarrow_boar_base', 'rig2_def_wheelbarrow_boar_upper',
            'rig2_def_bell_shaman_base', 'rig2_def_bell_shaman_upper',
            'rig2_def_basket_giant_base', 'rig2_def_basket_giant_upper',
            'rig2_def_door_shield_base', 'rig2_def_door_shield_upper',
            'rig2_def_dew_thief_base', 'rig2_def_dew_thief_upper',
            'rig2_def_catapult_cart_base', 'rig2_def_catapult_cart_upper',
        ]) {
            void ArtLoader.loadSpriteFrame(k);
        }
        for (const card of PLANT_CARDS) {
            void ArtLoader.loadSpriteFrame(card.artKey);
        }
        for (const vp of ['vfx_explode', 'vfx_fire', 'vfx_thunder', 'vfx_water', 'vfx_ice', 'vfx_poison', 'vfx_heal', 'vfx_star']) {
            this._vfxFrames[vp] = [];
            for (let i = 0; i < 8; i++) {
                void ArtLoader.loadSpriteFrame(`${vp}_${i}`).then((sf) => {
                    if (sf) this._vfxFrames[vp][i] = sf;
                });
            }
        }
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _setCourtyardBackground(artKey: string): void {
        const revision = ++this._courtyardBgRevision;
        const host = this._courtyardBg;
        void ArtLoader.loadSpriteFrame(artKey).then((frame) => {
            if (!frame || !host?.isValid || revision !== this._courtyardBgRevision) return;
            let artNode = host.getChildByName('ArtSprite');
            if (!artNode?.isValid) artNode = this._uiNode('ArtSprite', host);
            artNode.setSiblingIndex(0);
            const transform = artNode.getComponent(UITransform) ?? artNode.addComponent(UITransform);
            transform.setContentSize(1280, 720);
            const sprite = artNode.getComponent(Sprite) ?? artNode.addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            sprite.trim = false;
            sprite.spriteFrame = frame;
        });
    }

    private _addLabel(
        parent: Node,
        text: string,
        size: number,
        color: Color,
        x = 0,
        y = 0,
        bold = true,
        outlineWidth = 0,
        outlineColor: Color = new Color(24, 18, 14, 235)
    ): Label {
        const n = this._uiNode('Lbl', parent);
        n.setPosition(x, y, 0);
        n.addComponent(UITransform).setContentSize(880, size + 16);
        const lbl = n.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = size;
        lbl.lineHeight = size + 6;
        lbl.isBold = bold;
        lbl.color = color;
        if (outlineWidth > 0) {
            const ol = n.addComponent(LabelOutline);
            ol.color = outlineColor;
            ol.width = outlineWidth;
        }
        return lbl;
    }

    private _makeArtBtn(
        parent: Node,
        text: string,
        w: number,
        h: number,
        skinKey: string,
        fallbackColor: Color,
        onClick: () => void,
        fontSize = 15
    ): { node: Node; lbl: Label } {
        const n = this._uiNode('Btn', parent);
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = fallbackColor;
        g.roundRect(-w / 2, -h / 2, w, h, 10);
        g.fill();
        ArtLoader.applySlicedSprite(n, skinKey, w, h, () => g.clear());

        const lbl = this._addLabel(n, text, fontSize, new Color(255, 250, 238, 255), 0, 1, true, 2, new Color(28, 20, 14, 225));
        n.on(Node.EventType.TOUCH_START, () => {
            if (n.isValid) n.setScale(0.95, 0.95, 1);
        });
        n.on(Node.EventType.TOUCH_CANCEL, () => {
            if (n.isValid) n.setScale(1, 1, 1);
        });
        n.on(Node.EventType.TOUCH_END, () => {
            if (n.isValid) n.setScale(1, 1, 1);
            AudioManager.inst.playSfx('tap');
            onClick();
        });
        return { node: n, lbl };
    }

    private _key(gx: number, gy: number): string {
        return `${gx},${gy}`;
    }

    private _cellPos(gx: number, gy: number): { x: number; y: number } {
        return { x: ORIGIN_X + gx * CELL_W, y: ORIGIN_Y - gy * CELL_H };
    }

    /**
     * 十大章节精英先锋统领（接入全部现成 rig2_boss_elite_ch1~10 双层骨骼）
     */
    private _getEliteProfileForStage(stageNum: number): { name: string; trait: string; enemyKind: EnemyKind; rigPrefix: string } {
        const ch = Math.max(1, Math.min(10, Math.ceil(stageNum / 10)));
        const table: Record<number, { name: string; trait: string; enemyKind: EnemyKind }> = {
            1: { name: '幽篁巡林统领', trait: '五关先锋统领 · 挥舞青竹战戟鼓舞前锋，宜黄油定身集火', enemyKind: 'paper_golem' },
            2: { name: '丹砂烈火统领', trait: '赤炎先锋统领 · 重甲抗击退，惧寒霜梅/霜露瓜冰雾减速', enemyKind: 'magma_turtle' },
            3: { name: '寒玉执戟统领', trait: '冰宫先锋统领 · 冰甲厚重，宜用炎椒火箭或雷火薯破甲', enemyKind: 'frost_mirror_guard' },
            4: { name: '墨瘴巫蛊统领', trait: '泽渊先锋统领 · 沿途散逸瘴气，青玉艾/清明艾草可净疗', enemyKind: 'venom_frog' },
            5: { name: '紫电督军统领', trait: '雷塔先锋统领 · 步伐迅猛，铁壳冬瓜+鹊桥星藤稳稳拦截', enemyKind: 'bronze_guardian' },
            6: { name: '裂隙禁卫统领', trait: '天坛先锋统领 · 周期护体减伤，幽毒菇穿透毒雾直伤本体', enemyKind: 'rift_walker' },
            7: { name: '流沙金甲统领', trait: '金墟先锋统领 · 黄金重铠免轻击退，爆竹红梅一击重创', enemyKind: 'sun_scarab' },
            8: { name: '归墟巡海统领', trait: '龙宫水陆统领 · 踏水疾行，引雷草导电链可成倍轰击', enemyKind: 'coral_crab' },
            9: { name: '赤铜机关统领', trait: '机关城重装统领 · 巨盾抗平射，宜用玉米/松果高抛轰顶', enemyKind: 'clock_knight' },
            10: { name: '太虚星宿统领', trait: '星宫终局统领 · 星铠护体，激活星坪共鸣集火斩首', enemyKind: 'star_knight' },
        };
        const info = table[ch] ?? table[1];
        return { ...info, rigPrefix: `boss_elite_ch${ch}` };
    }

    /**
     * 十六位独立真名与特技的「镇关大妖王」（完整接入全部章节大 Boss 与五大节庆大 Boss 双层骨骼！）
     */
    private _getBossProfileForStage(stageNum: number): BossStageProfile {
        if (stageNum <= 14) {
            return {
                name: '震山石甲王',
                trait: '十关岩躯妖王 · 周期踏地震缓前排守卫，惧雷火薯破甲',
                enemyKind: 'boss_stone_spirit',
                rigPrefix: 'boss_ch1_stone_spirit',
                skillType: 'quake_slow',
            };
        }
        if (stageNum <= 22) {
            return {
                name: '青竹千钧王',
                trait: '巨竹妖王 · 挥舞千钧竹锤震退前排，宜用黄油/冰封控杀',
                enemyKind: 'boss_giant_bamboo',
                rigPrefix: 'boss_ch1_giant_bamboo',
                skillType: 'quake_slow',
            };
        }
        if (stageNum <= 27) {
            return {
                name: '鬼面织网毒蛛',
                trait: '泽渊妖蛛王 · 吐丝缠痹单路前排灵植，青玉艾清风可解围',
                enemyKind: 'boss_ghost_spider',
                rigPrefix: 'boss_ch4_ghost_spider',
                skillType: 'thunder_stun',
            };
        }
        if (stageNum <= 35) {
            return {
                name: '覆水玄甲龟王',
                trait: '水陆重甲妖王 · 周期缩壳减伤并掀起潮汐',
                enemyKind: 'boss_frost_turtle',
                rigPrefix: 'boss_ch3_frost_turtle',
                skillType: 'tidal_shell',
            };
        }
        if (stageNum <= 42) {
            return {
                name: '百目墨莲妖主',
                trait: '水泽古妖莲 · 周期唤起泽水护盾并催生水妖',
                enemyKind: 'boss_ink_lotus',
                rigPrefix: 'boss_ch4_ink_lotus',
                skillType: 'rift_summon',
            };
        }
        if (stageNum <= 47) {
            return {
                name: '沧浪龙舟青蛟',
                trait: '端午节庆大妖王 · 乘浪冲阵免轻击退，引雷草导电克制！',
                enemyKind: 'boss_fest_dragonboat',
                rigPrefix: 'boss_fest_dragonboat',
                knockbackImmune: true,
                skillType: 'tidal_shell',
            };
        }
        if (stageNum <= 55) {
            return {
                name: '赤焰吞丹蛟王',
                trait: '喷吐赤炎火球灼烧守卫 · 受冰系双倍克制！',
                enemyKind: 'boss_magma_wyrm',
                rigPrefix: 'boss_ch2_magma_wyrm',
                weakToFrost: true,
                skillType: 'fireball',
            };
        }
        if (stageNum <= 62) {
            return {
                name: '百面走马灯妖',
                trait: '元宵节庆大妖王 · 幻火流转召唤灯影小妖，惧寒霜冰莲',
                enemyKind: 'boss_fest_lantern',
                rigPrefix: 'boss_fest_lantern',
                weakToFrost: true,
                skillType: 'rift_summon',
            };
        }
        if (stageNum <= 67) {
            return {
                name: '赤炎贺岁年兽',
                trait: '新春节庆大妖王 · 咆哮喷火焚烧前排，爆竹红梅与玄冰莲天克！',
                enemyKind: 'boss_fest_nian',
                rigPrefix: 'boss_fest_nian',
                weakToFrost: true,
                skillType: 'fireball',
            };
        }
        if (stageNum <= 75) {
            return {
                name: '紫电狂雷狮王',
                trait: '狂雷狮吼麻痹正前方灵植 · 宜多路交叉集火',
                enemyKind: 'boss_thunder_lion',
                rigPrefix: 'boss_ch5_thunder_lion',
                skillType: 'thunder_stun',
            };
        }
        if (stageNum <= 82) {
            return {
                name: '广寒机甲玉兔',
                trait: '中秋节庆大妖王 · 捣药重锤震荡冰轨，金丝南瓜护阵可挡',
                enemyKind: 'boss_fest_moon_rabbit',
                rigPrefix: 'boss_fest_moon_rabbit',
                skillType: 'quake_slow',
            };
        }
        if (stageNum <= 87) {
            return {
                name: '镇陵青铜巨神',
                trait: '上古机关重铠免击退 · 惧幽毒菇穿透与爆竹红梅',
                enemyKind: 'boss_bronze_titan',
                rigPrefix: 'boss_ch9_bronze_titan',
                knockbackImmune: true,
                skillType: 'titan_march',
            };
        }
        if (stageNum <= 92) {
            return {
                name: '归墟深海龙王',
                trait: '沧溟霸主 · 呼啸龙息冻结或冲刷前排，星阵共鸣火力压制',
                enemyKind: 'boss_abyss_dragon',
                rigPrefix: 'boss_ch8_abyss_dragon',
                knockbackImmune: true,
                skillType: 'tidal_shell',
            };
        }
        if (stageNum <= 96) {
            return {
                name: '凛冬雪橇魔鹿',
                trait: '冬至节庆大妖王 · 踏冰疾驰撞击防线，烈焰火矢与红梅双倍破冰',
                enemyKind: 'boss_fest_christmas_deer',
                rigPrefix: 'boss_fest_christmas_deer',
                skillType: 'thunder_stun',
            };
        }
        if (stageNum <= 99) {
            return {
                name: '紫微太虚星帝',
                trait: '太虚至尊 · 召唤星辉铁骑护驾，需全满编绝品星阵迎战',
                enemyKind: 'boss_star_emperor',
                rigPrefix: 'boss_ch10_star_emperor',
                knockbackImmune: true,
                skillType: 'rift_summon',
            };
        }
        return {
            name: '归墟裂隙魔尊',
            trait: '百关终局魔尊 · 周期撕开双裂隙召唤精锐妖军！',
            enemyKind: 'boss_rift_overlord',
            rigPrefix: 'boss_ch6_rift_overlord',
            knockbackImmune: true,
            skillType: 'rift_summon',
        };
    }

    private _getMobMeta(kind: DefenseMobKind, stageNum: number): { name: string; trait: string } {
        if (kind === 'boss') {
            const bp = this._getBossProfileForStage(stageNum);
            return { name: bp.name, trait: bp.trait };
        }
        if (kind === 'elite') {
            const ep = this._getEliteProfileForStage(stageNum);
            return { name: ep.name, trait: ep.trait };
        }
        return REGULAR_MOB_META[kind];
    }

    private _createDefenseMobRig(parent: Node, kind: DefenseMobKind, customBox?: number): MonsterRigView {
        switch (kind) {
            case 'imp':
                return new MonsterRigView(parent, 'bamboo_imp', 'rush', 'def_basket_imp', false, false, customBox ?? 78);
            case 'golem':
                return new MonsterRigView(parent, 'paper_golem', 'shield', 'def_pot_head', false, false, customBox ?? 86);
            case 'fly_ink':
                return new MonsterRigView(parent, 'ink_spirit', 'danmaku', 'def_kite_spirit', false, false, customBox ?? 82);
            case 'wall_jumper':
                return new MonsterRigView(parent, 'bamboo_imp', 'rush', 'def_leap_fox', false, false, customBox ?? 84);
            case 'burrower':
                return new MonsterRigView(parent, 'magma_turtle', 'blink', 'def_burrow_mole', false, false, customBox ?? 82);
            case 'cart_boar':
                return new MonsterRigView(parent, 'magma_turtle', 'rush', 'def_wheelbarrow_boar', false, false, customBox ?? 90);
            case 'bell_shaman':
                return new MonsterRigView(parent, 'bamboo_imp', 'summoner', 'def_bell_shaman', false, false, customBox ?? 84);
            case 'giant_carrier':
                return new MonsterRigView(parent, 'paper_golem', 'shield', 'def_basket_giant', false, true, customBox ?? 104);
            case 'door_shield':
                return new MonsterRigView(parent, 'paper_golem', 'shield', 'def_door_shield', false, false, customBox ?? 90);
            case 'dew_thief':
                return new MonsterRigView(parent, 'bamboo_imp', 'rush', 'def_dew_thief', false, false, customBox ?? 80);
            case 'catapult_cart':
                return new MonsterRigView(parent, 'clock_knight', 'sniper', 'def_catapult_cart', false, false, customBox ?? 94);
            case 'bamboo_archer':
                return new MonsterRigView(parent, 'bamboo_archer', 'sniper', 'mob_ch1_bamboo_archer', false, false, customBox ?? 82);
            case 'fire_taoist':
                return new MonsterRigView(parent, 'fire_taoist', 'danmaku', 'mob_ch2_fire_taoist', false, false, customBox ?? 84);
            case 'bomb_ember':
                return new MonsterRigView(parent, 'bomb_ember', 'rush', 'mob_ch2_bomb_ember', false, false, customBox ?? 78);
            case 'clock_bomb':
                return new MonsterRigView(parent, 'clock_bomb', 'rush', 'mob_ch9_clock_bomb', false, false, customBox ?? 80);
            case 'frost_guard':
                return new MonsterRigView(parent, 'frost_mirror_guard', 'shield', 'mob_ch3_frost_guard', false, false, customBox ?? 88);
            case 'coral_crab':
                return new MonsterRigView(parent, 'coral_crab', 'shield', 'mob_ch8_coral_crab', false, false, customBox ?? 88);
            case 'kelp_guard':
                return new MonsterRigView(parent, 'kelp_guard', 'blink', 'mob_ch8_kelp_guard', false, false, customBox ?? 84);
            case 'pearl_jelly':
                return new MonsterRigView(parent, 'pearl_jelly', 'danmaku', 'mob_ch8_pearl_jelly', false, false, customBox ?? 82);
            case 'venom_frog':
                return new MonsterRigView(parent, 'venom_frog', 'rush', 'mob_ch4_venom_frog', false, false, customBox ?? 82);
            case 'star_knight':
                return new MonsterRigView(parent, 'star_knight', 'rush', 'mob_ch10_star_knight', false, false, customBox ?? 92);
            case 'void_phoenix':
                return new MonsterRigView(parent, 'void_phoenix', 'danmaku', 'mob_ch10_void_phoenix', false, false, customBox ?? 90);
            case 'elite': {
                const ep = this._getEliteProfileForStage(this._stageNum);
                return new MonsterRigView(parent, ep.enemyKind, 'shield', ep.rigPrefix, false, true, customBox ?? 102);
            }
            default: {
                const bp = this._getBossProfileForStage(this._stageNum);
                return new MonsterRigView(parent, bp.enemyKind, 'shield', bp.rigPrefix, true, false, customBox ?? 120);
            }
        }
    }

    // =========================================================================
    // 场景、侧向镇印结界台、等高顶栏与即时技能提示铭牌搭建
    // =========================================================================

    private _buildUI(): void {
        this._panel = this._uiNode('DefensePanel', this.node);

        const bgFallback = this._panel.addComponent(Graphics);
        bgFallback.fillColor = new Color(24, 42, 36, 255);
        sizeFullScreenMask(this._panel, bgFallback);

        // 1. 1280×720 净空修剪双色灵茵草坪底图
        this._courtyardBg = this._uiNode('CourtyardBg', this._panel);
        this._courtyardBg.addComponent(UITransform).setContentSize(1280, 720);
        this._setCourtyardBackground('bg_defense_courtyard');

        this._panel.on(Node.EventType.TOUCH_START, (e: EventTouch) => this._trySweepCollectDew(e.getUILocation()));
        this._panel.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => this._trySweepCollectDew(e.getUILocation()));
        this._panel.on(Node.EventType.MOUSE_MOVE, (e: EventMouse) => this._trySweepCollectDew(e.getUILocation()));
        this._panel.on(Node.EventType.MOUSE_WHEEL, (e: EventMouse) => {
            if (!this._pickerNode?.active) return;
            const filtered = this._getFilteredPickerCards();
            const totalPages = Math.max(1, Math.ceil(filtered.length / 8));
            if (totalPages <= 1) return;
            if (e.getScrollY() < 0 && this._pickerPage < totalPages - 1) {
                this._pickerPage += 1;
                this._pendingPickerRefresh = true;
            } else if (e.getScrollY() > 0 && this._pickerPage > 0) {
                this._pickerPage -= 1;
                this._pendingPickerRefresh = true;
            }
        });

        // 2. 场景分层
        this._gridLayer = this._uiNode('GridLayer', this._panel);
        this._sanctuaryLayer = this._uiNode('SanctuaryLayer', this._panel);
        this._riftLayer = this._uiNode('RiftLayer', this._panel);
        this._plantLayer = this._uiNode('PlantLayer', this._panel);
        this._mobLayer = this._uiNode('MobLayer', this._panel);
        this._projLayer = this._uiNode('ProjLayer', this._panel);
        this._fxGfx = this._uiNode('FxGfxLayer', this._panel).addComponent(Graphics);
        this._fxSpriteLayer = this._uiNode('FxSpriteLayer', this._panel);
        this._dewLayer = this._uiNode('DewLayer', this._panel);
        this._hudLayer = this._uiNode('HudLayer', this._panel);

        // 左侧纯平视青石镇印步廊（移除侧翻 3D 台阶与旋转椭圆光涡，100% 消除高低眩晕感！）
        const altarBadge = this._uiNode('AltarBadge', this._sanctuaryLayer);
        altarBadge.setPosition(-544, -286, 0);
        const abg = altarBadge.addComponent(Graphics);
        abg.fillColor = new Color(20, 34, 30, 238);
        abg.strokeColor = new Color(214, 184, 118, 232);
        abg.lineWidth = 2;
        abg.roundRect(-72, -16, 144, 32, 8);
        abg.fill();
        abg.stroke();
        this._altarHpLbl = this._addLabel(altarBadge, '镇印结界 100%', 12, new Color(252, 236, 184, 255), 0, 0, true, 1.6);

        // 防线伴生灵宠「青云灵狐」（三向五关节全骨骼自动跑动拾取天罡灵露！）
        this._petFoxNode = this._uiNode('DefenseSpiritFox', this._dewLayer);
        this._petFoxNode.setPosition(this._petFoxX, this._petFoxY, 0);
        this._petFoxRig = new SpiritFoxRigView(this._petFoxNode, 1.02);

        this._buildAlignedTopHeader();
        this._buildReportModal();
        this._buildCardPickerModal();
    }

    private _buildAlignedTopHeader(): void {
        const H_BAR = 66;

        // === 左联：灵露托盘 + 4~8 槽带名卡包 + 灵玉铲（宽 736，中心 Y=319） ===
        const leftW = 736;
        const bankTray = this._uiNode('SeedBankTray', this._hudLayer);
        bankTray.setPosition(-256, HEADER_Y, 0);
        const tg = bankTray.addComponent(Graphics);
        tg.fillColor = new Color(36, 28, 22, 244);
        tg.strokeColor = new Color(204, 168, 102, 240);
        tg.lineWidth = 2.6;
        tg.roundRect(-leftW / 2, -H_BAR / 2, leftW, H_BAR, 11);
        tg.fill();
        tg.stroke();
        tg.fillColor = new Color(22, 36, 32, 238);
        tg.roundRect(-278, -29, 574, 58, 7);
        tg.fill();

        const sunBox = this._uiNode('SpiritCounter', bankTray);
        sunBox.setPosition(-324, 0, 0);
        const sg = sunBox.addComponent(Graphics);
        sg.fillColor = new Color(54, 40, 28, 246);
        sg.strokeColor = new Color(222, 186, 112, 230);
        sg.lineWidth = 1.8;
        sg.roundRect(-36, -28, 72, 56, 8);
        sg.fill();
        sg.stroke();

        const dewIcon = this._uiNode('DewIcon', sunBox);
        dewIcon.setPosition(0, 9, 0);
        ArtLoader.applySprite(dewIcon, 'def_spirit_dew', 36, 36);

        const valPill = this._uiNode('ValPill', sunBox);
        valPill.setPosition(0, -17, 0);
        const vpg = valPill.addComponent(Graphics);
        vpg.fillColor = new Color(248, 240, 214, 248);
        vpg.roundRect(-30, -9, 60, 18, 5);
        vpg.fill();
        this._spiritLbl = this._addLabel(valPill, '150', 13, new Color(92, 52, 16, 255), 0, 0, true);

        this._seedCardsContainer = this._uiNode('SeedCards', bankTray);
        this._seedCardsContainer.setPosition(-272, 0, 0);

        this._shovelBtn = this._uiNode('ShovelSlot', bankTray);
        this._shovelBtn.setPosition(331, 0, 0);
        this._shovelBtn.addComponent(UITransform).setContentSize(58, 56);
        this._shovelBorderGfx = this._shovelBtn.addComponent(Graphics);
        this._addLabel(this._shovelBtn, '⛏️\n灵铲', 12, new Color(252, 238, 206, 255), 0, 0, true, 1.6);
        this._shovelBtn.on(Node.EventType.MOUSE_ENTER, () => {
            this._hoveredTool = 'remove';
            this._refreshCardTooltipStrip();
        });
        this._shovelBtn.on(Node.EventType.MOUSE_LEAVE, () => {
            if (this._hoveredTool === 'remove') this._hoveredTool = null;
            this._refreshCardTooltipStrip();
        });
        this._shovelBtn.on(Node.EventType.TOUCH_END, () => {
            AudioManager.inst.playSfx('tap');
            this._selectedTool = this._selectedTool === 'remove' ? (this._activeLoadout[0] ?? 'spirit_tea') : 'remove';
            this._refreshSeedBankVisuals();
            this._refreshCardTooltipStrip();
            this._refreshGridHighlights();
        });

        // === 左联正下方檐边：「即时技能详情铭牌」（Y=269，紧贴顶栏不挡第1行草坪！） ===
        this._cardTipBar = this._uiNode('CardSkillTipBar', this._hudLayer);
        this._cardTipBar.setPosition(-256, 269, 0);
        const ctbg = this._cardTipBar.addComponent(Graphics);
        ctbg.fillColor = new Color(20, 32, 28, 224);
        ctbg.strokeColor = new Color(206, 174, 108, 195);
        ctbg.lineWidth = 1.4;
        ctbg.roundRect(-368, -13, 736, 26, 7);
        ctbg.fill();
        ctbg.stroke();
        const ctlNode = this._uiNode('TipText', this._cardTipBar);
        ctlNode.addComponent(UITransform).setContentSize(716, 22);
        this._cardTipLbl = ctlNode.addComponent(Label);
        this._cardTipLbl.fontSize = 11;
        this._cardTipLbl.lineHeight = 18;
        this._cardTipLbl.isBold = true;
        this._cardTipLbl.overflow = Label.Overflow.SHRINK;
        this._cardTipLbl.color = new Color(252, 240, 198, 255);

        // === 右联：同款严格等高乌木鎏金战况与控制匣（含灵狐拾露开关） ===
        const rightW = 500;
        const rightTray = this._uiNode('RightBattleTray', this._hudLayer);
        rightTray.setPosition(374, HEADER_Y, 0);
        const rtg = rightTray.addComponent(Graphics);
        rtg.fillColor = new Color(36, 28, 22, 244);
        rtg.strokeColor = new Color(204, 168, 102, 240);
        rtg.lineWidth = 2.6;
        rtg.roundRect(-rightW / 2, -H_BAR / 2, rightW, H_BAR, 11);
        rtg.fill();
        rtg.stroke();

        this._stageBadgeLbl = this._addLabel(rightTray, '第 1 关 · 三路简地', 13, new Color(250, 238, 204, 255), -132, 15, true, 1.8);

        const progBox = this._uiNode('WaveProgBar', rightTray);
        progBox.setPosition(116, 15, 0);
        const pbg = progBox.addComponent(Graphics);
        pbg.fillColor = new Color(20, 34, 30, 242);
        pbg.strokeColor = new Color(194, 164, 102, 225);
        pbg.lineWidth = 1.8;
        pbg.roundRect(-116, -10, 232, 20, 7);
        pbg.fill();
        pbg.stroke();

        this._waveFillGfx = this._uiNode('WaveFill', progBox).addComponent(Graphics);
        const flagLbl = this._addLabel(progBox, '🚩', 12, Color.WHITE, -100, 1, false);
        flagLbl.node.setScale(0.9, 0.9, 1);

        this._waveHeadNode = this._uiNode('MobHead', progBox);
        this._waveHeadNode.setPosition(100, 1, 0);
        this._waveHeadNode.setScale(-1, 1, 1);
        ArtLoader.applySprite(this._waveHeadNode, 'mob_bamboo_0', 22, 22);

        this._waveTextLbl = this._addLabel(progBox, '准备中', 11, new Color(252, 246, 224, 255), 0, 0, true, 1.4);

        // 下排 5 枚紧凑齐平玉牌（灵狐拾露 / 鱼饵 / 倍速 / 选关换卡 / 回主岛）
        const makeHeaderPill = (txt: string, x: number, w: number, col: Color, fn: () => void): Label => {
            const n = this._uiNode('HeaderPill', rightTray);
            n.setPosition(x, -15, 0);
            n.addComponent(UITransform).setContentSize(w, 24);
            const g = n.addComponent(Graphics);
            g.fillColor = col;
            g.strokeColor = new Color(218, 188, 128, 195);
            g.lineWidth = 1.4;
            g.roundRect(-w / 2, -12, w, 24, 6);
            g.fill();
            g.stroke();
            const l = this._addLabel(n, txt, 11, new Color(255, 248, 232, 255), 0, 0, true, 1.4);
            n.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                fn();
            });
            return l;
        };

        this._petToggleLbl = makeHeaderPill('🦊拾露:开', -194, 88, new Color(42, 112, 86, 242), () => {
            const app = GameApp.inst;
            if (!app?.ready) return;
            const next = app.saveData.defense.petAutoDew === false;
            app.saveData.defense.petAutoDew = next;
            app.persist('def_pet_toggle');
            this._petToggleLbl.string = next ? '🦊拾露:开' : '🦊拾露:关';
            this._toast(next ? '青云灵狐已开启自动跑动衔露！' : '已暂停青云灵狐自动拾露');
        });
        this._baitPillLbl = makeHeaderPill('🐟鱼饵×0', -102, 82, new Color(142, 98, 38, 242), () => { void this._toggleBaitTool(); });
        this._baitPillGfx = this._baitPillLbl.node.parent?.getComponent(Graphics) ?? null;
        this._speedBtnLbl = makeHeaderPill('⏩1x倍速', -10, 90, new Color(38, 104, 88, 242), () => {
            this._speedMult = this._speedMult === 1 ? 2 : 1;
            this._speedBtnLbl.string = this._speedMult === 2 ? '⏩2x疾行' : '⏩1x倍速';
        });
        makeHeaderPill('📋换卡', 90, 92, new Color(48, 84, 112, 242), () => {
            this._pendingReopenPicker = true;
        });
        makeHeaderPill('🏠回岛', 190, 90, new Color(106, 62, 54, 242), () => this.close());

        this._bannerNode = this._uiNode('WaveBanner', this._hudLayer);
        this._bannerNode.setPosition(374, 269, 0);
        const bng = this._bannerNode.addComponent(Graphics);
        bng.fillColor = new Color(22, 34, 32, 232);
        bng.strokeColor = new Color(238, 196, 116, 235);
        bng.lineWidth = 1.8;
        bng.roundRect(-246, -13, 492, 26, 7);
        bng.fill();
        bng.stroke();
        this._bannerLbl = this._addLabel(this._bannerNode, '', 11, new Color(255, 238, 178, 255), 0, 0, true, 1.5);
        this._bannerNode.active = false;
    }

    private _getTerrainTipText(gx: number, gy: number): string | null {
        const k = this._key(gx, gy);
        const terr = this._terrain.get(k) ?? 'normal';
        if (terr === 'locked') return null;
        if (terr === 'leyline') {
            return '✦【聚灵阵 · +32% 攻速/产露】栽种于此的灵植攻击频率、产露速度与护盾恢复全面提升 +32%！';
        }
        if (this._starCellSet.has(k)) {
            return '★【太虚星阵 · +25% 攻速 + 齐射共鸣】同时激活 ≥2 座星阵格即连成金色星轨，阵上灵植攻速 +25% 并齐射星芒！';
        }
        if (this._iceRowSet.has(gy)) {
            return '❄️【玄冰导电径 · 冰雷增幅】雷火/紫霄竹在此行导电增伤；但铁骑与冰甲妖冰面移速 +20%，宜用冬瓜拦停！';
        }
        if (terr === 'water') {
            return '🌊【碧玉水路 · 需铺聚水荷】需先铺【聚水荷】承载陆地灵植，或直接栽种莲藕/香蒲/玄冰莲克制潜泳水妖！';
        }
        if (this._fogColSet.has(gx) && this._isNightMistActive()) {
            return '🌫️【夜雾区 · 需光照驱散】夜雾掩护右翼妖群，栽种【元宵灯笼果】【炎椒藤】或【青玉艾】即可驱散整片迷雾！';
        }
        if (terr === 'rock') {
            return '🪨【焦岩灵石 · 越障抛投】灵石阻挡直行栽种与平射箭矢，可用【黄金玉米】【寒霜梅】抛投越障打击！';
        }
        return null;
    }

    private _refreshCardTooltipStrip(): void {
        if (!this._cardTipLbl) return;
        if (this._hoveredTerrainTip && !this._hoveredTool) {
            this._cardTipLbl.string = this._hoveredTerrainTip;
            return;
        }
        const activeTool = this._hoveredTool ?? this._selectedTool;
        if (activeTool === 'remove') {
            this._cardTipLbl.string = '✦【灵玉铲】点击格内灵植可优先卸下金丝南瓜罩/高台顶植或铲除底座，并返还 25% 天罡灵露！';
            return;
        }
        if (activeTool === 'bait') {
            this._cardTipLbl.string = '✦【鲜鱼香饵 · 单局限2次】点击任意格摆下青花瓷鲜鱼盘，持续 6.5s 聚拢 3×3 地面群妖（对 Boss 减速 2.5s，冷却 22s）！';
            return;
        }
        const def = CARD_MAP.get(activeTool);
        if (!def) {
            this._cardTipLbl.string = '✦ 点击上方灵植卡包即可查看技能，悬停特殊地形格可查看灵脉/星阵加成！';
            return;
        }
        this._cardTipLbl.string = `✦【${def.name} · ${def.spiritCost}露 · 冷却${def.cooldownSec}s】${def.detailTip}`;
    }

    private _buildReportModal(): void {
        this._reportNode = this._uiNode('ReportModal', this._panel);
        sizeFullScreenMask(this._reportNode);

        const mask = this._uiNode('Mask', this._reportNode);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(10, 18, 16, 212);
        sizeFullScreenMask(mask, mg);
        mask.on(Node.EventType.TOUCH_START, () => {});

        const box = this._uiNode('ScrollBox', this._reportNode);
        ArtLoader.applySprite(box, 'ui_panel_scroll', 816, 444);

        const inner = this._uiNode('InnerPaper', box);
        const ig = inner.addComponent(Graphics);
        ig.fillColor = new Color(246, 239, 222, 242);
        ig.roundRect(-334, -132, 668, 250, 12);
        ig.fill();

        this._reportTitleLbl = this._addLabel(box, '✦ 守印战报 ✦', 24, new Color(255, 236, 176, 255), 0, 152, true, 2.5);

        const rlNode = this._uiNode('ReportBody', box);
        rlNode.setPosition(0, -6, 0);
        rlNode.addComponent(UITransform).setContentSize(624, 218);
        this._reportLbl = rlNode.addComponent(Label);
        this._reportLbl.fontSize = 15;
        this._reportLbl.lineHeight = 25;
        this._reportLbl.overflow = Label.Overflow.SHRINK;
        this._reportLbl.color = new Color(36, 48, 42, 255);

        // 左位按钮：胜利时为「广告双倍领奖」，失守时为「看广告·护印清场续战」（Mock/TapTap 无缝切换）
        const doubleBtn = this._makeArtBtn(
            box, '🎬 广告双倍领奖', 216, 50, 'ui_btn_vermilion', new Color(186, 78, 48, 250),
            () => { void this._claimDoubleRewardViaAd(); }, 15
        );
        doubleBtn.node.setPosition(-232, -168, 0);
        this._doubleAdBtn = doubleBtn.node;

        const reviveBtn = this._makeArtBtn(
            box, '🎬 看广告·护印续战', 228, 50, 'ui_btn_vermilion', new Color(188, 72, 46, 252),
            () => { void this._reviveDefenseViaAd(); }, 15
        );
        reviveBtn.node.setPosition(-232, -168, 0);
        this._reviveAdBtn = reviveBtn.node;

        // 中位主按钮：胜利时「迎战下一关」，失守时「本卡组重战」
        const primaryBtn = this._makeArtBtn(
            box, '迎战下一关', 214, 50, 'ui_btn_emerald', new Color(36, 124, 96, 250),
            () => {
                this._reportNode.active = false;
                if (this._lastBattleWon) {
                    const app = GameApp.inst;
                    this._stageNum = Math.min(DefenseStageSystem.inst.getTotalStages(), this._stageNum + 1);
                    if (app?.ready) app.saveData.defense.selectedStage = this._stageNum;
                    this._pendingReopenPicker = true;
                } else {
                    this._pendingEnterField = true;
                }
            }, 15
        );
        primaryBtn.node.setPosition(0, -168, 0);
        this._reportPrimaryBtn = primaryBtn.node;
        this._reportPrimaryLbl = primaryBtn.lbl;

        // 右位辅按钮：胜利时「凯旋回岛」，失守时「换克制卡组」
        const backBtn = this._makeArtBtn(
            box, '返回主岛', 206, 50, 'ui_btn_bronze', new Color(108, 78, 54, 248),
            () => {
                this._reportNode.active = false;
                if (this._lastBattleWon) {
                    this.close();
                } else {
                    this._pendingReopenPicker = true;
                }
            }, 15
        );
        backBtn.node.setPosition(232, -168, 0);
        this._reportBackBtn = backBtn.node;
        this._reportBackLbl = backBtn.lbl;

        this._reportNode.active = false;
    }

    private _buildCardPickerModal(): void {
        this._pickerNode = this._uiNode('CardPickerModal', this._panel);
        sizeFullScreenMask(this._pickerNode);

        const pMask = this._uiNode('PickerMask', this._pickerNode);
        const pmg = pMask.addComponent(Graphics);
        pmg.fillColor = new Color(14, 22, 20, 246);
        sizeFullScreenMask(pMask, pmg);
        pMask.on(Node.EventType.TOUCH_START, () => {});

        this._pickerContent = this._uiNode('PickerContent', this._pickerNode);
        this._pickerNode.active = false;
    }

    // =========================================================================
    // 生命周期与战场初始化
    // =========================================================================

    public open(onToast?: (msg: string) => void, forceMode?: 'stage' | 'seal_raid' | 'endless'): void {
        this._ensureBuilt();
        this._battleMode = forceMode ?? 'stage';
        this._onToast = onToast ?? null;
        this._open = true;
        this._inBattle = false;
        this._speedMult = 1;
        if (this._speedBtnLbl) this._speedBtnLbl.string = '⏩1x倍速';
        this._reportNode.active = false;
        this._bannerNode.active = false;
        this._panel.active = true;
        this._panel.setSiblingIndex(this.node.children.length - 1);
        this._nightEvent = NIGHT_EVENTS[Math.floor(Math.random() * NIGHT_EVENTS.length)];

        const app = GameApp.inst;
        if (this._petToggleLbl) {
            this._petToggleLbl.string = app?.saveData.defense.petAutoDew === false ? '🦊拾露:关' : '🦊拾露:开';
        }
        const savedStage = app?.saveData.defense.selectedStage ?? ((app?.saveData.defense.highestClearedStage ?? 0) + 1);
        this._stageNum = Math.max(1, Math.min(DefenseStageSystem.inst.getTotalStages(), savedStage));
        const baseCfg = DefenseStageSystem.inst.getStage(this._stageNum);
        if (this._battleMode === 'seal_raid') {
            const best = Math.max(3, GameApp.inst?.saveData.defense.highestClearedStage ?? 3);
            const anchorCfg = DefenseStageSystem.inst.getStage(best);
            const season = GameApp.inst?.time.getDate().season ?? 'spring';
            const seasonLabel: Record<string, string> = { spring: '春萌夜袭', summer: '夏焰夜袭', autumn: '秋土夜袭', winter: '冬煞夜袭' };
            const seasonPools: Record<string, DefenseMobKind[]> = {
                spring: best < 15 ? ['imp', 'dew_thief', 'golem', 'wall_jumper', 'bamboo_archer', 'elite'] : ['imp', 'dew_thief', 'golem', 'wall_jumper', 'bamboo_archer', 'fly_ink', 'elite'],
                summer: best < 15 ? ['imp', 'dew_thief', 'golem', 'fire_taoist', 'bomb_ember', 'elite'] : ['imp', 'dew_thief', 'golem', 'fire_taoist', 'bomb_ember', 'cart_boar', 'elite'],
                autumn: best < 15 ? ['imp', 'dew_thief', 'door_shield', 'burrower', 'bamboo_archer', 'elite'] : ['imp', 'dew_thief', 'door_shield', 'burrower', 'giant_carrier', 'catapult_cart', 'elite'],
                winter: best < 15 ? ['imp', 'dew_thief', 'golem', 'frost_guard', 'bomb_ember', 'elite'] : ['imp', 'dew_thief', 'frost_guard', 'clock_bomb', 'star_knight', 'elite'],
            };
            const broken = !!GameApp.inst?.saveData.defense.sealBroken;
            this._stageCfg = {
                ...anchorCfg,
                name: broken ? `重铸封印 · ${seasonLabel[season]}` : `破封夜袭 · ${seasonLabel[season]}`,
                biomeName: broken ? '封印重铸战' : `${seasonLabel[season]}·保卫农田`,
                waves: 3,
                hpMult: Number((anchorCfg.hpMult * 0.92).toFixed(2)),
                monsterPreview: seasonPools[season] ?? seasonPools.spring,
                description: broken
                    ? '打赢本场「重铸封印」即可立刻解除主岛 -20% 收成减益并获 2 天丰收灵雨！'
                    : '守住本场「破封夜袭」可获 2 天丰收灵雨（售价+25%）；失守将反噬农田！',
            };
        } else if (this._battleMode === 'endless') {
            this._endlessRewardGold = 0;
            this._endlessRewardIron = 0;
            this._stageCfg = {
                ...baseCfg,
                name: '归墟无尽阵',
                biomeName: '归墟无尽·无限波次',
                activeRows: [0, 1, 2, 3, 4],
                cardSlots: 8,
                waves: 999,
                hpMult: 1.0,
                speedMult: 1.0,
                waterRows: [],
                rockCells: [],
                monsterPreview: ['imp', 'golem', 'wall_jumper', 'bamboo_archer', 'bomb_ember', 'fire_taoist', 'elite', 'boss'],
                description: '每 2 波轮换战场与天象，每 3 波补给 +120 灵露并结算里程碑赏赐！',
            };
        } else {
            this._stageCfg = baseCfg;
        }
        this._activeLoadout = DefenseStageSystem.inst.normalizeLoadout(this._stageNum);
        this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';

        this._resetBattlefieldForStage();
        this._openCardPickerImmediate();
    }

    public close(): void {
        this._open = false;
        this._inBattle = false;
        this._pendingPickerRefresh = false;
        this._pendingEnterField = false;
        this._pendingReopenPicker = false;
        this._clearRuntimeEntities();
        this._destroyChildrenSafe(this._pickerContent);
        this._previewMobEntries = [];
        this._pickerNode.active = false;
        this._reportNode.active = false;
        this._panel.active = false;
        AudioManager.inst.playBgm('overworld');
    }

    private _clearRuntimeEntities(): void {
        for (const p of this._runtimePlants) {
            if (p.rootNode?.isValid) {
                this._offNodeTreeEvents(p.rootNode);
                p.rootNode.destroy();
            }
        }
        this._runtimePlants = [];

        for (const mw of this._mowers) {
            if (mw.boxNode?.isValid) mw.boxNode.destroy();
            if (mw.swordNode?.isValid) mw.swordNode.destroy();
        }
        this._mowers = [];

        for (const pr of this._projectiles) {
            if (pr.node?.isValid) pr.node.destroy();
        }
        this._projectiles = [];

        for (const ti of this._thrownImps) {
            if (ti.node?.isValid) ti.node.destroy();
        }
        this._thrownImps = [];
        this._enemyShots = [];

        for (const d of this._dewOrbs) {
            if (d.node?.isValid) {
                this._offNodeTreeEvents(d.node);
                d.node.destroy();
            }
        }
        this._dewOrbs = [];

        for (const fb of this._flipbooks) {
            if (fb.node?.isValid) fb.node.destroy();
        }
        this._flipbooks = [];

        for (const rig of Array.from(this._mobRigs.values())) {
            if (rig.root?.isValid) rig.root.destroy();
        }
        this._mobRigs.clear();
        for (const mn of Array.from(this._burrowMounds.values())) {
            if (mn?.isValid) mn.destroy();
        }
        this._burrowMounds.clear();
        for (const ms of this._nightMistSprites) {
            if (ms.node?.isValid) ms.node.destroy();
        }
        this._nightMistSprites = [];
        for (const gn of Array.from(this._plantGlowNodes.values())) {
            if (gn?.isValid) gn.destroy();
        }
        this._plantGlowNodes.clear();
        for (const sv of Array.from(this._mobStatusViews.values())) {
            if (sv.root?.isValid) sv.root.destroy();
        }
        this._mobStatusViews.clear();
        if (this._baitPropNode?.isValid) this._baitPropNode.destroy();
        this._baitPropNode = null;
        this._baitTimerLbl = null;
        this._baitActiveTimer = 0;
        this._baitCd = 0;
        this._baitUsedThisBattle = 0;
        this._baitMaxUsesThisBattle = 2;
        this._baitAdExtraUsedThisBattle = false;
        this._refreshBaitPillVisual();
        this._monsters = [];
        this._fxCircles = [];
        this._fxLines = [];
        this._fxGfx?.clear();
    }

    private _resetBattlefieldForStage(): void {
        this._clearRuntimeEntities();
        this._stageCfg = DefenseStageSystem.inst.getStage(this._stageNum);
        this._activeLoadout = DefenseStageSystem.inst.normalizeLoadout(this._stageNum);
        if (!this._activeLoadout.includes(this._selectedTool) && this._selectedTool !== 'remove') {
            this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
        }
        this._petFoxX = -512;
        this._petFoxY = -182;
        this._petFoxNode?.setPosition(this._petFoxX, this._petFoxY, 0);

        // Phase 2：按阶段切换 4 套专属塔防大背景（1-25青竹灵院 / 26-45碧玉水泽 / 46-65丹砂焦岩 / 66-100归墟紫电坛）
        const bgKey = this._stageNum >= 66 ? 'bg_def_rift'
            : this._stageNum >= 46 ? 'bg_def_lava'
            : this._stageNum >= 26 ? 'bg_def_water'
            : 'bg_defense_courtyard';
        if (this._courtyardBg?.isValid) this._setCourtyardBackground(bgKey);
        this._buildTerrain();
        this._rebuildCourtyardGridAndRifts();
        this._spawnRowSwordMowers();
        this._rebuildTopSeedBank();

        this._defenseMealDmgMult = 1.0;
        this._spiritEnergy = this._openingDew();
        this._altarHpBattle = 100;
        this._cardCooldowns.clear();
        this._refreshHudTexts();
        this._refreshCardTooltipStrip();
        this._refreshGridHighlights();
    }

    private get _rationStage(): boolean {
        return !!this._mainline && this._stageNum >= 5 && this._stageNum <= 10;
    }

    private _openingDew(): number {
        const qiBonus = Math.min(50, Math.max(0, SpiritQiSystem.inst.getBuffs().defenseStartQi - 45));
        const comfortB = getComfortBlessings(GameApp.inst?.saveData.indoor?.comfortScore ?? 0);
        const startBase = this._stageNum >= 26 ? 200 : 175;
        const base = Math.min(340, startBase + qiBonus + comfortB.defenseStartDew + comfortB.defenseFoxStartDew);
        return this._rationStage ? Math.max(200, base - 25) : base;
    }

    private _buildTerrain(): void {
        this._terrain.clear();
        this._iceRowSet.clear();
        this._fogColSet.clear();
        this._starCellSet.clear();
        const cfg = this._stageCfg ?? DefenseStageSystem.inst.getStage(this._stageNum);
        const activeRows = new Set(cfg.activeRows);
        const waterRows = new Set(cfg.waterRows);
        for (const ir of cfg.iceRows ?? []) {
            if (activeRows.has(ir)) this._iceRowSet.add(ir);
        }
        for (const fc of cfg.fogCols ?? []) {
            this._fogColSet.add(fc);
        }
        for (const [sx, sy] of cfg.starCells ?? []) {
            if (activeRows.has(sy)) this._starCellSet.add(this._key(sx, sy));
        }

        for (let gy = 0; gy < ROWS; gy++) {
            for (let gx = 0; gx < COLS; gx++) {
                if (!activeRows.has(gy)) {
                    this._terrain.set(this._key(gx, gy), 'locked');
                } else if (waterRows.has(gy)) {
                    this._terrain.set(this._key(gx, gy), 'water');
                } else {
                    this._terrain.set(this._key(gx, gy), 'normal');
                }
            }
        }
        for (const [rx, ry] of cfg.rockCells) {
            if (activeRows.has(ry)) this._terrain.set(this._key(rx, ry), 'rock');
        }
        for (const [lx, ly] of cfg.leylineCells) {
            if (activeRows.has(ly)) this._terrain.set(this._key(lx, ly), 'leyline');
        }
    }

    private _rebuildCourtyardGridAndRifts(): void {
        this._destroyChildrenSafe(this._gridLayer);
        this._destroyChildrenSafe(this._riftLayer);
        this._cellHighlightGfx.clear();
        this._riftPortalNodes = [];

        const cfg = this._stageCfg;
        for (const ry of cfg.activeRows) {
            const py = this._cellPos(0, ry).y;
            const portal = this._uiNode(`Rift_${ry}`, this._riftLayer);
            portal.setPosition(SPAWN_X - 8, py, 0);
            portal.addComponent(UIOpacity).opacity = 180;
            ArtLoader.applySprite(portal, 'fx_rift_vortex_soft', 82, 82);
            this._riftPortalNodes.push(portal);
            if (cfg.dualRift) {
                const subPortal = this._uiNode(`SubRift_${ry}`, this._riftLayer);
                subPortal.setPosition(SPAWN_X - 42, py + 8, 0);
                subPortal.addComponent(UIOpacity).opacity = 125;
                ArtLoader.applySprite(subPortal, 'fx_rift_vortex_soft', 56, 56, () => {
                    const sp = subPortal.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(204, 162, 255, 190);
                });
                this._riftPortalNodes.push(subPortal);
            }
        }

        for (let gy = 0; gy < ROWS; gy++) {
            for (let gx = 0; gx < COLS; gx++) {
                const k = this._key(gx, gy);
                const pos = this._cellPos(gx, gy);
                const terr = this._terrain.get(k) ?? 'normal';
                const isIce = this._iceRowSet.has(gy) && terr !== 'water' && terr !== 'rock';
                const isStar = this._starCellSet.has(k) && terr !== 'rock';

                if (terr === 'locked') {
                    const dim = this._uiNode(`Dim_${gx}_${gy}`, this._gridLayer).addComponent(Graphics);
                    dim.fillColor = new Color(18, 34, 26, 62);
                    dim.rect(pos.x - CELL_W / 2, pos.y - CELL_H / 2, CELL_W, CELL_H);
                    dim.fill();
                    continue;
                }

                const cell = this._uiNode(`Turf_${gx}_${gy}`, this._gridLayer);
                cell.addComponent(UITransform).setContentSize(CELL_W, CELL_H);
                cell.setPosition(pos.x, pos.y, 0);
                const g = cell.addComponent(Graphics);
                const isEven = (gx + gy) % 2 === 0;

                if (terr === 'water') {
                    // 连续水墨碧波河渠（与四周国风荷塘无缝融色，去掉违和的亮白圆角漩涡方砖）
                    const halfW = CELL_W / 2;
                    const halfH = CELL_H / 2;
                    g.fillColor = isEven ? new Color(56, 152, 144, 148) : new Color(46, 138, 132, 158);
                    g.rect(-halfW, -halfH + 2, CELL_W, CELL_H - 4);
                    g.fill();

                    // 上下暗青石岸阴影与近岸浅水高光，形成连续横向河道纵深
                    g.fillColor = new Color(28, 80, 76, 175);
                    g.rect(-halfW, halfH - 5, CELL_W, 5);
                    g.rect(-halfW, -halfH, CELL_W, 4);
                    g.fill();

                    g.strokeColor = new Color(176, 238, 224, 96);
                    g.lineWidth = 1.4;
                    g.moveTo(-halfW, halfH - 6);
                    g.lineTo(halfW, halfH - 6);
                    g.stroke();

                    // 按列错落的柔和水墨波纹（每格形态微异，绝不重复贴图感）
                    const waveShift = ((gx * 19 + gy * 7) % 24) - 12;
                    g.strokeColor = new Color(198, 246, 234, 82);
                    g.lineWidth = 1.5;
                    g.moveTo(-halfW + 10 + waveShift * 0.4, 12);
                    g.quadraticCurveTo(waveShift * 0.3, 16, halfW - 14 + waveShift * 0.3, 11);
                    g.moveTo(-halfW + 18 - waveShift * 0.4, -10);
                    g.quadraticCurveTo(-waveShift * 0.2, -14, halfW - 10 - waveShift * 0.3, -9);
                    g.stroke();

                    // 极淡竖向格线，兼顾连续水流与清晰种植格位提示
                    g.strokeColor = new Color(192, 242, 230, 44);
                    g.lineWidth = 1.0;
                    g.moveTo(-halfW, -halfH + 4);
                    g.lineTo(-halfW, halfH - 5);
                    g.stroke();
                } else if (terr === 'rock') {
                    g.fillColor = new Color(62, 86, 72, 60);
                    g.roundRect(-CELL_W / 2 + 2, -CELL_H / 2 + 2, CELL_W - 4, CELL_H - 4, 6);
                    g.fill();
                    const rk = this._uiNode('RockArt', cell);
                    rk.setPosition(0, 2, 0);
                    ArtLoader.applySprite(rk, 'obs_boulder', 68, 54);
                } else {
                    // 新场景大背景自带无格手绘场地，叠加与地形同色系的半透明棋盘格与清晰格线，确保每个可种格一目了然
                    const useNewBg = this._stageNum >= 26 || this._battleMode === 'endless';
                    if (useNewBg) {
                        const isRift = this._stageNum >= 66 || this._battleMode === 'endless';
                        const isLava = !isRift && this._stageNum >= 46;
                        g.fillColor = isRift
                            ? (isEven ? new Color(56, 98, 108, 62) : new Color(36, 66, 78, 74))
                            : isLava
                                ? (isEven ? new Color(136, 92, 68, 54) : new Color(96, 62, 48, 68))
                                : (isEven ? new Color(92, 148, 118, 54) : new Color(64, 112, 88, 66));
                        g.roundRect(-CELL_W / 2 + 2, -CELL_H / 2 + 2, CELL_W - 4, CELL_H - 4, 5);
                        g.fill();
                        g.strokeColor = isRift
                            ? new Color(162, 224, 232, 108)
                            : isLava
                                ? new Color(242, 196, 138, 108)
                                : new Color(196, 242, 206, 108);
                        g.lineWidth = 1.4;
                        g.roundRect(-CELL_W / 2 + 2, -CELL_H / 2 + 2, CELL_W - 4, CELL_H - 4, 5);
                        g.stroke();
                    } else {
                        g.strokeColor = new Color(180, 228, 172, 34);
                        g.lineWidth = 1.0;
                        g.rect(-CELL_W / 2 + 1, -CELL_H / 2 + 1, CELL_W - 2, CELL_H - 2);
                        g.stroke();
                    }
                }

                if (isIce) {
                    const iceNode = this._uiNode('IceTrack', cell);
                    ArtLoader.applySprite(iceNode, 'def_tile_ice_track', CELL_W - 2, CELL_H - 2);
                }

                if (terr === 'leyline') {
                    const leyNode = this._uiNode('LeylineRune', cell);
                    ArtLoader.applySprite(leyNode, 'def_tile_leyline_rune', 82, 82);
                    this._addLabel(cell, '✦聚灵+32%', 10, new Color(255, 242, 172, 245), 0, -36, true, 1.4);
                }

                if (isStar) {
                    const starNode = this._uiNode('StarLinkRune', cell);
                    ArtLoader.applySprite(starNode, 'def_tile_star_link', 82, 82);
                    this._addLabel(cell, '★星阵共鸣', 10, new Color(236, 206, 255, 245), 0, -36, true, 1.4);
                }

                const hlGfx = this._uiNode('Highlight', cell).addComponent(Graphics);
                this._cellHighlightGfx.set(k, hlGfx);

                cell.on(Node.EventType.MOUSE_ENTER, () => {
                    const tip = this._getTerrainTipText(gx, gy);
                    if (tip !== this._hoveredTerrainTip) {
                        this._hoveredTerrainTip = tip;
                        this._refreshCardTooltipStrip();
                    }
                });
                cell.on(Node.EventType.MOUSE_LEAVE, () => {
                    if (this._hoveredTerrainTip !== null) {
                        this._hoveredTerrainTip = null;
                        this._refreshCardTooltipStrip();
                    }
                });

                cell.on(Node.EventType.TOUCH_END, (ev: EventTouch) => {
                    if (this._trySweepCollectDew(ev.getUILocation())) return;
                    this._onCellTap(gx, gy);
                });
            }
        }
    }

    private _refreshGridHighlights(): void {
        this._refreshBaitPillVisual();
        for (let gy = 0; gy < ROWS; gy++) {
            for (let gx = 0; gx < COLS; gx++) {
                const k = this._key(gx, gy);
                const hl = this._cellHighlightGfx.get(k);
                if (!hl) continue;
                hl.clear();
                if (!this._inBattle) continue;

                const terr = this._terrain.get(k) ?? 'normal';
                if (this._selectedTool === 'bait') {
                    if (terr !== 'locked' && terr !== 'rock') {
                        hl.strokeColor = new Color(255, 218, 92, 185);
                        hl.lineWidth = 2.2;
                        hl.roundRect(-CELL_W / 2 + 4, -CELL_H / 2 + 4, CELL_W - 8, CELL_H - 8, 7);
                        hl.stroke();
                    }
                    continue;
                }

                const existing = this._runtimePlants.find((p) => p.gx === gx && p.gy === gy && p.hp > 0);
                if (this._selectedTool === 'remove') {
                    if (existing) {
                        hl.strokeColor = new Color(255, 112, 86, 165);
                        hl.lineWidth = 2;
                        hl.roundRect(-CELL_W / 2 + 4, -CELL_H / 2 + 4, CELL_W - 8, CELL_H - 8, 7);
                        hl.stroke();
                    }
                    continue;
                }

                const def = CARD_MAP.get(this._selectedTool);
                if (!def) continue;
                if (def.isOuterShell && existing && existing.shellHp < existing.shellMaxHp * 0.5) {
                    hl.strokeColor = new Color(255, 218, 96, 165);
                    hl.lineWidth = 2;
                    hl.roundRect(-CELL_W / 2 + 4, -CELL_H / 2 + 4, CELL_W - 8, CELL_H - 8, 7);
                    hl.stroke();
                } else if (def.canStackOnPlatform && existing && (existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo' || existing.baseId === 'water_lotus') && !existing.topId) {
                    hl.strokeColor = new Color(136, 246, 188, 175);
                    hl.lineWidth = 2;
                    hl.roundRect(-CELL_W / 2 + 4, -CELL_H / 2 + 4, CELL_W - 8, CELL_H - 8, 7);
                    hl.stroke();
                }
            }
        }
    }

    private _spawnRowSwordMowers(): void {
        for (const ry of this._stageCfg.activeRows) {
            const py = this._cellPos(0, ry).y;
            const boxNode = this._uiNode(`SwordBox_${ry}`, this._sanctuaryLayer);
            boxNode.setPosition(MOWER_X, py - 8, 0);
            ArtLoader.applySprite(boxNode, 'wpn_spirit_blade_box', 54, 40);

            const swordNode = this._uiNode(`MowerSword_${ry}`, this._projLayer);
            swordNode.setPosition(MOWER_X + 4, py + 8, 0);
            ArtLoader.applySprite(swordNode, 'fx_proj_flying_sword', 58, 20);

            this._mowers.push({
                row: ry,
                armed: true,
                sweeping: false,
                x: MOWER_X + 4,
                y: py + 4,
                hitIds: new Set(),
                boxNode,
                swordNode,
            });
        }
    }

    /**
     * 顶部卡包（上印短名 + 中立绘 + 下灵露费，悬停或选中即时刷新下方技能提示条！）
     */
    private _rebuildTopSeedBank(): void {
        this._destroyChildrenSafe(this._seedCardsContainer);
        this._seedCardViews = [];

        const count = Math.max(1, this._activeLoadout.length);
        const cw = count >= 8 ? 65 : count === 7 ? 72 : 78;
        const ch = 54;
        const gap = count >= 8 ? 5 : count === 7 ? 6 : 8;
        const startOffset = cw / 2;

        this._activeLoadout.forEach((cid, idx) => {
            const def = CARD_MAP.get(cid);
            if (!def) return;

            const card = this._uiNode(`SeedPacket_${cid}`, this._seedCardsContainer);
            card.setPosition(startOffset + idx * (cw + gap), 0, 0);
            card.addComponent(UITransform).setContentSize(cw, ch);

            const paper = this._uiNode('PaperBg', card);
            ArtLoader.applySprite(paper, 'ui_card_paper', cw, ch);

            const borderGfx = this._uiNode('Border', card).addComponent(Graphics);

            // 顶部直显灵植短名！
            this._addLabel(card, def.name, count >= 8 ? 9 : 10, new Color(46, 36, 24, 255), 0, ch / 2 - 8, true);

            // 中部立绘
            const art = this._uiNode('Portrait', card);
            art.setPosition(0, 1, 0);
            ArtLoader.applySprite(art, def.artKey, Math.min(cw - 22, 30), 28);

            // 底部费用条
            const costBg = this._uiNode('CostBar', card).addComponent(Graphics);
            costBg.fillColor = new Color(32, 48, 40, 232);
            costBg.roundRect(-cw / 2 + 3, -ch / 2 + 2, cw - 6, 13, 4);
            costBg.fill();

            const costLbl = this._addLabel(card, `${def.spiritCost}`, 10, new Color(255, 238, 168, 255), 0, -ch / 2 + 8.5, true, 1.2);
            const cdMaskGfx = this._uiNode('CdMask', card).addComponent(Graphics);

            card.on(Node.EventType.MOUSE_ENTER, () => {
                this._hoveredTool = cid;
                this._refreshCardTooltipStrip();
            });
            card.on(Node.EventType.MOUSE_LEAVE, () => {
                if (this._hoveredTool === cid) this._hoveredTool = null;
                this._refreshCardTooltipStrip();
            });
            card.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._selectedTool = cid;
                this._refreshSeedBankVisuals();
                this._refreshCardTooltipStrip();
                this._refreshGridHighlights();
            });

            this._seedCardViews.push({ id: cid, node: card, borderGfx, cdMaskGfx, costLbl });
        });

        this._refreshSeedBankVisuals();
        this._refreshCardTooltipStrip();
    }

    private _refreshSeedBankVisuals(): void {
        const count = Math.max(1, this._activeLoadout.length);
        const cw = count >= 8 ? 65 : count === 7 ? 72 : 78;
        const ch = 54;

        for (const v of this._seedCardViews) {
            if (!v.node?.isValid) continue;
            const def = CARD_MAP.get(v.id);
            if (!def) continue;

            const selected = this._selectedTool === v.id;
            const canAfford = this._spiritEnergy >= def.spiritCost;
            const cdRem = this._cardCooldowns.get(v.id) ?? 0;
            const cdRatio = this._prepTimer > 0 ? 0 : Math.min(1, Math.max(0, cdRem / Math.max(0.1, def.cooldownSec)));

            v.borderGfx.clear();
            if (selected) {
                v.borderGfx.strokeColor = new Color(255, 232, 106, 255);
                v.borderGfx.lineWidth = 2.8;
                v.borderGfx.roundRect(-cw / 2, -ch / 2, cw, ch, 7);
                v.borderGfx.stroke();
            } else {
                v.borderGfx.strokeColor = new Color(96, 78, 52, 180);
                v.borderGfx.lineWidth = 1.2;
                v.borderGfx.roundRect(-cw / 2, -ch / 2, cw, ch, 7);
                v.borderGfx.stroke();
            }

            v.costLbl.color = canAfford ? new Color(255, 240, 172, 255) : new Color(255, 118, 108, 255);

            v.cdMaskGfx.clear();
            if (!canAfford && cdRatio <= 0) {
                v.cdMaskGfx.fillColor = new Color(12, 18, 18, 118);
                v.cdMaskGfx.roundRect(-cw / 2 + 1, -ch / 2 + 1, cw - 2, ch - 2, 6);
                v.cdMaskGfx.fill();
            }
            if (cdRatio > 0) {
                const mh = (ch - 2) * cdRatio;
                v.cdMaskGfx.fillColor = new Color(10, 16, 18, 172);
                v.cdMaskGfx.rect(-cw / 2 + 1, ch / 2 - 1 - mh, cw - 2, mh);
                v.cdMaskGfx.fill();
            }
        }

        if (this._shovelBorderGfx?.isValid) {
            const g = this._shovelBorderGfx;
            g.clear();
            const isShovel = this._selectedTool === 'remove';
            g.fillColor = isShovel ? new Color(148, 62, 46, 248) : new Color(54, 42, 30, 242);
            g.strokeColor = isShovel ? new Color(255, 224, 112, 255) : new Color(192, 154, 92, 215);
            g.lineWidth = isShovel ? 2.6 : 1.6;
            g.roundRect(-29, -28, 58, 56, 8);
            g.fill();
            g.stroke();
        }
    }

    // =========================================================================
    // 种植、叠搭、南瓜护罩与铲除交互
    // =========================================================================

    private _onCellTap(gx: number, gy: number): void {
        if (!this._inBattle) return;
        const k = this._key(gx, gy);
        const terr = this._terrain.get(k) ?? 'normal';
        if (terr === 'locked') return;

        const existing = this._runtimePlants.find((p) => p.gx === gx && p.gy === gy && p.hp > 0);

        if (this._selectedTool === 'bait') {
            if (terr === 'rock') {
                this._toast('焦岩灵石上不便摆放鲜鱼盘，请选普通草坪或水路格');
                return;
            }
            this._placeFishBaitOnCell(gx, gy);
            return;
        }

        if (this._selectedTool === 'remove') {
            if (!existing) {
                this._toast('此处并无灵植可铲除');
                return;
            }
            AudioManager.inst.playSfx('harvest');
            if (existing.shellHp > 0 && existing.baseId !== 'golden_pumpkin') {
                existing.shellHp = 0;
                existing.shellMaxHp = 0;
                if (existing.shellSprNode?.isValid) existing.shellSprNode.destroy();
                existing.shellSprNode = null;
                this._spiritEnergy = Math.min(999, this._spiritEnergy + 30);
            } else if (existing.topId) {
                const wasBambooFusion =
                    existing.topId === 'cloud_bamboo_shoot' &&
                    (existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo');
                const topDef = CARD_MAP.get(existing.topId);
                existing.topId = null;
                if (existing.topSprNode?.isValid) existing.topSprNode.destroy();
                existing.topSprNode = null;
                if (wasBambooFusion && existing.baseSprNode?.isValid) {
                    const baseDef = CARD_MAP.get(existing.baseId);
                    if (baseDef) {
                        this._destroyChildrenSafe(existing.baseSprNode);
                        existing.baseSprNode.setPosition(0, 12, 0);
                        ArtLoader.applySprite(existing.baseSprNode, baseDef.artKey, baseDef.artW, baseDef.artH);
                    }
                }
                this._spiritEnergy = Math.min(999, this._spiritEnergy + Math.round((topDef?.spiritCost ?? 80) * 0.25));
            } else {
                const baseDef = CARD_MAP.get(existing.baseId);
                existing.hp = 0;
                if (existing.rootNode?.isValid) {
                    this._offNodeTreeEvents(existing.rootNode);
                    existing.rootNode.destroy();
                }
                this._runtimePlants = this._runtimePlants.filter((p) => p.hp > 0);
                this._spiritEnergy = Math.min(999, this._spiritEnergy + Math.round((baseDef?.spiritCost ?? 50) * 0.25));
            }
            this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
            this._refreshHudTexts();
            this._refreshCardTooltipStrip();
            this._refreshGridHighlights();
            return;
        }

        const card = CARD_MAP.get(this._selectedTool);
        if (!card) return;

        const cdRem = this._prepTimer > 0 ? 0 : (this._cardCooldowns.get(card.id) ?? 0);
        if (cdRem > 0.05) {
            this._toast(`【${card.name}】凝灵冷却中（${cdRem.toFixed(1)}s）`);
            return;
        }
        if (this._spiritEnergy < card.spiritCost) {
            this._toast(`天罡灵露不足（需 ${card.spiritCost}，当前 ${this._spiritEnergy}）`);
            return;
        }
        if (terr === 'rock' && !card.isInstant) {
            this._toast('焦岩灵石阻路，可用黄金玉米/寒霜梅抛投越障！');
            return;
        }

        if (card.isOuterShell) {
            if (terr === 'water' && !existing) {
                this._toast('水路需先铺设【聚水荷】方可安放金丝南瓜罩');
                return;
            }
            if (existing) {
                if (existing.shellHp >= existing.shellMaxHp * 0.85 && existing.shellMaxHp > 0) {
                    this._toast('该格金丝南瓜护罩仍完好无损');
                    return;
                }
                existing.shellMaxHp = card.maxHp;
                existing.shellHp = card.maxHp;
                this._attachPumpkinShellVisual(existing);
                this._consumeCardCostAndCd(card);
                return;
            }
        }

        if (terr === 'water' && !existing && !card.amphibiousWater) {
            this._toast('碧玉水路需先铺【聚水荷】，或直接种莲藕/香蒲/玄冰莲！');
            return;
        }
        if (card.id === 'water_lotus' && terr !== 'water') {
            this._toast('【聚水荷】需种在碧玉水路渠格中');
            return;
        }

        if (existing) {
            if (existing.baseId === 'golden_pumpkin' && !card.isOuterShell) {
                const keepShell = existing.hp;
                if (existing.baseSprNode?.isValid) existing.baseSprNode.destroy();
                existing.baseId = card.id;
                existing.maxHp = card.maxHp;
                existing.hp = existing.maxHp;
                existing.shellMaxHp = 380;
                existing.shellHp = keepShell;
                existing.cd = this._initialPlantCd(card);
                existing.fuseMax = card.isInstant ? (card.id === 'mystic_ice_lotus' ? 0.45 : 0.55) : 0;
                existing.fuseTimer = existing.fuseMax;
                const bSpr = this._uiNode('BaseSpr', existing.rootNode);
                bSpr.setPosition(0, 4, 0);
                ArtLoader.applySprite(bSpr, card.artKey, card.artW, card.artH);
                existing.baseSprNode = bSpr;
                this._attachPumpkinShellVisual(existing);
                this._consumeCardCostAndCd(card);
                return;
            }

            const canHost = existing.baseId === 'water_lotus' || existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo';
            if (!canHost || existing.topId) {
                this._toast('该格已有守卫（可选金丝南瓜套护罩，或用灵铲移除）');
                return;
            }
            if ((existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo') && !card.canStackOnPlatform) {
                this._toast(`【${card.name}】体型沉重，无法叠上高竹莲台`);
                return;
            }
            if (existing.baseId === 'water_lotus' && (card.id === 'water_lotus' || card.isSpikeweed)) {
                this._toast(`【${card.name}】无法叠种在聚水荷上`);
                return;
            }

            existing.topId = card.id;
            existing.cd = this._initialPlantCd(card);
            existing.burstRem = 0;
            existing.burstTimer = 0;
            existing.fuseMax = card.isInstant ? (card.id === 'mystic_ice_lotus' ? 0.45 : 0.55) : 0;
            existing.fuseTimer = existing.fuseMax;
            existing.actionAnim = 1;

            const isBambooWatchtowerFusion =
                card.id === 'cloud_bamboo_shoot' &&
                (existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo');

            if (isBambooWatchtowerFusion) {
                // V9 一体化手绘哨塔融合：告别生硬叠图，整座高台蜕变为【穿云翠竹哨塔 / 紫霄雷羽哨塔】！
                const isThunderTower = existing.baseId === 'purple_thunder_bamboo';
                const fusionKey = isThunderTower ? 'def_unit_thunder_watchtower' : 'def_unit_bamboo_watchtower';
                if (existing.baseSprNode?.isValid) {
                    this._destroyChildrenSafe(existing.baseSprNode);
                    existing.baseSprNode.setPosition(0, 22, 0);
                    ArtLoader.applySprite(existing.baseSprNode, fusionKey, 80, 106);
                }
                existing.topSprNode = null;
                const posF = this._cellPos(gx, gy);
                this._fxCircles.push({
                    x: posF.x,
                    y: posF.y + 18,
                    r: 12,
                    maxR: 92,
                    color: isThunderTower ? new Color(206, 152, 255, 230) : new Color(156, 246, 178, 230),
                    life: 0.42,
                    maxLife: 0.42,
                });
                this._spawnVfxFlipbook(isThunderTower ? 'vfx_thunder' : 'vfx_star', posF.x, posF.y + 24, 96, 22);
                AudioManager.inst.playSfx('harvest');
                this._showBanner(
                    isThunderTower
                        ? '⚡ 融合升格【紫霄雷羽哨塔】· 双发雷箭链雷弹射 + 3路跨行防空！'
                        : '✦ 融合升格【穿云翠竹哨塔】· 双发穿云连矢 + 3路跨行防空暴击！',
                    3.2
                );
            } else {
                const topSpr = this._uiNode('TopSpr', existing.rootNode);
                const isBamPlat = existing.baseId === 'sky_bamboo' || existing.baseId === 'purple_thunder_bamboo';
                const yOff = isBamPlat ? 36 : 10;
                topSpr.setPosition(0, yOff, 0);
                if (isBamPlat) {
                    const padSh = this._uiNode('TopPadShadow', topSpr).addComponent(Graphics);
                    padSh.fillColor = new Color(20, 40, 28, 88);
                    padSh.ellipse(0, -18, 18, 6);
                    padSh.fill();
                }
                ArtLoader.applySprite(topSpr, card.artKey, Math.round(card.artW * 0.88), Math.round(card.artH * 0.88));
                existing.topSprNode = topSpr;
            }
            if (existing.shellSprNode?.isValid) existing.shellSprNode.setSiblingIndex(existing.rootNode.children.length - 1);

            this._consumeCardCostAndCd(card);
            return;
        }

        const pos = this._cellPos(gx, gy);
        const root = this._uiNode(`Plant_${gx}_${gy}`, this._plantLayer);
        root.setPosition(pos.x, pos.y, 0);

        if (!card.isSpikeweed) {
            const shadow = this._uiNode('Shadow', root).addComponent(Graphics);
            shadow.fillColor = new Color(14, 24, 20, 86);
            shadow.ellipse(0, -22, 26, 8);
            shadow.fill();
        }

        const baseSpr = this._uiNode('BaseSpr', root);
        baseSpr.setPosition(0, card.isPlatform ? 12 : card.isSpikeweed ? -12 : 4, 0);
        ArtLoader.applySprite(baseSpr, card.artKey, card.artW, card.artH);

        let sproutNode: Node | null = null;
        if (card.id === 'thunder_potato') {
            sproutNode = this._uiNode('SproutSpr', root);
            sproutNode.setPosition(0, -4, 0);
            ArtLoader.applySprite(sproutNode, 'def_unit_potato_sprout', 56, 56);
            sproutNode.active = false;
        }

        const fuseMax = card.isInstant ? (card.id === 'mystic_ice_lotus' ? 0.45 : 0.55) : 0;
        const rp: RuntimePlant = {
            uid: this._nextUid++,
            gx,
            gy,
            baseId: card.id,
            topId: null,
            hp: card.maxHp,
            maxHp: card.maxHp,
            shellHp: card.isOuterShell ? card.maxHp : 0,
            shellMaxHp: card.isOuterShell ? card.maxHp : 0,
            tempShieldHp: 0,
            stunnedTimer: 0,
            cd: this._initialPlantCd(card),
            auxCd: 2.5,
            burstRem: 0,
            burstTimer: 0,
            fuseTimer: fuseMax,
            fuseMax,
            regrowTimer: 0,
            regrowMax: 0,
            actionAnim: 1,
            hurtAnim: 0,
            rootNode: root,
            baseSprNode: baseSpr,
            topSprNode: null,
            sproutSprNode: sproutNode,
            shellSprNode: null,
        };
        this._runtimePlants.push(rp);
        this._sortPlantLayerByRow();
        this._consumeCardCostAndCd(card);
        if (terr === 'leyline') {
            this._toast(`✦ 聚灵阵生效！【${card.name}】攻速与产露 +32%`);
        } else if (this._starCellSet.has(k)) {
            this._toast(`★ 太虚星阵激活！【${card.name}】攻速 +25%，双星阵连携齐射星芒`);
        }
    }

    private _initialPlantCd(card: PlantCardDef): number {
        if (card.id === 'spirit_tea') return this._timedEconomy ? 7 : 4;
        if (card.id === 'fest_lantern_fruit') return 4.5;
        if (card.id === 'fest_midautumn_osmanthus') return 5.5;
        return 0.45;
    }

    private _attachPumpkinShellVisual(p: RuntimePlant): void {
        if (p.shellSprNode?.isValid) p.shellSprNode.destroy();
        const sn = this._uiNode('PumpkinShell', p.rootNode);
        sn.setPosition(0, -2, 0);
        ArtLoader.applySprite(sn, 'def_unit_golden_pumpkin', 78, 66);
        p.shellSprNode = sn;
    }

    private _consumeCardCostAndCd(card: PlantCardDef): void {
        this._spiritEnergy -= card.spiritCost;
        if (this._prepTimer <= 0) {
            this._cardCooldowns.set(card.id, Number((card.cooldownSec * getComfortBlessings(GameApp.inst?.saveData.indoor?.comfortScore ?? 0).defenseCardCdMult).toFixed(2)));
        }
        AudioManager.inst.playSfx('plant');
        this._refreshHudTexts();
        this._refreshGridHighlights();
    }

    private _sortPlantLayerByRow(): void {
        const sorted = [...this._runtimePlants].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
        sorted.forEach((p, idx) => {
            if (p.rootNode?.isValid) p.rootNode.setSiblingIndex(idx);
        });
    }

    // =========================================================================
    // 灵露球生成 + 伴生灵宠「青云灵狐」自动飞奔拾取
    // =========================================================================

    private _spawnSpiritDew(x: number, startY: number, targetY: number, value = 25): void {
        const n = this._uiNode('SpiritDew', this._dewLayer);
        n.setPosition(x, startY, 0);
        const sz = value >= 50 ? 64 : 52;
        n.addComponent(UITransform).setContentSize(sz + 12, sz + 12);
        ArtLoader.applySprite(n, 'def_spirit_dew', sz, sz);

        const orb: SpiritDewOrb = {
            id: this._nextUid++,
            x,
            y: startY,
            targetY,
            value,
            life: 11.5,
            collecting: false,
            node: n,
        };
        n.on(Node.EventType.TOUCH_START, () => this._collectDewOrb(orb));
        this._dewOrbs.push(orb);
        if (this._petFoxNode?.isValid) {
            this._petFoxNode.setSiblingIndex(this._dewLayer.children.length - 1);
        }
    }

    private _collectDewOrb(orb: SpiritDewOrb): void {
        if (orb.collecting || !orb.node?.isValid) return;
        orb.collecting = true;
        AudioManager.inst.playSfx('pickup');
    }

    private _trySweepCollectDew(uiLoc: { x: number; y: number }): boolean {
        if (!this._inBattle || this._pickerNode.active || this._reportNode.active) return false;
        const vp = getViewportMetrics();
        const lx = uiLoc.x - vp.halfW;
        const ly = uiLoc.y - vp.halfH;
        let hit = false;
        for (const d of this._dewOrbs) {
            if (!d.collecting && Math.hypot(d.x - lx, d.y - ly) <= 50) {
                this._collectDewOrb(d);
                hit = true;
            }
        }
        return hit;
    }

    /**
     * 青云灵狐局内自动衔露步进：一旦有灵露下降接近草坪，小狐狸欢跃飞奔过去自动衔起！
     */
    private _stepDefenseSpiritFox(dt: number): void {
        if (!this._petFoxNode?.isValid) return;
        const app = GameApp.inst;
        const petOwned = app?.saveData.farm.petAdopted !== false;
        const autoOn = petOwned && app?.saveData.defense.petAutoDew !== false;
        this._petFoxNode.active = petOwned;
        if (!petOwned) return;

        const collar = !!app?.saveData.farm.petCollarUpgraded;
        let targetDew: SpiritDewOrb | null = null;
        if (autoOn && this._inBattle) {
            let bestDist = 9999;
            for (const d of this._dewOrbs) {
                if (d.collecting) continue;
                // 等灵露球下落至距目标高度 70px 内即欢跃出动！
                if (d.y - d.targetY > 70) continue;
                const dist = Math.hypot(d.x - this._petFoxX, d.y - this._petFoxY);
                if (dist < bestDist) {
                    bestDist = dist;
                    targetDew = d;
                }
            }
        }

        const homeX = -512;
        const homeY = -182;
        const goalX = targetDew ? targetDew.x : homeX;
        const goalY = targetDew ? targetDew.y : homeY;
        const dx = goalX - this._petFoxX;
        const dy = goalY - this._petFoxY;
        const d = Math.hypot(dx, dy);
        const maxSpd = (collar ? 580 : 420) * (targetDew ? 1.0 : 0.62);

        let tvx = 0;
        let tvy = 0;
        if (d > (targetDew ? 3 : 8)) {
            const slowR = targetDew ? 28 : 52;
            const desiredSpd = maxSpd * Math.min(1, Math.max(0.22, d / slowR));
            tvx = (dx / d) * desiredSpd;
            tvy = (dy / d) * desiredSpd;
        }
        const steer = Math.min(1, dt * (targetDew ? 11.5 : 8.5));
        this._petFoxVx += (tvx - this._petFoxVx) * steer;
        this._petFoxVy += (tvy - this._petFoxVy) * steer;
        this._petFoxX += this._petFoxVx * dt;
        this._petFoxY += this._petFoxVy * dt;

        const curSpd = Math.hypot(this._petFoxVx, this._petFoxVy);
        const foxMoving = curSpd > 16;
        this._petFoxNode.setPosition(this._petFoxX, this._petFoxY, 0);

        let snapped = false;
        if (targetDew && Math.hypot(targetDew.x - this._petFoxX, targetDew.y - this._petFoxY) < 34) {
            snapped = true;
            this._fxCircles.push({ x: targetDew.x, y: targetDew.y, r: 6, maxR: 28, color: new Color(255, 238, 138, 195), life: 0.22, maxLife: 0.22 });
            this._collectDewOrb(targetDew);
        }

        this._petFoxRig?.step({
            dt,
            moving: foxMoving,
            moveDx: foxMoving ? this._petFoxVx : 1,
            moveDy: foxMoving ? this._petFoxVy : 0,
            speedRatio: Math.min(1, curSpd / Math.max(1, maxSpd)),
            idleFacingX: 1,
            excited: !!targetDew,
            pickupSnap: snapped,
        });
    }

    // =========================================================================
    // 正式开战与专属破阵妖潮编排
    // =========================================================================

    private _enterBattlefieldAndStart(): void {
        this._pickerNode.active = false;
        this._destroyChildrenSafe(this._pickerContent);
        this._previewMobEntries = [];
        this._reportNode.active = false;
        this._resetBattlefieldForStage();

        const prepComfortB = getComfortBlessings(GameApp.inst?.saveData.indoor?.comfortScore ?? 0);
        const basePrepSec = this._rationStage ? 10 : this._stageNum === 1 ? 12 : this._stageNum >= 26 ? 18 : 15;
        const prepSec = basePrepSec + prepComfortB.defensePrepBonusSec;
        // 真正开战时才消耗防线食盒，并按菜谱配置应用初始灵露与守卫伤害加成。
        const activeDefMeal = GameApp.inst?.saveData.indoor?.activeDefenseMeal ?? null;
        if (activeDefMeal) {
            const eff = parseMealEffect(activeDefMeal.recipeId, activeDefMeal.buffDesc, undefined, 'defense');
            const addDew = eff.defenseDewBonus;
            this._spiritEnergy = Math.min(420, this._spiritEnergy + addDew);
            this._defenseMealDmgMult = eff.defenseDmgMult;
            if (GameApp.inst?.ready) {
                GameApp.inst.saveData.indoor.activeDefenseMeal = null;
                GameApp.inst.persist('consume_defense_meal');
            }
            this._onToast?.(`🍽 ${activeDefMeal.name}：${eff.summary}`);
            this._refreshHudTexts();
        }
        this._inBattle = true;
        this._prepTimer = prepSec;
        this._skyDewTimer = this._timedEconomy ? 4.5 : 3.5;
        this._spawnQueue = [];
        this._spawnTimer = 0;
        this._intermitTimer = 0;
        this._wave = 0;
        this._maxWaves = this._stageCfg?.waves ?? 3;
        this._spawnedStageEnemies = 0;
        this._totalStageEnemies = this._estimateTotalEnemies();
        this._leakedFlying = 0;
        this._leakedGround = 0;
        this._leakedSpecial = 0;
        this._doubleClaimedThisBattle = false;
        this._reviveUsedThisBattle = false;

        AudioManager.inst.playBgm('defense');
        this._showBanner(`🌿 战前 ${prepSec}s 零冷却从容布阵 · 先种【谷雨灵茶/灯笼果】产露，青云灵狐自动拾露！`, 4.5);
        this._refreshHudTexts();
        this._refreshGridHighlights();
    }

    private get _mainline() {
        return this._battleMode === 'stage' ? this._stageCfg?.mainline : undefined;
    }

    private get _timedEconomy(): boolean {
        return !!this._mainline && this._stageNum >= 3;
    }

    private _calcWaveMobCount(waveNum: number): number {
        const authoredCount = this._mainline?.waveCounts?.[waveNum - 1];
        if (authoredCount !== undefined) return authoredCount;
        // Phase 1 重构：第1波保留发育窗，第2波起拉高密度，终波形成真正的「一大波妖潮」压迫感！
        if (this._stageNum === 1) return waveNum === 1 ? 3 : waveNum === 2 ? 5 : 8;
        if (this._stageNum <= 5) return waveNum === 1 ? 3 : waveNum === 2 ? 6 + Math.floor(this._stageNum / 2) : 9 + this._stageNum;
        if (this._stageNum <= 10) return waveNum === 1 ? 4 : waveNum === 2 ? 7 : 10 + waveNum * 2;
        if (waveNum === 1) return this._stageNum <= 30 ? 4 : 5;
        if (waveNum === 2) return 8 + Math.min(3, Math.floor((this._stageNum - 10) / 22));
        return 9 + waveNum * 3 + Math.floor((this._stageNum - 10) / 16);
    }

    private _estimateTotalEnemies(): number {
        const cfg = this._stageCfg ?? DefenseStageSystem.inst.getStage(this._stageNum);
        const hasClimax = cfg.monsterPreview.includes('boss') || cfg.monsterPreview.includes('elite');
        let sum = 0;
        for (let w = 1; w <= this._maxWaves; w++) {
            sum += this._calcWaveMobCount(w) + (w === this._maxWaves && hasClimax ? 1 : 0);
        }
        return Math.max(1, sum);
    }

    private _queueWave(waveNum: number): void {
        this._wave = waveNum;
        this._spawnTimer = 0;
        this._spawnQueue = [];

        const cfg = this._stageCfg ?? DefenseStageSystem.inst.getStage(this._stageNum);
        if (this._battleMode === 'endless' && this._stageCfg) {
            this._stageCfg.hpMult = Number((1.0 + (waveNum - 1) * 0.10).toFixed(2));
            this._stageCfg.speedMult = Number((1.0 + Math.min(0.45, (waveNum - 1) * 0.025)).toFixed(2));
            if (waveNum > 1 && waveNum % 2 === 1 && this._courtyardBg?.isValid) {
                const bgCycle = ['bg_defense_courtyard', 'bg_def_water', 'bg_def_lava', 'bg_def_rift'];
                const nextBg = bgCycle[Math.floor((waveNum - 1) / 2) % bgCycle.length];
                this._setCourtyardBackground(nextBg);
            }
        }
        const rows = cfg.activeRows.length > 0 ? cfg.activeRows : [1, 2, 3];
        const waterRows = cfg.waterRows ?? [];
        const regularPool = (cfg.monsterPreview.filter((m) => m !== 'boss' && m !== 'elite') as DefenseMobKind[]);
        if (regularPool.length === 0) regularPool.push('imp');

        const count = this._calcWaveMobCount(waveNum);
        const dualRift = cfg.dualRift;
        const earlyGentle = this._stageNum <= 5;
        let t = waveNum === 1 ? (earlyGentle ? 2.2 : 1.5) : 0.9;

        const aquaticSet = new Set<DefenseMobKind>(['coral_crab', 'kelp_guard', 'pearl_jelly']);
        const heavySet = new Set<DefenseMobKind>(['golem', 'door_shield', 'giant_carrier', 'cart_boar', 'catapult_cart', 'star_knight', 'frost_guard', 'coral_crab']);
        const lightScout: DefenseMobKind = regularPool.includes('dew_thief') ? 'dew_thief' : 'imp';
        const nonHeavyPool = regularPool.filter((k) => !heavySet.has(k));

        const isHugeWaveFinal = waveNum === this._maxWaves || (this._maxWaves >= 4 && waveNum === this._maxWaves - 2);
        const hasBoss = cfg.monsterPreview.includes('boss');
        const hasElite = !hasBoss && cfg.monsterPreview.includes('elite');
        const plan = this._mainline?.wavePlans?.[waveNum - 1];
        if (plan) {
            const fixed = plan.spawns ?? [];
            const ordinary = fixed.filter(s => s.kind !== 'boss' && s.kind !== 'elite').length;
            this._spawnQueue.push(...fixed);
            const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
            for (let i = 0; i < count - ordinary; i++) {
                this._spawnQueue.push({delay: plan.fillAt + i * plan.gap, row: pick(plan.rows), kind: pick(plan.fillPool)});
            }
            this._spawnQueue.sort((a, b) => a.delay - b.delay);
        } else {
            for (let i = 0; i < count; i++) {
                // V9 四幕怪物构成：第 1 波前 2 只必出轻甲探路小妖，给玩家 25~30s 黄金经济成型窗！
                let kind: DefenseMobKind;
                if (waveNum === 1 && i < 3) {
                    kind = lightScout;
                } else if (waveNum === 1) {
                    // 第 1 波严禁刷狂猪车/自爆火炭/发条自爆/星界骑士等高速突进怪，确保玩家经济稳步成型！
                    const safeW1Pool = regularPool.filter((k) => !['cart_boar', 'bomb_ember', 'clock_bomb', 'star_knight', 'catapult_cart'].includes(k));
                    kind = safeW1Pool[0] ?? 'golem';
                } else if (waveNum === 2) {
                    // 第 2 波：45% 轻甲前锋 + 55% 本关特色机制怪（给玩家补克制卡的缓冲！）
                    kind = Math.random() < 0.45
                        ? lightScout
                        : (regularPool[Math.floor(Math.random() * regularPool.length)] ?? 'imp');
                } else {
                    // 第 3 波及终波：全池精锐协同压境！
                    kind = regularPool[Math.floor(Math.random() * regularPool.length)] ?? 'imp';
                }

                let row = rows[Math.floor(Math.random() * rows.length)];
                if (aquaticSet.has(kind) && waterRows.length > 0) {
                    row = waterRows[Math.floor(Math.random() * waterRows.length)];
                } else if (!aquaticSet.has(kind) && kind !== 'venom_frog' && !['fly_ink', 'void_phoenix'].includes(kind) && waterRows.length > 0) {
                    const landRows = rows.filter((r) => !waterRows.includes(r));
                    if (landRows.length > 0 && Math.random() < 0.85) {
                        row = landRows[Math.floor(Math.random() * landRows.length)];
                    }
                }

                const isHugeWave = waveNum === this._maxWaves || (this._maxWaves >= 4 && waveNum === this._maxWaves - 2);
                // 前 15 关在第 2 波/终波适度混入撑杆/弓妖/火炭/钻地怪，让克制乐趣提前登场！
                if (this._stageNum >= 3 && this._stageNum <= 15 && waveNum >= 2 && i > 0 && i % 4 === 0) {
                    const earlyMix: DefenseMobKind[] = this._stageNum <= 5
                        ? ['wall_jumper', 'bamboo_archer']
                        : this._stageNum <= 10
                            ? ['wall_jumper', 'bamboo_archer', 'bomb_ember']
                            : ['wall_jumper', 'bamboo_archer', 'bomb_ember', 'burrower'];
                    kind = earlyMix[(this._stageNum + i) % earlyMix.length];
                }

                this._spawnQueue.push({ delay: t, kind, row });
                // Phase 1 紧凑出怪节奏：第1波暖机 -> 第2波施压 -> 终波「一大波妖潮」前排多路齐发！
                let gap: number;
                if (waveNum === 1) {
                    gap = 5.2;
                } else if (waveNum === 2) {
                    gap = this._stageNum <= 5 ? 3.0 : this._stageNum <= 25 ? 2.5 : 2.1;
                } else if (isHugeWave && i < rows.length) {
                    gap = 0.28;
                } else {
                    const baseGap = this._stageNum <= 5 ? 2.2 : this._stageNum <= 10 ? 1.85 : (dualRift ? 1.05 : 1.55);
                    gap = Math.max(0.68, baseGap - (waveNum - 2) * 0.18 - Math.min(0.35, this._stageNum * 0.004));
                }
                if (this._mainline?.waveCounts && this._stageNum >= 3 && waveNum === 1) gap = 3.5;
                t += gap;
            }

            if (waveNum === this._maxWaves && (hasBoss || hasElite)) {
                const midRow = rows[Math.floor(rows.length / 2)] ?? 2;
                this._spawnQueue.push({ delay: t + 1.2, kind: hasBoss ? 'boss' : 'elite', row: midRow });
            }
        }

        if (isHugeWaveFinal) {
            AudioManager.inst.playSfx('boss_roar');
            AudioManager.inst.playBgm(this._stageNum % 2 === 0 ? 'boss_alt' : 'boss');
        }
        if (waveNum === this._maxWaves && (hasBoss || hasElite)) {
            const climaxMeta = this._getMobMeta(hasBoss ? 'boss' : 'elite', this._stageNum);
            this._showBanner(`🚩 一大波妖潮压境！【${climaxMeta.name}】亲率精锐来袭！`, 4.0);
        } else if (isHugeWaveFinal) {
            this._showBanner(`🚩 一大波妖潮正在接近！全线戒备！`, 3.4);
        } else {
            this._showBanner(`⚔️ 第 ${waveNum}/${this._maxWaves} 波破印群妖踏入庭院！`, 2.4);
        }
    }

    private _showBanner(msg: string, sec = 2.8): void {
        this._bannerLbl.string = msg;
        this._bannerNode.active = true;
        this._bannerTimer = sec;
    }

    private _getOwnedFishCount(): number {
        const app = GameApp.inst;
        if (!app?.ready) return 0;
        let total = 0;
        for (const f of DataManager.inst.getAllFish()) {
            total += Math.max(0, Math.floor(app.saveData.inventory[f.id] ?? 0));
        }
        return total;
    }

    private _refreshBaitPillVisual(): void {
        if (!this._baitPillLbl) return;
        const owned = this._getOwnedFishCount();
        const remUses = Math.max(0, this._baitMaxUsesThisBattle - this._baitUsedThisBattle);
        const canAdExtra = remUses <= 0 && !this._baitAdExtraUsedThisBattle;
        const exhausted = remUses <= 0 && this._baitAdExtraUsedThisBattle;
        const isSelected = this._selectedTool === 'bait';
        const onCd = this._baitCd > 0.05;

        if (isSelected) {
            this._baitPillLbl.string = '🐟点格放饵';
        } else if (onCd) {
            this._baitPillLbl.string = `🐟冷却${Math.ceil(this._baitCd)}s`;
        } else if (canAdExtra) {
            this._baitPillLbl.string = '🐟+1(广告)';
        } else if (exhausted) {
            this._baitPillLbl.string = '🐟已用尽';
        } else if (owned > 0) {
            const avail = Math.min(remUses, owned);
            this._baitPillLbl.string = `🐟饵 ${avail}/${this._baitMaxUsesThisBattle}`;
        } else {
            this._baitPillLbl.string = '🐟无鱼·领2';
        }

        if (this._baitPillGfx) {
            const g = this._baitPillGfx;
            g.clear();
            g.fillColor = isSelected
                ? new Color(214, 146, 36, 250)
                : onCd || exhausted
                  ? new Color(74, 70, 62, 215)
                  : canAdExtra
                    ? new Color(138, 76, 152, 242)
                    : owned > 0
                      ? new Color(148, 102, 36, 242)
                      : new Color(76, 74, 70, 224);
            g.strokeColor = isSelected
                ? new Color(255, 238, 152, 255)
                : canAdExtra
                  ? new Color(246, 204, 255, 225)
                  : owned > 0 && !exhausted
                    ? new Color(224, 192, 126, 210)
                    : new Color(144, 138, 128, 165);
            g.lineWidth = isSelected ? 2.0 : 1.4;
            g.roundRect(-41, -12, 82, 24, 6);
            g.fill();
            g.stroke();
        }
        this._baitPillLbl.color = (exhausted || (owned === 0 && !canAdExtra)) && !isSelected && !onCd
            ? new Color(204, 196, 178, 220)
            : new Color(255, 248, 232, 255);
    }

    private async _toggleBaitTool(): Promise<void> {
        if (!this._inBattle) {
            this._toast('开战后方可摆放鲜鱼香饵聚怪');
            return;
        }
        if (this._selectedTool === 'bait') {
            this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
            this._refreshSeedBankVisuals();
            this._refreshCardTooltipStrip();
            this._refreshGridHighlights();
            return;
        }
        if (this._baitCd > 0.05) {
            this._toast(`🐟 鲜鱼香饵调香冷却中（剩余 ${Math.ceil(this._baitCd)}s）`);
            return;
        }
        const app = GameApp.inst;
        if (!app?.ready) return;

        const remUses = Math.max(0, this._baitMaxUsesThisBattle - this._baitUsedThisBattle);
        if (remUses <= 0) {
            if (this._baitAdExtraUsedThisBattle) {
                this._toast('🐟 本局鲜鱼香饵次数已全部用尽（每局基础2次+广告救急1次）');
                return;
            }
            // 选项 2：本局 2 次基础鱼饵用完后，允许看 1 次激励广告额外解锁 +1 盘救急鱼饵
            const res = await AdService.inst.showRewarded('ad_defense_bait');
            if (!res.ok || !res.rewarded) {
                this._toast(res.message || '🐟 今日广告补给次数已满，本局鱼饵已用尽');
                this._refreshBaitPillVisual();
                return;
            }
            this._baitAdExtraUsedThisBattle = true;
            this._baitMaxUsesThisBattle += 1;
            if (this._getOwnedFishCount() <= 0) {
                const firstFish = DataManager.inst.getAllFish()[0]?.id ?? 'jade_minnow';
                app.addItem(firstFish, 1);
                app.persist('def_bait_ad_extra');
            }
            AudioManager.inst.playSfx('harvest');
            this._selectedTool = 'bait';
            this._refreshSeedBankVisuals();
            this._refreshCardTooltipStrip();
            this._refreshGridHighlights();
            this._toast('🎬 已解锁本局额外 1 次救急鱼饵！请点击任意格摆下【3×3 鲜鱼香饵】');
            return;
        }

        const ownedCount = this._getOwnedFishCount();
        if (ownedCount <= 0) {
            // 方案 B：背包 0 条鱼时，提供激励广告立领 2 条河鱼；若当日广告用尽则提示回主岛垂钓
            const res = await AdService.inst.showRewarded('ad_defense_bait');
            if (!res.ok || !res.rewarded) {
                this._toast('背包暂无河鱼可作诱饵（今日广告补给已满，可回主岛河畔/荷塘垂钓获取）');
                this._refreshBaitPillVisual();
                return;
            }
            const firstFish = DataManager.inst.getAllFish()[0]?.id ?? 'jade_minnow';
            app.addItem(firstFish, 2);
            app.persist('def_bait_ad');
            AudioManager.inst.playSfx('harvest');
            this._selectedTool = 'bait';
            this._refreshSeedBankVisuals();
            this._refreshCardTooltipStrip();
            this._refreshGridHighlights();
            this._toast('🎬 已获赠 2 条碧玉小鱼！请点击任意格摆下【3×3 鲜鱼香饵】');
            return;
        }
        this._selectedTool = 'bait';
        this._refreshSeedBankVisuals();
        this._refreshCardTooltipStrip();
        this._refreshGridHighlights();
        this._toast(`🐟 本局剩余 ${remUses}/${this._baitMaxUsesThisBattle} 次（背包余鱼 ${ownedCount} 条）· 点击任意格摆放！`);
    }

    private _placeFishBaitOnCell(gx: number, gy: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if (this._baitUsedThisBattle >= this._baitMaxUsesThisBattle) {
            this._toast('🐟 本局鲜鱼香饵次数已用尽');
            this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
            this._refreshGridHighlights();
            return;
        }
        const fishIds = DataManager.inst.getAllFish().map((f) => f.id);
        const owned = fishIds.find((fid) => (app.saveData.inventory[fid] ?? 0) > 0);
        if (!owned) {
            this._toast('背包河鱼已用尽（点击【🐟无鱼·领2】看广告补给或回主岛垂钓）');
            this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
            this._refreshGridHighlights();
            return;
        }
        app.saveData.inventory[owned] = Math.max(0, (app.saveData.inventory[owned] ?? 0) - 1);
        app.persist('def_bait_use');

        const pos = this._cellPos(gx, gy);
        this._baitRow = gy;
        this._baitX = pos.x;
        this._baitMaxDur = 6.5;
        this._baitActiveTimer = this._baitMaxDur;
        this._baitCd = 22.0;
        this._baitUsedThisBattle += 1;

        if (this._baitPropNode?.isValid) this._baitPropNode.destroy();
        this._baitPropNode = this._uiNode('FishBaitPlate', this._fxSpriteLayer);
        this._baitPropNode.setPosition(pos.x, pos.y - 6, 0);
        ArtLoader.applySprite(this._baitPropNode, 'def_prop_fish_bait', 64, 58);
        this._baitTimerLbl = this._addLabel(this._baitPropNode, '🐟 6.5s', 10, new Color(255, 240, 158, 255), 0, -28, true, 1.5);

        this._fxCircles.push({ x: pos.x, y: pos.y, r: 14, maxR: 135, color: new Color(255, 224, 112, 225), life: 0.42, maxLife: 0.42 });
        AudioManager.inst.playSfx('plant');
        this._selectedTool = this._activeLoadout[0] ?? 'spirit_tea';
        this._refreshSeedBankVisuals();
        this._refreshCardTooltipStrip();
        this._refreshGridHighlights();
        const rem = Math.max(0, this._baitMaxUsesThisBattle - this._baitUsedThisBattle);
        this._showBanner(`🐟 第 ${gy + 1} 路摆下鲜鱼香饵 · 3×3 群妖聚拢 6.5s（本局余 ${rem}/${this._baitMaxUsesThisBattle} 次）`, 3.0);
    }

    private _hasCrossRowTorchInFront(row: number, fromGx: number): boolean {
        return this._runtimePlants.some(
            (p) => p.hp > 0 && (p.baseId === 'flame_pepper' || p.topId === 'flame_pepper') && Math.abs(p.gy - row) <= 1 && p.gx >= fromGx - 1
        );
    }

    private _hasNeighborPlant(gx: number, gy: number, id: string): boolean {
        return this._runtimePlants.some(
            (p) => p.hp > 0 && Math.abs(p.gx - gx) + Math.abs(p.gy - gy) === 1 && (p.baseId === id || p.topId === id)
        );
    }

    private _hasPlantIn3x3(gx: number, gy: number, id: string): boolean {
        return this._runtimePlants.some(
            (p) => p.hp > 0 && Math.abs(p.gx - gx) <= 1 && Math.abs(p.gy - gy) <= 1 && (p.baseId === id || p.topId === id)
        );
    }

    private _hasGlobalPlant(id: string): boolean {
        return this._runtimePlants.some((p) => p.hp > 0 && (p.baseId === id || p.topId === id));
    }

    private _spawnVfxFlipbook(prefix: string, x: number, y: number, sz: number, fps = 18): void {
        const frames = this._vfxFrames[prefix];
        if (!frames) return;
        const n = this._uiNode(`Vfx_${prefix}`, this._fxSpriteLayer);
        n.setPosition(x, y, 0);
        ArtLoader.applySprite(n, `${prefix}_0`, sz, sz);
        this._flipbooks.push({ node: n, prefix, frames: 8, fps, elapsed: 0, lastIdx: 0 });
    }

    // =========================================================================
    // 主更新循环
    // =========================================================================

    protected update(dt: number): void {
        if (!this._open) return;

        if (this._pendingEnterField) {
            this._pendingEnterField = false;
            this._pendingPickerRefresh = false;
            this._enterBattlefieldAndStart();
            return;
        }
        if (this._pendingReopenPicker) {
            this._pendingReopenPicker = false;
            this._pendingPickerRefresh = false;
            this._openCardPickerImmediate();
            return;
        }
        if (this._pendingPickerRefresh) {
            this._pendingPickerRefresh = false;
            if (this._pickerNode.active) {
                this._renderCardPicker();
            }
            return;
        }

        const rawDt = Math.min(dt, 0.05);
        this._animClock += rawDt;

        if (this._pickerNode.active) {
            for (const pm of this._previewMobEntries) {
                if (!pm.rig.root?.isValid) continue;
                const mockCycle = (this._animClock + pm.phase) % 4.6;
                const mockWindup = mockCycle > 3.6 && mockCycle < 4.0 ? 4.0 - mockCycle : 0;
                pm.rig.step({
                    dt: rawDt,
                    moving: mockWindup <= 0,
                    facingX: -1,
                    aimAngle: Math.PI,
                    windupTimer: mockWindup,
                    windupKind: 'melee',
                    rushTimer: 0,
                    stunTimer: 0,
                    squashTimer: 0,
                    tint: Color.WHITE,
                    bossEnraged: false,
                });
                pm.rig.root.setPosition(pm.rig.root.position.x, pm.baseY, 0);
            }
            return;
        }

        if (this._bannerTimer > 0) {
            this._bannerTimer -= rawDt;
            if (this._bannerTimer <= 0) this._bannerNode.active = false;
        }

        for (const rn of this._riftPortalNodes) {
            if (rn?.isValid) rn.angle = (rn.angle - rawDt * 40) % 360;
        }

        const cdt = rawDt * this._speedMult;
        this._stepPlantVisualBreathing(cdt);
        this._stepDewOrbs(rawDt);
        this._stepDefenseSpiritFox(rawDt);
        this._stepFlipbooks(cdt);

        if (this._inBattle) {
            for (const [cid, rem] of Array.from(this._cardCooldowns.entries())) {
                const next = rem - cdt;
                if (next <= 0) this._cardCooldowns.delete(cid);
                else this._cardCooldowns.set(cid, next);
            }

            if (this._prepTimer > 0) {
                this._prepTimer -= this._timedEconomy ? cdt : rawDt;
                if (this._prepTimer <= 0) {
                    this._prepTimer = 0;
                    this._queueWave(1);
                }
            } else if (this._intermitTimer > 0) {
                this._intermitTimer -= cdt;
                if (this._intermitTimer <= 0) {
                    this._intermitTimer = 0;
                    this._queueWave(this._wave + 1);
                }
            }
            // 备战与波间也持续推进飞剑、弹道、天降灵露与灵茶/灯笼果产露，彻底杜绝飞剑半空卡死与经济断档！
            this._stepBattle(cdt);
            this._refreshHudTexts();
        }

        this._renderBattleFx(cdt);
    }

    private _stepPlantVisualBreathing(dt: number): void {
        for (const p of this._runtimePlants) {
            if (!p.rootNode?.isValid) continue;
            if (p.actionAnim > 0) p.actionAnim = Math.max(0, p.actionAnim - dt * 3.6);
            if (p.hurtAnim > 0) p.hurtAnim = Math.max(0, p.hurtAnim - dt * 5.0);
            if (p.stunnedTimer > 0) p.stunnedTimer = Math.max(0, p.stunnedTimer - dt);

            const sway = Math.sin(this._animClock * 2.8 + p.uid * 0.9);
            const recoilX = p.actionAnim > 0 ? -Math.sin(p.actionAnim * Math.PI) * 5 : 0;
            const stretch = p.actionAnim > 0 ? 1 + Math.sin(p.actionAnim * Math.PI) * 0.14 : 1;

            if (p.fuseMax > 0 && p.fuseTimer > 0) {
                const k = 1 - p.fuseTimer / p.fuseMax;
                const swell = 1 + k * 0.34 + Math.sin(this._animClock * 36) * 0.05;
                const activeNode = p.topSprNode ?? p.baseSprNode;
                if (activeNode?.isValid) activeNode.setScale(swell, swell, 1);
                continue;
            }

            const activeNode = p.topSprNode ?? p.baseSprNode;
            if (activeNode?.isValid) {
                activeNode.setScale((1 - sway * 0.02) * stretch, (1 + sway * 0.03) / Math.sqrt(stretch), 1);
                activeNode.angle = sway * 2.0 + (p.hurtAnim > 0 ? Math.sin(this._animClock * 40) * 5 : 0);
                activeNode.setPosition(recoilX, activeNode.position.y, 0);
            }

            if (p.baseId === 'iron_melon' && p.baseSprNode?.isValid) {
                const sp = p.baseSprNode.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) {
                    const ratio = p.hp / Math.max(1, p.maxHp);
                    if (p.hurtAnim > 0) sp.color = new Color(255, 200, 190, 255);
                    else if (ratio < 0.35) sp.color = new Color(255, 196, 178, 255);
                    else if (ratio < 0.68) sp.color = new Color(255, 236, 196, 255);
                    else sp.color = Color.WHITE;
                }
            }
        }
    }

    private _stepDewOrbs(dt: number): void {
        const kept: SpiritDewOrb[] = [];
        for (const d of this._dewOrbs) {
            if (!d.node?.isValid) continue;
            if (d.collecting) {
                const dx = SPIRIT_ORB_TARGET_X - d.x;
                const dy = SPIRIT_ORB_TARGET_Y - d.y;
                const dist = Math.hypot(dx, dy);
                if (dist < 24) {
                    this._spiritEnergy = Math.min(999, this._spiritEnergy + d.value);
                    this._offNodeTreeEvents(d.node);
                    d.node.destroy();
                    this._refreshHudTexts();
                    continue;
                }
                const spd = Math.max(720, dist * 10.0);
                d.x += (dx / dist) * spd * dt;
                d.y += (dy / dist) * spd * dt;
                d.node.setPosition(d.x, d.y, 0);
                const sc = Math.max(0.45, Math.min(1, dist / 240));
                d.node.setScale(sc, sc, 1);
                kept.push(d);
                continue;
            }

            if (d.y > d.targetY) d.y = Math.max(d.targetY, d.y - 84 * dt);
            d.life -= dt;
            if (d.life <= 0.8) {
                d.collecting = true;
                AudioManager.inst.playSfx('pickup');
                kept.push(d);
                continue;
            }
            const pulse = 1 + Math.sin(this._animClock * 4.5 + d.id) * 0.06;
            d.node.setScale(pulse, pulse, 1);
            d.node.setPosition(d.x, d.y + Math.sin(this._animClock * 3 + d.id) * 2.5, 0);
            kept.push(d);
        }
        this._dewOrbs = kept;
    }

    private _stepFlipbooks(dt: number): void {
        const kept: FlipbookFx[] = [];
        for (const fb of this._flipbooks) {
            fb.elapsed += dt;
            const idx = Math.floor(fb.elapsed * fb.fps);
            if (idx >= fb.frames || !fb.node?.isValid) {
                if (fb.node?.isValid) fb.node.destroy();
                continue;
            }
            if (idx !== fb.lastIdx) {
                fb.lastIdx = idx;
                const sf = this._vfxFrames[fb.prefix]?.[idx];
                const sp = fb.node.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp && sf) sp.spriteFrame = sf;
            }
            kept.push(fb);
        }
        this._flipbooks = kept;
    }

    // =========================================================================
    // 核心战斗推进（含专属破阵怪特技、6大妖王特技与全部 27 守卫运转）
    // =========================================================================

    private _isNightMistActive(): boolean {
        if (this._fogColSet.size === 0) return false;
        // 种下灯笼果、炎椒藤或青玉艾即可照亮并驱散右侧夜雾！
        const dispelled = this._runtimePlants.some(
            (p) =>
                p.hp > 0 &&
                (p.baseId === 'fest_lantern_fruit' ||
                    p.topId === 'fest_lantern_fruit' ||
                    p.baseId === 'flame_pepper' ||
                    p.topId === 'flame_pepper' ||
                    p.baseId === 'fest_qingming_jade_ai' ||
                    p.topId === 'fest_qingming_jade_ai')
        );
        return !dispelled;
    }

    private _spawnMonsterInstance(kind: DefenseMobKind, row: number, xPos: number, speedFactor = 1): void {
        const sealScale = this._stageCfg?.hpMult ?? 1.0;
        const spdScale = this._stageCfg?.speedMult ?? 1.0;
        const hpMult = this._nightEvent.id === 'blood_moon' ? 1.18 : 1.0;

        const cfg: Record<DefenseMobKind, { hp: number; spd: number; fly: boolean; burrow: boolean }> = {
            imp: { hp: 85, spd: 29, fly: false, burrow: false },
            golem: { hp: 240, spd: 21, fly: false, burrow: false },
            fly_ink: { hp: 95, spd: this._nightEvent.id === 'thunder' ? 37 : 31, fly: true, burrow: false },
            wall_jumper: { hp: 135, spd: 36, fly: false, burrow: false },
            burrower: { hp: 115, spd: 37, fly: false, burrow: true },
            cart_boar: { hp: 240, spd: 44, fly: false, burrow: false },
            bell_shaman: { hp: 160, spd: 25, fly: false, burrow: false },
            giant_carrier: { hp: 520, spd: 19, fly: false, burrow: false },
            door_shield: { hp: 300, spd: 20, fly: false, burrow: false },
            dew_thief: { hp: 95, spd: 33, fly: false, burrow: false },
            catapult_cart: { hp: 250, spd: 20, fly: false, burrow: false },
            bamboo_archer: { hp: 115, spd: 26, fly: false, burrow: false },
            fire_taoist: { hp: 150, spd: 24, fly: false, burrow: false },
            bomb_ember: { hp: 125, spd: 40, fly: false, burrow: false },
            clock_bomb: { hp: 175, spd: 42, fly: false, burrow: false },
            frost_guard: { hp: 300, spd: 21, fly: false, burrow: false },
            coral_crab: { hp: 280, spd: 22, fly: false, burrow: false },
            kelp_guard: { hp: 150, spd: 29, fly: false, burrow: false },
            pearl_jelly: { hp: 130, spd: 27, fly: false, burrow: false },
            venom_frog: { hp: 150, spd: 32, fly: false, burrow: false },
            star_knight: { hp: 350, spd: 46, fly: false, burrow: false },
            void_phoenix: { hp: 185, spd: 36, fly: true, burrow: false },
            elite: { hp: 600, spd: 21, fly: false, burrow: false },
            boss: { hp: 1300, spd: 19, fly: false, burrow: false },
        };
        const c = cfg[kind] ?? cfg.imp;
        const line = this._mainline;
        const regular = kind !== 'boss' && kind !== 'elite';
        const rawHp = c.hp * (line && regular ? line.scoutHp / 85 : sealScale) * hpMult;
        // 塔防怪物血量规整为清晰整数（Boss按100/50、精英按20、小怪按5）
        const finalHp = kind === 'boss'
            ? (rawHp >= 1000 ? Math.round(rawHp / 100) * 100 : Math.max(500, Math.round(rawHp / 50) * 50))
            : kind === 'elite'
                ? Math.max(300, Math.round(rawHp / 20) * 20)
                : Math.max(50, Math.round(rawHp / 5) * 5);
        const inWater = (this._stageCfg?.waterRows ?? []).includes(row);
        const startSkillCd =
            kind === 'bell_shaman' ? 3.2 :
            kind === 'bamboo_archer' || kind === 'fire_taoist' ? 1.8 :
            kind === 'catapult_cart' ? 2.4 :
            kind === 'venom_frog' ? 2.8 : 5.2;

        this._monsters.push({
            id: this._nextUid++,
            kind,
            row,
            x: xPos,
            y: this._cellPos(0, row).y,
            hp: finalHp,
            maxHp: finalHp,
            speed: c.spd * (line && regular ? line.scoutSpeed / 29 : spdScale) * speedFactor,
            flying: c.fly,
            hasJumped: false,
            jumpArcTimer: 0,
            burrowed: c.burrow,
            submerged: kind === 'kelp_guard' && inWater,
            cartIntact: kind === 'cart_boar' || kind === 'star_knight' || kind === 'bomb_ember' || kind === 'clock_bomb' || kind === 'catapult_cart',
            hasThrownImp: false,
            skillCd: startSkillCd,
            shieldShellTimer: 0,
            slowTimer: 0,
            hasteTimer: 0,
            burnTimer: 0,
            poisonTimer: 0,
            stunTimer: 0,
            stunStyle: 'none',
            biteCd: 0.35,
            biteAnim: 0,
            flashTimer: 0,
        });
    }

    private _stepBattle(dt: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        const prepDew = this._timedEconomy && this._prepTimer > 0;
        // 1. 天降灵露球（V9 黄金节奏 8.0~9.5s，开局不卡手、中后期不溢出）
        this._skyDewTimer -= dt;
        if (this._skyDewTimer <= 0) {
            this._skyDewTimer = prepDew ? this._prepTimer + 3 : this._timedEconomy ? (this._stageNum >= 26 ? 7.5 : 9) : this._stageNum >= 26 ? (6.0 + Math.random() * 1.2) : (7.4 + Math.random() * 1.4);
            const rows = this._stageCfg.activeRows;
            const rRow = rows[Math.floor(Math.random() * rows.length)] ?? 2;
            const rCol = 1 + Math.floor(Math.random() * 6);
            const target = this._cellPos(rCol, rRow);
            this._spawnSpiritDew(target.x + (Math.random() - 0.5) * 28, 252, target.y - 6, prepDew ? 15 : 25);
        }

        // 2. 刷怪队列
        this._spawnTimer += dt;
        while (this._spawnQueue.length > 0 && this._spawnTimer >= this._spawnQueue[0].delay) {
            const item = this._spawnQueue.shift()!;
            this._spawnedStageEnemies += 1;
            this._spawnMonsterInstance(item.kind, item.row, SPAWN_X, item.speedFactor);
        }

        // 2b. 背篓子母妖抛出的空中偷菜小鬼落地推进
        const keptThrown: ThrownImpArc[] = [];
        for (const ti of this._thrownImps) {
            ti.t += dt;
            const u = Math.min(1, ti.t / ti.dur);
            const tx = ti.startX + (ti.targetX - ti.startX) * u;
            const ty = ti.startY + (ti.targetY - ti.startY) * u + Math.sin(u * Math.PI) * 92;
            if (ti.node?.isValid) {
                ti.node.setPosition(tx, ty, 0);
                ti.node.angle = u * 360;
            }
            if (u >= 1) {
                if (ti.node?.isValid) ti.node.destroy();
                this._fxCircles.push({ x: ti.targetX, y: ti.targetY, r: 6, maxR: 34, color: new Color(216, 238, 152, 210), life: 0.25, maxLife: 0.25 });
                this._spawnMonsterInstance('imp', ti.row, ti.targetX);
            } else {
                keptThrown.push(ti);
            }
        }
        this._thrownImps = keptThrown;

        if (this._baitCd > 0) {
            this._baitCd = Math.max(0, this._baitCd - dt);
        }
        if (this._baitActiveTimer > 0) {
            this._baitActiveTimer = Math.max(0, this._baitActiveTimer - dt);
            if (this._baitTimerLbl?.isValid) {
                this._baitTimerLbl.string = `🐟 ${this._baitActiveTimer.toFixed(1)}s`;
            }
            if (this._baitActiveTimer <= 0 && this._baitPropNode?.isValid) {
                this._baitPropNode.destroy();
                this._baitPropNode = null;
                this._baitTimerLbl = null;
            }
        }

        // 2c. 敌方远程可见弹道（竹箭/火符/抛石）推进与命中结算
        const keptEnemyShots: typeof this._enemyShots = [];
        for (const es of this._enemyShots) {
            es.t += dt;
            if (es.t >= es.dur) {
                if (es.kind === 'fire') this._spawnVfxFlipbook('vfx_fire', es.tx, es.ty, 58, 22);
                else if (es.kind === 'boulder') this._spawnVfxFlipbook('vfx_explode', es.tx, es.ty, 68, 22);
                else this._fxCircles.push({ x: es.tx, y: es.ty, r: 4, maxR: 22, color: new Color(196, 242, 138, 225), life: 0.18, maxLife: 0.18 });
                if (es.target.hp > 0) this._damagePlant(es.target, es.dmg, es.attacker);
            } else {
                keptEnemyShots.push(es);
            }
        }
        this._enemyShots = keptEnemyShots;

        // 3. 护坛飞剑匣
        for (const mw of this._mowers) {
            if (!mw.armed && !mw.sweeping) continue;
            if (mw.armed && !mw.sweeping && mw.swordNode?.isValid) {
                mw.swordNode.setPosition(MOWER_X + 4, mw.y + 6 + Math.sin(this._animClock * 3.6 + mw.row) * 3, 0);
            }
            if (mw.sweeping) {
                mw.x += 920 * dt;
                if (mw.swordNode?.isValid) {
                    mw.swordNode.setPosition(mw.x, mw.y + 6, 0);
                    mw.swordNode.setScale(1.45, 1.45, 1);
                }
                for (const m of this._monsters) {
                    if (m.hp > 0 && m.row === mw.row && !mw.hitIds.has(m.id) && Math.abs(m.x - mw.x) < 48) {
                        mw.hitIds.add(m.id);
                        m.hp = 0;
                        m.burrowed = false;
                        this._spawnVfxFlipbook('vfx_explode', m.x, m.y, 76, 22);
                    }
                }
                if (mw.x > SPAWN_X + 80) {
                    mw.sweeping = false;
                    if (mw.swordNode?.isValid) mw.swordNode.destroy();
                }
            }
        }

        // 4. 妖物推进、专属特技与镇关妖王特技
        const bossProfile = this._getBossProfileForStage(this._stageNum);
        for (const m of this._monsters) {
            if (m.hp <= 0) continue;
            m.isMoving = false;
            m.rangedWindup = 0;
            m.isBaited = false;
            if (m.slowTimer > 0) m.slowTimer -= dt;
            if (m.hasteTimer > 0) m.hasteTimer -= dt;
            if (m.shieldShellTimer > 0) m.shieldShellTimer -= dt;
            if (m.flashTimer > 0) m.flashTimer -= dt;
            if (m.biteAnim > 0) m.biteAnim = Math.max(0, m.biteAnim - dt * 4);
            if (m.burnTimer > 0) {
                m.burnTimer -= dt;
                m.hp -= 16 * dt;
                if (m.hp <= 0) continue;
            }
            if (m.poisonTimer > 0) {
                m.poisonTimer -= dt;
                m.hp -= 15 * dt;
                if (m.hp <= 0) continue;
            }
            if (m.stunTimer > 0) {
                m.stunTimer -= dt;
                if (m.stunTimer <= 0) m.stunStyle = 'none';
                continue;
            }

            // --- 自爆火炭妖：遇冰霜减速或冰封直接浇灭引信！ ---
            if (m.kind === 'bomb_ember' && m.cartIntact && (m.slowTimer > 0 || m.stunStyle === 'ice')) {
                m.cartIntact = false;
                this._fxCircles.push({ x: m.x, y: m.y + 12, r: 6, maxR: 32, color: new Color(152, 234, 255, 210), life: 0.25, maxLife: 0.25 });
            }

            // --- 偷灵布袋妖：牵引附近未拾取地面灵露球 ---
            if (m.kind === 'dew_thief') {
                for (const d of this._dewOrbs) {
                    if (!d.collecting && d.y <= d.targetY + 8 && Math.hypot(d.x - m.x, d.y - m.y) < 155) {
                        d.x += Math.sign(m.x - d.x) * 28 * dt;
                    }
                }
            }

            // --- 摇铃催雾巫特技：每 4.6 秒摇铜铃治疗并加速周围妖物！ ---
            if (m.kind === 'bell_shaman') {
                m.skillCd -= dt;
                if (m.skillCd <= 0) {
                    m.skillCd = 4.0;
                    m.biteAnim = 1;
                    this._fxCircles.push({ x: m.x, y: m.y + 12, r: 10, maxR: 135, color: new Color(246, 214, 96, 195), life: 0.36, maxLife: 0.36 });
                    for (const ally of this._monsters) {
                        if (ally.hp > 0 && Math.abs(ally.row - m.row) <= 1 && Math.abs(ally.x - m.x) <= 165) {
                            ally.hp = Math.min(ally.maxHp, ally.hp + 38);
                            ally.hasteTimer = Math.max(ally.hasteTimer, 2.6);
                        }
                    }
                }
            }

            // --- 章节先锋统领特技：战吼鼓舞周围妖军并激发护体罡气 ---
            if (m.kind === 'elite') {
                m.skillCd -= dt;
                if (m.skillCd <= 0) {
                    m.skillCd = 4.6;
                    m.biteAnim = 1;
                    m.shieldShellTimer = 1.6;
                    this._fxCircles.push({ x: m.x, y: m.y + 10, r: 12, maxR: 145, color: new Color(255, 196, 98, 205), life: 0.36, maxLife: 0.36 });
                    for (const ally of this._monsters) {
                        if (ally.hp > 0 && Math.abs(ally.row - m.row) <= 1 && Math.abs(ally.x - m.x) <= 170) {
                            ally.hasteTimer = Math.max(ally.hasteTimer, 2.2);
                        }
                    }
                }
            }

            // --- 背篓子母妖特技：半血将背篓里的偷菜小妖抛进第 2 列后排！ ---
            if (m.kind === 'giant_carrier' && !m.hasThrownImp && m.hp <= m.maxHp * 0.58 && m.x > this._cellPos(3, m.row).x) {
                m.hasThrownImp = true;
                m.biteAnim = 1;
                const destX = this._cellPos(2, m.row).x;
                const tn = this._uiNode('ThrownImp', this._projLayer);
                tn.setPosition(m.x, m.y + 38, 0);
                tn.setScale(-1, 1, 1);
                ArtLoader.applySprite(tn, 'mob_bamboo_0', 46, 48);
                this._thrownImps.push({
                    startX: m.x,
                    startY: m.y + 38,
                    targetX: destX,
                    targetY: m.y,
                    row: m.row,
                    t: 0,
                    dur: 0.72,
                    node: tn,
                });
                this._showBanner('⚠️ 背篓子母妖抛投偷菜小鬼突袭后排！', 2.4);
            }

            // --- 剧毒跳蛙妖：周期短距蛙跳越格 ---
            if (m.kind === 'venom_frog' && m.jumpArcTimer <= 0 && m.slowTimer <= 0) {
                m.skillCd -= dt;
                if (m.skillCd <= 0 && m.x > this._cellPos(2, m.row).x) {
                    const tallAhead = this._runtimePlants.some(
                        (p) => p.hp > 0 && p.gy === m.row && (p.baseId === 'sky_bamboo' || p.baseId === 'purple_thunder_bamboo') && Math.abs(this._cellPos(p.gx, p.gy).x - (m.x - 42)) < 44
                    );
                    m.skillCd = 4.2;
                    if (!tallAhead) {
                        m.jumpArcTimer = 0.36;
                    }
                }
            }

            // --- 镇关大妖王专属技能 ---
            if (m.kind === 'boss') {
                m.skillCd -= dt;
                if (m.skillCd <= 0) {
                    m.skillCd = 5.2;
                    m.biteAnim = 1;
                    if (bossProfile.skillType === 'quake_slow') {
                        AudioManager.inst.playSfx('wpn_heavy');
                        this._fxCircles.push({ x: m.x, y: m.y, r: 16, maxR: 185, color: new Color(214, 178, 112, 210), life: 0.4, maxLife: 0.4 });
                        for (const p of this._runtimePlants) {
                            if (p.hp > 0 && Math.abs(p.gy - m.row) <= 1) p.cd += 0.9;
                        }
                    } else if (bossProfile.skillType === 'tidal_shell') {
                        AudioManager.inst.playSfx('m_water');
                        m.shieldShellTimer = 2.4;
                        this._spawnVfxFlipbook('vfx_water', m.x, m.y + 8, 128, 18);
                    } else if (bossProfile.skillType === 'fireball') {
                        const victim = this._runtimePlants.filter((p) => p.hp > 0 && p.gy === m.row).sort((a, b) => b.gx - a.gx)[0];
                        if (victim) {
                            AudioManager.inst.playSfx('m_fire');
                            const vp = this._cellPos(victim.gx, victim.gy);
                            this._fxLines.push({ x1: m.x - 24, y1: m.y + 24, x2: vp.x, y2: vp.y + 8, color: new Color(255, 112, 46, 235), width: 6, life: 0.25, maxLife: 0.25 });
                            this._spawnVfxFlipbook('vfx_fire', vp.x, vp.y + 8, 92, 20);
                            this._damagePlant(victim, 72, m);
                        }
                    } else if (bossProfile.skillType === 'thunder_stun') {
                        const victim = this._runtimePlants.filter((p) => p.hp > 0 && p.gy === m.row).sort((a, b) => b.gx - a.gx)[0];
                        if (victim) {
                            AudioManager.inst.playSfx('m_thunder');
                            const vp = this._cellPos(victim.gx, victim.gy);
                            victim.stunnedTimer = 2.0;
                            this._spawnVfxFlipbook('vfx_thunder', vp.x, vp.y + 8, 88, 22);
                        }
                    } else if (bossProfile.skillType === 'rift_summon') {
                        AudioManager.inst.playSfx('m_beam');
                        const rows = this._stageCfg.activeRows;
                        const sRow = rows[Math.floor(Math.random() * rows.length)] ?? m.row;
                        this._spawnMonsterInstance('imp', sRow, Math.min(SPAWN_X, m.x + 48));
                        this._fxCircles.push({ x: m.x, y: m.y + 18, r: 14, maxR: 130, color: new Color(186, 118, 255, 220), life: 0.38, maxLife: 0.38 });
                    }
                }
            }

            if (m.burrowed && m.x <= this._cellPos(2, m.row).x + 22) {
                m.burrowed = false;
                this._fxCircles.push({ x: m.x, y: m.y, r: 8, maxR: 38, color: new Color(168, 126, 78, 205), life: 0.32, maxLife: 0.32 });
            }

            if (m.jumpArcTimer > 0) {
                m.jumpArcTimer -= dt;
                m.x -= (m.kind === 'venom_frog' ? 140 : 176) * dt;
                continue;
            }

            // 青花瓷鲜鱼香饵引诱（3×3 覆盖本行及上下邻行）：地面群妖停步强力聚拢，Boss 闻香减速 2.5s！
            if (
                this._baitActiveTimer > 0 &&
                !m.flying &&
                !m.burrowed &&
                Math.abs(m.row - this._baitRow) <= 1 &&
                Math.abs(m.x - this._baitX) <= 210
            ) {
                if (m.kind === 'boss') {
                    m.slowTimer = Math.max(m.slowTimer, 2.5);
                } else {
                    m.isBaited = true;
                    if (Math.abs(m.x - this._baitX) > 22) {
                        m.x += Math.sign(this._baitX - m.x) * 74 * dt;
                        m.isMoving = true;
                    }
                    continue;
                }
            }

            let blocker: RuntimePlant | undefined;
            if (!m.flying && !m.burrowed) {
                blocker = this._runtimePlants.find((p) => {
                    if (p.hp <= 0 || p.gy !== m.row) return false;
                    if (p.baseId === 'thunder_potato' && !p.topId && p.shellHp <= 0) return false;
                    if (p.baseId === 'fest_qixi_star_vine' && p.shellHp <= 0) return false;
                    if (p.baseId === 'water_lotus' && !p.topId && p.shellHp <= 0) return false;
                    const px = this._cellPos(p.gx, p.gy).x;
                    return m.x >= px - 10 && m.x <= px + 38;
                });
            }

            // 潜泳海藻卫：在水路且未被荷叶植物阻拦时潜入水下，躲避普通平射竹箭！
            if (m.kind === 'kelp_guard') {
                const inWaterRow = (this._stageCfg?.waterRows ?? []).includes(m.row);
                m.submerged = inWaterRow && !blocker && m.stunTimer <= 0;
            }

            // 远程破阵怪（翠竹弓妖 / 赤火符师 / 投石机关车）驻足远程打击！
            if (!blocker && (m.kind === 'bamboo_archer' || m.kind === 'fire_taoist')) {
                const frontVictim = this._runtimePlants
                    .filter((p) => p.hp > 0 && p.gy === m.row && this._cellPos(p.gx, p.gy).x < m.x && m.x - this._cellPos(p.gx, p.gy).x <= CELL_W * 3.5)
                    .sort((a, b) => b.gx - a.gx)[0];
                if (frontVictim) {
                    m.isMoving = false;
                    m.skillCd -= dt * (m.slowTimer > 0 ? 0.6 : 1.0);
                    if (m.skillCd > 0 && m.skillCd <= 0.42) {
                        m.rangedWindup = m.skillCd;
                    }
                    if (m.skillCd <= 0) {
                        m.skillCd = m.kind === 'fire_taoist' ? 2.2 : 1.9;
                        m.rangedWindup = 0;
                        m.biteAnim = 1;
                        const vp = this._cellPos(frontVictim.gx, frontVictim.gy);
                        const isFire = m.kind === 'fire_taoist';
                        AudioManager.inst.playSfx(isFire ? 'm_fire' : 'wpn_bow');
                        this._enemyShots.push({
                            sx: m.x - 18,
                            sy: m.y + 16,
                            tx: vp.x + 6,
                            ty: vp.y + 8,
                            arc: isFire ? 24 : 8,
                            t: 0,
                            dur: Math.max(0.24, Math.min(0.46, Math.abs(m.x - vp.x) / 560)),
                            kind: isFire ? 'fire' : 'arrow',
                            dmg: isFire ? 26 : 18,
                            target: frontVictim,
                            attacker: m,
                        });
                    }
                    continue;
                }
            }

            if (!blocker && m.kind === 'catapult_cart' && m.cartIntact && m.x <= this._cellPos(7, m.row).x + 12) {
                const backVictim = this._runtimePlants
                    .filter((p) => p.hp > 0 && p.gy === m.row && this._cellPos(p.gx, p.gy).x < m.x - 36)
                    .sort((a, b) => a.gx - b.gx)[0];
                if (backVictim) {
                    m.isMoving = false;
                    m.skillCd -= dt * (m.slowTimer > 0 ? 0.6 : 1.0);
                    if (m.skillCd > 0 && m.skillCd <= 0.55) {
                        m.rangedWindup = m.skillCd;
                    }
                    if (m.skillCd <= 0) {
                        m.skillCd = 3.0;
                        m.rangedWindup = 0;
                        m.biteAnim = 1;
                        AudioManager.inst.playSfx('wpn_cannon');
                        const vp = this._cellPos(backVictim.gx, backVictim.gy);
                        this._enemyShots.push({
                            sx: m.x - 12,
                            sy: m.y + 34,
                            tx: vp.x,
                            ty: vp.y + 12,
                            arc: 108,
                            t: 0,
                            dur: 0.56,
                            kind: 'boulder',
                            dmg: 44,
                            target: backVictim,
                            attacker: m,
                        });
                    }
                    continue;
                }
            }

            if (blocker) {
                if (m.kind === 'wall_jumper' && !m.hasJumped) {
                    m.hasJumped = true;
                    if (blocker.baseId === 'sky_bamboo' || blocker.baseId === 'purple_thunder_bamboo') {
                        blocker.hurtAnim = 1;
                        this._fxCircles.push({ x: m.x - 12, y: m.y + 22, r: 6, maxR: 34, color: new Color(252, 218, 102, 215), life: 0.25, maxLife: 0.25 });
                    } else {
                        m.jumpArcTimer = 0.56;
                        continue;
                    }
                }
                // 自爆火炭妖 / 发条自爆兵：若引信未被冰霜熄灭且未定身，贴脸引爆！
                if ((m.kind === 'bomb_ember' || m.kind === 'clock_bomb') && m.cartIntact) {
                    m.cartIntact = false;
                    m.hp = 0;
                    AudioManager.inst.playSfx('boom');
                    this._spawnVfxFlipbook('vfx_explode', m.x - 14, m.y + 8, 118, 22);
                    this._fxCircles.push({ x: m.x - 12, y: m.y, r: 14, maxR: 96, color: new Color(255, 118, 52, 220), life: 0.32, maxLife: 0.32 });
                    const blastDmg = m.kind === 'clock_bomb' ? 135 : 102;
                    for (const nearP of this._runtimePlants) {
                        if (nearP.hp > 0 && nearP.gy === m.row && Math.abs(this._cellPos(nearP.gx, nearP.gy).x - m.x) <= 78) {
                            this._damagePlant(nearP, blastDmg, m);
                        }
                    }
                    continue;
                }
                // 推车狂猪妖 / 星辉重骑首次猛烈冲撞！
                if ((m.kind === 'cart_boar' || m.kind === 'star_knight') && m.cartIntact) {
                    m.cartIntact = false;
                    m.speed *= 0.54;
                    AudioManager.inst.playSfx('boom');
                    this._spawnVfxFlipbook('vfx_explode', m.x - 18, m.y + 6, 86, 22);
                    this._damagePlant(blocker, m.kind === 'star_knight' ? 105 : 92, m);
                    continue;
                }

                m.biteCd -= dt;
                if (m.biteCd <= 0) {
                    const biteDmg =
                        m.kind === 'boss' ? 76 :
                        m.kind === 'elite' || m.kind === 'giant_carrier' ? 52 :
                        m.kind === 'golem' || m.kind === 'door_shield' || m.kind === 'frost_guard' || m.kind === 'coral_crab' ? 30 : 19;
                    const biteSfx =
                        m.kind === 'boss' || m.kind === 'elite' || m.kind === 'giant_carrier' || m.kind === 'golem' || m.kind === 'door_shield' || m.kind === 'frost_guard'
                            ? 'm_cleave'
                            : m.kind === 'pearl_jelly'
                              ? 'm_thunder'
                              : m.kind === 'venom_frog'
                                ? 'm_poison'
                                : m.kind === 'coral_crab' || m.kind === 'kelp_guard'
                                  ? 'm_water'
                                  : 'hit';
                    AudioManager.inst.playSfx(biteSfx);
                    this._damagePlant(blocker, biteDmg, m);
                    if (m.kind === 'pearl_jelly') {
                        blocker.stunnedTimer = Math.max(blocker.stunnedTimer, 0.95);
                    }
                    // 阶梯式近战啃咬频率：前期 0.80s -> 中期 0.74s -> 中后期 0.68s（稳步增加前排受压感）
                    m.biteCd = this._stageNum <= 10 ? 0.80 : this._stageNum <= 40 ? 0.74 : 0.68;
                    m.biteAnim = 1;
                }
            } else {
                const hasteMult = m.hasteTimer > 0 ? 1.30 : 1.0;
                const slowMult = m.slowTimer > 0 ? 0.52 : 1.0;
                const iceSlide =
                    this._iceRowSet.has(m.row) &&
                    (m.kind === 'cart_boar' || m.kind === 'catapult_cart' || m.kind === 'frost_guard' || m.kind === 'clock_bomb' || m.kind === 'star_knight')
                        ? 1.20
                        : 1.0;
                m.x -= m.speed * hasteMult * slowMult * iceSlide * dt;
                m.isMoving = true;
            }

            if (m.x <= MOWER_X + 34) {
                const mower = this._mowers.find((mw) => mw.row === m.row && mw.armed);
                if (mower) {
                    mower.armed = false;
                    mower.sweeping = true;
                    if (mower.boxNode?.isValid) {
                        const mop = mower.boxNode.getComponent(UIOpacity) ?? mower.boxNode.addComponent(UIOpacity);
                        mop.opacity = 115;
                    }
                    AudioManager.inst.playSfx('wpn_homing');
                    this._showBanner(`🗡️ 第 ${m.row + 1} 路【护坛飞剑匣】出鞘 · 剑气横荡整行！`, 2.6);
                    continue;
                }
            }

            if (m.x <= BREACH_X) {
                m.hp = 0;
                AudioManager.inst.playSfx('hit');
                this._altarHpBattle = Math.max(0, this._altarHpBattle - (m.kind === 'boss' ? 45 : m.kind === 'elite' ? 30 : 22));
                if (m.flying) this._leakedFlying += 1;
                else if (m.kind === 'wall_jumper' || m.kind === 'burrower' || m.kind === 'kelp_guard') this._leakedSpecial += 1;
                else this._leakedGround += 1;
            }
        }

        this._runtimePlants = this._runtimePlants.filter((p) => p.hp > 0);

        // 5. 全部 27 种守卫灵植技能运转（含六大地形：聚灵阵、夜雾驱散、玄冰导电径、太虚共鸣星坪！）
        const globalMoonBoost = this._hasGlobalPlant('fest_midautumn_osmanthus') ? 1.18 : 1.0;
        const nightMistActive = this._isNightMistActive();
        const mistCutX = this._cellPos(6, 0).x + 28;
        let starOccupiedCount = 0;
        if (this._starCellSet.size > 0) {
            for (const p of this._runtimePlants) {
                if (p.hp > 0 && this._starCellSet.has(this._key(p.gx, p.gy))) starOccupiedCount += 1;
            }
        }
        const starResonanceActive = starOccupiedCount >= 2;

        for (const p of this._runtimePlants) {
            if (p.hp <= 0 || p.stunnedTimer > 0) continue;
            const kCell = this._key(p.gx, p.gy);
            const pos = this._cellPos(p.gx, p.gy);
            const terr = this._terrain.get(kCell) ?? 'normal';
            const onStar = starResonanceActive && this._starCellSet.has(kCell);
            if (onStar && p.hp < p.maxHp) {
                p.hp = Math.min(p.maxHp, p.hp + 6 * dt);
            }
            const onIce = this._iceRowSet.has(p.gy);
            const activeId = p.topId ?? p.baseId;
            const isEcoPlant =
                activeId === 'spirit_tea' ||
                activeId === 'fest_lantern_fruit' ||
                activeId === 'fest_midautumn_osmanthus';
            // 谷雨灵茶光环仅加速周围战斗守卫，避免灵茶紧贴互刷产露导致阳光溢出！
            const teaBoost = !isEcoPlant && this._hasNeighborPlant(p.gx, p.gy, 'spirit_tea') ? 1.22 : 1.0;
            const lanternCrit = this._hasPlantIn3x3(p.gx, p.gy, 'fest_lantern_fruit') && Math.random() < 0.22 ? 1.5 : 1.0;
            const haste = (terr === 'leyline' ? 1.32 : 1.0) * (onStar ? 1.25 : 1.0) * teaBoost;
            const dmgMult = globalMoonBoost * lanternCrit * (onStar ? 1.15 : 1.0) * this._defenseMealDmgMult;

            const elevated = (p.baseId === 'sky_bamboo' || p.baseId === 'purple_thunder_bamboo') && !!p.topId;
            const shockPlatform = p.baseId === 'purple_thunder_bamboo' && !!p.topId;

            if (p.fuseMax > 0) {
                p.fuseTimer -= dt;
                if (p.fuseTimer <= 0) {
                    if (activeId === 'fest_spring_plum') {
                        AudioManager.inst.playSfx('boom');
                        this._spawnVfxFlipbook('vfx_explode', pos.x, pos.y + 8, 220, 20);
                        this._fxCircles.push({ x: pos.x, y: pos.y, r: 24, maxR: 175, color: new Color(255, 92, 58, 230), life: 0.38, maxLife: 0.38 });
                        for (const m of this._monsters) {
                            if (m.hp > 0 && Math.abs(m.row - p.gy) <= 1 && Math.abs(m.x - pos.x) <= CELL_W * 1.85) {
                                m.burrowed = false;
                                m.hp -= 420;
                                m.flashTimer = 0.18;
                            }
                        }
                    } else if (activeId === 'mystic_ice_lotus') {
                        AudioManager.inst.playSfx('wpn_frost');
                        this._spawnVfxFlipbook('vfx_ice', pos.x, pos.y + 8, 210, 18);
                        this._fxCircles.push({ x: pos.x, y: pos.y, r: 30, maxR: 620, color: new Color(138, 228, 255, 220), life: 0.48, maxLife: 0.48 });
                        for (const m of this._monsters) {
                            if (m.hp > 0) {
                                m.burrowed = false;
                                const frostBonus = m.kind === 'boss' && bossProfile.weakToFrost ? 2.2 : 1.0;
                                m.hp -= Math.round(55 * frostBonus);
                                m.stunTimer = Math.max(m.stunTimer, 4.0);
                                m.stunStyle = 'ice';
                                m.slowTimer = Math.max(m.slowTimer, 8.0);
                                m.flashTimer = 0.16;
                            }
                        }
                    }
                    if (p.topId) {
                        p.topId = null;
                        p.fuseMax = 0;
                        if (p.topSprNode?.isValid) p.topSprNode.destroy();
                        p.topSprNode = null;
                    } else {
                        p.hp = 0;
                        if (p.rootNode?.isValid) {
                            this._offNodeTreeEvents(p.rootNode);
                            p.rootNode.destroy();
                        }
                    }
                    continue;
                }
                continue;
            }

            if (p.baseId === 'purple_thunder_bamboo') {
                p.auxCd -= dt * haste;
                if (p.auxCd <= 0) {
                    const near = this._monsters.find((m) => m.hp > 0 && !m.burrowed && Math.abs(m.row - p.gy) <= 1 && Math.abs(m.x - pos.x) <= CELL_W * 2.2);
                    if (near) {
                        AudioManager.inst.playSfx('wpn_thunder');
                        near.submerged = false;
                        const iceConduct = onIce || this._iceRowSet.has(near.row) ? 1.25 : 1.0;
                        const tMult = (this._nightEvent.id === 'thunder' ? 1.35 : 1.0) * iceConduct;
                        near.hp -= Math.round(30 * tMult * dmgMult);
                        near.flashTimer = 0.14;
                        this._fxLines.push({ x1: pos.x, y1: pos.y + 28, x2: near.x, y2: near.y + 10, color: new Color(206, 146, 255, 240), width: 3.0, life: 0.18, maxLife: 0.18 });
                        this._spawnVfxFlipbook('vfx_thunder', near.x, near.y + 8, 68, 22);
                        p.auxCd = 2.2;
                    } else {
                        p.auxCd = 0.4;
                    }
                }
            }

            if (p.baseId === 'fest_chongyang_chrysanthemum') {
                p.auxCd -= dt;
                if (p.auxCd <= 0) {
                    p.auxCd = 6.5;
                    for (const ally of this._runtimePlants) {
                        if (ally.hp > 0 && Math.abs(ally.gx - p.gx) + Math.abs(ally.gy - p.gy) <= 1) {
                            ally.tempShieldHp = Math.min(90, ally.tempShieldHp + 45);
                        }
                    }
                    this._fxCircles.push({ x: pos.x, y: pos.y, r: 12, maxR: 92, color: new Color(255, 218, 92, 180), life: 0.34, maxLife: 0.34 });
                }
            }

            if (p.baseId === 'spirit_tea' || p.topId === 'spirit_tea') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const val = this._nightEvent.id === 'mist_rush' ? 35 : 25;
                    this._spawnSpiritDew(pos.x + 12, pos.y + 18, pos.y - 14, prepDew ? Math.round(val * 0.4) : val);
                    p.cd = this._timedEconomy ? 12 : 11.5;
                    p.actionAnim = 1;
                    this._fxCircles.push({ x: pos.x, y: pos.y + 6, r: 8, maxR: 34, color: new Color(252, 232, 128, 165), life: 0.28, maxLife: 0.28 });
                }
            }
            if (p.baseId === 'fest_lantern_fruit' || p.topId === 'fest_lantern_fruit') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const val = this._nightEvent.id === 'mist_rush' ? 65 : 50;
                    this._spawnSpiritDew(pos.x + 14, pos.y + 20, pos.y - 14, prepDew ? Math.round(val * 0.4) : val);
                    p.cd = 13.5;
                    p.actionAnim = 1;
                    this._fxCircles.push({ x: pos.x, y: pos.y + 6, r: 10, maxR: 46, color: new Color(255, 188, 92, 185), life: 0.32, maxLife: 0.32 });
                }
            }
            if (p.baseId === 'fest_midautumn_osmanthus') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    this._spawnSpiritDew(pos.x, pos.y + 26, pos.y - 12, prepDew ? 10 : 25);
                    p.cd = 14.5;
                    p.actionAnim = 1;
                    this._fxCircles.push({ x: pos.x, y: pos.y + 8, r: 14, maxR: 110, color: new Color(255, 232, 146, 155), life: 0.4, maxLife: 0.4 });
                }
            }

            if (activeId === 'qingming_mugwort') {
                for (const m of this._monsters) {
                    if (m.hp > 0 && m.burrowed && Math.abs(m.row - p.gy) <= 1 && Math.abs(m.x - pos.x) <= CELL_W * 2.2) {
                        m.burrowed = false;
                        this._fxCircles.push({ x: m.x, y: m.y, r: 8, maxR: 36, color: new Color(126, 236, 168, 210), life: 0.3, maxLife: 0.3 });
                    }
                }
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    p.cd = 2.4;
                    let healed = false;
                    for (const ally of this._runtimePlants) {
                        if (ally.hp > 0 && ally.hp < ally.maxHp && Math.abs(ally.gx - p.gx) <= 1 && Math.abs(ally.gy - p.gy) <= 1) {
                            ally.hp = Math.min(ally.maxHp, ally.hp + 24);
                            healed = true;
                        }
                    }
                    if (healed) {
                        p.actionAnim = 1;
                        this._spawnVfxFlipbook('vfx_heal', pos.x, pos.y + 6, 76, 18);
                        this._fxCircles.push({ x: pos.x, y: pos.y, r: 12, maxR: 115, color: new Color(118, 238, 158, 175), life: 0.34, maxLife: 0.34 });
                    }
                }
            }

            if (activeId === 'fest_qingming_jade_ai') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const hasRowThreat = this._monsters.some((m) => m.hp > 0 && m.row === p.gy);
                    const hasRowHurt = this._runtimePlants.some((a) => a.hp > 0 && a.gy === p.gy && a.hp < a.maxHp);
                    if (hasRowThreat || hasRowHurt) {
                        p.cd = 6.2;
                        p.actionAnim = 1;
                        for (const ally of this._runtimePlants) {
                            if (ally.hp > 0 && ally.gy === p.gy) ally.hp = Math.min(ally.maxHp, ally.hp + 38);
                        }
                        for (const m of this._monsters) {
                            if (m.hp > 0 && m.row === p.gy && m.x >= pos.x - 20) {
                                m.burrowed = false;
                                m.hp -= Math.round(24 * dmgMult);
                                if (!(m.kind === 'boss' && bossProfile.knockbackImmune)) {
                                    m.x = Math.min(SPAWN_X, m.x + 36);
                                }
                            }
                        }
                        this._spawnLinearProjectile('lotus_shell', pos.x + 20, pos.y + 10, 560, 0, p.gy, Math.round(18 * dmgMult), false, true, false, false, 6, 'fx_proj_ink_wave', 68, 34);
                    } else {
                        p.cd = 0.5;
                    }
                }
            }

            if (activeId === 'thunder_potato') {
                if (p.regrowTimer > 0) {
                    p.regrowTimer = Math.max(0, p.regrowTimer - dt);
                    if (p.regrowTimer <= 0) {
                        if (p.baseSprNode?.isValid) p.baseSprNode.active = true;
                        if (p.sproutSprNode?.isValid) p.sproutSprNode.active = false;
                        p.actionAnim = 1;
                        this._fxCircles.push({ x: pos.x, y: pos.y, r: 6, maxR: 32, color: new Color(255, 212, 108, 190), life: 0.24, maxLife: 0.24 });
                    }
                } else {
                    const trigger = this._monsters.find((m) => m.hp > 0 && !m.flying && m.row === p.gy && Math.abs(m.x - pos.x) < 42);
                    if (trigger) {
                        const fireBoost = this._hasCrossRowTorchInFront(p.gy, 0) ? 1.3 : 1.0;
                        AudioManager.inst.playSfx('boom');
                        this._spawnVfxFlipbook('vfx_explode', pos.x, pos.y + 6, 154, 20);
                        this._fxCircles.push({ x: pos.x, y: pos.y, r: 16, maxR: 112, color: new Color(252, 132, 52, 195), life: 0.32, maxLife: 0.32 });
                        for (const m of this._monsters) {
                            if (m.hp > 0 && !m.flying && Math.hypot(m.x - pos.x, m.y - pos.y) <= 112) {
                                m.burrowed = false;
                                m.hp -= Math.round(125 * fireBoost * dmgMult);
                                m.flashTimer = 0.15;
                                if (!(m.kind === 'boss' && bossProfile.knockbackImmune)) m.x += 26;
                                if (fireBoost > 1) m.burnTimer = 3.0;
                            }
                        }
                        p.regrowMax = this._nightEvent.id === 'burrow_tide' ? 5.0 : 8.5;
                        p.regrowTimer = p.regrowMax;
                        if (p.baseSprNode?.isValid) p.baseSprNode.active = false;
                        if (p.sproutSprNode?.isValid) p.sproutSprNode.active = true;
                    }
                }
            }

            if (p.baseId === 'water_lotus') {
                for (const m of this._monsters) {
                    if (m.hp > 0 && m.row === p.gy && Math.abs(m.x - pos.x) < 96) m.slowTimer = Math.max(m.slowTimer, 0.6);
                }
            }
            if (activeId === 'frost_melon') {
                for (const m of this._monsters) {
                    if (m.hp > 0 && Math.hypot(m.x - pos.x, m.y - pos.y) <= CELL_W * 2.4) {
                        m.slowTimer = Math.max(m.slowTimer, 0.9);
                    }
                }
                if (terr === 'water' || this._hasNeighborPlant(p.gx, p.gy, 'water_lotus')) {
                    p.cd -= dt * haste;
                    if (p.cd <= 0) {
                        const inRange = this._monsters.filter((m) => m.hp > 0 && Math.hypot(m.x - pos.x, m.y - pos.y) <= CELL_W * 2.2);
                        if (inRange.length > 0) {
                            AudioManager.inst.playSfx('wpn_frost');
                            p.cd = 5.5;
                            p.actionAnim = 1;
                            this._spawnVfxFlipbook('vfx_ice', pos.x, pos.y + 6, 128, 20);
                            this._fxCircles.push({ x: pos.x, y: pos.y, r: 14, maxR: 185, color: new Color(138, 228, 255, 205), life: 0.34, maxLife: 0.34 });
                            for (const m of inRange) {
                                const fMult = m.kind === 'boss' && bossProfile.weakToFrost ? 2.0 : 1.0;
                                m.hp -= Math.round(24 * dmgMult * fMult);
                                m.stunTimer = Math.max(m.stunTimer, 1.5);
                                m.stunStyle = 'ice';
                            }
                        } else {
                            p.cd = 0.5;
                        }
                    }
                }
            }

            // 七夕鹊桥星藤：直接扎爆推车狂猪妖/投石机关车木轮并折断星辉重骑冲锋！
            if (p.baseId === 'fest_qixi_star_vine') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const stepped = this._monsters.filter((m) => m.hp > 0 && !m.flying && m.row === p.gy && Math.abs(m.x - pos.x) <= 46);
                    if (stepped.length > 0) {
                        p.cd = 0.85;
                        p.actionAnim = 1;
                        this._fxCircles.push({ x: pos.x, y: pos.y - 8, r: 8, maxR: 40, color: new Color(198, 146, 255, 195), life: 0.22, maxLife: 0.22 });
                        for (const m of stepped) {
                            m.burrowed = false;
                            if ((m.kind === 'cart_boar' || m.kind === 'star_knight' || m.kind === 'catapult_cart') && m.cartIntact) {
                                m.cartIntact = false;
                                m.speed *= 0.50;
                                m.hp -= Math.round(95 * dmgMult);
                                m.stunTimer = Math.max(m.stunTimer, 1.3);
                                m.stunStyle = 'vine';
                                this._spawnVfxFlipbook('vfx_explode', m.x, m.y, 76, 22);
                            } else {
                                m.hp -= Math.round(24 * dmgMult);
                                if (Math.random() < 0.26) {
                                    m.stunTimer = Math.max(m.stunTimer, 1.15);
                                    m.stunStyle = 'vine';
                                }
                            }
                            m.flashTimer = 0.12;
                        }
                    } else {
                        p.cd = 0.15;
                    }
                }
            }

            if (activeId === 'cloud_bamboo_shoot') {
                const fireWatchtowerShot = (): boolean => {
                    const sy = pos.y + 42;
                    // V9 穿云哨塔核心机制 1：优先跨 3 行（本行及上下相邻行）防空拦截空中妖物，触发 1.5x 对空暴击！
                    const airTarget = this._monsters
                        .filter(
                            (m) =>
                                m.hp > 0 &&
                                m.flying &&
                                !m.burrowed &&
                                Math.abs(m.row - p.gy) <= 1 &&
                                m.x > pos.x - 24 &&
                                m.x - pos.x <= 9.2 * CELL_W
                        )
                        .sort((a, b) => a.x - b.x)[0];
                    if (airTarget) {
                        const tx = airTarget.x;
                        const ty = airTarget.y + 20;
                        const dx = tx - (pos.x + 20);
                        const dy = ty - sy;
                        const dist = Math.max(1, Math.hypot(dx, dy));
                        const spd = 560;
                        const airDmg = Math.round(22 * 1.5 * dmgMult);
                        this._spawnLinearProjectile(
                            'arrow',
                            pos.x + 20,
                            sy,
                            (dx / dist) * spd,
                            (dy / dist) * spd,
                            -1,
                            airDmg,
                            false,
                            true,
                            false,
                            shockPlatform,
                            1,
                            'fx_proj_bamboo_arrow',
                            48,
                            48
                        );
                        return true;
                    }
                    // V9 穿云哨塔核心机制 2：全行 9 格无死角视野 + 越过焦岩 + 透视夜雾连射！
                    const groundTarget = this._monsters.find(
                        (m) =>
                            m.hp > 0 &&
                            !m.burrowed &&
                            !m.submerged &&
                            m.row === p.gy &&
                            m.x > pos.x - 6 &&
                            m.x - pos.x <= 9.2 * CELL_W
                    );
                    if (groundTarget) {
                        this._spawnLinearProjectile(
                            'arrow',
                            pos.x + 22,
                            sy,
                            540,
                            0,
                            p.gy,
                            Math.round(22 * dmgMult),
                            false,
                            true,
                            false,
                            shockPlatform,
                            1,
                            'fx_proj_bamboo_arrow',
                            48,
                            48
                        );
                        return true;
                    }
                    return false;
                };

                // 穿云哨塔双发连矢第二箭
                if (elevated && p.burstRem > 0) {
                    p.burstTimer -= dt;
                    if (p.burstTimer <= 0) {
                        p.burstRem -= 1;
                        p.burstTimer = 0.13;
                        if (fireWatchtowerShot()) {
                            AudioManager.inst.playSfx(shockPlatform ? 'wpn_thunder' : 'wpn_bow');
                            p.actionAnim = 1;
                        }
                    }
                }

                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    if (elevated) {
                        if (fireWatchtowerShot()) {
                            AudioManager.inst.playSfx(shockPlatform ? 'wpn_thunder' : 'wpn_bow');
                            p.actionAnim = 1;
                            p.cd = 1.15;
                            p.burstRem = 1;
                            p.burstTimer = 0.13;
                        } else {
                            p.cd = 0.16;
                        }
                    } else {
                        const target = this._monsters.find(
                            (m) =>
                                m.hp > 0 &&
                                !m.burrowed &&
                                !m.submerged &&
                                !m.flying &&
                                (!nightMistActive || m.x <= mistCutX) &&
                                m.row === p.gy &&
                                m.x > pos.x - 6 &&
                                m.x - pos.x <= 7.2 * CELL_W
                        );
                        if (target) {
                            AudioManager.inst.playSfx('wpn_bow');
                            p.actionAnim = 1;
                            p.cd = 1.10;
                            this._spawnLinearProjectile('arrow', pos.x + 22, pos.y + 12, 510, 0, p.gy, Math.round(24 * dmgMult), false, false, false, false, 1, 'fx_proj_bamboo_arrow', 46, 46);
                        } else {
                            p.cd = 0.18;
                        }
                    }
                }
            }

            if (activeId === 'peanut') {
                if (p.burstRem > 0) {
                    p.burstTimer -= dt;
                    if (p.burstTimer <= 0) {
                        p.burstRem -= 1;
                        p.burstTimer = 0.15;
                        p.actionAnim = 1;
                        const sy = pos.y + (elevated ? 36 : 10);
                        this._spawnLinearProjectile('peanut', pos.x + 24, sy, 480, 0, p.gy, Math.round(18 * dmgMult), false, elevated, false, shockPlatform, 1, 'fx_proj_popcorn', 32, 22);
                    }
                }
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const target = this._monsters.find(
                        (m) =>
                            m.hp > 0 &&
                            !m.burrowed &&
                            !m.submerged &&
                            (!m.flying || elevated) &&
                            (!nightMistActive || elevated || m.x <= mistCutX) &&
                            m.row === p.gy &&
                            m.x > pos.x - 6 &&
                            m.x - pos.x <= 7.2 * CELL_W
                    );
                    if (target) {
                        AudioManager.inst.playSfx('shoot');
                        p.cd = 1.32;
                        p.burstRem = 1;
                        p.burstTimer = 0.15;
                        p.actionAnim = 1;
                        const sy = pos.y + (elevated ? 36 : 10);
                        this._spawnLinearProjectile('peanut', pos.x + 24, sy, 480, 0, p.gy, Math.round(18 * dmgMult), false, elevated, false, shockPlatform, 1, 'fx_proj_popcorn', 32, 22);
                    } else {
                        p.cd = 0.2;
                    }
                }
            }

            if (activeId === 'jade_lotus_root') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const target = this._monsters.find((m) => m.hp > 0 && !m.burrowed && (!m.flying || elevated) && m.row === p.gy && m.x > pos.x - 6 && m.x - pos.x <= 7.8 * CELL_W);
                    if (target) {
                        AudioManager.inst.playSfx('wpn_lotus');
                        p.cd = 1.85;
                        p.actionAnim = 1;
                        const sy = pos.y + (elevated ? 34 : 10);
                        this._spawnLinearProjectile('lotus_shell', pos.x + 26, sy, 460, 0, p.gy, Math.round(36 * dmgMult), false, elevated, false, shockPlatform, 3, 'fx_proj_lotus', 52, 22);
                    } else {
                        p.cd = 0.22;
                    }
                }
            }

            if (activeId === 'venom_mushroom') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const victims = this._monsters.filter((m) => m.hp > 0 && !m.burrowed && (!m.flying || elevated) && m.row === p.gy && m.x >= pos.x - 8 && m.x <= pos.x + CELL_W * 3.5);
                    if (victims.length > 0) {
                        AudioManager.inst.playSfx('m_poison');
                        p.cd = 1.45;
                        p.actionAnim = 1;
                        this._spawnVfxFlipbook('vfx_poison', pos.x + 92, pos.y + 8, 96, 20);
                        this._fxLines.push({ x1: pos.x + 20, y1: pos.y + 8, x2: pos.x + CELL_W * 3.2, y2: pos.y + 8, color: new Color(178, 96, 242, 165), width: 14, life: 0.22, maxLife: 0.22 });
                        for (const m of victims) {
                            m.hp -= Math.round(22 * dmgMult);
                            m.poisonTimer = Math.max(m.poisonTimer, 4.0);
                            m.flashTimer = 0.12;
                        }
                    } else {
                        p.cd = 0.2;
                    }
                }
            }

            if (activeId === 'thunder_grass') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const wet = terr === 'water' || this._hasNeighborPlant(p.gx, p.gy, 'water_lotus');
                    const maxTargets = (wet ? 3 : 1) + (onIce ? 1 : 0);
                    const cands = this._monsters
                        .filter((m) => m.hp > 0 && !m.burrowed && Math.hypot(m.x - pos.x, m.y - pos.y) <= 4.3 * CELL_W)
                        .sort((a, b) => a.x - b.x)
                        .slice(0, maxTargets);
                    if (cands.length > 0) {
                        AudioManager.inst.playSfx('wpn_thunder');
                        p.actionAnim = 1;
                        const tMult = (this._nightEvent.id === 'thunder' ? 1.35 : 1.0) * (wet ? 1.35 : 1.0) * (onIce ? 1.25 : 1.0);
                        let prevX = pos.x;
                        let prevY = pos.y + (elevated ? 40 : 20);
                        for (const [index, t] of cands.entries()) {
                            t.submerged = false;
                            const rowIceBonus = !onIce && this._iceRowSet.has(t.row) ? 1.25 : 1.0;
                            const chainMult = wet && index > 0 ? 0.80 : 1;
                            t.hp -= Math.round(34 * tMult * rowIceBonus * dmgMult * chainMult);
                            t.flashTimer = 0.15;
                            this._fxLines.push({ x1: prevX, y1: prevY, x2: t.x, y2: t.y + (t.flying ? 20 : 6), color: new Color(152, 224, 255, 240), width: 3.2, life: 0.18, maxLife: 0.18 });
                            this._spawnVfxFlipbook('vfx_thunder', t.x, t.y + 8, 72, 22);
                            prevX = t.x;
                            prevY = t.y + 6;
                        }
                        p.cd = 1.75;
                    } else {
                        p.cd = 0.2;
                    }
                }
            }

            if (activeId === 'golden_corn') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const rowMobs = this._monsters.filter((m) => m.hp > 0 && !m.burrowed && (!m.flying || elevated) && m.row === p.gy && m.x > pos.x);
                    // 优先锁定后排摇铃催雾巫，其次打最前排！
                    const target = rowMobs.find((m) => m.kind === 'bell_shaman') ?? rowMobs.sort((a, b) => a.x - b.x)[0];
                    if (target) {
                        AudioManager.inst.playSfx('wpn_popcorn');
                        p.cd = 1.65;
                        p.actionAnim = 1;
                        const isButter = Math.random() < 0.28;
                        const leadX = Math.max(pos.x + 24, target.x - target.speed * 0.42);
                        this._spawnLobProjectile(
                            isButter ? 'butter_lob' : 'corn_lob',
                            pos.x + 8,
                            pos.y + (elevated ? 44 : 26),
                            leadX,
                            target.y + 8,
                            74,
                            0.58,
                            p.gy,
                            Math.round((isButter ? 40 : 20) * dmgMult),
                            false,
                            elevated,
                            'fx_proj_popcorn',
                            isButter ? 44 : 30,
                            isButter ? 34 : 22
                        );
                    } else {
                        p.cd = 0.2;
                    }
                }
            }

            if (activeId === 'frost_plum') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const rowMobs = this._monsters.filter((m) => m.hp > 0 && !m.burrowed && m.row === p.gy && m.x > pos.x);
                    const target = rowMobs.find((m) => m.kind === 'bell_shaman') ?? rowMobs.sort((a, b) => a.x - b.x)[0];
                    if (target) {
                        AudioManager.inst.playSfx('wpn_frost');
                        p.cd = 2.1;
                        p.actionAnim = 1;
                        const leadX = Math.max(pos.x + 24, target.x - target.speed * 0.45);
                        this._spawnLobProjectile(
                            'plum_lob',
                            pos.x + 10,
                            pos.y + (elevated ? 44 : 26),
                            leadX,
                            target.y + (target.flying ? 20 : 8),
                            86,
                            0.62,
                            p.gy,
                            Math.round(42 * dmgMult),
                            true,
                            true,
                            'fx_proj_frost',
                            46,
                            22
                        );
                    } else {
                        p.cd = 0.22;
                    }
                }
            }

            if (activeId === 'taixu_star_orchid') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const anyNear = this._monsters.some((m) => m.hp > 0 && !m.burrowed && Math.hypot(m.x - pos.x, m.y - pos.y) <= 6.2 * CELL_W);
                    if (anyNear) {
                        AudioManager.inst.playSfx('wpn_starstaff');
                        p.cd = 1.65;
                        p.actionAnim = 1;
                        const sy = pos.y + (elevated ? 34 : 12);
                        for (const deg of [0, 26, -26, 72, -72]) {
                            const rad = (deg * Math.PI) / 180;
                            this._spawnLinearProjectile('star', pos.x + 12, sy, Math.cos(rad) * 440, Math.sin(rad) * 440, -1, Math.round(24 * dmgMult), false, true, false, shockPlatform, 1, 'fx_star_beam', 42, 20);
                        }
                    } else {
                        p.cd = 0.22;
                    }
                }
            }

            if (activeId === 'fest_dragon_calamus') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const target = this._monsters
                        .filter((m) => m.hp > 0 && !m.burrowed)
                        .sort((a, b) => (b.flying ? 1 : 0) - (a.flying ? 1 : 0) || a.x - b.x)[0];
                    if (target) {
                        AudioManager.inst.playSfx('wpn_homing');
                        p.cd = 1.12;
                        p.actionAnim = 1;
                        this._spawnLinearProjectile('homing_dart', pos.x + 18, pos.y + (elevated ? 36 : 16), 460, 0, -1, Math.round(26 * dmgMult), false, true, false, shockPlatform, 1, 'fx_proj_bamboo_arrow', 40, 40);
                    } else {
                        p.cd = 0.2;
                    }
                }
            }

            if (activeId === 'fest_christmas_pine') {
                p.cd -= dt * haste;
                if (p.cd <= 0) {
                    const target = this._monsters
                        .filter((m) => m.hp > 0 && !m.burrowed)
                        .sort((a, b) => b.hp - a.hp || a.x - b.x)[0];
                    if (target) {
                        AudioManager.inst.playSfx('wpn_cannon');
                        p.cd = 2.75;
                        p.actionAnim = 1;
                        const leadX = Math.max(-360, target.x - target.speed * 0.5);
                        this._spawnLobProjectile('pine_artillery', pos.x, pos.y + 42, leadX, target.y + 8, 125, 0.68, target.row, Math.round(85 * dmgMult), true, true, 'def_spirit_dew', 46, 46);
                    } else {
                        p.cd = 0.25;
                    }
                }
            }
        }

        this._stepProjectiles(dt, bossProfile);
        for (const m of this._monsters) {
            if (m.hp <= 0 && m.kind === 'dew_thief' && m.x > BREACH_X + 12) {
                this._spawnSpiritDew(m.x, m.y + 20, m.y - 8, 50);
                this._fxCircles.push({ x: m.x, y: m.y + 6, r: 8, maxR: 42, color: new Color(255, 232, 118, 220), life: 0.3, maxLife: 0.3 });
            }
        }
        this._monsters = this._monsters.filter((m) => m.hp > 0);

        if (this._altarHpBattle <= 0) {
            this._finishBattle(false);
            return;
        }
        if (this._prepTimer <= 0 && this._intermitTimer <= 0 && this._wave > 0 && this._spawnQueue.length === 0 && this._thrownImps.length === 0 && this._monsters.length === 0) {
            if (this._battleMode === 'endless') {
                const appE = GameApp.inst;
                if (appE?.ready && this._wave > (appE.saveData.defense.endlessBestWave ?? 0)) {
                    appE.saveData.defense.endlessBestWave = this._wave;
                    appE.persist('endless_best');
                }
                if (this._wave % 3 === 0) {
                    this._spiritEnergy = Math.min(999, this._spiritEnergy + 120);
                    this._endlessRewardGold += 60;
                    this._endlessRewardIron += 1;
                    this._intermitTimer = 8.5;
                    AudioManager.inst.playSfx('coin');
                    this._showBanner(`♾ 守住第 ${this._wave} 波！补给 +120 灵露 · 累积赏赐 +60金 +1玄铁（休整 8 秒）`, 4.0);
                } else {
                    this._intermitTimer = 3.0;
                }
            } else if (this._wave < this._maxWaves) {
                this._intermitTimer = this._mainline?.wavePlans?.[this._wave]?.restBefore ?? 3.2;
            } else {
                this._finishBattle(true);
            }
        }
    }

    private _damagePlant(p: RuntimePlant, dmg: number, attacker: LaneMonster): void {
        p.hurtAnim = 1;
        const pPos = this._cellPos(p.gx, p.gy);
        this._fxCircles.push({ x: pPos.x + (Math.random() - 0.5) * 12, y: pPos.y + 4, r: 5, maxR: 28, color: new Color(156, 238, 128, 215), life: 0.20, maxLife: 0.20 });
        const bossProfile = this._getBossProfileForStage(this._stageNum);

        if (p.baseId === 'fest_chongyang_chrysanthemum' || p.topId === 'fest_chongyang_chrysanthemum') {
            attacker.hp -= 26;
            attacker.flashTimer = 0.14;
            if (!(attacker.kind === 'boss' && bossProfile.knockbackImmune)) {
                attacker.x = Math.min(SPAWN_X, attacker.x + 18);
            }
        }

        let rem = dmg;
        if (p.tempShieldHp > 0) {
            const absorb = Math.min(p.tempShieldHp, rem);
            p.tempShieldHp -= absorb;
            rem -= absorb;
        }
        if (rem > 0 && p.shellHp > 0) {
            const absorb = Math.min(p.shellHp, rem);
            p.shellHp -= absorb;
            rem -= absorb;
            if (p.shellHp <= 0) {
                p.shellHp = 0;
                p.shellMaxHp = 0;
                if (p.shellSprNode?.isValid) p.shellSprNode.destroy();
                p.shellSprNode = null;
                if (p.baseId === 'golden_pumpkin') p.hp = 0;
            }
        }
        if (rem > 0) p.hp -= rem;
        if (p.hp <= 0 && p.rootNode?.isValid) {
            this._offNodeTreeEvents(p.rootNode);
            p.rootNode.destroy();
        }
    }

    private _spawnLinearProjectile(
        style: DefenseProj['style'],
        x: number,
        y: number,
        vx: number,
        vy: number,
        row: number,
        dmg: number,
        isFrost: boolean,
        canHitAir: boolean,
        ignited: boolean,
        shockBonus: boolean,
        pierceLeft: number,
        artKey: string,
        w: number,
        h: number
    ): void {
        const pn = this._uiNode('Proj', this._projLayer);
        pn.setPosition(x, y, 0);
        pn.angle = (Math.atan2(vy, vx) * 180) / Math.PI;
        ArtLoader.applySprite(pn, artKey, w, h);
        this._projectiles.push({
            id: this._nextUid++,
            style,
            x,
            y,
            vx,
            vy,
            startX: x,
            startY: y,
            targetX: x,
            targetY: y,
            arcHeight: 0,
            flightT: 0,
            flightDur: 0,
            row,
            dmg,
            isFrost,
            canHitAir,
            ignited,
            shockBonus,
            pierceLeft,
            hitIds: new Set(),
            life: 2.8,
            node: pn,
        });
    }

    private _spawnLobProjectile(
        style: DefenseProj['style'],
        sx: number,
        sy: number,
        tx: number,
        ty: number,
        arcHeight: number,
        flightDur: number,
        row: number,
        dmg: number,
        isFrost: boolean,
        canHitAir: boolean,
        artKey: string,
        w: number,
        h: number
    ): void {
        const pn = this._uiNode('LobProj', this._projLayer);
        pn.setPosition(sx, sy, 0);
        ArtLoader.applySprite(pn, artKey, w, h);
        this._projectiles.push({
            id: this._nextUid++,
            style,
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            startX: sx,
            startY: sy,
            targetX: tx,
            targetY: ty,
            arcHeight,
            flightT: 0,
            flightDur,
            row,
            dmg,
            isFrost,
            canHitAir,
            ignited: false,
            shockBonus: false,
            pierceLeft: 1,
            hitIds: new Set(),
            life: flightDur + 0.2,
            node: pn,
        });
    }

    private _stepProjectiles(dt: number, bossProfile: BossStageProfile): void {
        const kept: DefenseProj[] = [];

        for (const pr of this._projectiles) {
            if (!pr.node?.isValid) continue;

            if (pr.flightDur > 0) {
                pr.flightT += dt;
                const u = Math.min(1, pr.flightT / pr.flightDur);
                pr.x = pr.startX + (pr.targetX - pr.startX) * u;
                pr.y = pr.startY + (pr.targetY - pr.startY) * u + Math.sin(u * Math.PI) * pr.arcHeight;
                pr.node.setPosition(pr.x, pr.y, 0);
                pr.node.angle = (1 - 2 * u) * 32;

                if (u >= 1) {
                    if (pr.style === 'corn_lob' || pr.style === 'butter_lob') {
                        const hit = this._monsters.find((m) => m.hp > 0 && !m.burrowed && (!m.flying || pr.canHitAir) && Math.hypot(m.x - pr.x, m.y - pr.targetY) <= 56);
                        if (hit) {
                            hit.submerged = false;
                            hit.hp -= this._applyMonsterArmor(hit, pr.dmg, true, false, false, bossProfile);
                            hit.flashTimer = 0.14;
                            if (pr.style === 'butter_lob') {
                                hit.stunTimer = Math.max(hit.stunTimer, 2.8);
                                hit.stunStyle = 'butter';
                                this._fxCircles.push({ x: hit.x, y: hit.y + 18, r: 6, maxR: 32, color: new Color(255, 224, 92, 220), life: 0.28, maxLife: 0.28 });
                            }
                        }
                    } else if (pr.style === 'plum_lob') {
                        this._spawnVfxFlipbook('vfx_ice', pr.x, pr.targetY, 108, 20);
                        this._fxCircles.push({ x: pr.x, y: pr.targetY, r: 12, maxR: 120, color: new Color(138, 226, 255, 210), life: 0.3, maxLife: 0.3 });
                        for (const m of this._monsters) {
                            if (m.hp > 0 && !m.burrowed && Math.hypot(m.x - pr.x, m.y - pr.targetY) <= 120) {
                                m.submerged = false;
                                m.hp -= this._applyMonsterArmor(m, pr.dmg, true, true, false, bossProfile);
                                m.slowTimer = Math.max(m.slowTimer, 3.6);
                                m.flashTimer = 0.14;
                            }
                        }
                    } else if (pr.style === 'pine_artillery') {
                        AudioManager.inst.playSfx('boom');
                        this._spawnVfxFlipbook('vfx_star', pr.x, pr.targetY + 8, 146, 20);
                        this._fxCircles.push({ x: pr.x, y: pr.targetY, r: 18, maxR: 148, color: new Color(255, 234, 128, 225), life: 0.36, maxLife: 0.36 });
                        for (const m of this._monsters) {
                            if (m.hp > 0 && !m.burrowed && Math.hypot(m.x - pr.x, m.y - pr.targetY) <= 148) {
                                m.submerged = false;
                                m.hp -= this._applyMonsterArmor(m, pr.dmg, true, true, false, bossProfile);
                                m.slowTimer = Math.max(m.slowTimer, 3.2);
                                m.flashTimer = 0.16;
                            }
                        }
                    }
                    pr.node.destroy();
                } else {
                    kept.push(pr);
                }
                continue;
            }

            if (pr.style === 'homing_dart') {
                const target = this._monsters
                    .filter((m) => m.hp > 0 && !m.burrowed)
                    .sort((a, b) => (b.flying ? 1 : 0) - (a.flying ? 1 : 0) || Math.hypot(a.x - pr.x, a.y - pr.y) - Math.hypot(b.x - pr.x, b.y - pr.y))[0];
                if (target) {
                    const ty = target.y + (target.flying ? 20 : 8);
                    const dx = target.x - pr.x;
                    const dy = ty - pr.y;
                    const d = Math.max(1, Math.hypot(dx, dy));
                    const spd = 490;
                    pr.vx = pr.vx * 0.82 + (dx / d) * spd * 0.18;
                    pr.vy = pr.vy * 0.82 + (dy / d) * spd * 0.18;
                    const vLen = Math.max(1, Math.hypot(pr.vx, pr.vy));
                    pr.vx = (pr.vx / vLen) * spd;
                    pr.vy = (pr.vy / vLen) * spd;
                }
            }

            pr.x += pr.vx * dt;
            pr.y += pr.vy * dt;
            pr.life -= dt;
            pr.node.setPosition(pr.x, pr.y, 0);
            pr.node.angle = (Math.atan2(pr.vy, pr.vx) * 180) / Math.PI;

            if (pr.life <= 0 || pr.x > SPAWN_X + 70 || pr.x < -650 || pr.y > 370 || pr.y < -370) {
                pr.node.destroy();
                continue;
            }

            if (!pr.ignited && (pr.style === 'arrow' || pr.style === 'peanut' || pr.style === 'lotus_shell') && pr.row >= 0) {
                const torch = this._runtimePlants.find(
                    (p) =>
                        p.hp > 0 &&
                        (p.baseId === 'flame_pepper' || p.topId === 'flame_pepper') &&
                        Math.abs(p.gy - pr.row) <= 1 &&
                        Math.abs(this._cellPos(p.gx, p.gy).x - pr.x) < 26
                );
                if (torch) {
                    pr.ignited = true;
                    pr.dmg = Math.round(pr.dmg * 1.38);
                    AudioManager.inst.playSfx('m_fire');
                    this._destroyChildrenSafe(pr.node);
                    ArtLoader.applySprite(pr.node, 'fx_proj_fire', 54, 22);
                }
            }

            if (pr.row >= 0 && !pr.canHitAir && (pr.style === 'arrow' || pr.style === 'peanut')) {
                const gxAt = Math.round((pr.x - ORIGIN_X) / CELL_W);
                if (gxAt >= 0 && gxAt < COLS && this._terrain.get(this._key(gxAt, pr.row)) === 'rock') {
                    this._fxCircles.push({ x: pr.x, y: pr.y, r: 4, maxR: 18, color: new Color(210, 198, 178, 165), life: 0.16, maxLife: 0.16 });
                    pr.node.destroy();
                    continue;
                }
            }

            const hit = this._monsters.find((m) => {
                if (m.hp <= 0 || m.burrowed || pr.hitIds.has(m.id)) return false;
                if (m.submerged && (pr.style === 'arrow' || pr.style === 'peanut') && !pr.ignited) return false;
                if (m.flying && !pr.canHitAir) return false;
                if (pr.row >= 0) return m.row === pr.row && Math.abs(m.x - pr.x) < 30;
                const my = m.y + (m.flying ? 20 : 8);
                return Math.hypot(m.x - pr.x, my - pr.y) < 32;
            });

            if (hit) {
                pr.hitIds.add(hit.id);
                if (pr.style === 'homing_dart' || pr.style === 'star') hit.submerged = false;
                const shockExtra = pr.shockBonus ? Math.round(pr.dmg * 0.28) : 0;
                const bypassShield = pr.ignited || pr.style === 'lotus_shell' || pr.style === 'homing_dart' || pr.style === 'star';
                const finalDmg = this._applyMonsterArmor(hit, pr.dmg + shockExtra, bypassShield, pr.isFrost, pr.ignited, bossProfile);
                hit.hp -= finalDmg;
                hit.flashTimer = 0.12;
                if (pr.shockBonus) {
                    this._spawnVfxFlipbook('vfx_thunder', hit.x, hit.y + 10, 48, 24);
                    // V9 紫霄雷羽哨塔链状闪电：命中后自动弹射至多 2 只附近妖物（冰径/水路导电翻倍！）
                    const onConductive =
                        this._iceRowSet.has(hit.row) ||
                        (this._stageCfg?.waterRows ?? []).includes(hit.row);
                    const arcTargets = this._monsters
                        .filter((am) => am.id !== hit.id && am.hp > 0 && !am.burrowed && Math.hypot(am.x - hit.x, am.y - hit.y) <= 145)
                        .sort((a, b) => Math.hypot(a.x - hit.x, a.y - hit.y) - Math.hypot(b.x - hit.x, b.y - hit.y))
                        .slice(0, 2);
                    const arcDmg = Math.round(finalDmg * (onConductive ? 0.72 : 0.42));
                    for (const am of arcTargets) {
                        am.hp -= arcDmg;
                        am.flashTimer = 0.12;
                        this._fxLines.push({
                            x1: hit.x,
                            y1: hit.y + 14,
                            x2: am.x,
                            y2: am.y + 14,
                            color: new Color(214, 162, 255, 235),
                            width: 3.0,
                            life: 0.18,
                            maxLife: 0.18,
                        });
                    }
                }
                if (pr.ignited) {
                    hit.burnTimer = 3.0;
                    this._spawnVfxFlipbook('vfx_fire', hit.x, hit.y + 8, 56, 22);
                    for (const splashMob of this._monsters) {
                        if (splashMob.id !== hit.id && splashMob.hp > 0 && !splashMob.burrowed && Math.hypot(splashMob.x - hit.x, splashMob.y - hit.y) < 68) {
                            splashMob.hp -= Math.round(finalDmg * 0.35);
                            splashMob.burnTimer = 2.0;
                        }
                    }
                } else if (hit.kind === 'frost_guard' && !bypassShield && hit.hp > hit.maxHp * 0.35) {
                    // 寒玉镜盾弹开普通平射箭寒芒反馈！
                    AudioManager.inst.playSfx('ricochet');
                    this._fxCircles.push({ x: hit.x - 14, y: pr.y, r: 6, maxR: 26, color: new Color(148, 238, 255, 225), life: 0.18, maxLife: 0.18 });
                } else {
                    AudioManager.inst.playSfx('hit');
                    this._fxCircles.push({ x: hit.x - 8, y: pr.y, r: 4, maxR: 20, color: new Color(216, 248, 196, 175), life: 0.14, maxLife: 0.14 });
                }

                pr.pierceLeft -= 1;
                if (pr.pierceLeft <= 0) {
                    pr.node.destroy();
                    continue;
                }
            }

            kept.push(pr);
        }

        this._projectiles = kept;
    }

    private _applyMonsterArmor(
        m: LaneMonster,
        rawDmg: number,
        armorPiercing: boolean,
        isFrost: boolean,
        isFire: boolean,
        bossProfile: BossStageProfile
    ): number {
        let dmg = rawDmg;
        if (m.kind === 'boss' && isFrost && bossProfile.weakToFrost) {
            dmg = Math.round(dmg * 1.85);
        }
        if (isFrost && this._iceRowSet.has(m.row)) {
            dmg = Math.round(dmg * 1.25); // 玄冰导电径对冰霜增伤 +25%！
        }
        if (m.shieldShellTimer > 0) {
            dmg = Math.round(dmg * 0.45);
        }
        if (m.kind === 'frost_guard' && m.hp > m.maxHp * 0.35) {
            if (isFire) dmg = Math.round(dmg * 1.35); // 烈焰融破寒玉镜盾！
            else if (!armorPiercing) dmg = Math.max(2, Math.round(dmg * 0.15)); // 冰镜弹开普通平射竹箭/花生！
        } else if (m.kind === 'door_shield' && m.hp > m.maxHp * 0.40 && !armorPiercing) {
            dmg = Math.max(3, Math.round(dmg * 0.42));
        } else if ((m.kind === 'golem' || m.kind === 'coral_crab') && m.hp > m.maxHp * 0.45 && !armorPiercing) {
            dmg = Math.max(4, Math.round(dmg * 0.65));
        } else if (m.kind === 'elite' && !armorPiercing) {
            dmg = Math.max(5, Math.round(dmg * 0.82));
        }
        return dmg;
    }

    // =========================================================================
    // HUD 刷新与战报结算
    // =========================================================================

    private _refreshHudTexts(): void {
        if (!this._spiritLbl) return;
        this._spiritLbl.string = `${this._spiritEnergy}`;
        this._altarHpLbl.string = `镇印结界 ${this._altarHpBattle}%`;
        this._refreshBaitPillVisual();

        const sName = this._stageCfg ? `第 ${this._stageNum} 关 · ${this._stageCfg.biomeName}` : `第 ${this._stageNum} 关`;
        this._stageBadgeLbl.string = sName;

        let prog = 0;
        if (this._inBattle) {
            if (this._prepTimer > 0) {
                prog = 0;
                this._waveTextLbl.string = `布阵 ${Math.ceil(this._prepTimer)}s`;
            } else {
                prog = Math.min(1, this._spawnedStageEnemies / Math.max(1, this._totalStageEnemies));
                this._waveTextLbl.string = `第 ${Math.max(1, this._wave)}/${this._maxWaves} 波`;
            }
        } else {
            this._waveTextLbl.string = '待迎战';
        }

        this._waveFillGfx.clear();
        if (prog > 0.01) {
            const w = Math.max(8, 224 * prog);
            this._waveFillGfx.fillColor = new Color(76, 196, 128, 228);
            this._waveFillGfx.roundRect(112 - w, -8, w, 16, 5);
            this._waveFillGfx.fill();
        }
        this._waveHeadNode.setPosition(104 - 196 * prog, 1, 0);

        this._refreshSeedBankVisuals();
    }

    private _finishBattle(won: boolean): void {
        this._inBattle = false;
        this._lastBattleWon = won;
        if (won) {
            this._spawnQueue = [];
            DefenseStageSystem.inst.clearBorrowedTrialCard();
        }
        AudioManager.inst.playBgm('overworld');

        const app = GameApp.inst;
        if (!app?.ready) return;

        app.saveData.defense.awakened = true;
        app.saveData.defense.lastSettledDay = app.time.dayIndex;

        const cfg = this._stageCfg ?? DefenseStageSystem.inst.getStage(this._stageNum);
        let firstClearLine = '';

        if (won) {
            AudioManager.inst.playSfx('boss_victory');
            // 凯旋庆典烟花与金环绽放！
            for (const [fxX, fxY] of [[-180, 90], [0, 120], [180, 90], [0, -10]]) {
                this._spawnVfxFlipbook('vfx_star', fxX, fxY, 156, 18);
                this._fxCircles.push({ x: fxX, y: fxY, r: 16, maxR: 165, color: new Color(255, 228, 118, 225), life: 0.55, maxLife: 0.55 });
            }

            if (this._battleMode === 'seal_raid') {
                const defS = app.saveData.defense;
                defS.sealPressure = 0;
                defS.sealAlertDay = 0;
                defS.sealBroken = false;
                defS.harvestBlessingUntilDay = app.time.dayIndex + 2;
                const raidGold = 120 + Math.min(180, (defS.highestClearedStage ?? 1) * 4);
                const raidIron = 2;
                this._lastRewardGold = raidGold;
                app.addGold(raidGold);
                app.addItem('spirit_iron', raidIron);
                SpiritQiSystem.inst.addQi(10, 'seal_raid_win');
                const grownPlots = FarmSystem.inst.advanceWateredCropsByBattle('seal_raid_win');
                app.persist('seal_raid_win');
                this._doubleAdBtn.active = true;
                this._reviveAdBtn.active = false;
                this._reportPrimaryBtn.setPosition(0, -168, 0);
                this._reportBackBtn.setPosition(232, -168, 0);
                this._reportTitleLbl.string = '✦ 镇印大捷 · 丰收灵雨降临 ✦';
                this._reportPrimaryLbl.string = '⚔️ 继续主线塔防';
                this._reportBackLbl.string = '🏠 凯旋回岛';
                this._reportLbl.string =
                    `成功击退破封夜袭，主岛古封印重归稳固！\n` +
                    `🌧 获得 2 天「丰收灵雨」祝福：作物成长加速 · 主岛出货售价 +25%！\n` +
                    `💰 赏赐：金币 +${raidGold} · 玄铁 +${raidIron} · 灵脉 +10` +
                    (grownPlots > 0 ? `（${grownPlots} 块浇水田成长 +1 阶）` : '');
                this._battleMode = 'stage';
                this._reportNode.active = true;
                return;
            }
            const prevBest = app.saveData.defense.highestClearedStage ?? 0;
            const isFirstClear = this._stageNum > prevBest;
            if (isFirstClear) {
                app.saveData.defense.highestClearedStage = this._stageNum;
                app.saveData.defense.selectedStage = Math.min(DefenseStageSystem.inst.getTotalStages(), this._stageNum + 1);
                if (cfg.firstClearAccelerator) {
                    app.addItem(cfg.firstClearAccelerator, 1);
                    const accDef = DataManager.inst.getAccelerator(cfg.firstClearAccelerator);
                    firstClearLine = `\n🎁 首通秘宝：获赠催熟灵物【${accDef?.name ?? cfg.firstClearAccelerator}】×1！`;
                }
            }
            app.saveData.defense.altarHp = 100;
            app.saveData.defense.sealRepairPct = Math.min(100, Math.max(app.saveData.defense.sealRepairPct + 5, this._stageNum));

            const bonusGold = (cfg.rewardGold ?? 60) + (this._nightEvent.id === 'blood_moon' ? 35 : 0);
            const bonusIron = Math.max(1, cfg.rewardShards ?? 1);
            this._lastRewardGold = bonusGold;
            app.addGold(bonusGold);
            app.addItem('spirit_iron', bonusIron);

            SpiritQiSystem.inst.addQi(6, 'defense_win');
            grantBattleFishingBonus();
            const grownPlots = FarmSystem.inst.advanceWateredCropsByBattle('defense_win');
            if (grownPlots > 0) {
                firstClearLine += `\n🌱 主岛 ${grownPlots} 块已浇水灵田随胜势成长 +1 阶！`;
            }
            app.persist('defense_win');

            this._doubleAdBtn.active = true;
            this._reviveAdBtn.active = false;
            this._reportPrimaryBtn.setPosition(0, -168, 0);
            this._reportBackBtn.setPosition(232, -168, 0);
            this._reportTitleLbl.string = `✦ 守印大捷 · 第 ${this._stageNum} 关凯旋 ✦`;
            this._reportPrimaryLbl.string = this._stageNum < 100 ? `⚔️ 迎战第 ${this._stageNum + 1} 关` : '🏆 圆满镇守百关';
            this._reportBackLbl.string = '🏠 凯旋回岛';
            this._reportLbl.string =
                `成功守护青玉镇印结界（剩余耐久 ${this._altarHpBattle}%）！\n` +
                `💰 凯旋赏赐：金币 +${bonusGold} · 玄铁 +${bonusIron} · 主岛灵脉 +6${firstClearLine}\n` +
                `🦊 青云灵狐摇头欢鸣，可点击下方按钮翻倍领奖或迎战下一关！`;
        } else {
            AudioManager.inst.playSfx('player_down');
            app.saveData.defense.altarHp = 100;
            if (this._battleMode === 'endless') {
                const clearedW = Math.max(0, this._wave - 1);
                if (clearedW > (app.saveData.defense.endlessBestWave ?? 0)) {
                    app.saveData.defense.endlessBestWave = clearedW;
                }
                const eGold = this._endlessRewardGold + clearedW * 12;
                const eIron = this._endlessRewardIron + Math.floor(clearedW / 4);
                if (eGold > 0) app.addGold(eGold);
                if (eIron > 0) app.addItem('spirit_iron', eIron);
                app.persist('endless_finish');
                this._doubleAdBtn.active = false;
                this._reviveAdBtn.active = false;
                this._reportPrimaryBtn.setPosition(-118, -168, 0);
                this._reportBackBtn.setPosition(118, -168, 0);
                this._reportTitleLbl.string = `♾ 归墟无尽阵 · 守至第 ${clearedW} 波`;
                this._reportPrimaryLbl.string = '♾ 再战无尽';
                this._reportBackLbl.string = '🏠 返回主岛';
                this._reportLbl.string =
                    `历史最高纪录：第 ${app.saveData.defense.endlessBestWave ?? clearedW} 波！\n` +
                    `💰 无尽结算赏赐：金币 +${eGold} · 玄铁 +${eIron}（无尽模式战败不影响主岛农田）`;
                this._reportNode.active = true;
                return;
            }
            if (this._battleMode === 'seal_raid') {
                const backlashMsg = FarmSystem.inst.triggerSealBreachBacklash('破封夜袭失守');
                this._doubleAdBtn.active = false;
                this._reviveAdBtn.active = false;
                this._reportPrimaryBtn.setPosition(-118, -168, 0);
                this._reportBackBtn.setPosition(118, -168, 0);
                this._reportTitleLbl.string = '⚠ 封印短暂破碎 · 农田遭妖气反噬';
                this._reportPrimaryLbl.string = '🔥 立即重铸封印';
                this._reportBackLbl.string = '🏠 回岛净化焦土';
                this._reportLbl.string = `${backlashMsg}\n可回主岛挥锄净化焦土，并随时再战「重铸封印」解除 -20% 减益！`;
                this._reportNode.active = true;
                return;
            }
            app.persist('defense_loss');

            const canRevive = !this._reviveUsedThisBattle;
            this._doubleAdBtn.active = false;
            this._reviveAdBtn.active = canRevive;
            this._reportPrimaryBtn.setPosition(canRevive ? 8 : -118, -168, 0);
            this._reportBackBtn.setPosition(canRevive ? 232 : 118, -168, 0);

            const recNames = (cfg.recommendCards ?? [])
                .map((cid) => CARD_MAP.get(cid)?.name)
                .filter((nm): nm is string => !!nm)
                .map((nm) => `【${nm}】`)
                .join(' ');

            const tips: string[] = [];
            if (recNames) tips.push(`• 本关破阵推荐克制卡组：${recNames}`);
            if (this._leakedFlying > 0) tips.push(`• 漏过空军妖物 ${this._leakedFlying} 只：用双竹高台叠射手、驱邪香蒲或紫霄雷竹防空！`);
            if (this._leakedSpecial > 0) tips.push(`• 跃墙/潜地/潜泳怪突破 ${this._leakedSpecial} 只：撑天竹拦跃墙，艾草克遁地，引雷草/玉米轰潜泳！`);
            if (this._leakedGround > 0) tips.push(`• 正面盾甲/冲车突破 ${this._leakedGround} 只：幽毒菇/寒霜梅绕盾破甲，鹊桥星藤一击扎爆冲车！`);

            this._reportTitleLbl.string = `❖ 结界失守 · 破阵锦囊 ❖`;
            this._reportPrimaryLbl.string = '🔄 本卡组重战';
            this._reportBackLbl.string = '📋 换克制卡组';
            this._reportLbl.string =
                `主岛农田与灵植毫发无损（零惩罚演武）！\n` +
                `${tips.slice(0, 3).join('\n') || '• 开局先种 2~3 株【谷雨灵茶/灯笼果】，青云灵狐会自动捡满灵露！'}\n` +
                (canRevive ? '✨ 点击左下【看广告·护印续战】可保留场上全部灵植、震灭近身群妖并赠 +150 灵露继续通关！' : '');
        }

        this._reportNode.active = true;
        this._reportNode.setSiblingIndex(this._panel.children.length - 1);
    }

    private async _reviveDefenseViaAd(): Promise<void> {
        if (this._lastBattleWon || this._reviveUsedThisBattle) return;
        const res = await AdService.inst.showRewarded('ad_defense_revive');
        if (!res.ok || !res.rewarded) {
            this._toast(res.message);
            return;
        }
        this._reviveUsedThisBattle = true;
        this._reportNode.active = false;
        this._altarHpBattle = 65;
        this._spiritEnergy = Math.min(999, this._spiritEnergy + 150);

        // 震灭左半场近身群妖，并将其余远端群妖震退冰缓，保留场上全部已种守卫！
        AudioManager.inst.playSfx('boom');
        this._fxCircles.push({ x: -180, y: 0, r: 24, maxR: 540, color: new Color(138, 246, 208, 235), life: 0.5, maxLife: 0.5 });
        for (const m of this._monsters) {
            if (m.hp <= 0) continue;
            m.burrowed = false;
            m.submerged = false;
            if (m.x < 120 && m.kind !== 'boss') {
                m.hp = 0;
                this._spawnVfxFlipbook('vfx_thunder', m.x, m.y + 8, 92, 22);
            } else {
                m.x = Math.min(SPAWN_X - 10, m.x + 150);
                m.stunTimer = Math.max(m.stunTimer, 2.5);
                m.stunStyle = 'ice';
                if (m.kind === 'boss') m.hp = Math.max(1, m.hp - Math.round(m.maxHp * 0.18));
            }
        }
        this._monsters = this._monsters.filter((m) => m.hp > 0);

        this._inBattle = true;
        AudioManager.inst.playBgm('defense');
        this._refreshHudTexts();
        this._showBanner('✨ 镇印灵契护佑：近身群妖尽数震灭 · 结界恢复 65% · 获赐 +150 天罡灵露！', 4.0);
    }

    private async _claimDoubleRewardViaAd(): Promise<void> {
        if (!this._lastBattleWon || this._doubleClaimedThisBattle) {
            this._toast('本场奖励已翻倍领取');
            return;
        }
        const app = GameApp.inst;
        if (!app?.ready) return;

        const res = await AdService.inst.showRewarded('ad_battle_double');
        if (!res.ok || !res.rewarded) {
            this._toast(res.message);
            return;
        }
        this._doubleClaimedThisBattle = true;
        this._doubleAdBtn.active = false;
        const extraIron = Math.max(1, this._stageCfg?.rewardShards ?? 1);
        app.addGold(this._lastRewardGold);
        app.addItem('spirit_iron', extraIron);
        app.persist('def_ad_double');
        AudioManager.inst.playSfx('coin');
        this._toast(`灵契生效！额外获赐 +${this._lastRewardGold} 金币、+${extraIron} 玄铁！`);
    }

    // =========================================================================
    // 战场实时特效与双层骨骼妖物渲染
    // =========================================================================

    private _renderBattleFx(dt: number): void {
        const g = this._fxGfx;
        g.clear();

        for (const ry of this._stageCfg?.waterRows ?? []) {
            const wy = this._cellPos(0, ry).y;
            g.strokeColor = new Color(186, 244, 252, 72);
            g.lineWidth = 1.5;
            for (let k = 0; k < 6; k++) {
                const wx = -340 + (((k * 132 - this._animClock * 26) % 740) + 740) % 740;
                g.moveTo(wx - 14, wy + (k % 2 === 0 ? 14 : -14));
                g.lineTo(wx + 14, wy + (k % 2 === 0 ? 14 : -14));
                g.stroke();
            }
        }

        // 四阶夜雾焦岩：手绘水墨云雾层（fx_mist_cloud 柔边双层飘动，种灯笼果/炎椒藤/青玉艾后柔和散开！）
        const mistOn = this._isNightMistActive();
        if (this._fogColSet.size > 0 && this._nightMistSprites.length === 0 && this._fxSpriteLayer?.isValid) {
            for (const fc of this._fogColSet) {
                for (const ry of this._stageCfg?.activeRows ?? []) {
                    const fp = this._cellPos(fc, ry);
                    for (let layer = 0; layer < 2; layer++) {
                        const mn = this._uiNode(`NightMist_${fc}_${ry}_${layer}`, this._fxSpriteLayer);
                        const op = mn.addComponent(UIOpacity);
                        const sz = layer === 0 ? 156 : 124;
                        const tint = layer === 0 ? new Color(38, 62, 68, 255) : new Color(92, 128, 134, 255);
                        ArtLoader.applySprite(mn, 'fx_mist_cloud', sz, sz, () => {
                            const sp = mn.getChildByName('ArtSprite')?.getComponent(Sprite);
                            if (sp) sp.color = tint;
                        });
                        const baseOp = layer === 0 ? 195 : 138;
                        op.opacity = mistOn ? baseOp : 0;
                        mn.setPosition(fp.x + (layer === 0 ? 0 : 12), fp.y + (layer === 0 ? 6 : -10), 0);
                        mn.angle = (fc * 37 + ry * 53 + layer * 120) % 360;
                        this._nightMistSprites.push({
                            node: mn,
                            baseX: fp.x + (layer === 0 ? 0 : 12),
                            baseY: fp.y + (layer === 0 ? 6 : -10),
                            phase: fc * 0.95 + ry * 1.35 + layer * 2.1,
                            speed: layer === 0 ? 0.85 : 1.2,
                            amp: layer === 0 ? 14 : 10,
                            baseScale: layer === 0 ? 1.0 : 0.92,
                            op,
                            baseOp,
                        });
                    }
                }
            }
        }
        for (const ms of this._nightMistSprites) {
            if (!ms.node?.isValid) continue;
            const targetOp = mistOn
                ? Math.round(ms.baseOp * (0.88 + Math.sin(this._animClock * 1.1 + ms.phase) * 0.12))
                : 0;
            ms.op.opacity += (targetOp - ms.op.opacity) * Math.min(1, dt * 6);
            ms.node.active = ms.op.opacity > 3;
            if (ms.node.active) {
                const dx = Math.sin(this._animClock * ms.speed + ms.phase) * ms.amp;
                const dy = Math.cos(this._animClock * (ms.speed * 0.7) + ms.phase) * 5;
                ms.node.setPosition(ms.baseX + dx, ms.baseY + dy, 0);
                const sc = ms.baseScale * (1 + Math.sin(this._animClock * 0.9 + ms.phase) * 0.06);
                ms.node.setScale(sc, sc, 1);
            }
        }

        // 六阶太虚共鸣星坪：激活 >=2 座星阵格时绘制金色星轨连线！
        const activeStarPlants = this._runtimePlants.filter((p) => p.hp > 0 && this._starCellSet.has(this._key(p.gx, p.gy)));
        if (activeStarPlants.length >= 2) {
            g.strokeColor = new Color(224, 186, 255, 118);
            g.lineWidth = 2.2;
            for (let i = 0; i < activeStarPlants.length - 1; i++) {
                const a = this._cellPos(activeStarPlants[i].gx, activeStarPlants[i].gy);
                const b = this._cellPos(activeStarPlants[i + 1].gx, activeStarPlants[i + 1].gy);
                g.moveTo(a.x, a.y - 6);
                g.lineTo(b.x, b.y - 6);
                g.stroke();
            }
        }

        for (const p of this._runtimePlants) {
            const kCell = this._key(p.gx, p.gy);
            const pos = this._cellPos(p.gx, p.gy);
            const terr = this._terrain.get(kCell) ?? 'normal';
            // ✦聚灵阵激活态：脚下升腾翠金聚灵光环，直观反馈 +32% 攻速加成！
            if (terr === 'leyline') {
                const lr = 24 + ((this._animClock * 22 + p.uid * 7) % 18);
                const la = Math.round(165 * (1 - (lr - 24) / 18));
                g.strokeColor = new Color(252, 226, 112, la);
                g.lineWidth = 2.2;
                g.circle(pos.x, pos.y - 4, lr);
                g.stroke();
            }
            if (activeStarPlants.length >= 2 && this._starCellSet.has(kCell)) {
                const sr = 26 + Math.sin(this._animClock * 4.5 + p.uid) * 4;
                g.strokeColor = new Color(214, 168, 255, 175);
                g.lineWidth = 2.0;
                g.circle(pos.x, pos.y - 2, sr);
                g.stroke();
            }
            if (p.baseId === 'flame_pepper' || p.topId === 'flame_pepper' || p.baseId === 'fest_lantern_fruit' || p.topId === 'fest_lantern_fruit') {
                let gn = this._plantGlowNodes.get(p.uid);
                if (!gn || !gn.isValid) {
                    gn = this._uiNode(`PlantGlow_${p.uid}`, this._fxSpriteLayer);
                    const isLantern = p.baseId === 'fest_lantern_fruit' || p.topId === 'fest_lantern_fruit';
                    const col = isLantern ? new Color(255, 214, 108, 128) : new Color(255, 134, 58, 125);
                    ArtLoader.applySprite(gn, 'fx_soft_glow', 92, 92, () => {
                        const sp = gn!.getChildByName('ArtSprite')?.getComponent(Sprite);
                        if (sp) sp.color = col;
                    });
                    this._plantGlowNodes.set(p.uid, gn);
                }
                const pulse = 1 + Math.sin(this._animClock * 4.2 + p.uid) * 0.08;
                gn.setPosition(pos.x, pos.y + 4, 0);
                gn.setScale(pulse, pulse, 1);
                gn.active = true;
            }
            if (p.tempShieldHp > 0) {
                g.strokeColor = new Color(255, 224, 102, 165);
                g.lineWidth = 2.0;
                g.circle(pos.x, pos.y + 4, 30);
                g.stroke();
            }
            if (p.stunnedTimer > 0) {
                g.strokeColor = new Color(192, 146, 255, 215);
                g.lineWidth = 2.2;
                g.arc(pos.x, pos.y + 28, 12, this._animClock * 6, this._animClock * 6 + 4.2, false);
                g.stroke();
            }
            if (p.hp < p.maxHp) {
                const ratio = Math.max(0, p.hp / p.maxHp);
                g.fillColor = new Color(18, 26, 24, 215);
                g.roundRect(pos.x - 24, pos.y - 40, 48, 5, 2);
                g.fill();
                g.fillColor = ratio > 0.4 ? new Color(96, 218, 122, 255) : new Color(242, 92, 68, 255);
                g.roundRect(pos.x - 23, pos.y - 39, 46 * ratio, 3, 1.5);
                g.fill();
            }
            if (p.shellHp > 0 && p.shellMaxHp > 0) {
                const sRatio = Math.max(0, p.shellHp / p.shellMaxHp);
                g.fillColor = new Color(24, 20, 14, 215);
                g.roundRect(pos.x - 24, pos.y - 46, 48, 5, 2);
                g.fill();
                g.fillColor = new Color(255, 198, 68, 255);
                g.roundRect(pos.x - 23, pos.y - 45, 46 * sRatio, 3, 1.5);
                g.fill();
            }
            if (p.regrowTimer > 0 && p.regrowMax > 0) {
                const prog = 1 - p.regrowTimer / p.regrowMax;
                g.strokeColor = new Color(255, 216, 96, 230);
                g.lineWidth = 3;
                g.arc(pos.x, pos.y - 2, 24, Math.PI * 0.5, Math.PI * 0.5 - prog * Math.PI * 2, true);
                g.stroke();
            }
        }

        if (this._baitActiveTimer > 0) {
            const by = this._cellPos(0, this._baitRow).y;
            const ringR = 30 + ((this._animClock * 58) % 98);
            const ringA = Math.round(190 * (1 - (ringR - 30) / 98));
            // 3×3 香气覆盖范围柔光框 + 扩散灵香波纹 + 环形倒计时进度弧
            g.fillColor = new Color(255, 220, 108, 28);
            g.roundRect(this._baitX - 185, by - CELL_H * 1.42, 370, CELL_H * 2.84, 18);
            g.fill();
            g.strokeColor = new Color(255, 224, 118, 92);
            g.lineWidth = 1.6;
            g.roundRect(this._baitX - 185, by - CELL_H * 1.42, 370, CELL_H * 2.84, 18);
            g.stroke();

            g.fillColor = new Color(252, 218, 106, 56);
            g.circle(this._baitX, by - 4, 48 + Math.sin(this._animClock * 6) * 4);
            g.fill();
            g.strokeColor = new Color(255, 236, 138, ringA);
            g.lineWidth = 2.4;
            g.circle(this._baitX, by - 4, ringR);
            g.stroke();

            const ratio = Math.max(0, Math.min(1, this._baitActiveTimer / Math.max(0.1, this._baitMaxDur)));
            g.strokeColor = new Color(255, 212, 72, 238);
            g.lineWidth = 3.2;
            g.arc(this._baitX, by - 6, 32, Math.PI * 0.5, Math.PI * 0.5 - ratio * Math.PI * 2, true);
            g.stroke();

            if (this._baitPropNode?.isValid) {
                const bob = 1 + Math.sin(this._animClock * 5) * 0.05;
                this._baitPropNode.setScale(bob, bob, 1);
            }
        }

        // 敌方可见弹道（竹箭/火符/投石抛物线）
        for (const es of this._enemyShots) {
            const u = Math.min(1, es.t / Math.max(0.05, es.dur));
            const px = es.sx + (es.tx - es.sx) * u;
            const py = es.sy + (es.ty - es.sy) * u + Math.sin(u * Math.PI) * es.arc;
            if (es.kind === 'boulder') {
                g.fillColor = new Color(118, 98, 82, 245);
                g.strokeColor = new Color(235, 206, 152, 235);
                g.lineWidth = 2.0;
                g.circle(px, py, 9);
                g.fill(); g.stroke();
            } else if (es.kind === 'fire') {
                g.fillColor = new Color(255, 118, 42, 235);
                g.circle(px, py, 7.5);
                g.fill();
                g.fillColor = new Color(255, 232, 138, 245);
                g.circle(px, py, 3.6);
                g.fill();
            } else {
                g.strokeColor = new Color(196, 244, 132, 240);
                g.lineWidth = 3.2;
                g.moveTo(px + 12, py + 2);
                g.lineTo(px - 10, py - 2);
                g.stroke();
            }
        }

        // 自爆火炭妖 / 发条自爆兵红光闪烁引信预警
        for (const m of this._monsters) {
            if (m.hp > 0 && (m.kind === 'bomb_ember' || m.kind === 'clock_bomb') && m.cartIntact) {
                const blink = 0.5 + 0.5 * Math.sin(this._animClock * 18 + m.id);
                g.strokeColor = new Color(255, 72, 54, Math.round(95 + blink * 145));
                g.lineWidth = 2.4;
                g.circle(m.x, m.y + 8, 26 + blink * 8);
                g.stroke();
            }
        }

        // 选中灵植卡时：可种植合法格子淡绿高光 + 已在场霜露瓜 2.4 格光环范围预览
        if (this._inBattle && this._selectedTool && this._selectedTool !== 'remove' && this._selectedTool !== 'bait') {
            const selCard = CARD_MAP.get(this._selectedTool);
            if (selCard && this._stageCfg) {
                const pulseA = Math.round(42 + 24 * Math.sin(this._animClock * 5));
                for (const ry of this._stageCfg.activeRows) {
                    for (let gx = 0; gx < COLS; gx++) {
                        const terr = this._terrain.get(this._key(gx, ry)) ?? 'soil';
                        if (terr === 'rock') continue;
                        if (selCard.id === 'water_lotus' && terr !== 'water') continue;
                        const occ = this._runtimePlants.find((p) => p.hp > 0 && p.gx === gx && p.gy === ry);
                        if (occ && selCard.id !== 'golden_pumpkin') {
                            const canHost = occ.baseId === 'water_lotus' || occ.baseId === 'sky_bamboo' || occ.baseId === 'purple_thunder_bamboo';
                            if (!canHost || occ.topId) continue;
                        }
                        if (!occ && terr === 'water' && selCard.id !== 'water_lotus' && selCard.id !== 'frost_melon' && selCard.id !== 'thunder_grass') continue;
                        const cp = this._cellPos(gx, ry);
                        g.strokeColor = new Color(138, 248, 178, pulseA + 45);
                        g.lineWidth = 1.6;
                        g.roundRect(cp.x - CELL_W * 0.44, cp.y - CELL_H * 0.44, CELL_W * 0.88, CELL_H * 0.88, 6);
                        g.stroke();
                    }
                }
            }
        }
        for (const p of this._runtimePlants) {
            if (p.hp <= 0) continue;
            const aid = p.topId ?? p.baseId;
            if (aid === 'frost_melon') {
                const cp = this._cellPos(p.gx, p.gy);
                g.strokeColor = new Color(128, 224, 255, 58);
                g.lineWidth = 1.5;
                g.circle(cp.x, cp.y, CELL_W * 2.4);
                g.stroke();
            }
        }

        const nextCircles: FxCircle[] = [];
        for (const c of this._fxCircles) {
            c.life -= dt;
            if (c.life <= 0) continue;
            const t = 1 - c.life / c.maxLife;
            const cr = c.r + (c.maxR - c.r) * t;
            g.strokeColor = new Color(c.color.r, c.color.g, c.color.b, Math.round(c.color.a * (1 - t)));
            g.lineWidth = 2.6;
            g.circle(c.x, c.y, cr);
            g.stroke();
            nextCircles.push(c);
        }
        this._fxCircles = nextCircles;

        const nextLines: FxLine[] = [];
        for (const l of this._fxLines) {
            l.life -= dt;
            if (l.life <= 0) continue;
            const alpha = Math.round(l.color.a * (l.life / l.maxLife));
            const mx = (l.x1 + l.x2) * 0.5 + (Math.random() - 0.5) * 14;
            const my = (l.y1 + l.y2) * 0.5 + (Math.random() - 0.5) * 14;
            g.strokeColor = new Color(l.color.r, l.color.g, l.color.b, alpha);
            g.lineWidth = l.width;
            g.moveTo(l.x1, l.y1);
            g.lineTo(mx, my);
            g.lineTo(l.x2, l.y2);
            g.stroke();
            nextLines.push(l);
        }
        this._fxLines = nextLines;

        const activeIds = new Set<number>();
        for (const m of this._monsters) {
            activeIds.add(m.id);
            let rig = this._mobRigs.get(m.id);
            if (!rig) {
                rig = this._createDefenseMobRig(this._mobLayer, m.kind);
                this._mobRigs.set(m.id, rig);
            }

            if (m.burrowed) {
                rig.root.active = false;
                let mound = this._burrowMounds.get(m.id);
                if (!mound || !mound.isValid) {
                    mound = this._uiNode(`BurrowMound_${m.id}`, this._fxSpriteLayer);
                    ArtLoader.applySprite(mound, 'def_fx_burrow_mound', 64, 44);
                    this._burrowMounds.set(m.id, mound);
                }
                mound.active = true;
                mound.setPosition(m.x + Math.sin(this._animClock * 18 + m.id) * 3.5, m.y - 10, 0);
                continue;
            }
            const oldMound = this._burrowMounds.get(m.id);
            if (oldMound?.isValid) oldMound.active = false;

            rig.root.active = true;
            const jumpMax = m.kind === 'venom_frog' ? 0.36 : 0.56;
            const jumpProg = m.jumpArcTimer > 0 ? 1 - m.jumpArcTimer / jumpMax : 0;
            const jumpArc = m.jumpArcTimer > 0 ? Math.sin(jumpProg * Math.PI) * (m.kind === 'venom_frog' ? 32 : 54) : 0;

            g.fillColor = new Color(14, 22, 20, m.flying || jumpArc > 0 ? 70 : m.submerged ? 45 : 92);
            g.ellipse(m.x, m.y - 24, m.kind === 'boss' ? 32 : m.kind === 'elite' || m.kind === 'giant_carrier' ? 26 : 19, 6);
            g.fill();

            let tint = Color.WHITE;
            if (m.flashTimer > 0) tint = new Color(255, 206, 196, 255);
            else if (m.submerged) tint = new Color(118, 222, 232, 195);
            else if (m.shieldShellTimer > 0) tint = new Color(148, 238, 248, 255);
            else if (m.stunStyle === 'ice') tint = new Color(132, 224, 255, 255);
            else if (m.stunStyle === 'butter') tint = new Color(255, 236, 152, 255);
            else if (m.poisonTimer > 0) tint = new Color(196, 142, 255, 255);
            else if (m.burnTimer > 0) tint = new Color(255, 168, 112, 255);
            else if (m.slowTimer > 0) tint = new Color(162, 228, 255, 255);

            const isBlockedBiting = m.biteCd < 0.64 && m.biteAnim <= 0.05 && m.jumpArcTimer <= 0 && !m.isMoving;
            const meleeWindup = isBlockedBiting && m.biteCd <= 0.24 ? m.biteCd : 0;
            const rangedWindup = m.rangedWindup ?? 0;
            const windup = Math.max(meleeWindup, rangedWindup);
            const moving = !!m.isMoving && m.stunTimer <= 0 && windup <= 0;

            rig.step({
                dt,
                moving,
                facingX: -1,
                aimAngle: Math.PI,
                windupTimer: windup,
                windupKind: rangedWindup > 0 ? 'ranged' : 'melee',
                rushTimer: m.jumpArcTimer > 0 ? m.jumpArcTimer : 0,
                stunTimer: m.stunTimer,
                squashTimer: m.flashTimer,
                tint,
                bossEnraged: (m.kind === 'boss' || m.kind === 'elite') && m.hp < m.maxHp * 0.5,
            });

            const yd = m.y + (m.flying ? 18 : m.submerged ? -10 : 0) + jumpArc;
            rig.root.setPosition(m.x, yd + 2, 0);
            rig.root.angle = m.jumpArcTimer > 0 ? Math.sin(jumpProg * Math.PI) * 24 : 0;

            if (m.isBaited && this._baitActiveTimer > 0) {
                const by = this._cellPos(0, this._baitRow).y;
                // 金色香气牵引丝线（鱼盘 -> 被诱惑妖物）+ 妖物头顶闻香金色光泡，一眼看懂谁被聚怪控住！
                g.strokeColor = new Color(255, 224, 108, 150);
                g.lineWidth = 2.0;
                g.moveTo(this._baitX, by + 4);
                g.quadraticCurveTo((this._baitX + m.x) * 0.5, Math.max(by, yd) + 34, m.x, yd + 28);
                g.stroke();

            }

            const showBait = !!(m.isBaited && this._baitActiveTimer > 0);
            const showButter = m.stunTimer > 0 && m.stunStyle === 'butter';
            const showIce = m.stunTimer > 0 && m.stunStyle === 'ice';
            const showVine = m.stunTimer > 0 && m.stunStyle === 'vine';
            let sv = this._mobStatusViews.get(m.id);
            if ((showBait || showButter || showIce || showVine) && (!sv || !sv.root.isValid) && this._fxSpriteLayer?.isValid) {
                const root = this._uiNode(`MobStatus_${m.id}`, this._fxSpriteLayer);
                const butter = this._uiNode('Butter', root);
                ArtLoader.applySprite(butter, 'def_fx_butter', 34, 34);
                butter.active = false;
                const ice = this._uiNode('Ice', root);
                ArtLoader.applySprite(ice, 'def_fx_ice_block', 56, 50, () => {
                    const sp = ice.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(235, 250, 255, 210);
                });
                ice.active = false;
                const vine = this._uiNode('Vine', root);
                ArtLoader.applySprite(vine, 'def_fx_vine_snare', 58, 42);
                vine.active = false;
                const baitWrap = this._uiNode('BaitFish', root);
                const baitGlow = this._uiNode('Glow', baitWrap);
                ArtLoader.applySprite(baitGlow, 'fx_soft_glow', 34, 34, () => {
                    const sp = baitGlow.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(255, 224, 102, 200);
                });
                const baitIcon = this._uiNode('Fish', baitWrap);
                ArtLoader.applySprite(baitIcon, 'fish_lotus_crucian', 22, 18);
                baitWrap.active = false;
                sv = { root, butter, ice, vine, baitWrap };
                this._mobStatusViews.set(m.id, sv);
            }
            if (sv && sv.root.isValid) {
                sv.root.setPosition(m.x, yd, 0);
                sv.butter.active = showButter;
                if (showButter) sv.butter.setPosition(0, 28, 0);
                sv.ice.active = showIce;
                if (showIce) sv.ice.setPosition(0, -6, 0);
                sv.vine.active = showVine;
                if (showVine) sv.vine.setPosition(0, -10, 0);
                sv.baitWrap.active = showBait;
                if (showBait) {
                    const bobH = Math.sin(this._animClock * 9 + m.id) * 3.5;
                    const badgeOff = (m.kind === 'elite' || m.kind === 'giant_carrier' ? 56 : 44) + bobH;
                    sv.baitWrap.setPosition(0, badgeOff, 0);
                }
            }

            if (m.hp < m.maxHp || m.kind === 'boss' || m.kind === 'elite' || m.kind === 'giant_carrier') {
                const bw = m.kind === 'boss' ? 76 : m.kind === 'elite' || m.kind === 'giant_carrier' ? 58 : 44;
                const topOff = m.kind === 'boss' ? 58 : m.kind === 'elite' || m.kind === 'giant_carrier' ? 48 : 38;
                const ratio = Math.max(0, m.hp / m.maxHp);
                g.fillColor = new Color(18, 24, 22, 220);
                g.roundRect(m.x - bw / 2, yd + topOff, bw, 5, 2);
                g.fill();
                g.fillColor = new Color(236, 78, 62, 255);
                g.roundRect(m.x - bw / 2 + 1, yd + topOff + 1, (bw - 2) * ratio, 3, 1.5);
                g.fill();
            }
        }

        for (const [id, rig] of Array.from(this._mobRigs.entries())) {
            if (!activeIds.has(id)) {
                if (rig.root?.isValid) rig.root.destroy();
                this._mobRigs.delete(id);
            }
        }
        for (const [id, mn] of Array.from(this._burrowMounds.entries())) {
            if (!activeIds.has(id)) {
                if (mn?.isValid) mn.destroy();
                this._burrowMounds.delete(id);
            }
        }
        for (const [id, sv] of Array.from(this._mobStatusViews.entries())) {
            if (!activeIds.has(id)) {
                if (sv.root?.isValid) sv.root.destroy();
                this._mobStatusViews.delete(id);
            }
        }
        const activePlantIds = new Set(this._runtimePlants.map((p) => p.uid));
        for (const [pid, gn] of Array.from(this._plantGlowNodes.entries())) {
            if (!activePlantIds.has(pid)) {
                if (gn?.isValid) gn.destroy();
                this._plantGlowNodes.delete(pid);
            }
        }
    }

    // =========================================================================
    // 玄关备战：「山海守印 · 窥敌点将卷」（含「清空重配」、真名妖王沙盘与 27 守卫）
    // =========================================================================

    private _openCardPickerImmediate(): void {
        this._inBattle = false;
        AudioManager.inst.playBgm('overworld');
        this._resetBattlefieldForStage();
        this._pickerNode.active = true;
        this._pickerNode.setSiblingIndex(this._panel.children.length - 1);
        this._renderCardPicker();
    }

    private _getFilteredPickerCards(): PlantCardDef[] {
        const ordered = ALL_DEFENSE_CARD_IDS
            .map((id) => CARD_MAP.get(id))
            .filter((c): c is PlantCardDef => !!c);
        if (this._pickerTab === 'all') return ordered;
        return ordered.filter((c) => c.tab === this._pickerTab);
    }

    private _renderCardPicker(): void {
        this._destroyChildrenSafe(this._pickerContent);
        this._previewMobEntries = [];

        const app = GameApp.inst;
        if (!app?.ready) return;

        this._stageCfg = DefenseStageSystem.inst.getStage(this._stageNum);
        const cfg = this._stageCfg;
        this._activeLoadout = DefenseStageSystem.inst.normalizeLoadout(this._stageNum);
        const maxSlots = cfg.cardSlots;

        // 1. 顶部已选出战灵植匣 + 「清空」按钮（清空后严格保留 0/N，绝不再强塞前 4 卡！）
        const topTray = this._uiNode('ChosenTray', this._pickerContent);
        topTray.setPosition(-68, 296, 0);
        const ttg = topTray.addComponent(Graphics);
        ttg.fillColor = new Color(36, 28, 22, 246);
        ttg.strokeColor = new Color(212, 174, 104, 240);
        ttg.lineWidth = 2.8;
        ttg.roundRect(-456, -40, 912, 80, 13);
        ttg.fill();
        ttg.stroke();

        this._addLabel(topTray, `出战 ${this._activeLoadout.length}/${maxSlots}`, 12, new Color(252, 232, 168, 255), -402, 14, true, 1.6);

        const clearBtn = this._uiNode('ClearDeckBtn', topTray);
        clearBtn.setPosition(-402, -14, 0);
        clearBtn.addComponent(UITransform).setContentSize(68, 24);
        const cbg = clearBtn.addComponent(Graphics);
        cbg.fillColor = this._activeLoadout.length > 0 ? new Color(138, 62, 48, 242) : new Color(68, 62, 56, 175);
        cbg.strokeColor = new Color(218, 178, 116, 195);
        cbg.lineWidth = 1.2;
        cbg.roundRect(-34, -12, 68, 24, 6);
        cbg.fill();
        cbg.stroke();
        this._addLabel(clearBtn, '清空重配', 10, new Color(255, 242, 220, 255), 0, 0, true);
        clearBtn.on(Node.EventType.TOUCH_END, () => {
            if (this._activeLoadout.length === 0) return;
            AudioManager.inst.playSfx('tap');
            DefenseStageSystem.inst.clearLoadout();
            this._pendingPickerRefresh = true;
        });

        const sw = maxSlots >= 8 ? 68 : 74;
        const sh = 58;
        const sGap = maxSlots >= 8 ? 6 : 8;
        const startX = -320;

        for (let i = 0; i < maxSlots; i++) {
            const cid = this._activeLoadout[i];
            const slotNode = this._uiNode(`ChosenSlot_${i}`, topTray);
            slotNode.setPosition(startX + i * (sw + sGap), 0, 0);
            slotNode.addComponent(UITransform).setContentSize(sw, sh);
            const sg = slotNode.addComponent(Graphics);

            if (cid) {
                const def = CARD_MAP.get(cid);
                sg.fillColor = new Color(246, 238, 214, 250);
                sg.strokeColor = new Color(224, 186, 98, 255);
                sg.lineWidth = 2;
                sg.roundRect(-sw / 2, -sh / 2, sw, sh, 7);
                sg.fill();
                sg.stroke();
                if (def) {
                    this._addLabel(slotNode, def.name, 9, new Color(54, 38, 22, 255), 0, 20, true);
                    const pArt = this._uiNode('Art', slotNode);
                    pArt.setPosition(0, 1, 0);
                    ArtLoader.applySprite(pArt, def.artKey, 30, 30);
                    this._addLabel(slotNode, `${def.spiritCost}`, 10, new Color(86, 48, 16, 255), 0, -20, true);
                }
                const moveSlot = (delta: -1 | 1, event: EventTouch) => {
                    event.propagationStopped = true;
                    const list = [...(app.saveData.defense.selectedLoadout ?? [])];
                    const from = list.indexOf(cid);
                    const to = from + delta;
                    if (from < 0 || to < 0 || to >= list.length) return;
                    [list[from], list[to]] = [list[to], list[from]];
                    app.saveData.defense.selectedLoadout = list;
                    app.persist('defense_loadout_reorder');
                    AudioManager.inst.playSfx('tap');
                    this._pendingPickerRefresh = true;
                };
                for (const direction of [-1, 1] as const) {
                    const canMove = direction < 0 ? i > 0 : i < this._activeLoadout.length - 1;
                    const orderBtn = this._uiNode(direction < 0 ? 'MoveLeft' : 'MoveRight', slotNode);
                    orderBtn.setPosition(direction < 0 ? -22 : 22, -20, 0);
                    orderBtn.addComponent(UITransform).setContentSize(16, 16);
                    const orderGfx = orderBtn.addComponent(Graphics);
                    orderGfx.fillColor = canMove ? new Color(52, 104, 78, 245) : new Color(128, 126, 112, 160);
                    orderGfx.roundRect(-8, -8, 16, 16, 4);
                    orderGfx.fill();
                    this._addLabel(orderBtn, direction < 0 ? '‹' : '›', 13, Color.WHITE, 0, 0, true);
                    orderBtn.on(Node.EventType.TOUCH_END, (event: EventTouch) => moveSlot(direction, event));
                }
                slotNode.on(Node.EventType.TOUCH_END, () => {
                    AudioManager.inst.playSfx('tap');
                    app.saveData.defense.loadoutInitialized = true;
                    const list = [...(app.saveData.defense.selectedLoadout ?? [])];
                    const idx = list.indexOf(cid);
                    if (idx >= 0) list.splice(idx, 1);
                    app.saveData.defense.selectedLoadout = list;
                    this._pendingPickerRefresh = true;
                });
            } else {
                sg.fillColor = new Color(22, 32, 28, 215);
                sg.strokeColor = new Color(118, 102, 76, 155);
                sg.lineWidth = 1.4;
                sg.roundRect(-sw / 2, -sh / 2, sw, sh, 7);
                sg.fill();
                sg.stroke();
                this._addLabel(slotNode, '空槽', 11, new Color(142, 152, 144, 185), 0, 0, false);
            }
        }

        // 右上角：「🔓 试炼全开」开关（仅开启 DBG 调试模式时展示，正式发布隐藏）
        const isDbgMode = DefenseStageSystem.inst.isDebugModeAvailable();
        const debugOn = DefenseStageSystem.inst.isDebugUnlockAll();
        if (isDbgMode) {
            const dbgBtn = this._makeArtBtn(
                this._pickerContent,
                debugOn ? '🔓 试炼全开:已启' : '🔒 试炼全开:关闭',
                168,
                56,
                debugOn ? 'ui_btn_emerald' : 'ui_btn_bronze',
                debugOn ? new Color(36, 128, 92, 248) : new Color(92, 72, 52, 245),
                () => {
                    const enabled = DefenseStageSystem.inst.toggleDebugUnlockAll();
                    this._toast(enabled ? '已开启【试炼全开】：全部 27 种守卫可自由选配！' : '已恢复农场实际种植解锁规则');
                    this._pendingPickerRefresh = true;
                },
                13
            );
            dbgBtn.node.setPosition(510, 296, 0);
        }

        // 2. 关卡章节快捷切换条
        const chapRow = this._uiNode('ChapBar', this._pickerContent);
        chapRow.setPosition(0, 228, 0);
        const chaps: Array<{ s: number; t: string }> = [
            { s: 1, t: '1关·三路' },
            { s: 11, t: '11关·灵脉' },
            { s: 26, t: '26关·水路' },
            { s: 46, t: '46关·焦岩' },
            { s: 66, t: '66关·导电' },
            { s: 86, t: '86关·双裂隙' },
            { s: 100, t: '100关·终局' },
        ];
        chaps.forEach((ch, idx) => {
            const active = Math.abs(this._stageNum - ch.s) <= 6 || this._stageNum === ch.s;
            const tab = this._uiNode('ChapTab', chapRow);
            tab.setPosition(-478 + idx * 124, 0, 0);
            tab.addComponent(UITransform).setContentSize(116, 30);
            const g = tab.addComponent(Graphics);
            g.fillColor = active ? new Color(42, 118, 92, 245) : new Color(34, 48, 44, 220);
            g.strokeColor = active ? new Color(242, 206, 118, 245) : new Color(118, 138, 126, 145);
            g.lineWidth = active ? 2 : 1;
            g.roundRect(-58, -15, 116, 30, 8);
            g.fill();
            g.stroke();
            this._addLabel(tab, ch.t, 12, active ? new Color(255, 246, 210, 255) : new Color(214, 224, 216, 235), 0, 0, active);
            tab.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._stageNum = ch.s;
                app.saveData.defense.selectedStage = ch.s;
                this._pendingPickerRefresh = true;
            });
        });

        const makeStepStage = (txt: string, x: number, delta: number) => {
            const b = this._uiNode('StepStage', chapRow);
            b.setPosition(x, 0, 0);
            b.addComponent(UITransform).setContentSize(68, 30);
            const g = b.addComponent(Graphics);
            g.fillColor = new Color(96, 72, 48, 235);
            g.strokeColor = new Color(208, 174, 112, 200);
            g.lineWidth = 1.4;
            g.roundRect(-34, -15, 68, 30, 8);
            g.fill();
            g.stroke();
            this._addLabel(b, txt, 12, new Color(255, 244, 220, 255), 0, 0, true);
            b.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._stageNum = Math.max(1, Math.min(DefenseStageSystem.inst.getTotalStages(), this._stageNum + delta));
                app.saveData.defense.selectedStage = this._stageNum;
                this._pendingPickerRefresh = true;
            });
        };
        makeStepStage('◀ -1关', 414, -1);
        makeStepStage('+1关 ▶', 492, 1);

        // 3. 左卷：「山海灵植选卡册」
        const leftScroll = this._uiNode('LeftCatalog', this._pickerContent);
        leftScroll.setPosition(-212, -26, 0);
        ArtLoader.applySprite(leftScroll, 'ui_panel_scroll', 748, 456);

        const paper = this._uiNode('CatalogPaper', leftScroll).addComponent(Graphics);
        paper.fillColor = new Color(246, 239, 222, 240);
        paper.roundRect(-326, -182, 652, 342, 12);
        paper.fill();

        const filterTabs: Array<{ id: PickerTabId; label: string }> = [
            { id: 'all', label: `全部(${ALL_DEFENSE_CARD_IDS.length})` },
            { id: 'offense', label: '射手/投手(10)' },
            { id: 'bastion', label: '护盾/高台(7)' },
            { id: 'tactic', label: '灵韵/奇袭(10)' },
        ];
        filterTabs.forEach((ft, idx) => {
            const active = this._pickerTab === ft.id;
            const tn = this._uiNode(`Filter_${ft.id}`, leftScroll);
            tn.setPosition(-232 + idx * 155, 184, 0);
            tn.addComponent(UITransform).setContentSize(144, 28);
            const tg = tn.addComponent(Graphics);
            tg.fillColor = active ? new Color(46, 122, 92, 250) : new Color(78, 60, 44, 232);
            tg.strokeColor = active ? new Color(252, 222, 126, 255) : new Color(188, 156, 106, 185);
            tg.lineWidth = active ? 2 : 1.2;
            tg.roundRect(-72, -14, 144, 28, 7);
            tg.fill();
            tg.stroke();
            this._addLabel(tn, ft.label, 12, active ? new Color(255, 248, 216, 255) : new Color(238, 228, 208, 245), 0, 0, true, 1.4);
            tn.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._pickerTab = ft.id;
                this._pickerPage = 0;
                this._pendingPickerRefresh = true;
            });
        });

        const filteredCards = this._getFilteredPickerCards();
        const pageSize = 8;
        const totalPages = Math.max(1, Math.ceil(filteredCards.length / pageSize));
        this._pickerPage = Math.max(0, Math.min(totalPages - 1, this._pickerPage));
        const pageCards = filteredCards.slice(this._pickerPage * pageSize, (this._pickerPage + 1) * pageSize);

        const cw = 148;
        const ch = 142;
        const gxGap = 14;
        const gyGap = 12;

        pageCards.forEach((def, idx) => {
            const col = idx % 4;
            const row = Math.floor(idx / 4);
            const cx = -243 + col * (cw + gxGap);
            const cy = 82 - row * (ch + gyGap);

            const unlocked = DefenseStageSystem.inst.isCardUnlocked(def.id);
            const chosen = this._activeLoadout.includes(def.id);

            const card = this._uiNode(`Pick_${def.id}`, leftScroll);
            card.setPosition(cx, cy, 0);
            card.addComponent(UITransform).setContentSize(cw, ch);

            const bg = this._uiNode('CardPaper', card);
            ArtLoader.applySprite(bg, unlocked ? 'ui_card_paper' : 'ui_card_teak', cw, ch);

            const cg = this._uiNode('CardFrame', card).addComponent(Graphics);
            if (chosen) {
                cg.fillColor = new Color(62, 152, 104, 44);
                cg.roundRect(-cw / 2, -ch / 2, cw, ch, 10);
                cg.fill();
                cg.strokeColor = new Color(46, 156, 98, 255);
                cg.lineWidth = 3;
                cg.roundRect(-cw / 2, -ch / 2, cw, ch, 10);
                cg.stroke();
            } else {
                cg.strokeColor = unlocked ? new Color(168, 138, 96, 195) : new Color(92, 82, 72, 195);
                cg.lineWidth = 1.6;
                cg.roundRect(-cw / 2, -ch / 2, cw, ch, 10);
                cg.stroke();
            }

            const [rr, rg, rb] = def.roleColor;
            cg.fillColor = new Color(rr, rg, rb, 238);
            cg.circle(-cw / 2 + 17, ch / 2 - 17, 11);
            cg.fill();
            this._addLabel(card, def.roleBadge, 11, Color.WHITE, -cw / 2 + 17, ch / 2 - 17, true, 1.3);

            cg.fillColor = new Color(42, 58, 48, 232);
            cg.roundRect(cw / 2 - 46, ch / 2 - 26, 40, 18, 5);
            cg.fill();
            this._addLabel(card, `${def.spiritCost}露`, 10, new Color(255, 236, 156, 255), cw / 2 - 26, ch / 2 - 17, true);

            const portrait = this._uiNode('Portrait', card);
            portrait.setPosition(0, 12, 0);
            ArtLoader.applySprite(portrait, def.artKey, 64, 64, () => {
                if (!unlocked) {
                    const sp = portrait.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(56, 62, 58, 185);
                }
            });

            const titleCol = unlocked ? new Color(36, 48, 38, 255) : new Color(224, 214, 198, 230);
            this._addLabel(card, def.name, 13, titleCol, 0, -28, true);

            if (chosen) {
                cg.fillColor = new Color(34, 148, 86, 242);
                cg.roundRect(-24, ch / 2 - 25, 48, 17, 5);
                cg.fill();
                this._addLabel(card, '✓已入阵', 9, Color.WHITE, 0, ch / 2 - 16, true);
            }
            // 无论是否已入阵，卡片底部始终保留技能简介，不再被覆盖！
            const subTxt = !unlocked
                ? `🔒 ${DefenseStageSystem.inst.getUnlockClue(def.id)}`
                : def.shortDesc;
            const subCol = !unlocked
                ? new Color(216, 188, 148, 225)
                : chosen
                    ? new Color(28, 110, 68, 255)
                    : new Color(84, 72, 56, 240);
            this._addLabel(card, subTxt, 10, subCol, 0, -48, false);

            card.on(Node.EventType.TOUCH_END, () => {
                this._inspectedCardId = def.id;
                if (!unlocked) {
                    AudioManager.inst.playSfx('hit');
                    this._toast(`【${def.name}】${def.detailTip}（${DefenseStageSystem.inst.getUnlockClue(def.id)} · 可点广告借此株）`);
                    this._pendingPickerRefresh = true;
                    return;
                }
                AudioManager.inst.playSfx('tap');
                app.saveData.defense.loadoutInitialized = true;
                const list = [...(app.saveData.defense.selectedLoadout ?? [])];
                const posIdx = list.indexOf(def.id);
                if (posIdx >= 0) {
                    list.splice(posIdx, 1);
                } else {
                    if (list.length >= maxSlots) {
                        this._toast(`本关最多携带 ${maxSlots} 种守卫，请先卸下 1 株或点「清空重配」`);
                        return;
                    }
                    list.push(def.id);
                }
                app.saveData.defense.selectedLoadout = list;
                this._pendingPickerRefresh = true;
            });
        });

        if (totalPages > 1) {
            const pageBar = this._uiNode('PageBar', leftScroll);
            pageBar.setPosition(0, -162, 0);
            this._addLabel(pageBar, `第 ${this._pickerPage + 1} / ${totalPages} 页（支持滚轮翻页）`, 12, new Color(76, 58, 38, 245), 0, 0, true);

            const mkPageBtn = (txt: string, px: number, enabled: boolean, delta: number) => {
                const pb = this._uiNode('PgBtn', pageBar);
                pb.setPosition(px, 0, 0);
                pb.addComponent(UITransform).setContentSize(88, 26);
                const g = pb.addComponent(Graphics);
                g.fillColor = enabled ? new Color(56, 118, 92, 242) : new Color(148, 138, 124, 165);
                g.roundRect(-44, -13, 88, 26, 6);
                g.fill();
                this._addLabel(pb, txt, 11, Color.WHITE, 0, 0, true);
                if (enabled) {
                    pb.on(Node.EventType.TOUCH_END, () => {
                        AudioManager.inst.playSfx('tap');
                        this._pickerPage = Math.max(0, Math.min(totalPages - 1, this._pickerPage + delta));
                        this._pendingPickerRefresh = true;
                    });
                }
            };
            mkPageBtn('◀ 上一页', -176, this._pickerPage > 0, -1);
            mkPageBtn('下一页 ▶', 176, this._pickerPage < totalPages - 1, 1);
        }

        // 4. 右侧：「窥敌沙盘」（严格分区排版：上标题 + 中双排骨骼立绘 + 下破阵克制情报，100% 零文字溢出重叠！）
        const rightBox = this._uiNode('RightDiorama', this._pickerContent);
        rightBox.setPosition(388, -26, 0);
        const rbg = rightBox.addComponent(Graphics);
        rbg.fillColor = new Color(22, 36, 34, 244);
        rbg.strokeColor = new Color(204, 168, 102, 235);
        rbg.lineWidth = 2.6;
        rbg.roundRect(-192, -214, 384, 428, 14);
        rbg.fill();
        rbg.stroke();

        // 沙盘绿茵台（严格限定在 y = 20 .. 198，与下方文案留出充足净空！）
        rbg.fillColor = new Color(42, 76, 58, 238);
        rbg.roundRect(-174, 20, 348, 178, 10);
        rbg.fill();
        rbg.strokeColor = new Color(128, 178, 138, 110);
        rbg.lineWidth = 1.2;
        rbg.roundRect(-174, 20, 348, 178, 10);
        rbg.stroke();

        this._addLabel(rightBox, `第 ${this._stageNum} 关 · ${cfg.biomeName}`, 15, new Color(255, 236, 174, 255), 0, 182, true, 2);
        this._addLabel(rightBox, `${cfg.activeRows.length}路 · ${cfg.waves}波妖潮 · 🦊青云灵狐伴战衔露`, 10, new Color(184, 224, 206, 240), 0, 162, false);

        const previewList = ((cfg.monsterPreview.length > 0 ? cfg.monsterPreview : ['imp', 'golem']) as DefenseMobKind[]).slice(0, 6);
        const hasTwoRows = previewList.length > 3;
        previewList.forEach((mk, idx) => {
            const rowIdx = Math.floor(idx / 3);
            const colIdx = idx % 3;
            const rowCount = rowIdx === 0 ? Math.min(3, previewList.length) : previewList.length - 3;
            const spanX = rowCount === 1 ? 0 : rowCount === 2 ? 112 : 216;
            const px = rowCount === 1 ? 0 : -spanX / 2 + colIdx * (spanX / Math.max(1, rowCount - 1));
            const py = hasTwoRows ? (rowIdx === 0 ? 124 : 58) : 92;

            rbg.fillColor = new Color(12, 20, 18, 95);
            rbg.ellipse(px, py - 18, 20, 6);
            rbg.fill();

            const holder = this._uiNode(`PrevMob_${mk}_${idx}`, rightBox);
            holder.setPosition(px, py, 0);
            holder.addComponent(UITransform).setContentSize(68, 64);

            const boxSz = mk === 'boss' ? 70 : mk === 'elite' ? 62 : 54;
            const rig = this._createDefenseMobRig(holder, mk, boxSz);
            rig.root.setPosition(0, 2, 0);
            this._previewMobEntries.push({ rig, baseY: 2, phase: idx * 1.1 });

            const meta = this._getMobMeta(mk, this._stageNum);
            const nameCol = mk === 'boss' || mk === 'elite' ? new Color(255, 216, 116, 255) : new Color(252, 244, 218, 255);
            this._addLabel(holder, meta.name, 10, nameCol, 0, -25, true, 1.4);

            holder.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._toast(`【${meta.name}】${meta.trait}`);
            });
        });

        const recCardNames = (cfg.recommendCards ?? [])
            .map((cid) => CARD_MAP.get(cid)?.name)
            .filter((nm): nm is string => !!nm)
            .slice(0, 4)
            .map((nm) => `【${nm}】`)
            .join('');

        const sortedTraits = [...previewList].reverse().slice(0, 2);
        const traitLines = sortedTraits.map((mk) => {
            const m = this._getMobMeta(mk, this._stageNum);
            return `• ${m.name}：${m.trait}`;
        }).join('\n');

        // 文案框：展示关卡情报 + 点选灵植的完整 detailTip（再也不用猜灵植作用！）
        const inspectedDef = this._inspectedCardId ? CARD_MAP.get(this._inspectedCardId) : undefined;
        const inspectedLine = inspectedDef
            ? `✦【${inspectedDef.name}·${inspectedDef.spiritCost}露·冷却${inspectedDef.cooldownSec}s】${inspectedDef.detailTip}\n`
            : '';
        const infoNode = this._uiNode('StageDesc', rightBox);
        infoNode.setPosition(0, -44, 0);
        infoNode.addComponent(UITransform).setContentSize(348, 114);
        const infoLbl = infoNode.addComponent(Label);
        infoLbl.string =
            inspectedLine +
            `${cfg.description}\n` +
            (recCardNames ? `💡 推荐克制：${recCardNames}\n` : '') +
            `${traitLines}`;
        infoLbl.fontSize = 11;
        infoLbl.lineHeight = 16;
        infoLbl.overflow = Label.Overflow.SHRINK;
        infoLbl.color = new Color(228, 240, 232, 255);

        // 一键按推荐配阵（手游省心一键装卡） + 保留激励广告借植位
        const autoBtn = this._makeArtBtn(
            rightBox, '⚡ 一键推荐配阵', 152, 34, 'ui_btn_emerald', new Color(36, 128, 92, 246),
            () => {
                AudioManager.inst.playSfx('tap');
                const unlocked = DefenseStageSystem.inst.getUnlockedCardIds();
                const picked: string[] = [];
                for (const rid of (cfg.recommendCards ?? [])) {
                    if (unlocked.includes(rid) && !picked.includes(rid) && picked.length < maxSlots) picked.push(rid);
                }
                for (const uid of unlocked) {
                    if (!picked.includes(uid) && picked.length < maxSlots) picked.push(uid);
                }
                app.saveData.defense.loadoutInitialized = true;
                app.saveData.defense.selectedLoadout = picked;
                this._toast(`⚡ 已自动装入 ${picked.length}/${maxSlots} 株本关推荐守卫！`);
                this._pendingPickerRefresh = true;
            }, 12
        );
        autoBtn.node.setPosition(-92, -138, 0);

        const trialBtn = this._makeArtBtn(
            rightBox, '🎬 广告借克制灵植', 176, 34, 'ui_btn_vermilion', new Color(164, 72, 48, 245),
            () => {
                void DefenseStageSystem.inst.borrowTrialCardViaAd().then((res) => {
                    this._toast(res.message);
                    if (res.ok) this._pendingPickerRefresh = true;
                });
            }, 12
        );
        trialBtn.node.setPosition(86, -138, 0);

        const prepDefMeal = app.saveData.indoor?.activeDefenseMeal ?? null;
        const prepDefMealEffect = prepDefMeal
            ? parseMealEffect(prepDefMeal.recipeId, prepDefMeal.buffDesc, undefined, 'defense')
            : null;
        const mealBarTxt = prepDefMeal
            ? `🍽 防线食盒已备：【${prepDefMeal.name}】（${prepDefMealEffect?.summary ?? ''}）`
            : '🍽 未备防线食盒（可去室外灶棚「江河鱼鲜」烹制享用）';
        this._addLabel(
            rightBox,
            mealBarTxt,
            10,
            prepDefMeal ? new Color(255, 232, 138, 255) : new Color(188, 204, 194, 215),
            0,
            -184,
            true
        );

        // 5. 底部按钮（清爽并排，彻底避免顶部出战槽与模式按钮重叠）
        const backBtn = this._makeArtBtn(
            this._pickerContent, '返回主岛', 142, 48, 'ui_btn_bronze', new Color(112, 82, 56, 245),
            () => this.close(), 15
        );
        backBtn.node.setPosition(-470, -286, 0);

        const endlessUnlocked = (app.saveData.defense.highestClearedStage ?? 0) >= 30 || debugOn;
        const endlessBest = app.saveData.defense.endlessBestWave ?? 0;
        const endlessBtn = this._makeArtBtn(
            this._pickerContent,
            this._battleMode === 'endless' ? '♾ 无尽中(回主线)' : (endlessUnlocked ? `♾ 归墟无尽(${endlessBest}波)` : '🔒 无尽(30关)'),
            162, 48,
            this._battleMode === 'endless' ? 'ui_btn_emerald' : 'ui_btn_bronze',
            this._battleMode === 'endless' ? new Color(36, 128, 92, 248) : new Color(68, 56, 86, 242),
            () => {
                if (!endlessUnlocked) {
                    this._toast(
                        isDbgMode
                            ? '通关第 30 关（或开启「试炼全开」）即可解锁【归墟无尽阵】！'
                            : '通关第 30 关即可解锁【归墟无尽阵】！'
                    );
                    return;
                }
                this._battleMode = this._battleMode === 'endless' ? 'stage' : 'endless';
                this._resetBattlefieldForStage();
                this._pendingPickerRefresh = true;
            }, 12
        );
        endlessBtn.node.setPosition(-298, -286, 0);

        const sealNeed = !!(app.saveData.defense.sealBroken || (app.saveData.defense.sealPressure ?? 0) >= 100);
        if (sealNeed || this._battleMode === 'seal_raid' || debugOn) {
            const raidBtn = this._makeArtBtn(
                this._pickerContent,
                this._battleMode === 'seal_raid' ? '🔥 夜袭中(回主线)' : (app.saveData.defense.sealBroken ? '🔥 重铸封印!' : '🔥 破封夜袭'),
                156, 48,
                'ui_btn_vermilion',
                new Color(172, 62, 42, 248),
                () => {
                    this._battleMode = this._battleMode === 'seal_raid' ? 'stage' : 'seal_raid';
                    this._resetBattlefieldForStage();
                    this._pendingPickerRefresh = true;
                }, 12
            );
            raidBtn.node.setPosition(344, -286, 0);
        }

        const fightBtn = this._makeArtBtn(
            this._pickerContent,
            this._battleMode === 'seal_raid'
                ? (app.saveData.defense.sealBroken ? '🔥 摇铃迎战 · 重铸封印' : '🔥 摇铃迎战 · 镇压破封夜袭')
                : this._battleMode === 'endless'
                    ? '♾ 摇铃迎战 · 开启归墟无尽阵'
                    : `⚔️ 摇铃迎战 · 开启第 ${this._stageNum} 关`,
            386,
            54,
            'ui_btn_emerald',
            new Color(36, 128, 92, 252),
            () => {
                if (this._activeLoadout.length === 0) {
                    this._toast('请至少选 1 株守卫灵植出战！');
                    return;
                }
                app.persist('defense_loadout_lock');
                this._pendingEnterField = true;
            },
            18
        );
        fightBtn.node.setPosition(68, -286, 0);
    }

    private _toast(msg: string): void {
        // 防线为全屏顶层界面，所有提示统一走防线内顶部横幅显示，避免被遮挡在主岛 HUD 底层！
        this._showBanner(msg, 2.6);
    }
}
