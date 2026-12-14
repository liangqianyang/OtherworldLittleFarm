/**
 * 《异界小农场 2.0》V1.3：2880×1620 阔境手绘大地图（动态流水、真鱼荷塘、零穿模碰撞、无圆圈干扰）
 * - 地图面积翻倍至 2880×1620，中庭四门、北境石坛、东侧大农田、东北灵泉荷塘、西岸南北双开荒旷野与南岸海湾全区疏通，开荒区不挡主路。
 * - 严格像素级水体/栅栏/桥面碰撞并通过全图可达性验证，杜绝穿栅栏、下河与桥头卡死。
 * - 河流配备多层北向南动态流水波纹与水光，东北荷塘采用真实手绘鱼类贴图游动，移除脚下橙色选中圆圈。
 */

import {
    _decorator,
    Color,
    Component,
    EventKeyboard,
    EventTouch,
    Graphics,
    input,
    Input,
    KeyCode,
    Label,
    LabelOutline,
    Layers,
    Node,
    Sprite,
    SpriteFrame,
    UIOpacity,
    UITransform,
    Vec2,
} from 'cc';
import type { RiverSegmentId } from '../../core/GameTypes';
import { DataManager } from '../../core/DataManager';
import { EventBus } from '../../core/EventBus';
import { GameApp } from '../../app/GameApp';
import { OverworldRuntime } from './OverworldRuntime';
import { FarmSystem } from '../farm/FarmSystem';
import { FishingOverlay } from '../../ui/FishingOverlay';
import { IndoorOverlay } from '../../ui/IndoorOverlay';
import { NpcDialogOverlay, type NpcId } from '../../ui/NpcDialogOverlay';
import { DungeonOverlay } from '../../ui/DungeonOverlay';
import { DefenseOverlay } from '../../ui/DefenseOverlay';
import { SettingsOverlay } from '../../ui/SettingsOverlay';
import { VoyageOverlay } from '../../ui/VoyageOverlay';
import { ArtLoader, OVERWORLD_CORE_RIG_KEYS } from '../../core/ArtLoader';
import { AudioManager } from '../../core/AudioManager';
import { OverworldPlayerRigView, SpiritFoxRigView } from '../../core/RigAnimator';
import { getViewportMetrics, isTouchPlatform } from '../../core/ScreenLayout';

const { ccclass } = _decorator;

export interface InteractTarget {
    id: string;
    kind:
        | 'plot'
        | 'obstacle'
        | 'cottage'
        | 'kitchen'
        | 'shipping'
        | 'npc'
        | 'fishing'
        | 'seal'
        | 'portal'
        | 'dock'
        | 'grove_bamboo'
        | 'grove_peach';
    x: number;
    y: number;
    label: string;
    hint?: string;
    plotId?: number;
    obstacleTier?: 1 | 2 | 3;
    rewardItem?: 'wood' | 'stone';
    rewardCount?: number;
    npcId?: NpcId;
    riverSegment?: RiverSegmentId;
    groveNodeId?: string;
}

interface ObstacleDef {
    id: string;
    x: number;
    y: number;
    tier: 1 | 2 | 3;
    style: 'grass' | 'shrub' | 'boulder';
    name: string;
    rewardItem: 'wood' | 'stone';
    rewardCount: number;
}

interface PondFishView {
    node: Node;
    bodyNode: Node;
    tailPivot: Node;
    shadowGfx: Graphics;
    species: 'koi_red' | 'koi_gold' | 'crucian';
    x: number;
    y: number;
    tx: number;
    ty: number;
    heading: number;
    curSpeed: number;
    targetSpeed: number;
    stateTimer: number;
    resting: boolean;
    wigglePhase: number;
    rippleCooldown: number;
}

interface GroveSpotDef {
    id: string;
    x: number;
    y: number;
    scale: number;
    flip?: boolean;
}

interface GroveParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    life: number;
    maxLife: number;
    kind: 'petal' | 'bamboo_leaf';
    node?: Node;
    op?: UIOpacity;
}

interface WaterRipple {
    x: number;
    y: number;
    r: number;
    maxR: number;
    life: number;
    maxLife: number;
}

const MAP_W = 2880;
const MAP_H = 1620;
const WORLD_HALF_W = MAP_W / 2; // 1440
const WORLD_HALF_H = MAP_H / 2; // 810
const VIEW_HALF_W = 640;
const VIEW_HALF_H = 360;
const PLAYER_SPEED = 205;
const INTERACT_RADIUS = 104;

/** 像素级实测采样的河道左右岸边界表（每 60px 一档，线性插值） */
const RIVER_TABLE: readonly [number, number, number][] = [
    [780, -430, -238], [720, -460, -268], [660, -466, -274], [600, -460, -256],
    [540, -382, -220], [480, -370, -214], [420, -352, -160], [360, -358, -172],
    [300, -382, -184], [240, -424, -244], [180, -466, -268], [120, -496, -328],
    [60, -526, -328], [0, -470, -310], [-60, -470, -310], [-120, -502, -292],
    [-180, -466, -298], [-240, -394, -196], [-300, -394, -184], [-360, -388, -190],
    [-420, -412, -214], [-480, -442, -244], [-540, -496, -274], [-600, -526, -316],
    [-660, -610, -328], [-720, -658, -64], [-780, -718, -64],
];

/** 南岸海湾水岸线（wx → 可站立最低 py） */
const BAY_SHORE: readonly [number, number][] = [
    [-1440, -760], [-1000, -760], [-800, -760], [-700, -730], [-600, -630],
    [-500, -540], [-200, -620], [-100, -610], [0, -595], [100, -580],
    [200, -595], [300, -605], [400, -605], [500, -615], [600, -595],
    [700, -615], [800, -635], [900, -670], [1000, -700], [1200, -700], [1440, -730],
];

const RIVER_BOUNDS_SCRATCH: [number, number] = [0, 0];

function getRiverBounds(py: number): [number, number] {
    if (py >= RIVER_TABLE[0][0]) {
        RIVER_BOUNDS_SCRATCH[0] = RIVER_TABLE[0][1];
        RIVER_BOUNDS_SCRATCH[1] = RIVER_TABLE[0][2];
        return RIVER_BOUNDS_SCRATCH;
    }
    const last = RIVER_TABLE[RIVER_TABLE.length - 1];
    if (py <= last[0]) {
        RIVER_BOUNDS_SCRATCH[0] = last[1];
        RIVER_BOUNDS_SCRATCH[1] = last[2];
        return RIVER_BOUNDS_SCRATCH;
    }
    for (let i = 0; i < RIVER_TABLE.length - 1; i++) {
        const [y0, l0, r0] = RIVER_TABLE[i];
        const [y1, l1, r1] = RIVER_TABLE[i + 1];
        if (py <= y0 && py >= y1) {
            const t = (y0 - py) / (y0 - y1);
            RIVER_BOUNDS_SCRATCH[0] = l0 + (l1 - l0) * t;
            RIVER_BOUNDS_SCRATCH[1] = r0 + (r1 - r0) * t;
            return RIVER_BOUNDS_SCRATCH;
        }
    }
    RIVER_BOUNDS_SCRATCH[0] = -450;
    RIVER_BOUNDS_SCRATCH[1] = -280;
    return RIVER_BOUNDS_SCRATCH;
}

function getBayMinY(px: number): number {
    if (px <= BAY_SHORE[0][0]) return BAY_SHORE[0][1];
    const last = BAY_SHORE[BAY_SHORE.length - 1];
    if (px >= last[0]) return last[1];
    for (let i = 0; i < BAY_SHORE.length - 1; i++) {
        const [x0, y0] = BAY_SHORE[i];
        const [x1, y1] = BAY_SHORE[i + 1];
        if (px >= x0 && px <= x1) {
            const t = (px - x0) / (x1 - x0);
            return y0 + (y1 - y0) * t;
        }
    }
    return -620;
}

function hitBox(px: number, py: number, x1: number, y1: number, x2: number, y2: number): boolean {
    return px > x1 && px < x2 && py > y1 && py < y2;
}

function canStandAt(px: number, py: number): boolean {
    const [rLeft, rRight] = getRiverBounds(py);
    const onBridgeDeck = px >= -545 && px <= -265 && py >= -42 && py <= -16;
    if (px > rLeft - 8 && px < rRight + 8 && !onBridgeDeck) return false;
    if (py < getBayMinY(px)) return false;

    const inPond = ((px - 975) / 282) ** 2 + ((py - 475) / 178) ** 2 < 1;
    if (inPond) return false;

    if (hitBox(px, py, -16, 30, 196, 168)) return false;
    if (hitBox(px, py, 310, 32, 460, 158)) return false;
    if (hitBox(px, py, 10, 672, 146, 795)) return false;
    if (hitBox(px, py, 326, 672, 458, 795)) return false;
    if (hitBox(px, py, 654, 34, 756, 114)) return false;
    if (hitBox(px, py, -1095, 438, -955, 535)) return false;

    if (hitBox(px, py, -98, 405, 140, 582)) return false;
    if (hitBox(px, py, 330, 405, 568, 582)) return false;

    if (hitBox(px, py, -105, 178, 165, 224)) return false;
    if (hitBox(px, py, 305, 178, 562, 224)) return false;
    if (hitBox(px, py, -105, -296, 165, -246)) return false;
    if (hitBox(px, py, 305, -296, 562, -246)) return false;
    if (hitBox(px, py, -105, 30, -72, 224)) return false;
    if (hitBox(px, py, -105, -296, -72, -65)) return false;
    if (hitBox(px, py, 530, 22, 565, 224)) return false;
    if (hitBox(px, py, 530, -296, 565, -95)) return false;

    if (hitBox(px, py, 755, 182, 1345, 228)) return false;
    if (hitBox(px, py, 755, -395, 1345, -348)) return false;
    if (hitBox(px, py, 1310, -395, 1355, 228)) return false;
    if (hitBox(px, py, 752, 22, 795, 228)) return false;
    if (hitBox(px, py, 752, -395, 795, -115)) return false;

    if (hitBox(px, py, -1248, 126, -728, 164)) return false;
    if (hitBox(px, py, -1248, -206, -728, -168)) return false;
    if (hitBox(px, py, -1254, -206, -1218, 164)) return false;
    if (hitBox(px, py, -760, 32, -724, 164)) return false;
    if (hitBox(px, py, -760, -206, -724, -78)) return false;

    return true;
}

const WATER_FX_INTERVAL_MOBILE = 1 / 12;
const WATER_FX_INTERVAL_DESKTOP = 1 / 24;
const WATER_PTS_X: number[] = [];
const WATER_PTS_Y: number[] = [];
const WATER_FOAM_SPOTS: readonly [number, number, number][] = [
    [-442, -52, 16], [-368, -56, 18], [-495, 118, 12], [-285, 138, 11],
    [-485, -162, 12], [-268, -182, 11],
];
const WATER_RIPPLE_SPOTS: readonly [number, number][] = [[-238, 290], [835, 395], [-235, -355]];
const WATER_COLOR_CACHE = new Map<number, Color>();

function waterColor(r: number, g: number, b: number, a: number): Color {
    const key = (((r * 256 + g) * 256 + b) * 256 + a);
    let color = WATER_COLOR_CACHE.get(key);
    if (!color) {
        color = new Color(r, g, b, a);
        WATER_COLOR_CACHE.set(key, color);
    }
    return color;
}

/** 东侧手绘木栅栏内 4×3 主田左半区（开局直接可种的 6 块农田） */
const STARTER_PLOT_COORDS: { x: number; y: number }[] = [
    { x: 880, y: 90 }, { x: 1005, y: 90 },
    { x: 880, y: -55 }, { x: 1005, y: -55 },
    { x: 880, y: -200 }, { x: 1005, y: -200 },
];

/** 剩余 18 块分阶段解锁农田（东侧轻草 6 块 + 溪西灵壤梯田院 12 块 = 全岛 24 块精炼良田，避开左上角 HUD 且留足竹林桃林） */
const OBSTACLES: ObstacleDef[] = [
    // 东侧 4×3 右半区：6 块薄草荒地
    { id: 'obs_east_grass_0', x: 1130, y: 90, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },
    { id: 'obs_east_grass_1', x: 1255, y: 90, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },
    { id: 'obs_east_grass_2', x: 1130, y: -55, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },
    { id: 'obs_east_grass_3', x: 1255, y: -55, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },
    { id: 'obs_east_grass_4', x: 1130, y: -200, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },
    { id: 'obs_east_grass_5', x: 1255, y: -200, tier: 1, style: 'grass', name: '东田杂草', rewardItem: 'wood', rewardCount: 2 },

    // 溪西中央灵壤梯田院（4×3 = 12 块，过木拱桥直行即达，彻底告别西北碎石撞 HUD）
    // 一阶灌木碎石（西侧 2×3 = 6 块）
    { id: 'obs_west_t1_0', x: -1155, y: 74, tier: 1, style: 'shrub', name: '梯田灌丛', rewardItem: 'wood', rewardCount: 4 },
    { id: 'obs_west_t1_1', x: -1040, y: 74, tier: 1, style: 'shrub', name: '苔藓碎石', rewardItem: 'stone', rewardCount: 4 },
    { id: 'obs_west_t1_2', x: -1155, y: -22, tier: 1, style: 'shrub', name: '苔藓碎石', rewardItem: 'stone', rewardCount: 4 },
    { id: 'obs_west_t1_3', x: -1040, y: -22, tier: 1, style: 'shrub', name: '梯田灌丛', rewardItem: 'wood', rewardCount: 5 },
    { id: 'obs_west_t1_4', x: -1155, y: -118, tier: 1, style: 'shrub', name: '枯木灌丛', rewardItem: 'wood', rewardCount: 5 },
    { id: 'obs_west_t1_5', x: -1040, y: -118, tier: 1, style: 'shrub', name: '苔藓碎石', rewardItem: 'stone', rewardCount: 5 },

    // 二阶灵岩铁木（东侧 2×3 = 6 块）
    { id: 'obs_west_t2_0', x: -925, y: 74, tier: 2, style: 'boulder', name: '二阶灵岩', rewardItem: 'stone', rewardCount: 7 },
    { id: 'obs_west_t2_1', x: -810, y: 74, tier: 2, style: 'boulder', name: '二阶铁木', rewardItem: 'wood', rewardCount: 7 },
    { id: 'obs_west_t2_2', x: -925, y: -22, tier: 2, style: 'boulder', name: '二阶铁木', rewardItem: 'wood', rewardCount: 8 },
    { id: 'obs_west_t2_3', x: -810, y: -22, tier: 2, style: 'boulder', name: '二阶灵岩', rewardItem: 'stone', rewardCount: 8 },
    { id: 'obs_west_t2_4', x: -925, y: -118, tier: 2, style: 'boulder', name: '二阶灵岩', rewardItem: 'stone', rewardCount: 8 },
    { id: 'obs_west_t2_5', x: -810, y: -118, tier: 2, style: 'boulder', name: '二阶铁木', rewardItem: 'wood', rewardCount: 8 },
];

/** V10 西北幽篁竹海：5 处动态破土竹笋点（春挖春笋/穿云笋，雨天全刷；冬掘冬笋） */
const BAMBOO_SHOOT_SPOTS: readonly GroveSpotDef[] = [
    { id: 'bamboo_shoot_0', x: -1185, y: 348, scale: 1.0 },
    { id: 'bamboo_shoot_1', x: -915, y: 332, scale: 0.94 },
    { id: 'bamboo_shoot_2', x: -755, y: 425, scale: 1.02 },
    { id: 'bamboo_shoot_3', x: -1165, y: 552, scale: 0.96 },
    { id: 'bamboo_shoot_4', x: -805, y: 580, scale: 1.0 },
];

/** V10 西南十里桃坞：6 株四季动态灵桃树（春赏落英采桃花瓣、夏秋挂果摘灵桃、冬覆瑞雪） */
const PEACH_TREE_SPOTS: readonly GroveSpotDef[] = [
    { id: 'peach_tree_0', x: -1205, y: -320, scale: 0.96, flip: false },
    { id: 'peach_tree_1', x: -970, y: -305, scale: 1.04, flip: true },
    { id: 'peach_tree_2', x: -745, y: -340, scale: 0.94, flip: false },
    { id: 'peach_tree_3', x: -1140, y: -515, scale: 1.02, flip: true },
    { id: 'peach_tree_4', x: -890, y: -505, scale: 0.98, flip: false },
    { id: 'peach_tree_5', x: -675, y: -510, scale: 0.92, flip: true },
];

const FISH_ID_TO_ART: Record<string, string> = {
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
        };

@ccclass('OverworldController')
export class OverworldController extends Component {
    private static _inst: OverworldController | null = null;

    private _worldRoot!: Node;
    private _staticShadowGfx!: Graphics;
    private _waterFxGfx!: Graphics;
    private _pondFishLayer!: Node;
    private _pondFishViews: PondFishView[] = [];
    private _pondFishSig = '';
    private _pondRipples: WaterRipple[] = [];
    private _plotsLayer!: Node;
    private _obstaclesLayer!: Node;
    private _playerNode!: Node;
    private _playerBody!: Node;
    private _playerRig!: OverworldPlayerRigView;
    private _actionAnimTimer = 0;
    private _bridgeFrontRail!: Node;
    private _petNode!: Node;
    private _petRig!: SpiritFoxRigView;
    private _petPos = new Vec2(180, -90);
    private _petVel = new Vec2(0, 0);
    private _petFollowing = false;
    private _petGiftBadge!: Node;
    private _petGiftLbl!: Label;
    private _petForageTimer = 18;
    private _petGiftReady = false;
    private _petRewardShowTimer = 0;
    private _dockOldNode!: Node;
    private _dockSailNode!: Node;
    private _joyBase!: Node;
    private _joyKnob!: Node;

    private _playerPos = new Vec2(235, -70);
    private _keys = new Set<KeyCode>();
    private _joyActive = false;
    private _joyOrigin = new Vec2();
    private _joyDir = new Vec2();
    private _walkPhase = 0;
    private _facingX = 1;
    private _facingDir: 'front' | 'side' | 'back' = 'front';
    private _walkFrames: Record<'front' | 'side' | 'back', (SpriteFrame | null)[]> = {
        front: [null, null, null, null],
        side: [null, null, null, null],
        back: [null, null, null, null],
    };
    private _idleSprites: Partial<Record<'front' | 'side' | 'back', SpriteFrame>> = {};
    private _animFrameIdx = 0;
    private _animTimer = 0;
    private _dustTimer = 0;
    private _dusts: { x: number; y: number; r: number; life: number; rot?: number; node?: Node; op?: UIOpacity }[] = [];
    private _smokePuffs: { x: number; y: number; r: number; life: number; maxLife: number; rot?: number; node?: Node; op?: UIOpacity }[] = [];
    private _smokeTimer = 0;
    private _ambientSpriteLayer!: Node;
    private _dustPool: { node: Node; op: UIOpacity }[] = [];
    private _smokePool: { node: Node; op: UIOpacity }[] = [];
    private _petalPool: { node: Node; op: UIOpacity }[] = [];
    private _leafPool: { node: Node; op: UIOpacity }[] = [];
    private _ambientTime = 0;
    private _waterFxElapsed = 0;
    private _waterFxInterval = WATER_FX_INTERVAL_DESKTOP;
    private _isTouchMobile = false;
    private _targetRefreshElapsed = 0.1;

    private _plotNodes = new Map<number, { root: Node; gfx: Graphics; soilNode: Node; soilKey: string; matureGlow: Node; lbl: Label; cropNode: Node; cropKey: string }>();
    private _obstacleNodes = new Map<string, Node>();
    private _bambooShootNodes = new Map<string, { root: Node; artNode: Node; artKey: string }>();
    private _peachTreeNodes = new Map<string, { root: Node; artNode: Node; artKey: string; shakeTimer: number }>();
    private _proximityLabels: { node: Node; x: number; y: number }[] = [];
    private _groveLayer!: Node;
    private _groveParticles: GroveParticle[] = [];
    private _groveParticleTimer = 0;
    private _nearestTarget: InteractTarget | null = null;
    private _cullables: { node: Node; x: number; y: number; hw: number; hh: number }[] = [];
    private _lastCullCamX = 1e9;
    private _lastCullCamY = 1e9;
    private _worldBuilt = false;

    public static get inst(): OverworldController | null {
        return this._inst;
    }

    public get nearestTarget(): InteractTarget | null {
        return this._nearestTarget;
    }

    /** 判断主角是否正处于东侧主田或溪西梯田院附近（供 HUD 种子袋智能上下文显隐） */
    public isPlayerNearFarm(): boolean {
        const px = this._playerPos.x;
        const py = this._playerPos.y;
        const nearEastFarm = px >= 680 && px <= 1380 && py >= -420 && py <= 260;
        const nearWestFarm = px >= -1290 && px <= -670 && py >= -240 && py <= 200;
        return nearEastFarm || nearWestFarm;
    }

    /** 采摘桃树时触发树冠弹性轻晃与落叶动画 */
    public triggerPeachTreeShake(treeId: string): void {
        const t = this._peachTreeNodes.get(treeId);
        if (t) t.shakeTimer = 0.45;
    }

    protected onLoad(): void {
        OverworldController._inst = this;
        OverworldRuntime.controller = this;
        input.on(Input.EventType.KEY_DOWN, this._onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this._onKeyUp, this);
        EventBus.inst.on('dayAdvanced', this.refreshWorldObjects, this);
        EventBus.inst.on('saveCompleted', this.refreshWorldObjects, this);
    }

    /** 延迟到玩家离开封面进岛时才搭建主岛世界与加载分包贴图，避免首屏冷启动耗时飙升 */
    public ensureWorldBuilt(): void {
        if (this._worldBuilt) return;
        this._worldBuilt = true;
        this._buildWorldScene();
        this._buildTouchJoystickLayer();
        if (GameApp.inst?.ready) {
            this.refreshWorldObjects();
        }
    }

    protected start(): void {
        this.schedule(this._waitReady, 0.1);
    }

    protected onDestroy(): void {
        if (OverworldController._inst === this) OverworldController._inst = null;
        if (OverworldRuntime.controller === this) OverworldRuntime.controller = null;
        this.unschedule(this._waitReady);
        input.off(Input.EventType.KEY_DOWN, this._onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this._onKeyUp, this);
        EventBus.inst.offTarget(this);
    }

    private _waitReady(): void {
        if (GameApp.inst?.ready) {
            if (this._worldBuilt) this.refreshWorldObjects();
            this.unschedule(this._waitReady);
        }
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _isModalOpen(): boolean {
        return !!(
            FishingOverlay?.inst?.isOpen ||
            IndoorOverlay?.inst?.isOpen ||
            NpcDialogOverlay?.inst?.isOpen ||
            DungeonOverlay?.inst?.isOpen ||
            DefenseOverlay?.inst?.isOpen ||
            SettingsOverlay?.inst?.isOpen ||
            OverworldRuntime.titleOpen ||
            VoyageOverlay?.inst?.isOpen
        );
    }

    /** 全屏遮挡界面打开时隐藏底层主岛世界，彻底消除全面屏边缘穿帮并大幅降低 GPU 开销 */
    private _isFullScreenOverlayOpen(): boolean {
        return !!(
            OverworldRuntime.titleOpen ||
            DungeonOverlay?.inst?.isOpen ||
            DefenseOverlay?.inst?.isOpen ||
            VoyageOverlay?.inst?.isOpen ||
            IndoorOverlay?.inst?.isOpen ||
            FishingOverlay?.inst?.isOpen
        );
    }

    private _acquireFxSprite(
        pool: { node: Node; op: UIOpacity }[],
        name: string,
        artKey: string,
        size: number,
        tint?: Color
    ): { node: Node; op: UIOpacity } | null {
        const reused = pool.pop();
        if (reused && reused.node.isValid) {
            reused.node.active = true;
            return reused;
        }
        if (!this._ambientSpriteLayer?.isValid) return null;
        const node = this._uiNode(name, this._ambientSpriteLayer);
        const op = node.addComponent(UIOpacity);
        ArtLoader.applySprite(node, artKey, size, size, () => {
            if (!tint || !node.isValid) return;
            const sp = node.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = tint;
        });
        return { node, op };
    }

    private _releaseFxSprite(pool: { node: Node; op: UIOpacity }[], node?: Node, op?: UIOpacity): void {
        if (!node || !node.isValid) return;
        node.active = false;
        if (op) pool.push({ node, op });
    }

    private _registerCullable(node: Node, x: number, y: number, w: number, h: number): void {
        this._cullables.push({ node, x, y, hw: Math.abs(w) * 0.5, hh: Math.abs(h) * 0.5 });
    }

    private _updateWorldCulling(camCenterX: number, camCenterY: number, halfW: number, halfH: number, force = false): void {
        if (!force && Math.abs(camCenterX - this._lastCullCamX) < 28 && Math.abs(camCenterY - this._lastCullCamY) < 28) {
            return;
        }
        this._lastCullCamX = camCenterX;
        this._lastCullCamY = camCenterY;
        const pad = 120;
        const minX = camCenterX - halfW - pad;
        const maxX = camCenterX + halfW + pad;
        const minY = camCenterY - halfH - pad;
        const maxY = camCenterY + halfH + pad;
        for (let i = 0; i < this._cullables.length; i++) {
            const c = this._cullables[i];
            if (!c.node.isValid) continue;
            const visible = c.x + c.hw >= minX && c.x - c.hw <= maxX && c.y + c.hh >= minY && c.y - c.hh <= maxY;
            if (c.node.active !== visible) c.node.active = visible;
        }
    }

    private _buildWorldScene(): void {
        this._isTouchMobile = isTouchPlatform();
        this._waterFxInterval = this._isTouchMobile ? WATER_FX_INTERVAL_MOBILE : WATER_FX_INTERVAL_DESKTOP;
        // 最高优先级预热主角 21 片三向骨骼与青云灵狐 2 片骨骼，优先抢占浏览器前排并发通道（领先 6 张大尺寸地形图）
        void ArtLoader.preloadKeys(OVERWORLD_CORE_RIG_KEYS);

        this._worldRoot = this._uiNode('WorldRoot', this.node);
        this._worldRoot.setSiblingIndex(0);

        // 1. 方案 2 高清去杂地形底图：6 块 960×810 原生 1:1 水彩地表瓦片（单图 <1024px，零放大发虚）
        const bgNode = this._uiNode('OverworldMapBg', this._worldRoot);
        const bgGfx = bgNode.addComponent(Graphics);
        bgGfx.fillColor = new Color(184, 210, 174, 255);
        bgGfx.rect(-WORLD_HALF_W, -WORLD_HALF_H, MAP_W, MAP_H);
        bgGfx.fill();
        const tileW = 960;
        const tileH = 810;
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 3; col++) {
                const tn = this._uiNode(`TerrainTile_${col}_${row}`, bgNode);
                const tx = -WORLD_HALF_W + col * tileW + tileW * 0.5;
                const ty = WORLD_HALF_H - row * tileH - tileH * 0.5;
                tn.setPosition(tx, ty, 0);
                ArtLoader.applySprite(tn, `bg_overworld_tile_${col}_${row}`, tileW + 2, tileH + 2);
                this._registerCullable(tn, tx, ty, tileW + 2, tileH + 2);
            }
        }

        // 1.2 地表高清独立铺装与水体物件层（青石中庭、北境古石坛、灵泉荷塘、汀步小径）
        this._buildGroundStructureProps();

        // 1.3 统一静态接地阴影层（把建筑/NPC/钓点/桃树的几十个独立 Graphics 合批为 1 个 Draw Call）
        this._staticShadowGfx = this._uiNode('StaticShadows', this._worldRoot).addComponent(Graphics);

        // 1.5 河流动态流水波纹层（位于桥面与建筑之下，贴合水面）
        this._waterFxGfx = this._uiNode('WaterFlowFx', this._worldRoot).addComponent(Graphics);

        // 1.6 东北灵泉荷塘真俯视多节摆尾锦鲤游动层 + 独立浮水荷叶前景遮罩（鱼从荷叶下自然游过！）
        this._pondFishLayer = this._uiNode('PondFishLayer', this._worldRoot);
        const pondCanopy = this._uiNode('LotusCanopyLayer', this._worldRoot);
        this._placeProp(pondCanopy, 'LotusCanopy', 'prop_lotus_canopy', 975, 475, 610, 406);

        // 1.8 高清独立竹篱、原木农田栅栏、河岸溪石芦苇与西北幽篁竹海/西岸梯田围栏
        this._buildModularSceneryProps();

        // 2. 跨河正交水平木拱桥（底层桥面，严丝合缝衔接中庭西门土路与西岸草径）
        const bridgeNode = this._uiNode('BridgeArt', this._worldRoot);
        bridgeNode.setPosition(-405, -18, 0);
        ArtLoader.applySprite(bridgeNode, 'prop_bridge_wood', 310, 126);

        // 3. 核心正面正交手绘建筑（三级国风铭牌体系：一级核心乌木金匾 / 二级器物走近浮现）
        this._drawArtLandmark('主角农舍', 90, 96, 'bld_cottage', 220, 146, 82, 1);
        this._drawArtLandmark('室外灶棚', 385, 92, 'bld_kitchen_shed', 156, 124, 70, 2);

        // B-6：纯粹动森派现实节日中庭氛围装饰（仅真实春节/元宵/中秋/圣诞期间自动挂起）
        const activeRealFest = DataManager.inst.getActiveFestival();
        if (activeRealFest) {
            if (activeRealFest.id === 'fest_christmas') {
                this._placeProp(this._worldRoot, 'FestXmasTree', 'prop_fest_xmas_tree', 238, 122, 118, 134);
            } else if (activeRealFest.id === 'fest_spring' || activeRealFest.id === 'fest_lantern' || activeRealFest.id === 'fest_midautumn') {
                this._placeProp(this._worldRoot, 'FestLanternN', 'prop_fest_lantern_red', 235, 198, 154, 92);
            }
        }
        // 北境镇印双阶圣坛：秘境石门 & 玄青镇魔封印古碑后退深居高台，远离石阶口，铭牌置于底座绝不顶破屏幕上沿
        this._drawArtLandmark('秘境石门', 78, 728, 'bld_dungeon_portal', 146, 158, -86, 1);
        this._drawArtLandmark('封印古碑', 392, 732, 'bld_seal_arch', 136, 174, -88, 1);
        // 圣坛前庭两侧手绘水彩青石宫灯
        this._placeProp(this._worldRoot, 'AltarLanternL', 'prop_altar_lantern', -20, 618, 56, 90);
        this._placeProp(this._worldRoot, 'AltarLanternR', 'prop_altar_lantern', 490, 618, 56, 90);

        // 方案 A：丰年出货木亭迁至东田西门与中庭东门石径交汇口黄金位（带遮雨茅草檐与青石底座）
        this._drawArtLandmark('丰年出货亭', 706, 72, 'prop_shipping_pavilion', 124, 110, 64, 2);

        // 西岸双林标志景观：西北幽篁竹海「听风竹亭」+ 西南十里桃坞雅匾
        this._drawArtLandmark('幽篁竹海', -1025, 488, 'prop_bamboo_pavilion', 164, 142, 80, 1);
        this._drawZonePlaque('十里桃坞', -845, -408);

        // 南岸旧码头 / 出海帆船（二级近距显现）
        this._dockOldNode = this._uiNode('DockOld', this._worldRoot);
        this._dockOldNode.setPosition(115, -630, 0);
        ArtLoader.applySprite(this._dockOldNode, 'prop_old_dock', 240, 100);
        const dockPlaque1 = this._createPlaqueNode('南岸旧码头', 2);
        dockPlaque1.parent = this._dockOldNode;
        dockPlaque1.setPosition(0, 58, 0);
        this._proximityLabels.push({ node: dockPlaque1, x: 115, y: -580 });

        this._dockSailNode = this._uiNode('DockSail', this._worldRoot);
        this._dockSailNode.setPosition(115, -610, 0);
        ArtLoader.applySprite(this._dockSailNode, 'prop_sail_boat', 164, 184);
        const dockPlaque2 = this._createPlaqueNode('南岸出海帆船', 1);
        dockPlaque2.parent = this._dockSailNode;
        dockPlaque2.setPosition(0, 96, 0);
        this._dockSailNode.active = false;

        // 4. 4 位常驻 NPC 沉稳驻岗（B-4：玄墨稳踏圣坛东侧青石台面 (430, 628)，双脚着地且与古碑/石灯零重叠！）
        this._drawNpcArt('陆伯', 680, -195, 'npc_lubo', 52, 112);
        this._drawNpcArt('江老', 645, 425, 'npc_jianglao', 58, 112);
        this._drawNpcArt('玄墨', 430, 628, 'npc_xuanmo', 48, 112);
        this._drawNpcArt('阿棠', 315, -470, 'npc_atang', 54, 112);

        // 5. 三处水边手绘垂钓木桩与竹鱼篓素材
        this._drawFishingSpotArt(-155, 290);
        this._drawFishingSpotArt(730, 345);
        this._drawFishingSpotArt(-155, -355);

        this._plotsLayer = this._uiNode('PlotsLayer', this._worldRoot);
        this._obstaclesLayer = this._uiNode('ObstaclesLayer', this._worldRoot);
        this._groveLayer = this._uiNode('GroveForageLayer', this._worldRoot);

        this._buildPlayer();

        // V1.2 国风伴生灵宠·青云灵狐（主岛三向五关节全骨骼随行 + 嗅探寻珍献礼）
        this._petNode = this._uiNode('SpiritPet', this._worldRoot);
        this._petNode.setPosition(this._petPos.x, this._petPos.y + 20, 0);
        this._petRig = new SpiritFoxRigView(this._petNode, 1.06);

        this._petGiftBadge = this._uiNode('PetGiftBadge', this._petNode);
        this._petGiftBadge.setPosition(0, 38, 0);
        this._petGiftBadge.addComponent(UITransform).setContentSize(116, 26);
        const pbg = this._petGiftBadge.addComponent(Graphics);
        pbg.fillColor = new Color(36, 28, 20, 228);
        pbg.strokeColor = new Color(248, 212, 106, 240);
        pbg.lineWidth = 1.6;
        pbg.roundRect(-58, -13, 116, 26, 8);
        pbg.fill();
        pbg.stroke();
        const plNode = this._uiNode('GiftLbl', this._petGiftBadge);
        plNode.addComponent(UITransform).setContentSize(140, 24);
        this._petGiftLbl = plNode.addComponent(Label);
        this._petGiftLbl.string = '✦ 灵狐献宝!';
        this._petGiftLbl.fontSize = 11;
        this._petGiftLbl.lineHeight = 16;
        this._petGiftLbl.isBold = true;
        this._petGiftLbl.color = new Color(255, 238, 152, 255);
        this._petGiftBadge.active = false;
        this._petGiftBadge.on(Node.EventType.TOUCH_END, () => this._claimPetOverworldGift());
        this._petNode.active = true;

        // 木桥前侧栏杆遮挡层（过桥时盖在主角脚踝前）
        this._bridgeFrontRail = this._uiNode('BridgeFrontRail', this._worldRoot);
        this._bridgeFrontRail.setPosition(-405, -18, 0);
        ArtLoader.applySprite(this._bridgeFrontRail, 'prop_bridge_front_rail', 310, 126);

        this._ambientSpriteLayer = this._uiNode('AmbientSpriteFx', this._worldRoot);
        for (const k of ['fx_soft_smoke', 'fx_soft_glow', 'fx_amb_petal', 'fx_amb_leaf']) {
            void ArtLoader.loadSpriteFrame(k);
        }

        // 初始立即生成荷塘真实游鱼精灵
        this._rebuildPondFishSprites();
    }

    private _placeProp(
        parent: Node,
        name: string,
        artKey: string,
        x: number,
        y: number,
        w: number,
        h: number,
        angle = 0,
        flipX = false
    ): Node {
        const n = this._uiNode(name, parent);
        n.setPosition(x, y, 0);
        if (angle !== 0) n.angle = angle;
        if (flipX) n.setScale(-1, 1, 1);
        ArtLoader.applySprite(n, artKey, w, h);
        const span = angle !== 0 ? Math.max(w, h) : w;
        const spanH = angle !== 0 ? Math.max(w, h) : h;
        this._registerCullable(n, x, y, span, spanH);
        return n;
    }

    private _buildGroundStructureProps(): void {
        const layer = this._uiNode('GroundStructureProps', this._worldRoot);

        // 中庭青石板地坪（精准对齐竹篱内院 x∈[-72,530], y∈[-246,178]）
        this._placeProp(layer, 'CourtyardStone', 'prop_courtyard_stone', 229, -34, 604, 426);

        // 北境扩深双阶镇印古石坛（前庭纵深大幅拓宽，双圣物远离石阶）
        this._placeProp(layer, 'SanctuaryAltar', 'prop_sanctuary_altar', 235, 610, 680, 506);

        // 东北灵泉荷塘（对齐荷塘碰撞椭圆 (975, 475), rx=282, ry=178；真鱼层位于其上）
        this._placeProp(layer, 'LotusPond', 'prop_lotus_pond', 975, 475, 610, 406);

        // 青石板汀步小径（衔接中庭四门、北境石阶、东田木门与荷塘小径）
        const stonePaths: [number, number, number, number, number][] = [
            [235, 318, 108, 174, 0],     // 中庭北门 -> 北境石阶
            [660, -35, 96, 152, 90],     // 中庭东门 -> 东田西门
            [696, 130, 82, 148, 0],      // 东步道北段
            [696, 272, 82, 148, 0],      // 东步道荷塘口
            [505, 292, 80, 164, 90],     // 北步道横连
            [696, -195, 82, 148, 0],     // 东步道南段（陆伯旁）
            [696, -340, 82, 148, 0],     // 东步道通往南岸
            [235, -338, 102, 124, 0],    // 中庭南门汀步
        ];
        stonePaths.forEach(([x, y, w, h, ang], idx) => {
            this._placeProp(layer, `StonePath_${idx}`, 'prop_stone_path', x, y, w, h, ang);
        });

        // 野花草丛点缀（M3 素材管线 dogfood 素材，确定性摆放在空草地，避开石径/篱笆/地标）
        const wildflowers: [number, number][] = [
            [-160, -60],   // 中庭西侧草地
            [120, 320],    // 北门石径西侧
            [900, 130],    // 东步道与荷塘之间
            [450, -400],   // 中庭南侧草地
            [640, 240],    // 荷塘西北角
        ];
        wildflowers.forEach(([x, y], idx) => {
            this._placeProp(layer, `WildflowerClump_${idx}`, 'prop_wildflower_clump', x, y, 154, 121);
        });
    }

    private _buildModularSceneryProps(): void {
        const layer = this._uiNode('ModularSceneryProps', this._worldRoot);

        // 1. 中庭竹篱笆围栏（严格对应 8 段碰撞盒，四门畅通）
        this._placeProp(layer, 'BambooFenceNL', 'prop_fence_bamboo_h', 30, 206, 272, 76);
        this._placeProp(layer, 'BambooFenceNR', 'prop_fence_bamboo_h', 434, 206, 260, 76);
        this._placeProp(layer, 'BambooFenceSL', 'prop_fence_bamboo_h', 30, -268, 272, 76);
        this._placeProp(layer, 'BambooFenceSR', 'prop_fence_bamboo_h', 434, -268, 260, 76);
        this._placeProp(layer, 'BambooFenceWU', 'prop_fence_bamboo_v', -88, 128, 34, 198);
        this._placeProp(layer, 'BambooFenceWD', 'prop_fence_bamboo_v', -88, -180, 34, 234);
        this._placeProp(layer, 'BambooFenceEU', 'prop_fence_bamboo_v', 548, 124, 34, 204);
        this._placeProp(layer, 'BambooFenceED', 'prop_fence_bamboo_v', 548, -196, 34, 204);

        // 2. 东侧农田原木栅栏（严格对应 5 段碰撞盒，西门 y∈[-115,22] 畅通）
        this._placeProp(layer, 'WoodFenceN1', 'prop_fence_wood_h', 902, 208, 298, 68);
        this._placeProp(layer, 'WoodFenceN2', 'prop_fence_wood_h', 1198, 208, 298, 68);
        this._placeProp(layer, 'WoodFenceS1', 'prop_fence_wood_h', 902, -370, 298, 68);
        this._placeProp(layer, 'WoodFenceS2', 'prop_fence_wood_h', 1198, -370, 298, 68);
        this._placeProp(layer, 'WoodFenceE1', 'prop_fence_wood_v', 1334, 118, 32, 214);
        this._placeProp(layer, 'WoodFenceE2', 'prop_fence_wood_v', 1334, -84, 32, 214);
        this._placeProp(layer, 'WoodFenceE3', 'prop_fence_wood_v', 1334, -286, 32, 214);
        this._placeProp(layer, 'WoodFenceWU', 'prop_fence_wood_v', 774, 125, 32, 210);
        this._placeProp(layer, 'WoodFenceWD', 'prop_fence_wood_v', 774, -255, 32, 282);

        // 2.5 溪西中央灵壤梯田院原木围栏（过木桥正对，东门 y∈[-78, 32] 畅通，彻底避开左上角 HUD）
        this._placeProp(layer, 'WestFenceN1', 'prop_fence_wood_h', -1115, 146, 255, 60);
        this._placeProp(layer, 'WestFenceN2', 'prop_fence_wood_h', -865, 146, 255, 60);
        this._placeProp(layer, 'WestFenceS1', 'prop_fence_wood_h', -1115, -188, 255, 60);
        this._placeProp(layer, 'WestFenceS2', 'prop_fence_wood_h', -865, -188, 255, 60);
        this._placeProp(layer, 'WestFenceW1', 'prop_fence_wood_v', -1236, 56, 30, 186);
        this._placeProp(layer, 'WestFenceW2', 'prop_fence_wood_v', -1236, -104, 30, 186);
        this._placeProp(layer, 'WestFenceEU', 'prop_fence_wood_v', -742, 92, 30, 122);
        this._placeProp(layer, 'WestFenceED', 'prop_fence_wood_v', -742, -134, 30, 122);

        // 3. 河岸与海湾溪石芦苇丛（避开桥面与钓点，增强水岸手绘层次）
        const riverReeds: [number, number, number, boolean][] = [
            [-515, 138, 1.0, false],
            [-268, 152, 0.90, true],
            [-505, -148, 0.95, true],
            [-248, -172, 0.88, false],
            [-458, -352, 0.96, false],
            [-560, -565, 1.08, true],
            [-196, 462, 0.86, true],
            [-425, 520, 0.92, false],
            [-80, -590, 0.85, false],
            [725, -605, 0.94, true],
        ];
        riverReeds.forEach(([x, y, sc, flip], idx) => {
            this._placeProp(layer, `RiverReed_${idx}`, 'prop_river_reed_rock', x, y, Math.round(127 * sc), Math.round(120 * sc), 0, flip);
        });

        // 4. 少量点景古树（保留西缘与北缘古木，将西南让给十里桃坞、西北让给幽篁竹海）
        const trees: [number, number, number, boolean][] = [
            [-595, 645, 0.92, false],
            [-1365, 12, 0.96, false],
            [-1365, -645, 0.88, true],
        ];
        trees.forEach(([x, y, sc, flip], idx) => {
            this._placeProp(layer, `AncientTree_${idx}`, 'prop_tree_ancient', x, y, Math.round(240 * sc), Math.round(218 * sc), 0, flip);
        });

        // 5. 西北「幽篁竹海」成片错落青竹林 + 东/北边界翠竹掩映
        const bamboos: [number, number, number, boolean][] = [
            // 西北幽篁竹海主林群（外疏内幽，环抱听风竹亭与 5 处挖笋点，左上角仅作柔和背景透景）
            [-1385, 710, 1.10, false],
            [-1255, 735, 1.06, true],
            [-1095, 740, 1.04, false],
            [-925, 745, 1.05, true],
            [-760, 740, 0.98, false],
            [-1375, 510, 1.04, true],
            [-1270, 455, 0.92, false],
            [-1365, 310, 0.96, true],
            [-675, 555, 0.95, true],
            [-665, 345, 0.88, false],
            // 圣坛两侧与东缘竹影（B-4：荷塘北岸两丛竹子外移至鹅卵石岸外侧，绝不穿石！）
            [-165, 745, 0.98, false],
            [635, 745, 1.02, true],
            [708, 780, 0.88, false],
            [1262, 772, 0.90, true],
            [1370, 725, 1.05, false],
            [1392, 480, 0.98, true],
            [1395, 255, 0.92, false],
            [1395, -90, 0.95, true],
            [1395, -395, 0.96, false],
        ];
        bamboos.forEach(([x, y, sc, flip], idx) => {
            this._placeProp(layer, `BambooGrove_${idx}`, 'prop_bamboo_grove', x, y, Math.round(176 * sc), Math.round(255 * sc), 0, flip);
        });
    }

    private _rebuildPondFishSprites(): void {
        const stockedIds = GameApp.inst?.ready ? (GameApp.inst.saveData.farm.pondFishIds ?? []) : [];
        // 未放养时仅留 1 尾清淡小鱼苗待养；每放生 1 尾灵鱼，荷塘立刻新增 1 尾更大更亮彩的俯视锦鲤/灵鱼！
        const entries: { species: 'koi_red' | 'koi_gold' | 'crucian'; isWildFry: boolean; zone: 'pond' | 'brook' | 'estuary' | 'bay'; isGoldSpot?: boolean }[] = [];
        if (stockedIds.length === 0) {
            entries.push({ species: 'crucian', isWildFry: true, zone: 'pond' });
        } else {
            for (let i = 0; i < stockedIds.length; i++) {
                const fid = stockedIds[i];
                const sp: 'koi_red' | 'koi_gold' | 'crucian' =
                    (fid.includes('koi') || fid.includes('dragon')) ? 'koi_red'
                    : (fid.includes('carp') || fid.includes('gold') || fid.includes('peach')) ? 'koi_gold'
                    : 'crucian';
                entries.push({ species: sp, isWildFry: false, zone: 'pond' });
            }
        }
        // 河道生态鱼影：上游寒溪 3 尾 + 下游河口 3 尾，严格沿真实河道曲率游动（若触发金光大鱼奇遇则显示微金大鱼影！）
        const goldSpot = GameApp.inst?.ready ? (GameApp.inst.saveData.fishing?.riverGoldSpot ?? null) : null;
        entries.push({ species: 'crucian', isWildFry: true, zone: 'brook', isGoldSpot: goldSpot === 'upstream_brook' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'brook' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'brook' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'estuary', isGoldSpot: goldSpot === 'downstream_estuary' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'estuary' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'estuary' });
        // 额外新增 1 条明艳红金灵鲤顺河巡游，增添河道生机
        entries.push({ species: 'koi_red', isWildFry: false, zone: 'brook' });
        // 南岸海湾帆船海域：3 尾灵鱼（金鲤 + 红鲤 + 碧海鱼影）自在巡游于帆船与岸礁之间
        entries.push({ species: 'koi_gold', isWildFry: false, zone: 'bay' });
        entries.push({ species: 'koi_red', isWildFry: false, zone: 'bay' });
        entries.push({ species: 'crucian', isWildFry: true, zone: 'bay' });
        const sig = `${stockedIds.join(',')}|${goldSpot ?? 'none'}`;
        if (sig === this._pondFishSig && this._pondFishViews.length > 0) return;
        this._pondFishSig = sig;

        const oldKids = this._pondFishLayer.children.slice();
        for (const k of oldKids) if (k?.isValid) k.destroy();
        this._pondFishViews = [];

        const openSpots: [number, number][] = [
            [975, 488], [945, 442], [1025, 468], [925, 505], [1038, 505], [982, 422], [955, 476],
        ];
        entries.forEach((ent, idx) => {
            const species = ent.species;
            const fn = this._uiNode(`PondFish_${idx}`, this._pondFishLayer);
            const scale = ent.zone !== 'pond'
                ? (ent.isGoldSpot ? 1.18 : (!ent.isWildFry ? 1.04 : 0.80))
                : ent.isWildFry
                    ? 0.64
                    : (species === 'crucian' ? 0.94 : 1.08);
            const totalW = Math.round(52 * scale);
            const totalH = Math.round(29 * scale);
            const bodyW = Math.round(totalW * 0.64);
            const tailW = Math.round(totalW * 0.42);

            const shadowNode = this._uiNode('Shadow', fn);
            shadowNode.setPosition(-2, -6, 0);
            const shadowGfx = shadowNode.addComponent(Graphics);
            if (!this._isTouchMobile) {
                shadowGfx.fillColor = new Color(18, 66, 62, ent.zone !== 'pond' ? 38 : 52);
                shadowGfx.ellipse(0, 0, totalW * 0.36, totalH * 0.22);
                shadowGfx.fill();
            } else {
                shadowGfx.enabled = false;
                shadowNode.active = false;
            }

            const tint = ent.isGoldSpot
                ? new Color(255, 224, 118, 220)
                : ent.zone !== 'pond'
                    ? (!ent.isWildFry ? new Color(246, 252, 248, 228) : new Color(26, 78, 86, 142))
                    : ent.isWildFry
                        ? new Color(152, 206, 204, 148)
                        : new Color(242, 252, 248, 236);

            const bodyNode = this._uiNode('Body', fn);
            const bodyArt = this._uiNode('BodyArt', bodyNode);
            bodyArt.setPosition(totalW * 0.14, 0, 0);
            ArtLoader.applySprite(bodyArt, `fish_top_${species}_body`, bodyW, totalH, () => {
                const sp = bodyArt.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            });

            const tailPivot = this._uiNode('TailPivot', bodyNode);
            tailPivot.setPosition(-totalW * 0.14, 0, 0);
            const tailArt = this._uiNode('TailArt', tailPivot);
            tailArt.setPosition(-tailW * 0.44, 0, 0);
            ArtLoader.applySprite(tailArt, `fish_top_${species}_tail`, tailW, totalH, () => {
                const sp = tailArt.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            });

            let [sx, sy] = openSpots[idx % openSpots.length];
            const riverInitYs = [580, 360, 140, -140, -360, -560];
            if (ent.zone === 'bay') {
                sx = -140 + (idx % 3) * 235 + (Math.random() - 0.5) * 60;
                const bayTop = getBayMinY(sx) - 52;
                sy = Math.min(bayTop, -660 - (idx % 3) * 32);
            } else if (ent.zone === 'brook' || ent.zone === 'estuary') {
                const rIdx = idx - (stockedIds.length === 0 ? 1 : stockedIds.length);
                sy = riverInitYs[((rIdx % riverInitYs.length) + riverInitYs.length) % riverInitYs.length];
                const [rl, rr] = getRiverBounds(sy);
                sx = (rl + rr) * 0.5 + ((rIdx % 2 === 0 ? -1 : 1) * 18);
                (fn as unknown as { _riverDir?: number })._riverDir = rIdx % 2 === 0 ? -1 : 1;
            }
            (fn as unknown as { _swimZone?: string })._swimZone = ent.zone === 'pond' ? 'pond' : ent.zone === 'bay' ? 'bay' : 'river';
            const initAngle = (idx * 2.05) % (Math.PI * 2);
            fn.setPosition(sx, sy, 0);
            bodyNode.angle = initAngle * (180 / Math.PI);
            this._pondFishViews.push({
                node: fn,
                bodyNode,
                tailPivot,
                shadowGfx,
                species,
                x: sx,
                y: sy,
                tx: sx + Math.cos(initAngle) * 65,
                ty: sy + Math.sin(initAngle) * 38,
                heading: initAngle,
                curSpeed: 16 + (idx % 3) * 5,
                targetSpeed: 24 + (idx % 3) * 7,
                stateTimer: 1.4 + (idx % 4) * 0.8,
                resting: false,
                wigglePhase: idx * 1.9,
                rippleCooldown: 1.2 + idx * 0.7,
            });
        });
    }

    /** V10 三级国风世界铭牌：1=核心乌木金匾 / 2=功能器物近距气泡 / 3=NPC宣纸名签 */
    private _createPlaqueNode(title: string, tier: 1 | 2 | 3): Node {
        const p = new Node(`Plaque_${title}`);
        p.layer = Layers.Enum.UI_2D;
        const charCount = title.length;
        const w = Math.max(54, charCount * 15 + 22);
        const h = tier === 1 ? 26 : 23;
        p.addComponent(UITransform).setContentSize(w, h);
        const g = p.addComponent(Graphics);
        if (tier === 1) {
            g.fillColor = new Color(28, 46, 42, 224);
            g.strokeColor = new Color(224, 192, 118, 240);
            g.lineWidth = 1.6;
            g.roundRect(-w / 2, -h / 2, w, h, 7);
            g.fill();
            g.stroke();
        } else if (tier === 2) {
            g.fillColor = new Color(46, 38, 30, 212);
            g.strokeColor = new Color(218, 186, 128, 220);
            g.lineWidth = 1.3;
            g.roundRect(-w / 2, -h / 2, w, h, 10);
            g.fill();
            g.stroke();
        } else {
            g.fillColor = new Color(248, 240, 220, 232);
            g.strokeColor = new Color(142, 106, 68, 225);
            g.lineWidth = 1.4;
            g.roundRect(-w / 2, -h / 2, w, h, 9);
            g.fill();
            g.stroke();
        }
        const lbl = this._uiNode('Lbl', p).addComponent(Label);
        lbl.string = title;
        lbl.fontSize = tier === 1 ? 13 : 12;
        lbl.lineHeight = 16;
        lbl.isBold = tier === 1;
        lbl.color = tier === 3 ? new Color(48, 38, 28, 255) : new Color(252, 245, 226, 255);
        return p;
    }

    private _drawZonePlaque(title: string, x: number, y: number): void {
        const p = this._createPlaqueNode(title, 1);
        p.parent = this._worldRoot;
        p.setPosition(x, y, 0);
    }

    private _drawArtLandmark(
        title: string,
        x: number,
        y: number,
        artKey: string,
        w: number,
        h: number,
        lblOffsetY: number,
        tier: 1 | 2 = 1
    ): void {
        const n = this._uiNode(`ArtLandmark_${artKey}`, this._worldRoot);
        n.setPosition(x, y, 0);
        // 双层柔和接地投影：合批绘制到统一静态阴影层，避免每个建筑打断 Sprite 合批
        const sg = this._staticShadowGfx;
        if (sg) {
            sg.fillColor = new Color(22, 34, 28, 52);
            sg.ellipse(x, y - h * 0.42, w * 0.49, Math.max(10, h * 0.14));
            sg.fill();
            sg.fillColor = new Color(18, 28, 22, 76);
            sg.ellipse(x, y - h * 0.43, w * 0.39, Math.max(7, h * 0.09));
            sg.fill();
        }
        const body = this._uiNode('ArtBody', n);
        ArtLoader.applySprite(body, artKey, w, h);
        const plaque = this._createPlaqueNode(title, tier);
        plaque.parent = n;
        plaque.setPosition(0, lblOffsetY, 0);
        if (tier === 2) {
            plaque.active = false;
            this._proximityLabels.push({ node: plaque, x, y });
        }
        this._registerCullable(n, x, y, w + 40, h + 90);
    }

    private _drawNpcArt(title: string, x: number, y: number, artKey: string, w: number, h: number): void {
        const n = this._uiNode(`Npc_${artKey}`, this._worldRoot);
        n.setPosition(x, y, 0);
        const sg = this._staticShadowGfx;
        if (sg) {
            sg.fillColor = new Color(24, 38, 32, 74);
            sg.ellipse(x, y - h * 0.44, w * 0.44, 7.5);
            sg.fill();
        }
        const body = this._uiNode('NpcBody', n);
        ArtLoader.applySprite(body, artKey, w, h);
        const plaque = this._createPlaqueNode(title, 3);
        plaque.parent = n;
        plaque.setPosition(0, h * 0.58, 0);
        this._registerCullable(n, x, y, w + 60, h + 90);
    }

    private _drawFishingSpotArt(x: number, y: number): void {
        const n = this._uiNode(`FishingSpot_${x}_${y}`, this._worldRoot);
        n.setPosition(x, y, 0);
        const sg = this._staticShadowGfx;
        if (sg) {
            sg.fillColor = new Color(24, 38, 32, 60);
            sg.ellipse(x, y - 22, 22, 7);
            sg.fill();
        }
        ArtLoader.applySprite(n, 'prop_fishing_spot', 56, 62);
        this._registerCullable(n, x, y, 80, 80);
    }

    private _buildPlayer(): void {
        this._playerNode = this._uiNode('Player', this._worldRoot);
        this._playerNode.setPosition(this._playerPos.x, this._playerPos.y, 0);

        this._playerBody = this._uiNode('Body', this._playerNode);
        this._playerBody.setPosition(0, 38, 0);
        this._playerBody.setScale(1.04, 1.04, 1);
        this._playerRig = new OverworldPlayerRigView(this._playerBody);
    }

    /** 触发主岛浇水/砍树/收获时的骨骼挥臂交互动画 */
    public playActionSwing(): void {
        this._actionAnimTimer = 0.28;
    }

    private _buildTouchJoystickLayer(): void {
        const pad = this._uiNode('LeftTouchPad', this.node);
        const ut = pad.addComponent(UITransform);
        // 覆盖任意全面屏的整个左半屏（x ∈ [-1200, 0]），避免超宽屏左边缘点不到摇杆
        ut.setContentSize(1200, 1200);
        pad.setPosition(-600, 0, 0);
        pad.setSiblingIndex(1);

        this._joyBase = this._uiNode('JoyBase', this.node);
        const bg = this._joyBase.addComponent(Graphics);
        bg.strokeColor = new Color(31, 111, 104, 150);
        bg.fillColor = new Color(238, 243, 241, 90);
        bg.lineWidth = 3;
        bg.circle(0, 0, 56);
        bg.fill();
        bg.stroke();
        this._joyBase.active = false;

        this._joyKnob = this._uiNode('JoyKnob', this._joyBase);
        const kg = this._joyKnob.addComponent(Graphics);
        kg.fillColor = new Color(31, 111, 104, 210);
        kg.circle(0, 0, 22);
        kg.fill();

        pad.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this._isModalOpen()) return;
            const loc = e.getUILocation();
            const vp = getViewportMetrics();
            this._joyActive = true;
            this._joyOrigin.set(loc.x - vp.halfW, loc.y - vp.halfH);
            this._joyDir.set(0, 0);
            this._joyBase.setPosition(this._joyOrigin.x, this._joyOrigin.y, 0);
            this._joyKnob.setPosition(0, 0, 0);
            this._joyBase.active = true;
        });

        pad.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this._joyActive || this._isModalOpen()) return;
            e.propagationStopped = true;
            const loc = e.getUILocation();
            const vp = getViewportMetrics();
            const dx = (loc.x - vp.halfW) - this._joyOrigin.x;
            const dy = (loc.y - vp.halfH) - this._joyOrigin.y;
            const dist = Math.hypot(dx, dy);
            const maxR = 52;
            if (dist > 6) {
                const clamped = Math.min(dist, maxR);
                this._joyKnob.setPosition((dx / dist) * clamped, (dy / dist) * clamped, 0);
                this._joyDir.set(dx / dist, dy / dist);
            } else {
                this._joyKnob.setPosition(0, 0, 0);
                this._joyDir.set(0, 0);
            }
        });

        const endJoy = () => {
            this._joyActive = false;
            this._joyDir.set(0, 0);
            this._joyBase.active = false;
        };
        pad.on(Node.EventType.TOUCH_END, endJoy);
        pad.on(Node.EventType.TOUCH_CANCEL, endJoy);
    }

    private _onKeyDown(e: EventKeyboard): void {
        this._keys.add(e.keyCode);
    }

    private _onKeyUp(e: EventKeyboard): void {
        this._keys.delete(e.keyCode);
    }

    private _isObstacleClearedOrLegacyOccupied(obsId: string): boolean {
        const app = GameApp.inst;
        if (!app?.ready) return false;
        if (app.saveData.farm.clearedObstacleIds.includes(obsId)) return true;
        const knownClearedCount = app.saveData.farm.clearedObstacleIds.filter((cid) => OBSTACLES.some((o) => o.id === cid)).length;
        const legacyExtra = Math.max(0, app.saveData.farm.plots.length - STARTER_PLOT_COORDS.length - knownClearedCount);
        if (legacyExtra > 0) {
            const idx = OBSTACLES.findIndex((o) => o.id === obsId);
            if (idx >= 0 && idx < legacyExtra) return true;
        }
        return false;
    }

    public refreshWorldObjects(): void {
        if (!this._worldBuilt) return;
        const app = GameApp.inst;
        if (!app?.ready) return;

        if (this._petNode) this._petNode.active = app.saveData.farm.petAdopted !== false;
        const dockOk = !!app.saveData.islands.dockRepaired;
        if (this._dockOldNode) this._dockOldNode.active = !dockOk;
        if (this._dockSailNode) this._dockSailNode.active = dockOk;
        this._rebuildPondFishSprites();

        for (const plot of app.saveData.farm.plots) {
            const coord = this._getPlotCoord(plot.plotId);
            let view = this._plotNodes.get(plot.plotId);
            if (!view) {
                const root = this._uiNode(`Plot_${plot.plotId}`, this._plotsLayer);
                const soilNode = this._uiNode('SoilArt', root);
                const gfx = root.addComponent(Graphics);
                gfx.enabled = false;
                const matureGlow = this._uiNode('MatureGlow', root);
                matureGlow.setPosition(0, 8, 0);
                ArtLoader.applySprite(matureGlow, 'fx_soft_glow', 74, 74, () => {
                    const sp = matureGlow.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(255, 232, 138, 190);
                });
                matureGlow.active = false;
                const cropNode = this._uiNode('CropArt', root);
                cropNode.setPosition(0, 10, 0);
                const lblNode = this._uiNode('Lbl', root);
                lblNode.setPosition(0, -34, 0);
                const lbl = lblNode.addComponent(Label);
                lbl.fontSize = 12;
                lbl.lineHeight = 15;
                lbl.color = new Color(34, 48, 42, 235);
                view = { root, gfx, soilNode, soilKey: '', matureGlow, lbl, cropNode, cropKey: '' };
                this._plotNodes.set(plot.plotId, view);
            }
            view.root.setPosition(coord.x, coord.y, 0);

            const watered = FarmSystem.inst.isWateredToday(plot);
            const desiredSoil = watered ? 'prop_plot_wet' : 'prop_plot_dry';
            if (view.soilKey !== desiredSoil) {
                view.soilKey = desiredSoil;
                view.soilNode.removeAllChildren();
                ArtLoader.applySprite(view.soilNode, desiredSoil, 86, 64);
            }
            const g = view.gfx;
            g.clear();

            if (!plot.plantId) {
                view.lbl.string = '';
                view.cropNode.active = false;
                view.matureGlow.active = false;
            } else {
                const def = DataManager.inst.getPlant(plot.plantId);
                const mature = FarmSystem.inst.isMature(plot);
                const ratio = def ? Math.min(1, plot.growthDays / Math.max(1, def.growDays)) : 0;

                const CROP_ART_MAP: Record<string, string> = {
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
                    };
                const desiredKey =
                    (def?.id && CROP_ART_MAP[def.id])
                        ? CROP_ART_MAP[def.id]
                        : def?.category === 'combo'
                            ? 'plant_sky_bamboo_combo'
                            : 'crop_spring_greens';

                view.cropNode.active = true;
                if (view.cropKey !== desiredKey) {
                    view.cropKey = desiredKey;
                    view.cropNode.removeAllChildren();
                    ArtLoader.applySprite(view.cropNode, desiredKey, 58, 54);
                }

                if (mature) {
                    view.matureGlow.active = true;
                    view.cropNode.setScale(1, 1, 1);
                    view.lbl.string = `${def?.name ?? ''}✓`;
                } else {
                    view.matureGlow.active = false;
                    const sc = 0.46 + ratio * 0.38;
                    view.cropNode.setScale(sc, sc, 1);
                    view.lbl.string = `${plot.growthDays}/${def?.growDays ?? 1}`;
                }
            }
        }

        for (const obs of OBSTACLES) {
            const cleared = this._isObstacleClearedOrLegacyOccupied(obs.id);
            let node = this._obstacleNodes.get(obs.id);
            if (cleared) {
                if (node) node.active = false;
                continue;
            }
            if (!node) {
                node = this._uiNode(`Obs_${obs.id}`, this._obstaclesLayer);
                node.setPosition(obs.x, obs.y, 0);
                const artKey = obs.style === 'grass' ? 'obs_grass' : obs.style === 'shrub' ? 'obs_shrub' : 'obs_boulder';
                const [aw, ah] = obs.style === 'grass' ? [70, 50] : obs.style === 'shrub' ? [72, 66] : [72, 56];
                const artHolder = this._uiNode('ObsArt', node);
                artHolder.setPosition(0, 2, 0);
                ArtLoader.applySprite(artHolder, artKey, aw, ah);
                this._obstacleNodes.set(obs.id, node);
            }
            node.active = true;
        }

        // V10 刷新西北幽篁竹海（四季动态竹笋破土点：春雨全刷 5 处，晴春 4 处，冬雪 3 处）
        const curDate = app.time.getDate();
        const curSeason = curDate.season;
        const maxShoots = curSeason === 'spring'
            ? (app.time.weather === 'rainy' ? 5 : 4)
            : curSeason === 'winter' ? 3 : 2;
        const shootArt = curSeason === 'winter' ? 'prop_bamboo_shoot_winter' : 'prop_bamboo_shoot_spring';

        BAMBOO_SHOOT_SPOTS.forEach((spot, idx) => {
            let entry = this._bambooShootNodes.get(spot.id);
            if (!entry) {
                const root = this._uiNode(`BambooShoot_${spot.id}`, this._groveLayer);
                root.setPosition(spot.x, spot.y, 0);
                const sg = this._uiNode('Shadow', root).addComponent(Graphics);
                sg.fillColor = new Color(24, 42, 30, 56);
                sg.ellipse(0, -18, 22, 7);
                sg.fill();
                const artNode = this._uiNode('Art', root);
                entry = { root, artNode, artKey: '' };
                this._bambooShootNodes.set(spot.id, entry);
            }
            const available = idx < maxShoots && !FarmSystem.inst.isGroveNodeForagedToday(spot.id);
            entry.root.active = available;
            if (available && entry.artKey !== shootArt) {
                entry.artKey = shootArt;
                entry.artNode.removeAllChildren();
                ArtLoader.applySprite(entry.artNode, shootArt, Math.round(52 * spot.scale), Math.round(56 * spot.scale));
            }
        });

        // V10 刷新西南十里桃坞（6 株四季动态灵桃树：春盛花 / 夏秋挂果 / 冬覆雪）
        const peachArt = curSeason === 'spring'
            ? 'prop_peach_spring'
            : (curSeason === 'summer' || curSeason === 'autumn')
            ? 'prop_peach_fruit'
            : 'prop_peach_winter';

        for (const tree of PEACH_TREE_SPOTS) {
            let entry = this._peachTreeNodes.get(tree.id);
            if (!entry) {
                const root = this._uiNode(`PeachTree_${tree.id}`, this._groveLayer);
                root.setPosition(tree.x, tree.y, 0);
                const sg = this._staticShadowGfx;
                if (sg) {
                    sg.fillColor = new Color(28, 36, 30, 52);
                    sg.ellipse(tree.x, tree.y - 68 * tree.scale, 64 * tree.scale, 18 * tree.scale);
                    sg.fill();
                }
                const artNode = this._uiNode('Art', root);
                if (tree.flip) artNode.setScale(-1, 1, 1);
                entry = { root, artNode, artKey: '', shakeTimer: 0 };
                this._peachTreeNodes.set(tree.id, entry);
            }
            const foraged = FarmSystem.inst.isGroveNodeForagedToday(tree.id);
            const desiredArt = (foraged && peachArt === 'prop_peach_fruit') ? 'prop_tree_ancient' : peachArt;
            if (entry.artKey !== desiredArt) {
                entry.artKey = desiredArt;
                entry.artNode.removeAllChildren();
                ArtLoader.applySprite(entry.artNode, desiredArt, Math.round(186 * tree.scale), Math.round(170 * tree.scale));
            }
        }
    }

    private _getPlotCoord(plotId: number): { x: number; y: number } {
        if (plotId < STARTER_PLOT_COORDS.length) return STARTER_PLOT_COORDS[plotId];
        const app = GameApp.inst;
        const cleared = app?.saveData.farm.clearedObstacleIds ?? [];
        const extraIdx = plotId - STARTER_PLOT_COORDS.length;
        const knownCleared = cleared.filter((cid) => OBSTACLES.some((o) => o.id === cid));
        const legacyExtra = Math.max(0, (app?.saveData.farm.plots.length ?? 6) - STARTER_PLOT_COORDS.length - knownCleared.length);

        if (extraIdx < legacyExtra) {
            const slot = OBSTACLES[Math.min(extraIdx, OBSTACLES.length - 1)];
            return { x: slot.x, y: slot.y };
        }
        const cid = knownCleared[extraIdx - legacyExtra];
        const obs = OBSTACLES.find((o) => o.id === cid);
        if (obs) return { x: obs.x, y: obs.y };
        const fallback = OBSTACLES[Math.min(extraIdx, OBSTACLES.length - 1)];
        return { x: fallback.x, y: fallback.y };
    }

    public getNearbyPlotIds(centerPlotId: number, maxCount: number): number[] {
        const app = GameApp.inst;
        if (!app?.ready) return [centerPlotId];
        const center = this._getPlotCoord(centerPlotId);
        const list = app.saveData.farm.plots
            .map((p) => {
                const c = this._getPlotCoord(p.plotId);
                return { id: p.plotId, dist: Math.hypot(c.x - center.x, c.y - center.y) };
            })
            .filter((item) => item.dist <= 185)
            .sort((a, b) => a.dist - b.dist);
        return list.slice(0, maxCount).map((i) => i.id);
    }

    protected update(dt: number): void {
        if (!this._worldBuilt) return;
        const fullCover = this._isFullScreenOverlayOpen();
        if (this._worldRoot && this._worldRoot.active === fullCover) {
            this._worldRoot.active = !fullCover;
        }
        if (this._isModalOpen()) return;

        let vx = this._joyDir.x;
        let vy = this._joyDir.y;

        if (this._keys.has(KeyCode.KEY_W) || this._keys.has(KeyCode.ARROW_UP)) vy += 1;
        if (this._keys.has(KeyCode.KEY_S) || this._keys.has(KeyCode.ARROW_DOWN)) vy -= 1;
        if (this._keys.has(KeyCode.KEY_A) || this._keys.has(KeyCode.ARROW_LEFT)) vx -= 1;
        if (this._keys.has(KeyCode.KEY_D) || this._keys.has(KeyCode.ARROW_RIGHT)) vx += 1;

        const len = Math.hypot(vx, vy);
        if (len > 0.01) {
            vx /= len;
            vy /= len;
            const nx = Math.max(-1330, Math.min(1330, this._playerPos.x + vx * PLAYER_SPEED * dt));
            const ny = Math.max(-700, Math.min(745, this._playerPos.y + vy * PLAYER_SPEED * dt));

            let finalX = this._playerPos.x;
            let finalY = this._playerPos.y;
            if (canStandAt(nx, finalY)) finalX = nx;
            if (canStandAt(finalX, ny)) finalY = ny;
            this._playerPos.set(finalX, finalY);

            if (Math.abs(vx) > Math.abs(vy) * 0.85) {
                this._facingDir = 'side';
                this._facingX = vx < 0 ? -1 : 1;
            } else if (vy > 0) {
                this._facingDir = 'back';
                this._facingX = 1;
            } else {
                this._facingDir = 'front';
                this._facingX = 1;
            }
            if (this._actionAnimTimer > 0) this._actionAnimTimer = Math.max(0, this._actionAnimTimer - dt);
            this._playerRig?.stepOverworld(dt, true, this._facingDir, this._facingX, this._actionAnimTimer, 0.28);

            this._dustTimer -= dt;
            if (this._dustTimer <= 0) {
                this._dustTimer = 0.24;
                this._dusts.push({ x: this._playerPos.x, y: this._playerPos.y - 2, r: 4 + Math.random() * 2, life: 0.28 });
            }
        } else {
            if (this._actionAnimTimer > 0) this._actionAnimTimer = Math.max(0, this._actionAnimTimer - dt);
            this._playerRig?.stepOverworld(dt, false, this._facingDir, this._facingX, this._actionAnimTimer, 0.28);
        }

        // 过拱桥平滑弧度抬升（收敛至 +7px，确保主角靴底始终严丝合缝踩在木桥板上）
        let archLift = 0;
        if (this._playerPos.x >= -545 && this._playerPos.x <= -265 && this._playerPos.y >= -44 && this._playerPos.y <= -14) {
            const t = (this._playerPos.x - -545) / 280;
            archLift = Math.sin(t * Math.PI) * 7;
        }
        this._playerNode.setPosition(this._playerPos.x, this._playerPos.y + archLift, 0);
        if (this._bridgeFrontRail) {
            this._bridgeFrontRail.active = this._playerPos.y >= -44;
        }

        // 摄像机边界钳位（按实际可视宽动态计算，彻底消除全面屏左右边缘空白底色）
        const vp = getViewportMetrics();
        const maxCamX = Math.max(0, WORLD_HALF_W - vp.halfW);
        const maxCamY = Math.max(0, WORLD_HALF_H - vp.halfH);
        const targetX = Math.max(-maxCamX, Math.min(maxCamX, -this._playerPos.x));
        const targetY = Math.max(-maxCamY, Math.min(maxCamY, -this._playerPos.y));
        const cur = this._worldRoot.position;
        const lerp = Math.min(1, dt * 7);
        this._worldRoot.setPosition(
            cur.x + (targetX - cur.x) * lerp,
            cur.y + (targetY - cur.y) * lerp,
            0
        );

        this._targetRefreshElapsed += dt;
        if (this._targetRefreshElapsed >= 0.1) {
            this._targetRefreshElapsed %= 0.1;
            this._updateNearestTarget();
        }
        this._stepAmbientFx(dt);
    }

    private _stepAmbientFx(dt: number): void {
        this._ambientTime += dt;
        const vp = getViewportMetrics();
        const camCenterX = -this._worldRoot.position.x;
        const camCenterY = -this._worldRoot.position.y;
        const viewMinX = camCenterX - vp.halfW - 140;
        const viewMaxX = camCenterX + vp.halfW + 140;
        const viewMinY = camCenterY - vp.halfH - 140;
        const viewMaxY = camCenterY + vp.halfH + 140;
        this._updateWorldCulling(camCenterX, camCenterY, vp.halfW, vp.halfH);

        // 1. 轻量化水韵溪流（按视野裁剪 + 移动端降频与减段，大幅降低 CPU 三角化与 GPU 上传开销）
        this._waterFxElapsed += dt;
        if (this._waterFxGfx && this._waterFxElapsed >= this._waterFxInterval) {
            const waterDt = this._waterFxElapsed;
            this._waterFxElapsed = 0;
            const wg = this._waterFxGfx;
            wg.clear();

            // 1A. 仅当河道处于当前屏幕水平视野内时才绘制水光带
            if (viewMinX <= -50 && viewMaxX >= -730) {
                const spanY = 1540;
                const ribbonCount = this._isTouchMobile ? 7 : 12;
                const steps = this._isTouchMobile ? 6 : 10;
                for (let i = 0; i < ribbonCount; i++) {
                    const lane = -0.32 + ((i * 3) % 5) * 0.16 + Math.sin(i * 1.7) * 0.035;
                    const isDeepLayer = i % 2 === 0;
                    const speed = isDeepLayer ? (24 + (i % 3) * 4) : (38 + (i % 4) * 5);
                    const segLen = isDeepLayer ? 150 : 110;
                    const travel = (this._ambientTime * speed + i * (spanY / ribbonCount)) % spanY;
                    const headY = 790 - travel;
                    const tailY = headY + segLen;
                    if (tailY < viewMinY || headY > viewMaxY) continue;
                    const lifeFrac = travel / spanY;
                    const edgeFade = Math.min(1, lifeFrac * 9, (1 - lifeFrac) * 9);
                    const breathe = 0.72 + 0.28 * Math.sin(this._ambientTime * 1.15 + i * 1.4);
                    const baseAlpha = edgeFade * breathe;
                    if (baseAlpha <= 0.05) continue;

                    WATER_PTS_X.length = 0;
                    WATER_PTS_Y.length = 0;
                    for (let s = 0; s <= steps; s++) {
                        const f = s / steps;
                        const py = tailY + (headY - tailY) * f;
                        const [rl, rr] = getRiverBounds(py);
                        const sway = Math.sin(this._ambientTime * 0.95 + py * 0.011 + i * 0.85) * 3.8;
                        const px = (rl + rr) * 0.5 + (rr - rl) * 0.48 * lane + sway;
                        WATER_PTS_X.push(px);
                        WATER_PTS_Y.push(py);
                    }

                    for (let s = 0; s < steps; s++) {
                        const midF = (s + 0.5) / steps;
                        const bell = Math.sin(midF * Math.PI);
                        const aOuter = Math.floor(baseAlpha * bell * (isDeepLayer ? 42 : 52));
                        if (aOuter >= 5) {
                            wg.strokeColor = waterColor(224, 252, 248, aOuter);
                            wg.lineWidth = (isDeepLayer ? 10.5 : 6.4) * (0.45 + 0.55 * bell);
                            wg.moveTo(WATER_PTS_X[s], WATER_PTS_Y[s]);
                            wg.lineTo(WATER_PTS_X[s + 1], WATER_PTS_Y[s + 1]);
                            wg.stroke();
                        }
                        if (!this._isTouchMobile && !isDeepLayer && bell > 0.35) {
                            const aInner = Math.floor(baseAlpha * bell * bell * 78);
                            if (aInner >= 6) {
                                wg.strokeColor = waterColor(248, 255, 254, aInner);
                                wg.lineWidth = 2.0 * bell;
                                wg.moveTo(WATER_PTS_X[s], WATER_PTS_Y[s]);
                                wg.lineTo(WATER_PTS_X[s + 1], WATER_PTS_Y[s + 1]);
                                wg.stroke();
                            }
                        }
                    }
                }

                // 1B. 桥墩与溪畔呼吸水沫（视野裁剪）
                for (let fi = 0; fi < WATER_FOAM_SPOTS.length; fi++) {
                    const [fx, fy, fr] = WATER_FOAM_SPOTS[fi];
                    if (fx < viewMinX || fx > viewMaxX || fy < viewMinY || fy > viewMaxY) continue;
                    const prog = (this._ambientTime * 0.42 + fi * 0.19) % 1;
                    const rad = 5 + prog * fr;
                    const alpha = Math.floor(Math.sin(prog * Math.PI) * 76);
                    if (alpha > 4) {
                        wg.strokeColor = waterColor(242, 255, 252, alpha);
                        wg.lineWidth = 1.6;
                        wg.ellipse(fx, fy - prog * 14, rad, rad * 0.46);
                        wg.stroke();
                    }
                }
            }

            // 1C. 南岸海湾柔和拍岸弧浪（仅南岸进入视野时绘制）
            if (viewMinY <= -650) {
                for (let wi = 0; wi < 5; wi++) {
                    const wavePhase = (this._ambientTime * 0.24 + wi * 0.21) % 1;
                    const alpha = Math.floor(Math.sin(wavePhase * Math.PI) * 86);
                    if (alpha <= 4) continue;
                    const cx = -320 + wi * 340 + Math.sin(this._ambientTime * 0.5 + wi) * 14;
                    if (cx + 70 < viewMinX || cx - 70 > viewMaxX) continue;
                    const baseY = -742 + wavePhase * 32 + (wi % 2) * 10;
                    wg.strokeColor = waterColor(242, 254, 252, alpha);
                    wg.lineWidth = 2.4;
                    wg.moveTo(cx - 58, baseY - 4);
                    wg.quadraticCurveTo(cx, baseY + 8, cx + 58, baseY - 4);
                    wg.stroke();
                }
            }

            // 1D. 三处钓点水面双圈柔和涟漪提示（视野裁剪）
            for (const [rx, ry] of WATER_RIPPLE_SPOTS) {
                if (rx < viewMinX || rx > viewMaxX || ry < viewMinY || ry > viewMaxY) continue;
                for (let ring = 0; ring < 2; ring++) {
                    const prog = ((this._ambientTime * 0.48 + ring * 0.5) % 1);
                    const rr = 8 + prog * 22;
                    const alpha = Math.max(0, Math.floor(Math.sin(prog * Math.PI) * 120));
                    wg.strokeColor = waterColor(238, 253, 250, alpha);
                    wg.lineWidth = 1.5;
                    wg.ellipse(rx, ry, rr, rr * 0.52);
                    wg.stroke();
                }
            }

            // 1E. 荷塘游鱼摆尾激起的扩散细涟漪（视野裁剪）
            for (const rp of this._pondRipples) {
                rp.life -= waterDt;
                if (rp.life <= 0) continue;
                if (rp.x < viewMinX || rp.x > viewMaxX || rp.y < viewMinY || rp.y > viewMaxY) continue;
                const prog = 1 - rp.life / rp.maxLife;
                rp.r = 4 + prog * rp.maxR;
                const a = Math.floor((1 - prog) * (1 - prog) * 105);
                wg.strokeColor = waterColor(238, 254, 250, a);
                wg.lineWidth = 1.3;
                wg.ellipse(rp.x, rp.y, rp.r, rp.r * 0.56);
                wg.stroke();
            }
            this._pondRipples = this._pondRipples.filter((rp) => rp.life > 0);
        }

        // 2. V10 东北灵泉荷塘纯正 90° 俯视双节锦鲤自然巡游（360°平滑弧形转向 + 真实S形摆尾 + 荷叶前景遮罩下自然穿梭）
        const pondCx = 975;
        const pondCy = 475;
        const pondRx = 186;
        const pondRy = 110;

        for (const f of this._pondFishViews) {
            const fishInView = f.x >= viewMinX - 80 && f.x <= viewMaxX + 80 && f.y >= viewMinY - 80 && f.y <= viewMaxY + 80;
            if (f.node.active !== fishInView) f.node.active = fishInView;
            if (!fishInView) continue;
            f.stateTimer -= dt;
            f.rippleCooldown -= dt;
            const zone = (f.node as unknown as { _swimZone?: string })._swimZone ?? 'pond';
            let desiredHeading = Math.atan2(f.ty - f.y, f.tx - f.x);

            if (zone === 'bay') {
                // 南岸海湾帆船海域悠然横游，自动避开岸线并自在转向
                const distToTarget = Math.hypot(f.tx - f.x, f.ty - f.y);
                if (f.stateTimer <= 0 || distToTarget < 36) {
                    f.tx = -200 + Math.random() * 760;
                    const bayCeilT = getBayMinY(f.tx) - 56;
                    f.ty = Math.min(bayCeilT, -650 - Math.random() * 110);
                    f.targetSpeed = 20 + Math.random() * 16;
                    f.stateTimer = 2.8 + Math.random() * 2.4;
                }
                desiredHeading = Math.atan2(f.ty - f.y, f.tx - f.x);
                const bayCeil = getBayMinY(f.x) - 52;
                if (f.y > bayCeil) desiredHeading = -Math.PI * 0.45;
            } else if (zone === 'river') {
                // 整条河道上下贯通巡游（y 从 +650 到 -610 穿过木桥自然游弋，到南北河口柔和折返）
                const rNode = f.node as unknown as { _riverDir?: number };
                let rDir = rNode._riverDir ?? -1;
                if (f.y > 630) rDir = -1;
                else if (f.y < -590) rDir = 1;
                rNode._riverDir = rDir;

                const distToTarget = Math.hypot(f.tx - f.x, f.ty - f.y);
                if (f.stateTimer <= 0 || distToTarget < 32) {
                    const nextY = Math.max(-600, Math.min(640, f.y + rDir * (130 + Math.random() * 120)));
                    const [rlN, rrN] = getRiverBounds(nextY);
                    const margin = 30;
                    const lo = rlN + margin;
                    const hi = Math.max(lo + 10, rrN - margin);
                    f.tx = lo + Math.random() * (hi - lo);
                    f.ty = nextY;
                    f.targetSpeed = 24 + Math.random() * 16;
                    f.stateTimer = 2.6 + Math.random() * 2.0;
                }
                desiredHeading = Math.atan2(f.ty - f.y, f.tx - f.x);
            } else {
                const distToTarget = Math.hypot(f.tx - f.x, f.ty - f.y);
                if (f.stateTimer <= 0 || distToTarget < 24) {
                    if (!f.resting && Math.random() < 0.30) {
                        f.resting = true;
                        f.targetSpeed = 6 + Math.random() * 5;
                        f.stateTimer = 1.1 + Math.random() * 1.5;
                    } else {
                        f.resting = false;
                        const a = Math.random() * Math.PI * 2;
                        const rad = 0.20 + Math.random() * 0.64;
                        f.tx = pondCx + Math.cos(a) * pondRx * rad;
                        f.ty = pondCy + Math.sin(a) * pondRy * rad;
                        const dart = Math.random() < 0.32;
                        f.targetSpeed = dart ? (36 + Math.random() * 14) : (18 + Math.random() * 12);
                        f.stateTimer = dart ? (1.6 + Math.random() * 1.2) : (2.6 + Math.random() * 2.2);
                        if (dart && f.rippleCooldown <= 0) {
                            f.rippleCooldown = 2.0;
                            this._pondRipples.push({ x: f.x, y: f.y, r: 4, maxR: 20, life: 1.0, maxLife: 1.0 });
                        }
                    }
                }
                const nx = (f.x - pondCx) / pondRx;
                const ny = (f.y - pondCy) / pondRy;
                const norm = Math.hypot(nx, ny);
                desiredHeading = Math.atan2(f.ty - f.y, f.tx - f.x);
                if (norm > 0.72) {
                    const inwardHeading = Math.atan2(pondCy - f.y, pondCx - f.x);
                    const blend = Math.min(1, (norm - 0.72) / 0.24);
                    let inDiff = inwardHeading - desiredHeading;
                    while (inDiff > Math.PI) inDiff -= Math.PI * 2;
                    while (inDiff < -Math.PI) inDiff += Math.PI * 2;
                    desiredHeading += inDiff * blend;
                }
            }

            // 鱼群温和避让：避免多条鱼叠在一起扎堆游动
            for (const other of this._pondFishViews) {
                if (other === f) continue;
                const dx = f.x - other.x;
                const dy = f.y - other.y;
                const d = Math.hypot(dx, dy);
                if (d > 1 && d < 64) {
                    f.x += (dx / d) * (64 - d) * 0.35 * dt;
                    f.y += (dy / d) * (64 - d) * 0.35 * dt;
                }
            }

            let diff = desiredHeading - f.heading;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = (f.resting ? 0.85 : 1.75) * dt;
            f.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));

            f.curSpeed += (f.targetSpeed - f.curSpeed) * Math.min(1, dt * 2.4);
            f.x += Math.cos(f.heading) * f.curSpeed * dt;
            f.y += Math.sin(f.heading) * f.curSpeed * dt;

            if (zone === 'pond') {
                const nx2 = (f.x - pondCx) / pondRx;
                const ny2 = (f.y - pondCy) / pondRy;
                const norm2 = Math.hypot(nx2, ny2);
                if (norm2 > 0.94) {
                    f.x = pondCx + (nx2 / norm2) * pondRx * 0.92;
                    f.y = pondCy + (ny2 / norm2) * pondRy * 0.92;
                }
            } else if (zone === 'bay') {
                if (f.x < -280) { f.x = -280; f.heading = 0; }
                if (f.x > 640) { f.x = 640; f.heading = Math.PI; }
                const bayMaxY = getBayMinY(f.x) - 44;
                if (f.y > bayMaxY) { f.y = bayMaxY; f.heading = -Math.PI * 0.35; }
                if (f.y < -785) { f.y = -785; f.heading = Math.PI * 0.35; }
            } else {
                if (f.y < -610) f.y = -610;
                if (f.y > 650) f.y = 650;
                const [rlC, rrC] = getRiverBounds(f.y);
                const pad = 28;
                if (f.x < rlC + pad) f.x = rlC + pad;
                if (f.x > rrC - pad) f.x = rrC - pad;
            }

            f.node.setPosition(f.x, f.y, 0);

            // 360° 纯俯视朝向 + 真实双节 S 形摆尾（绝不压扁翻转！）
            const speedRatio = Math.min(1, f.curSpeed / 38);
            f.wigglePhase += dt * (2.8 + speedRatio * 6.8);
            const tailSwing = Math.sin(f.wigglePhase) * (10 + speedRatio * 20);
            const bodySway = Math.sin(f.wigglePhase - 0.75) * (2.2 + speedRatio * 3.5);
            f.bodyNode.angle = f.heading * (180 / Math.PI) + bodySway;
            f.tailPivot.angle = tailSwing;
            if (f.shadowGfx?.node) {
                f.shadowGfx.node.angle = f.heading * (180 / Math.PI);
            }
        }

        // 2.5 更新二级功能器物铭牌（走近 220px 自动浮现，平时隐藏保持画面洁净）
        for (const pl of this._proximityLabels) {
            const d = Math.hypot(pl.x - this._playerPos.x, pl.y - this._playerPos.y);
            pl.node.active = d < 220;
        }

        // 2.6 更新十里桃坞桃树采摘晃动动画
        for (const entry of this._peachTreeNodes.values()) {
            if (entry.shakeTimer > 0) {
                entry.shakeTimer = Math.max(0, entry.shakeTimer - dt);
                const amp = (entry.shakeTimer / 0.45) * 6.5;
                entry.artNode.angle = Math.sin(entry.shakeTimer * 36) * amp;
            } else if (entry.artNode.angle !== 0) {
                entry.artNode.angle = 0;
            }
        }

        // 3. 脚步轻柔扬尘（对象池复用，杜绝走路高频 new Node / destroy 引发小游戏 GC 卡顿）
        for (const d of this._dusts) {
            d.life -= dt;
            d.r += dt * 7;
            if (d.life > 0) {
                if (!d.node) {
                    const pooled = this._acquireFxSprite(this._dustPool, 'DustSpr', 'fx_soft_smoke', 26, new Color(236, 224, 198, 255));
                    if (pooled) {
                        d.node = pooled.node;
                        d.op = pooled.op;
                        d.rot = Math.random() * 360;
                    }
                }
                if (d.node?.isValid) {
                    d.node.setPosition(d.x, d.y, 0);
                    const sc = Math.max(0.35, d.r / 9.5);
                    d.node.setScale(sc, sc * 0.72, 1);
                    d.node.angle = (d.rot ?? 0) + (0.28 - d.life) * 80;
                    if (d.op) d.op.opacity = Math.max(0, Math.min(255, Math.floor((d.life / 0.28) * 140)));
                }
            } else {
                this._releaseFxSprite(this._dustPool, d.node, d.op);
                d.node = undefined;
                d.op = undefined;
            }
        }
        this._dusts = this._dusts.filter((d) => d.life > 0);

        // 4. 室外灶棚轻柔炊烟（对象池复用 + 仅灶棚在视野内生成）
        this._smokeTimer -= dt;
        if (this._smokeTimer <= 0) {
            this._smokeTimer = this._isTouchMobile ? 0.95 : 0.65;
            if (385 >= viewMinX && 385 <= viewMaxX && 132 >= viewMinY && 132 <= viewMaxY) {
                this._smokePuffs.push({ x: 385 + (Math.random() - 0.5) * 8, y: 132, r: 6, life: 2.0, maxLife: 2.0, rot: Math.random() * 360 });
            }
        }
        for (const s of this._smokePuffs) {
            s.life -= dt;
            s.y += dt * 22;
            s.x += Math.sin(this._ambientTime * 1.4 + (s.rot ?? 0)) * dt * 6;
            s.r += dt * 5;
            if (s.life > 0) {
                if (!s.node) {
                    const pooled = this._acquireFxSprite(this._smokePool, 'SmokeSpr', 'fx_soft_smoke', 44, new Color(252, 250, 244, 255));
                    if (pooled) {
                        s.node = pooled.node;
                        s.op = pooled.op;
                    }
                }
                if (s.node?.isValid) {
                    s.node.setPosition(s.x, s.y, 0);
                    const sc = Math.max(0.32, s.r / 15);
                    s.node.setScale(sc, sc, 1);
                    s.node.angle = (s.rot ?? 0) + (s.maxLife - s.life) * 28;
                    const frac = s.life / s.maxLife;
                    const env = Math.sin(Math.min(1, 1 - frac) * Math.PI);
                    if (s.op) s.op.opacity = Math.max(0, Math.min(255, Math.floor(env * 145)));
                }
            } else {
                this._releaseFxSprite(this._smokePool, s.node, s.op);
                s.node = undefined;
                s.op = undefined;
            }
        }
        this._smokePuffs = this._smokePuffs.filter((s) => s.life > 0);

        // 4.5 V10 西岸双林落英与飘叶（对象池复用 + 仅西岸进入视野时生成）
        this._groveParticleTimer -= dt;
        const maxGroveParticles = this._isTouchMobile ? 10 : 22;
        if (this._groveParticleTimer <= 0 && this._groveParticles.length < maxGroveParticles) {
            this._groveParticleTimer = this._isTouchMobile ? 0.45 : 0.28;
            if (viewMinX <= -600) {
                const curSeason = GameApp.inst?.ready ? GameApp.inst.time.getDate().season : 'spring';
                if (curSeason === 'spring' && viewMinY <= -220) {
                    const t = PEACH_TREE_SPOTS[Math.floor(Math.random() * PEACH_TREE_SPOTS.length)];
                    this._groveParticles.push({
                        x: t.x + (Math.random() - 0.5) * 140,
                        y: t.y + 20 + Math.random() * 60,
                        vx: 10 + Math.random() * 14,
                        vy: -(16 + Math.random() * 14),
                        rot: Math.random() * Math.PI * 2,
                        life: 3.4,
                        maxLife: 3.4,
                        kind: 'petal',
                    });
                }
                if (viewMaxY >= 280) {
                    this._groveParticles.push({
                        x: -1290 + Math.random() * 620,
                        y: 340 + Math.random() * 340,
                        vx: 8 + Math.random() * 12,
                        vy: -(14 + Math.random() * 12),
                        rot: Math.random() * Math.PI * 2,
                        life: 3.2,
                        maxLife: 3.2,
                        kind: 'bamboo_leaf',
                    });
                }
            }
        }
        for (const p of this._groveParticles) {
            p.life -= dt;
            if (p.life <= 0) {
                this._releaseFxSprite(p.kind === 'petal' ? this._petalPool : this._leafPool, p.node, p.op);
                p.node = undefined;
                p.op = undefined;
                continue;
            }
            p.x += (p.vx + Math.sin(this._ambientTime * 2.2 + p.rot) * 10) * dt;
            p.y += p.vy * dt;
            if (!p.node) {
                const isPetal = p.kind === 'petal';
                const pooled = this._acquireFxSprite(
                    isPetal ? this._petalPool : this._leafPool,
                    isPetal ? 'PetalSpr' : 'LeafSpr',
                    isPetal ? 'fx_amb_petal' : 'fx_amb_leaf',
                    isPetal ? 16 : 18
                );
                if (pooled) {
                    p.node = pooled.node;
                    p.op = pooled.op;
                }
            }
            if (p.node?.isValid) {
                const frac = p.life / p.maxLife;
                const alpha = Math.max(0, Math.min(255, Math.floor(Math.sin(frac * Math.PI) * 225)));
                p.node.setPosition(p.x, p.y, 0);
                p.node.angle = (p.rot * 57.3) + Math.sin(this._ambientTime * 2.6 + p.rot) * 38;
                if (p.op) p.op.opacity = alpha;
            }
        }
        this._groveParticles = this._groveParticles.filter((p) => p.life > 0);

        // 5. 伴生灵宠·青云灵狐随行与主岛寻珍献礼
        if (this._petNode && this._petNode.active) {
            const app = GameApp.inst;
            const collar = !!app?.saveData.farm.petCollarUpgraded;
            if (this._petRewardShowTimer > 0) {
                this._petRewardShowTimer -= dt;
                if (this._petRewardShowTimer <= 0 && !this._petGiftReady) {
                    this._petGiftBadge.active = false;
                }
            } else if (!this._petGiftReady) {
                this._petForageTimer -= dt;
                if (this._petForageTimer <= 0) {
                    this._petGiftReady = true;
                    this._petGiftLbl.string = '✦ 灵狐献宝!';
                    this._petGiftLbl.color = new Color(255, 238, 152, 255);
                    this._petGiftBadge.active = true;
                }
            }

            // 按主人正/背/侧朝向智能随行（上下台阶自动切背向/正向，绝不横着蟹行！）
            let followOffX = -44 * this._facingX;
            let followOffY = -12;
            if (this._facingDir === 'back') {
                followOffX = -18;
                followOffY = -42;
            } else if (this._facingDir === 'front') {
                followOffX = -24;
                followOffY = 34;
            }
            // B-3：青云灵狐水域安全约束——主角过木拱桥时沿桥面中线单列跟行；岸边绝不踏入河道/海湾/荷塘水域！
            const playerNearBridge = this._playerPos.x >= -565 && this._playerPos.x <= -245 && this._playerPos.y >= -52 && this._playerPos.y <= -6;
            const petInRiverSpan = this._petPos.x >= -555 && this._petPos.x <= -255;
            let rawTargetX = this._petGiftReady ? this._petPos.x : this._playerPos.x + followOffX;
            let rawTargetY = this._petGiftReady ? this._petPos.y : this._playerPos.y + followOffY;
            if (!this._petGiftReady && (playerNearBridge || petInRiverSpan)) {
                rawTargetY = Math.max(-38, Math.min(-20, rawTargetY));
            }
            const targetX = rawTargetX;
            const targetY = rawTargetY;
            const dx = targetX - this._petPos.x;
            const dy = targetY - this._petPos.y;
            const d = Math.hypot(dx, dy);

            if (this._petGiftReady) {
                this._petFollowing = false;
            } else if (d > 48) {
                this._petFollowing = true;
            } else if (d < 16) {
                this._petFollowing = false;
            }

            const maxSpd = collar ? 245 : 195;
            let tvx = 0;
            let tvy = 0;
            if (this._petFollowing && d > 2) {
                const desiredSpd = maxSpd * Math.min(1, Math.max(0.22, d / 54));
                tvx = (dx / d) * desiredSpd;
                tvy = (dy / d) * desiredSpd;
            }
            const steer = Math.min(1, dt * 8.5);
            this._petVel.x += (tvx - this._petVel.x) * steer;
            this._petVel.y += (tvy - this._petVel.y) * steer;

            const petCanStand = (px: number, py: number): boolean => {
                const [rl, rr] = getRiverBounds(py);
                const onBridge = px >= -545 && px <= -265 && py >= -42 && py <= -16;
                if (px > rl - 10 && px < rr + 10 && !onBridge) return false;
                if (py < getBayMinY(px) + 10) return false;
                if (((px - 975) / 290) ** 2 + ((py - 475) / 184) ** 2 < 1) return false;
                return true;
            };
            const pnx = this._petPos.x + this._petVel.x * dt;
            const pny = this._petPos.y + this._petVel.y * dt;
            if (petCanStand(pnx, this._petPos.y)) this._petPos.x = pnx;
            else this._petVel.x *= -0.2;
            if (petCanStand(this._petPos.x, pny)) this._petPos.y = pny;
            else this._petVel.y *= -0.2;

            // 防止灵狐被卡在河水里（若此前存档/位置已在水域，自动拉回桥面或主角身侧）
            if (!petCanStand(this._petPos.x, this._petPos.y)) {
                this._petPos.x += (this._playerPos.x - this._petPos.x) * Math.min(1, dt * 8);
                this._petPos.y += (this._playerPos.y - this._petPos.y) * Math.min(1, dt * 8);
            }

            const curSpd = Math.hypot(this._petVel.x, this._petVel.y);
            const foxMoving = !this._petGiftReady && curSpd > 14;
            // 过拱桥时灵狐同步抬升桥拱高度（与主角一致 +7px）
            let petArchLift = 0;
            if (this._petPos.x >= -545 && this._petPos.x <= -265 && this._petPos.y >= -44 && this._petPos.y <= -14) {
                const pt = (this._petPos.x - -545) / 280;
                petArchLift = Math.sin(pt * Math.PI) * 7;
            }
            this._petNode.setPosition(this._petPos.x, this._petPos.y + 18 + petArchLift, 0);

            // 按 Y 坐标实时校正主角与青云灵狐的前后遮挡层级（Y 越小越靠前，杜绝身后灵狐踩到主角头顶！）
            const pIdx = this._playerNode.getSiblingIndex();
            const fIdx = this._petNode.getSiblingIndex();
            if (this._petPos.y > this._playerPos.y + 2 && fIdx > pIdx) {
                this._petNode.setSiblingIndex(pIdx);
            } else if (this._petPos.y < this._playerPos.y - 2 && fIdx < pIdx) {
                this._playerNode.setSiblingIndex(fIdx);
            }

            // 停下时侧身与主角同向，正面/背面时温柔朝向主角，不再背对空气！
            const desiredIdleFace = this._facingDir === 'side'
                ? this._facingX
                : (this._playerPos.x >= this._petPos.x ? 1 : -1);
            this._petRig?.step({
                dt,
                moving: foxMoving,
                moveDx: foxMoving ? this._petVel.x : dx,
                moveDy: foxMoving ? this._petVel.y : dy,
                speedRatio: Math.min(1, curSpd / maxSpd),
                idleFacingX: desiredIdleFace,
                excited: this._petGiftReady || this._petRewardShowTimer > 0,
            });

            if (this._petGiftBadge.active) {
                this._petGiftBadge.setPosition(0, 38 + Math.sin(this._ambientTime * 5) * 2.5, 0);
            }
            if (this._petGiftReady && Math.hypot(this._playerPos.x - this._petPos.x, this._playerPos.y - this._petPos.y) < 58) {
                this._claimPetOverworldGift();
            }
        }
    }

    private _claimPetOverworldGift(): void {
        if (!this._petGiftReady) return;
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._petGiftReady = false;
        const collar = !!app.saveData.farm.petCollarUpgraded;
        this._petForageTimer = collar ? 26 : 40;

        AudioManager.inst.playSfx('pickup');
        const roll = Math.random();
        let rewardText = '';
        if (roll < 0.34) {
            const g = collar ? 28 : 18;
            app.addGold(g);
            rewardText = `🦊 献上铜钱 +${g}金`;
        } else if (roll < 0.65) {
            app.addItem('accel_wood_ash', 1);
            rewardText = '🦊 刨出草木灰×1';
        } else if (roll < 0.85) {
            app.addItem('wood', 2);
            app.addItem('stone', 1);
            rewardText = '🦊 衔来灵木×2 青石×1';
        } else {
            const seeds = FarmSystem.inst.getAvailableSeeds();
            if (seeds.length > 0) {
                const pick = seeds[Math.floor(Math.random() * seeds.length)];
                app.addItem(pick.seedItemId, 1);
                rewardText = `🦊 觅得${pick.plant.name}种子×1`;
            } else {
                const commonPlants = DataManager.inst.getAllPlants().filter((p) => !p.tier || p.tier === 'common' || p.tier === 'spirit');
                const fallback = commonPlants[Math.floor(Math.random() * Math.max(1, commonPlants.length))];
                if (fallback) {
                    app.addItem(`${fallback.id}_seed`, 1);
                    rewardText = `🦊 觅得${fallback.name}种子×1`;
                } else {
                    app.addGold(22);
                    rewardText = '🦊 献上铜钱 +22金';
                }
            }
        }
        app.persist('pet_forage_gift');
        this._petGiftLbl.string = rewardText;
        this._petGiftLbl.color = new Color(158, 252, 184, 255);
        this._petGiftBadge.active = true;
        this._petRewardShowTimer = 2.6;
    }

    private _updateNearestTarget(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        const candidates: InteractTarget[] = [
            { id: 'cottage', kind: 'cottage', x: 90, y: 18, label: '进入屋舍' },
            { id: 'kitchen', kind: 'kitchen', x: 385, y: 18, label: '室外下厨' },
            { id: 'shipping', kind: 'shipping', x: 696, y: 18, label: '丰年出货' },
            { id: 'npc_lubo', kind: 'npc', npcId: 'lubo', x: 680, y: -195, label: '对话·陆伯' },
            { id: 'npc_jianglao', kind: 'npc', npcId: 'jianglao', x: 645, y: 425, label: '对话·江老' },
            { id: 'npc_xuanmo', kind: 'npc', npcId: 'xuanmo', x: 430, y: 628, label: '对话·玄墨' },
            { id: 'npc_atang', kind: 'npc', npcId: 'atang', x: 315, y: -470, label: '对话·阿棠' },
            { id: 'fish_up', kind: 'fishing', riverSegment: 'upstream_brook', x: -155, y: 290, label: '寒溪垂钓' },
            { id: 'fish_mid', kind: 'fishing', riverSegment: 'midstream_lotus', x: 730, y: 345, label: '荷塘垂钓' },
            { id: 'fish_down', kind: 'fishing', riverSegment: 'downstream_estuary', x: -155, y: -355, label: '河口垂钓' },
            { id: 'seal', kind: 'seal', x: 392, y: 646, label: '查看封印' },
            { id: 'portal', kind: 'portal', x: 78, y: 646, label: '异界入口' },
            {
                id: 'dock',
                kind: 'dock',
                x: 115,
                y: -535,
                label: app.saveData.islands.dockRepaired ? '扬帆出海' : '修缮木船',
            },
        ];

        // V10 西北幽篁竹海：可挖掘的季节竹笋点
        const curSeason = app.time.getDate().season;
        const maxShoots = curSeason === 'spring'
            ? (app.time.weather === 'rainy' ? 5 : 4)
            : curSeason === 'winter' ? 3 : 2;
        const shootLabel = curSeason === 'spring' ? '挖春笋' : curSeason === 'winter' ? '掘冬笋' : '采竹叶';
        BAMBOO_SHOOT_SPOTS.forEach((spot, idx) => {
            if (idx >= maxShoots || FarmSystem.inst.isGroveNodeForagedToday(spot.id)) return;
            candidates.push({
                id: spot.id,
                kind: 'grove_bamboo',
                groveNodeId: spot.id,
                x: spot.x,
                y: spot.y,
                label: shootLabel,
            });
        });

        // V10 西南十里桃坞：春季采桃花瓣 / 夏秋摘灵桃
        if (curSeason !== 'winter') {
            const peachLabel = curSeason === 'spring' ? '采桃花瓣' : '摘灵桃';
            for (const tree of PEACH_TREE_SPOTS) {
                if (FarmSystem.inst.isGroveNodeForagedToday(tree.id)) continue;
                candidates.push({
                    id: tree.id,
                    kind: 'grove_peach',
                    groveNodeId: tree.id,
                    x: tree.x,
                    y: tree.y - 42,
                    label: peachLabel,
                });
            }
        }

        for (const plot of app.saveData.farm.plots) {
            const c = this._getPlotCoord(plot.plotId);
            let lbl = '浇水';
            if (plot.corrupted) {
                lbl = '净化焦土';
            } else if (!plot.plantId) {
                lbl = '播种';
            } else if (FarmSystem.inst.isMature(plot)) {
                lbl = '收获';
            } else {
                const reason = FarmSystem.inst.getWateredReason(plot);
                if (reason === 'rain') lbl = '雨露已润';
                else if (reason === 'pet') lbl = '灵狐已浇';
                else if (reason === 'manual') lbl = '今日已浇';
            }
            candidates.push({ id: `plot_${plot.plotId}`, kind: 'plot', x: c.x, y: c.y, label: lbl, plotId: plot.plotId });
        }

        for (const obs of OBSTACLES) {
            if (this._isObstacleClearedOrLegacyOccupied(obs.id)) continue;
            candidates.push({
                id: obs.id,
                kind: 'obstacle',
                x: obs.x,
                y: obs.y,
                label: obs.tier === 1 ? '开荒解锁' : '需铁镐',
                obstacleTier: obs.tier,
                rewardItem: obs.rewardItem,
                rewardCount: obs.rewardCount,
            });
        }

        let best: InteractTarget | null = null;
        let bestDist = INTERACT_RADIUS;
        for (const c of candidates) {
            const d = Math.hypot(c.x - this._playerPos.x, c.y - this._playerPos.y);
            if (d < bestDist) {
                bestDist = d;
                best = c;
            }
        }

        this._nearestTarget = best;
    }
}
