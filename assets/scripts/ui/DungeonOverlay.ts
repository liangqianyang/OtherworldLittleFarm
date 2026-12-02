/**
 * 《异界小农场 2.0》元气骑士风地牢探险 · 全面精修版
 * 1. 独立手绘武器精灵（6把国风武器PNG）+ 绕身旋转瞄准 + 近战挥砍摆幅 / 远程后坐力回弹
 * 2. 三态战争迷雾小地图（未发现隐藏 / 邻房暗灰? / 已清实心✓ / 当前白框脉冲）+ 门口状态标牌
 * 3. 丝滑元气骑士操控：左右朝向即时响应、PC鼠标精准瞄准+左键攻击+右键翻滚（自动无缝切回最近锁敌）、翻滚输入缓冲、石柱圆角滑行
 * 4. 秘境专属铁匠铺（铁匠+炭火炉+铁砧）与古木箱美术，彻底告别铜柱与白菜箱
 * 5. 6 大怪物 AI 原型（rush突进 / danmaku弹幕 / shield举盾砸地 / trail留痕火毒 / blink潜行背刺 / summoner套盾唤符）+ Boss 3招轮换与半血狂暴
 */

import {
    _decorator,
    Color,
    Component,
    EventKeyboard,
    EventMouse,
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
    UIOpacity, UITransform,
    Vec2,
} from 'cc';
import { GameApp } from '../app/GameApp';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { DataManager } from '../core/DataManager';
import { WeaponForgeSystem } from '../gameplay/dungeon/WeaponForgeSystem';
import { ELITE_AFFIX_LABELS, getEnemyAttackPattern, type EliteAffixId, type EnemyAttackPattern } from '../gameplay/dungeon/DungeonConfig';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { AdService } from '../platform/AdService';
import { CodexSystem } from '../core/CodexSystem';
import { MonsterRigView, PlayerRigView, SpiritFoxRigView } from '../core/RigAnimator';
import {
    DUNGEON_BIOMES,
    DUNGEON_TOTAL_STAGES,
    ENEMY_STATS,
    type EnemyArchetype,
    type EnemyKind,
    type StageConfig,
    calcStageHpMult,
    getStageConfig,
} from '../gameplay/dungeon/DungeonConfig';
import {
    CORRIDOR_W,
    type Dir4,
    type DungeonFloorMap,
    type FloorCorridor,
    type FloorRoomData,
    type FloorRoomType,
    type RoomMechanic,
    OPPOSITE_DIR,
    type ShopOffer,
    type WaveSpawnEntry,
    generateDungeonFloor,
} from '../gameplay/dungeon/DungeonFloorGen';
import {
    DUNGEON_WEAPONS,
    RARITY_COLORS,
    STARTER_WEAPON_LIST,
    type WeaponId,
    type WeaponInstance,
    type WeaponRarity,
    getWeaponCrit,
    getWeaponDamage,
    getWeaponDef,
    getWeaponDisplayName,
    rollWeaponDrop,
} from '../gameplay/dungeon/DungeonWeapons';

const { ccclass } = _decorator;

const SCREEN_W = 1280;
const SCREEN_H = 720;
const ROOM_HALF_W = 515;
const ROOM_HALF_H = 262;
const DOOR_HALF_SPAN = 58;
const PLAYER_RADIUS = 17;

const BIOME_BG_KEY: Record<string, string> = {
    bamboo_ruins: 'bg_dungeon_bamboo',
    magma_cavern: 'bg_dungeon_magma',
    frost_palace: 'bg_dungeon_frost',
    mist_marsh: 'bg_dungeon_mist',
    thunder_pagoda: 'bg_dungeon_thunder',
    rift_altar: 'bg_dungeon_rift',
    golden_desert: 'bg_dungeon_desert',
    coral_abyss: 'bg_dungeon_coral',
    crimson_clocktower: 'bg_dungeon_clock',
    celestial_sanctum: 'bg_dungeon_celestial',
};

const BIOME_TERRAIN_ART: Record<string, { floorTile: string; pitH: string; pitV: string; wallH: string; wallV: string; pillar: string; voidBg: Color }> = {
    bamboo_ruins: { floorTile: 'tile_floor_bamboo', pitH: 'dng_pit_pool', pitV: 'dng_pit_pool_v', wallH: 'dng_stone_wall_h', wallV: 'dng_stone_wall_v', pillar: 'dng_pillar', voidBg: new Color(10, 20, 18, 255) },
    magma_cavern: { floorTile: 'tile_floor_magma', pitH: 'dng_pit_magma', pitV: 'dng_pit_magma_v', wallH: 'dng_wall_magma_h', wallV: 'dng_wall_magma_v', pillar: 'dng_pillar_magma', voidBg: new Color(22, 10, 8, 255) },
    frost_palace: { floorTile: 'tile_floor_frost', pitH: 'dng_pit_frost', pitV: 'dng_pit_frost_v', wallH: 'dng_wall_frost_h', wallV: 'dng_wall_frost_v', pillar: 'dng_ice_wall', voidBg: new Color(8, 18, 28, 255) },
    mist_marsh: { floorTile: 'tile_floor_mist', pitH: 'dng_pit_mist', pitV: 'dng_pit_mist_v', wallH: 'dng_wall_mist_h', wallV: 'dng_wall_mist_v', pillar: 'dng_pillar', voidBg: new Color(14, 10, 22, 255) },
    thunder_pagoda: { floorTile: 'tile_floor_thunder', pitH: 'dng_pit_thunder', pitV: 'dng_pit_thunder_v', wallH: 'dng_wall_thunder_h', wallV: 'dng_wall_thunder_v', pillar: 'dng_copper_pillar', voidBg: new Color(20, 16, 10, 255) },
    rift_altar: { floorTile: 'tile_floor_rift', pitH: 'dng_pit_rift', pitV: 'dng_pit_rift_v', wallH: 'dng_wall_rift_h', wallV: 'dng_wall_rift_v', pillar: 'dng_prop_star_obelisk', voidBg: new Color(8, 14, 22, 255) },
    golden_desert: { floorTile: 'tile_floor_desert', pitH: 'dng_pit_desert', pitV: 'dng_pit_desert_v', wallH: 'dng_wall_desert_h', wallV: 'dng_wall_desert_v', pillar: 'dng_pillar_magma', voidBg: new Color(26, 18, 10, 255) },
    coral_abyss: { floorTile: 'tile_floor_coral', pitH: 'dng_pit_coral', pitV: 'dng_pit_coral_v', wallH: 'dng_wall_coral_h', wallV: 'dng_wall_coral_v', pillar: 'dng_ice_wall', voidBg: new Color(8, 22, 26, 255) },
    crimson_clocktower: { floorTile: 'tile_floor_clock', pitH: 'dng_pit_clock', pitV: 'dng_pit_clock_v', wallH: 'dng_wall_clock_h', wallV: 'dng_wall_clock_v', pillar: 'dng_copper_pillar', voidBg: new Color(20, 12, 10, 255) },
    celestial_sanctum: { floorTile: 'tile_floor_celestial', pitH: 'dng_pit_celestial', pitV: 'dng_pit_celestial_v', wallH: 'dng_wall_celestial_h', wallV: 'dng_wall_celestial_v', pillar: 'dng_prop_star_obelisk', voidBg: new Color(10, 18, 22, 255) },
};

const ROOM_TYPE_LABEL: Record<FloorRoomType, string> = {
    start: '起点',
    combat: '战斗房',
    treasure: '宝箱房',
    altar: '神像房',
    shop: '铁匠铺',
    fountain: '许愿池',
    reforge: '重铸炉',
    boss: '首领房',
    portal: '传送门',
};

interface ActiveEnemy {
    id: number;
    kind: EnemyKind;
    archetype: EnemyArchetype;
    name: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    maxHp: number;
    shieldHp: number;
    speed: number;
    radius: number;
    isBoss: boolean;
    isElite: boolean;
    eliteTint?: Color;
    skillToggle: number;
    atkTimer: number;
    windupTimer: number;
    windupKind: 'none' | 'rush' | 'danmaku' | 'slam' | 'blink' | 'sniper' | 'boss_ring' | 'boss_slam';
    windupAimAngle: number;
    rushTimer: number;
    stunTimer: number;
    blinkHiddenTimer: number;
    trailTick: number;
    danmakuPattern: number;
    bossSkillIdx: number;
    bossEnraged: boolean;
    bossPhase: 1 | 2 | 3;
    affix: EliteAffixId;
    flashTimer: number;
    squashTimer: number;
    freezeTimer: number;
    burnTimer: number;
    burnTick: number;
    animTimer: number;
    animFrame: number;
    facingX: number;
    node: Node;
    spriteNode: Node;
    rig: MonsterRigView;
    hpBarGfx: Graphics;
    spritePrefix: string;
}

interface HazardZone {
    x: number;
    y: number;
    r: number;
    life: number;
    maxLife: number;
    kind: 'fire' | 'poison' | 'frost';
    tick: number;
    node: Node;
}

interface SpawnTelegraph {
    x: number;
    y: number;
    kind: EnemyKind;
    elite: boolean;
    timer: number;
    maxTimer: number;
    node: Node;
}

interface DelayedMine {
    x: number;
    y: number;
    r: number;
    timer: number;
    maxTimer: number;
    node: Node;
}

interface Projectile {
    fromPlayer: boolean;
    kind: 'arrow' | 'fire' | 'frost' | 'homing' | 'sword_wave' | 'enemy_orb' | 'enemy_homing' | 'enemy_sniper';
    node: Node;
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    isCrit: boolean;
    radius: number;
    life: number;
    maxLife: number;
    pierceLeft: number;
    bounceLeft?: number;
    spinSpeed?: number;
    weaponId?: string;
    color: Color;
    accent: Color;
    trail: { x: number; y: number }[];
    hitIds: Set<number>;
}

interface SlashArcFx {
    x: number;
    y: number;
    angle: number;
    radius: number;
    span: number;
    life: number;
    maxLife: number;
    color: Color;
    accent: Color;
}

interface LightningBoltFx {
    pts: { x: number; y: number }[];
    life: number;
    maxLife: number;
    color: Color;
}

interface ParticleFx {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    life: number;
    maxLife: number;
    color: Color;
}

interface RingBurstFx {
    x: number;
    y: number;
    r: number;
    maxR: number;
    life: number;
    maxLife: number;
    color: Color;
}

interface SpriteFxBurst {
    node: Node;
    sp: Sprite | null;
    life: number;
    maxLife: number;
    startScale: number;
    endScale: number;
    spinSpeed: number;
    baseColor: Color;
    flipY: boolean;
}

interface DropOrb {
    kind: 'gold' | 'energy' | 'heal' | 'iron';
    node: Node;
    x: number;
    y: number;
    z: number;
    vz: number;
    vx: number;
    vy: number;
    amount: number;
    life: number;
}

interface FloatTextFx {
    node: Node;
    lbl: Label;
    x: number;
    y: number;
    vy: number;
    life: number;
    maxLife: number;
}

interface RunBuffs {
    dmgMult: number;
    critBonus: number;
    shieldMaxBonus: number;
    hpMaxBonus: number;
    meleeRangeBonus: number;
    killEnergyBonus: number;
    extraShot: number;
    speedBonus: number;
    bounceCount: number;
    splashLevel: number;
    pierceBonus: number;
}

interface AltarBlessing {
    id: string;
    title: string;
    desc: string;
    color: string;
    apply: (self: DungeonOverlay) => void;
}

const ALTAR_BLESSINGS: readonly AltarBlessing[] = [
    {
        id: 'shield_up',
        title: '玄龟灵盾',
        desc: '护盾上限 +2，并立刻补满护盾',
        color: '#60A5FA',
        apply: (s) => { s.applyBuffShield(2); },
    },
    {
        id: 'dmg_up',
        title: '破军剑意',
        desc: '全武器伤害 +24%',
        color: '#F87171',
        apply: (s) => { s.applyBuffDmg(0.24); },
    },
    {
        id: 'crit_up',
        title: '会心一击',
        desc: '全武器暴击率 +16%',
        color: '#FBBF24',
        apply: (s) => { s.applyBuffCrit(0.16); },
    },
    {
        id: 'split_shot',
        title: '散华连发',
        desc: '远程/霰弹/飞剑每次额外 +1 发弹道',
        color: '#A78BFA',
        apply: (s) => { s.applyBuffExtraShot(1); },
    },
    {
        id: 'energy_siphon',
        title: '灵泉汲取',
        desc: '击杀敌人额外回复 +8 灵力，并立即恢复 60 灵力',
        color: '#34D399',
        apply: (s) => { s.applyBuffEnergy(8, 60); },
    },
    {
        id: 'vitality_up',
        title: '青木回春',
        desc: '生命上限 +2，并立即回复 4 点生命',
        color: '#4ADE80',
        apply: (s) => { s.applyBuffHp(2, 4); },
    },
    {
        id: 'ricochet_shot',
        title: '灵弹折跃',
        desc: '子弹撞墙弹射 +2 次，雷杖/激光折跃且连锁目标 +2',
        color: '#38BDF8',
        apply: (s) => { s.applyBuffBounce(2); },
    },
    {
        id: 'element_splash',
        title: '爆裂溅射',
        desc: '武器命中与撞墙触发范围 45% 元素溅射波，清群极爽',
        color: '#FB923C',
        apply: (s) => { s.applyBuffSplash(1); },
    },
    {
        id: 'pierce_edge',
        title: '贯穿锋芒',
        desc: '所有弹道额外穿透 +1 名敌人，弹速提升 15%',
        color: '#F472B6',
        apply: (s) => { s.applyBuffPierce(1); },
    },
];

function hexToColor(hex: string, alpha = 255): Color {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 255;
    const g = parseInt(clean.substring(2, 4), 16) || 255;
    const b = parseInt(clean.substring(4, 6), 16) || 255;
    return new Color(r, g, b, alpha);
}

@ccclass('DungeonOverlay')
export class DungeonOverlay extends Component {
    private static _inst: DungeonOverlay | null = null;

    private _root!: Node;
    private _isOpen = false;
    private _onToast?: (msg: string) => void;

    // 场景容器（支持震屏偏移）
    private _worldLayer!: Node;
    private _bgNode!: Node;
    private _roomBaseGfx!: Graphics;
    private _roomPropsLayer!: Node;
    private _hazardGroundLayer!: Node;
    private _doorLabelsLayer!: Node;
    private _entityLayer!: Node;
    private _dropLayer!: Node;
    private _fxLayer!: Node;
    private _fxSpriteLayer!: Node;
    private _fxGfx!: Graphics;
    private _floatTextLayer!: Node;

    // 玩家表现与独立手绘武器精灵
    private _playerNode!: Node;
    private _playerRig!: PlayerRigView;
    private _playerSpriteNode!: Node;
    private _playerWeaponPivot!: Node;
    private _playerWeaponSpriteNode!: Node;
    private _currentWeaponArtKey = '';
    private _walkFrames: Record<'front' | 'side' | 'back', (SpriteFrame | null)[]> = {
        front: [null, null, null, null],
        side: [null, null, null, null],
        back: [null, null, null, null],
    };
    private _idleSprites: Partial<Record<'front' | 'side' | 'back', SpriteFrame>> = {};
    private _enemyFrames = new Map<string, (SpriteFrame | null)[]>();

    // HUD & 小地图 & 弹窗
    private _hudLayer!: Node;
    private _hudBarsGfx!: Graphics;
    private _hpLbl!: Label;
    private _shieldLbl!: Label;
    private _energyLbl!: Label;
    private _stageLbl!: Label;
    private _lootLbl!: Label;
    private _weaponBtnLbl!: Label;
    private _weaponBtnIconNode!: Node;
    private _weaponBtnIconKey = '';
    private _interactBtn!: Node;
    private _interactLbl!: Label;
    private _bossBarNode!: Node;
    private _bossBarGfx!: Graphics;
    private _bossBarLbl!: Label;
    private _minimapGfx!: Graphics;
    private _minimapOverlayLayer!: Node;
    private _minimapRoomLbl!: Label;
    private _bannerNode!: Node;
    private _bannerLbl!: Label;
    private _bannerTimer = 0;

    private _modalLayer!: Node;
    private _modalOpen = false;

    // 摇杆、键盘与鼠标瞄准输入
    private _keys = new Set<KeyCode>();
    private _joyActive = false;
    private _joyOrigin = new Vec2();
    private _joyDir = new Vec2();
    private _joyBase!: Node;
    private _joyKnob!: Node;
    private _attackHeld = false;
    private _mouseAimX = 0;
    private _mouseAimY = 0;
    private _mouseScreenX = 0;
    private _mouseScreenY = 0;
    private _mouseAimTimer = 0;
    private _camX = 0;
    private _camY = 0;
    private _voidBgGfx!: Graphics;
    private _roomGateNodes = new Map<string, Node[]>();
    private _roomChestNodes = new Map<string, Node>();
    private _roomCrateMap = new Map<string, { crateIdx: number; node: Node }[]>();
    private _roomSpikeMap = new Map<string, { idx: number; node: Node }[]>();
    private _roomFogNodes = new Map<string, Node>();
    private _fadingFogs: { node: Node; life: number; maxLife: number }[] = [];
    private _mechNodes = new Map<number, Node>();
    private _mistOverlayGfx!: Graphics;
    private _iceVx = 0;
    private _iceVy = 0;
    private _hasteTimer = 0;
    private _warpCd = 0;

    // 局内核心状态
    private _stageNum = 1;
    private _stageCfg!: StageConfig;
    private _floorMap!: DungeonFloorMap;
    private _curRoomKey = '2,2';
    private _runClearedStages = 0;
    private _runGold = 0;
    private _runIron = 0;
    private _selectedStarterWeapon: WeaponId = 'bamboo_sword';
    private _selectedStartStage = 1;
    private _prepWeaponPage = 0;
    private _bagSlots: { plantId: string | null; count: number; maxStack: number; cd: number; maxCd: number }[] = [
        { plantId: null, count: 0, maxStack: 4, cd: 0, maxCd: 4.5 },
        { plantId: null, count: 0, maxStack: 3, cd: 0, maxCd: 5.0 },
        { plantId: null, count: 0, maxStack: 1, cd: 0, maxCd: 9.0 },
    ];
    private _bagBtnLbls: Label[] = [];

    private _hp = 10;
    private _maxHp = 10;
    private _shield = 4;
    private _maxShield = 4;
    private _shieldRegenDelay = 0;
    private _shieldRegenTick = 0;
    private _energy = 180;
    private _maxEnergy = 180;

    private _weapons: [WeaponInstance, WeaponInstance | null] = [
        { id: 'bamboo_sword', rarity: 0 },
        null,
    ];
    private _prepTab: 'expedition' | 'forge' = 'expedition';
    private _selectedSecondaryWeapon: WeaponId | null = null;
    private _activeWeaponIdx: 0 | 1 = 0;
    private _comboStep = 0;
    private _atkCd = 0;
    private _dodgeCd = 0;
    private _dodgeBuffer = 0;
    private _dodgeTimer = 0;
    private _dodgeDir = new Vec2(1, 0);
    private _invulnTimer = 0;
    private _doorCooldown = 0;

    private _px = 0;
    private _py = 0;
    private _facingX = 1;
    private _aimAngle = 0;
    private _walkAnimTimer = 0;
    private _walkFrameIdx = 0;
    private _weaponRecoil = 0;
    private _meleeSwingTimer = 0;
    private _meleeSwingSign = 1;

    private _buffs: RunBuffs = {
        dmgMult: 1,
        critBonus: 0,
        shieldMaxBonus: 0,
        hpMaxBonus: 0,
        meleeRangeBonus: 0,
        killEnergyBonus: 0,
        extraShot: 0,
        speedBonus: 0,
        bounceCount: 0,
        splashLevel: 0,
        pierceBonus: 0,
    };

    // 房间运行时实体与特效
    private _nextEnemyId = 1;
    private _enemies: ActiveEnemy[] = [];
    private _hazards: HazardZone[] = [];
    private _pendingWaves: WaveSpawnEntry[][] = [];
    private _mines: DelayedMine[] = [];
    private _spikeNodes: { idx: number; node: Node }[] = [];
    private _telegraphs: SpawnTelegraph[] = [];
    private _projectiles: Projectile[] = [];
    private _slashArcs: SlashArcFx[] = [];
    private _lightningBolts: LightningBoltFx[] = [];
    private _particles: ParticleFx[] = [];
    private _ambientParticles: {
        x: number;
        y: number;
        vx: number;
        vy: number;
        sz: number;
        angle: number;
        baseAngle: number;
        vRot: number;
        phase: number;
        alpha: number;
        artKey: string;
        node: Node;
    }[] = [];
    private _ambientRoomKey = '';
    private _playerWineZones: { x: number; y: number; r: number; life: number; maxLife: number; tick: number; dmg: number; node: Node }[] = [];
    private _portableCovers: { x: number; y: number; r: number; life: number; maxLife: number; node: Node }[] = [];
    private _portableTurrets: { x: number; y: number; life: number; maxLife: number; cd: number; dmg: number; interval: number; node: Node }[] = [];
    private _ringBursts: RingBurstFx[] = [];
    private _beamFx: { x1: number; y1: number; x2: number; y2: number; width: number; life: number; maxLife: number; color: Color; coreColor: Color; jagged?: boolean }[] = [];
    private _delayedStrikes: { x: number; y: number; r: number; timer: number; maxTimer: number; dmg: number; kind: 'thunder' | 'poison' | 'ice'; node?: Node }[] = [];
    private _flipbooks: { node: Node; prefix: string; frames: number; fps: number; elapsed: number; lastIdx: number; loop?: boolean }[] = [];
    private _godMode = false;
    private _activeFestReward: { bossKind: EnemyKind; title: string; dropSeedId: string; dropDecorId: string; rewardGold: number } | null = null;
    private _spriteBursts: SpriteFxBurst[] = [];
    private _hitStopTimer = 0;
    private _drops: DropOrb[] = [];
    private _dngPetNode!: Node;
    private _dngPetRig!: SpiritFoxRigView;
    private _dngPetX = 0;
    private _dngPetY = 0;
    private _dngPetVx = 0;
    private _dngPetVy = 0;
    private _dngPetFollowing = false;
    private _floatTexts: FloatTextFx[] = [];
    private _crateNodes: { crateIdx: number; node: Node }[] = [];
    private _chestNode: Node | null = null;
    private _portalNode: Node | null = null;

    private _shakeTime = 0;
    private _shakeIntensity = 0;
    private _fxTime = 0;

    public static get inst(): DungeonOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._isOpen;
    }

    public applyBuffShield(n: number): void {
        this._buffs.shieldMaxBonus += n;
        this._maxShield += n;
        this._shield = this._maxShield;
    }

    public applyBuffDmg(pct: number): void {
        this._buffs.dmgMult += pct;
    }

    public applyBuffCrit(pct: number): void {
        this._buffs.critBonus += pct;
    }

    public applyBuffExtraShot(n: number): void {
        this._buffs.extraShot += n;
    }

    public applyBuffEnergy(perKill: number, instant: number): void {
        this._buffs.killEnergyBonus += perKill;
        this._energy = Math.min(this._maxEnergy, this._energy + instant);
    }

    private _lowManaTipCd = 0;
    private _fullHpHealTipCd = 0;
    private _prepFeedback = '';

    public applyBuffHp(maxAdd: number, heal: number): void {
        this._buffs.hpMaxBonus += maxAdd;
        this._maxHp += maxAdd;
        this._hp = Math.min(this._maxHp, this._hp + heal);
    }

    public applyBuffBounce(n: number): void {
        this._buffs.bounceCount = Math.min(4, this._buffs.bounceCount + n);
    }

    public applyBuffSplash(lv: number): void {
        this._buffs.splashLevel = Math.min(3, this._buffs.splashLevel + lv);
    }

    public applyBuffPierce(n: number): void {
        this._buffs.pierceBonus = Math.min(3, this._buffs.pierceBonus + n);
    }

    protected onLoad(): void {
        DungeonOverlay._inst = this;
        this._preloadSprites();
        this._buildUI();
        input.on(Input.EventType.KEY_DOWN, this._onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this._onKeyUp, this);
        input.on(Input.EventType.MOUSE_MOVE, this._onMouseMove, this);
        input.on(Input.EventType.MOUSE_DOWN, this._onMouseDown, this);
        input.on(Input.EventType.MOUSE_UP, this._onMouseUp, this);
    }

    protected onDestroy(): void {
        if (DungeonOverlay._inst === this) DungeonOverlay._inst = null;
        input.off(Input.EventType.KEY_DOWN, this._onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this._onKeyUp, this);
        input.off(Input.EventType.MOUSE_MOVE, this._onMouseMove, this);
        input.off(Input.EventType.MOUSE_DOWN, this._onMouseDown, this);
        input.off(Input.EventType.MOUSE_UP, this._onMouseUp, this);
    }

    private _preloadSprites(): void {
        (['front', 'side', 'back'] as const).forEach((dir) => {
            void ArtLoader.loadSpriteFrame(`char_player_${dir}`).then((sf) => {
                if (sf) this._idleSprites[dir] = sf;
            });
            for (let i = 0; i < 4; i++) {
                void ArtLoader.loadSpriteFrame(`char_walk_${dir}_${i}`).then((sf) => {
                    if (sf) this._walkFrames[dir][i] = sf;
                });
            }
        });
        for (const pre of ['mob_bamboo', 'mob_golem', 'mob_ink_fly', 'mob_leap_fox', 'mob_burrow_mole', 'mob_boss']) {
            const arr: (SpriteFrame | null)[] = [null, null, null, null];
            this._enemyFrames.set(pre, arr);
            for (let i = 0; i < 4; i++) {
                void ArtLoader.loadSpriteFrame(`${pre}_${i}`).then((sf) => {
                    if (sf) arr[i] = sf;
                });
            }
        }
        // 预加载 6 把国风武器精灵与铁匠铺、地牢古木箱
        for (const wid of STARTER_WEAPON_LIST) {
            void ArtLoader.loadSpriteFrame(DUNGEON_WEAPONS[wid].artKey);
        }
        void ArtLoader.loadSpriteFrame('dng_blacksmith');
        void ArtLoader.loadSpriteFrame('dng_wood_crate');
        void ArtLoader.loadSpriteFrame('dng_pit_pool');
        void ArtLoader.loadSpriteFrame('dng_pit_pool_v');
        void ArtLoader.loadSpriteFrame('dng_stone_wall_h');
        void ArtLoader.loadSpriteFrame('dng_stone_wall_v');
        void ArtLoader.loadSpriteFrame('rig_golem_shield');
        void ArtLoader.loadSpriteFrame('rig_golem_hammer');
        void ArtLoader.loadSpriteFrame('rig_imp_spear');
        void ArtLoader.loadSpriteFrame('rig_p_head_front');
        void ArtLoader.loadSpriteFrame('rig_p_head_back');
        void ArtLoader.loadSpriteFrame('rig_p_torso_front');
        void ArtLoader.loadSpriteFrame('rig_p_torso_back');
        void ArtLoader.loadSpriteFrame('mob_ch1_bamboo_imp_front');
        void ArtLoader.loadSpriteFrame('mob_ch1_bamboo_imp_back');
        void ArtLoader.loadSpriteFrame('mob_ch1_paper_golem_front');
        void ArtLoader.loadSpriteFrame('mob_ch1_paper_golem_back');
        void ArtLoader.loadSpriteFrame('mob_ch1_bamboo_archer_front');
        void ArtLoader.loadSpriteFrame('mob_ch1_bamboo_archer_back');
        void ArtLoader.loadSpriteFrame('mob_ch1_ink_spirit_front');
        void ArtLoader.loadSpriteFrame('mob_ch1_ink_spirit_back');
        for (const k of [
            'dng_pit_magma', 'dng_pit_magma_v', 'dng_wall_magma_h', 'dng_wall_magma_v',
            'dng_pit_frost', 'dng_pit_frost_v', 'dng_wall_frost_h', 'dng_wall_frost_v',
            'dng_pit_mist', 'dng_pit_mist_v', 'dng_wall_mist_h', 'dng_wall_mist_v',
            'dng_pit_thunder', 'dng_pit_thunder_v', 'dng_wall_thunder_h', 'dng_wall_thunder_v',
            'dng_pit_rift', 'dng_pit_rift_v', 'dng_wall_rift_h', 'dng_wall_rift_v',
            'mob_ch2_fire_bat', 'mob_ch2_magma_turtle', 'mob_ch2_fire_taoist', 'boss_ch2_magma_wyrm',
            'mob_ch3_ice_prism', 'mob_ch3_snow_puppet', 'mob_ch3_frost_guard', 'boss_ch3_frost_crane',
            'mob_ch4_venom_frog', 'mob_ch4_miasma_flower', 'mob_ch4_shadow_assassin', 'boss_ch4_ghost_spider',
            'mob_ch5_thunder_drummer', 'mob_ch5_bronze_guardian', 'mob_ch5_arc_sparrow', 'boss_ch5_thunder_lord',
            'mob_ch6_rift_walker', 'mob_ch6_star_puppet', 'mob_ch6_mana_eater', 'boss_ch6_rift_overlord',
            'tile_floor_bamboo', 'tile_floor_magma', 'tile_floor_frost', 'tile_floor_mist', 'tile_floor_thunder', 'tile_floor_rift',
            'dng_pillar_magma', 'dng_gate_h', 'dng_gate_v', 'dng_ancient_lantern',
            'dng_prop_bamboo_clump', 'dng_prop_lava_vent', 'dng_prop_ice_crystal', 'dng_prop_poison_pod',
            'dng_prop_thunder_pad', 'dng_prop_star_obelisk', 'dng_event_wishing_well', 'dng_event_reforge_furnace', 'dng_fog_cloud', 'fx_hazard_fire', 'fx_hazard_frost', 'fx_hazard_poison', 'dng_ice_rink',
        ]) {
            void ArtLoader.loadSpriteFrame(k);
        }
        void ArtLoader.loadSpriteFrame('dng_spirit_statue');
        for (const rk of [
            'rig_p_head', 'rig_p_torso', 'rig_p_arm', 'rig_p_leg', 'rig_p_pack',
            'rig_fox_tail', 'rig_fox_leg_bf', 'rig_fox_leg_ff', 'rig_fox_torso', 'rig_fox_leg_bn', 'rig_fox_leg_fn', 'rig_fox_head',
        ]) void ArtLoader.loadSpriteFrame(rk);
        for (const k of [
            'mob_ch1_bamboo_imp', 'mob_ch1_ink_spirit', 'mob_ch1_paper_golem', 'mob_ch1_bamboo_archer',
            'boss_ch1_giant_bamboo', 'boss_ch1_stone_spirit',
            'drop_gold', 'drop_energy', 'drop_heal', 'drop_iron',
            'fx_slash_jade', 'fx_burst_explosion', 'fx_enemy_orb', 'fx_magic_circle',
            'fx_proj_arrow', 'fx_proj_fire', 'fx_proj_frost',
            'fx_amb_leaf', 'fx_amb_spark', 'fx_amb_snow', 'fx_amb_bubble',
        ]) {
            void ArtLoader.loadSpriteFrame(k);
        }
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _addLabel(
        parent: Node,
        text: string,
        fontSize: number,
        color: Color,
        x = 0,
        y = 0,
        bold = true,
        outlineWidth = 2
    ): Label {
        const n = this._uiNode('Lbl', parent);
        n.setPosition(x, y, 0);
        const lbl = n.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = fontSize;
        lbl.lineHeight = fontSize + 6;
        lbl.isBold = bold;
        lbl.color = color;
        if (outlineWidth > 0) {
            const ol = n.addComponent(LabelOutline);
            ol.color = new Color(14, 20, 22, 230);
            ol.width = outlineWidth;
        }
        return lbl;
    }

    private _makeButton(
        parent: Node,
        name: string,
        x: number,
        y: number,
        w: number,
        h: number,
        text: string,
        fill: Color,
        stroke: Color,
        onTap: () => void,
        fontSize = 18
    ): { node: Node; lbl: Label } {
        const btn = this._uiNode(name, parent);
        btn.setPosition(x, y, 0);
        const ut = btn.addComponent(UITransform);
        ut.setContentSize(w, h);
        const g = btn.addComponent(Graphics);
        g.fillColor = fill;
        g.strokeColor = stroke;
        g.lineWidth = 2.5;
        g.roundRect(-w / 2, -h / 2, w, h, 10);
        g.fill();
        g.stroke();
        // V14（方案 A）：地牢深墨青 + 暗金协调配色（仅高亮主 CTA / 选中态，其余按钮低调深青融入背景）
        const isBrightActive = (fill.g >= 115 && fill.g > fill.r + 22) || (fill.r >= 135 && fill.r > fill.g + 35);
        const isWarmAccent = fill.r >= 115 && fill.r > fill.g + 28;
        const dSlicedKey = isWarmAccent ? 'ui_btn_apricot' : isBrightActive ? 'ui_btn_bamboo' : 'ui_btn_sage';
        const dTint = isWarmAccent
            ? (isBrightActive ? new Color(196, 98, 56, 255) : new Color(104, 62, 54, 240))
            : isBrightActive
                ? new Color(56, 136, 102, 255)
                : new Color(56, 78, 82, 232);
        ArtLoader.applySlicedSprite(btn, dSlicedKey, w, h, () => {
            g.clear();
            const sp = btn.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = dTint;
            if (isBrightActive && stroke.r >= 220 && stroke.g >= 195) {
                const rim = this._uiNode('GoldRim', btn);
                const rg = rim.addComponent(Graphics);
                rg.strokeColor = new Color(246, 214, 118, 245);
                rg.lineWidth = 2.0;
                rg.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 9);
                rg.stroke();
            }
        });
        const hi = this._uiNode('PressHi', btn);
        const hg = hi.addComponent(Graphics);
        hg.fillColor = new Color(255, 248, 224, 48);
        hg.roundRect(-w / 2, -h / 2, w, h, 10);
        hg.fill();
        hi.active = false;

        const lbl = this._addLabel(btn, text, fontSize, new Color(248, 246, 238, 255), 0, 0, true, 1.8);
        btn.on(Node.EventType.TOUCH_START, () => {
            btn.setScale(0.94, 0.94, 1);
            hi.active = true;
        });
        btn.on(Node.EventType.TOUCH_CANCEL, () => {
            btn.setScale(1, 1, 1);
            hi.active = false;
        });
        btn.on(Node.EventType.TOUCH_END, () => {
            btn.setScale(1, 1, 1);
            hi.active = false;
            AudioManager.inst.playSfx('tap');
            onTap();
        });
        return { node: btn, lbl };
    }

    private _buildUI(): void {
        this._root = this._uiNode('DungeonRoot', this.node);
        const rootUt = this._root.addComponent(UITransform);
        rootUt.setContentSize(SCREEN_W, SCREEN_H);
        this._root.active = false;

        const blocker = this._uiNode('Blocker', this._root);
        blocker.addComponent(UITransform).setContentSize(SCREEN_W, SCREEN_H);
        const bg = blocker.addComponent(Graphics);
        bg.fillColor = new Color(12, 20, 22, 255);
        bg.rect(-SCREEN_W / 2, -SCREEN_H / 2, SCREEN_W, SCREEN_H);
        bg.fill();
        blocker.on(Node.EventType.TOUCH_START, () => {});

        // 世界层
        this._voidBgGfx = this._uiNode('VoidBackdrop', this._root).addComponent(Graphics);
        this._worldLayer = this._uiNode('WorldLayer', this._root);
        this._bgNode = this._uiNode('ArenaBg', this._worldLayer);
        this._bgNode.active = false;
        this._roomBaseGfx = this._uiNode('RoomBaseGfx', this._worldLayer).addComponent(Graphics);
        this._roomPropsLayer = this._uiNode('RoomPropsLayer', this._worldLayer);
        this._hazardGroundLayer = this._uiNode('HazardGroundLayer', this._worldLayer);
        this._doorLabelsLayer = this._uiNode('DoorLabelsLayer', this._worldLayer);
        this._entityLayer = this._uiNode('EntityLayer', this._worldLayer);
        this._dropLayer = this._uiNode('DropLayer', this._worldLayer);
        this._fxLayer = this._uiNode('FxLayer', this._worldLayer);
        this._fxGfx = this._fxLayer.addComponent(Graphics);
        this._fxSpriteLayer = this._uiNode('FxSpriteLayer', this._worldLayer);
        this._floatTextLayer = this._uiNode('FloatTextLayer', this._worldLayer);
        this._mistOverlayGfx = this._uiNode('MistFogOverlay', this._root).addComponent(Graphics);

        // 玩家分段骨骼节点树（Cocos 原生 60fps 骨骼动画：真迈步、360° 团身翻滚、手部武器联动）
        this._playerRig = new PlayerRigView(this._entityLayer);
        this._playerNode = this._playerRig.root;
        this._playerSpriteNode = this._uiNode('LegacyDummy', this._playerNode);
        this._playerSpriteNode.active = false;
        this._playerWeaponPivot = this._uiNode('LegacyWpnPivot', this._playerNode);
        this._playerWeaponPivot.active = false;
        this._playerWeaponSpriteNode = this._uiNode('LegacyWpnSpr', this._playerWeaponPivot);

        // 伴生灵宠·青云灵狐（地牢无敌三向五关节骨骼随行，自动飞扑拾取全屋掉落物！）
        this._dngPetNode = this._uiNode('DungeonSpiritFox', this._entityLayer);
        this._dngPetRig = new SpiritFoxRigView(this._dngPetNode, 0.94);

        // 左侧触控摇杆
        const joyPad = this._uiNode('JoyPad', this._root);
        joyPad.addComponent(UITransform).setContentSize(600, SCREEN_H);
        joyPad.setPosition(-340, 0, 0);
        this._joyBase = this._uiNode('JoyBase', this._root);
        const jb = this._joyBase.addComponent(Graphics);
        jb.fillColor = new Color(220, 240, 236, 55);
        jb.strokeColor = new Color(110, 210, 195, 160);
        jb.lineWidth = 2.5;
        jb.circle(0, 0, 52);
        jb.fill();
        jb.stroke();
        this._joyBase.active = false;
        this._joyKnob = this._uiNode('JoyKnob', this._joyBase);
        const jk = this._joyKnob.addComponent(Graphics);
        jk.fillColor = new Color(110, 231, 183, 200);
        jk.circle(0, 0, 20);
        jk.fill();

        joyPad.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this._modalOpen) return;
            const loc = e.getUILocation();
            this._joyActive = true;
            this._joyOrigin.set(loc.x - 640, loc.y - 360);
            this._joyDir.set(0, 0);
            this._joyBase.setPosition(this._joyOrigin.x, this._joyOrigin.y, 0);
            this._joyKnob.setPosition(0, 0, 0);
            this._joyBase.active = true;
        });
        joyPad.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this._joyActive || this._modalOpen) return;
            const loc = e.getUILocation();
            const dx = loc.x - 640 - this._joyOrigin.x;
            const dy = loc.y - 360 - this._joyOrigin.y;
            const d = Math.hypot(dx, dy);
            if (d > 6) {
                const c = Math.min(d, 48);
                this._joyKnob.setPosition((dx / d) * c, (dy / d) * c, 0);
                this._joyDir.set(dx / d, dy / d);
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
        joyPad.on(Node.EventType.TOUCH_END, endJoy);
        joyPad.on(Node.EventType.TOUCH_CANCEL, endJoy);

        // HUD 层
        this._hudLayer = this._uiNode('HudLayer', this._root);
        this._hudBarsGfx = this._uiNode('HudBars', this._hudLayer).addComponent(Graphics);

        this._hpLbl = this._addLabel(this._hudLayer, '10/10', 14, new Color(255, 240, 240, 255), -518, 326, true, 1.5);
        this._shieldLbl = this._addLabel(this._hudLayer, '5/5', 14, new Color(235, 246, 255, 255), -518, 300, true, 1.5);
        this._energyLbl = this._addLabel(this._hudLayer, '180/180', 14, new Color(224, 248, 255, 255), -518, 274, true, 1.5);
        this._stageLbl = this._addLabel(this._hudLayer, '幽篁古墟 1-1', 18, new Color(250, 244, 224, 255), 0, 332, true, 2);
        this._lootLbl = this._addLabel(this._hudLayer, '金币 0  ·  玄铁 0', 15, new Color(252, 224, 146, 255), -505, 246, true, 1.5);

        // 顶部 Boss 血条
        this._bossBarNode = this._uiNode('BossBar', this._hudLayer);
        this._bossBarNode.setPosition(0, 294, 0);
        this._bossBarGfx = this._bossBarNode.addComponent(Graphics);
        this._bossBarLbl = this._addLabel(this._bossBarNode, '', 16, new Color(255, 232, 210, 255), 0, 14, true, 2);
        this._bossBarNode.active = false;

        // 右上角三态战争迷雾小地图
        const minimapNode = this._uiNode('Minimap', this._hudLayer);
        minimapNode.setPosition(545, 272, 0);
        this._minimapGfx = minimapNode.addComponent(Graphics);
        this._minimapOverlayLayer = this._uiNode('MinimapMarks', minimapNode);
        this._minimapRoomLbl = this._addLabel(minimapNode, '起点', 13, new Color(224, 244, 238, 255), 0, -68, true, 1.5);

        this._makeButton(
            this._hudLayer, 'TestStageBtn', 260, 314, 110, 38, '测试选关',
            new Color(34, 82, 78, 236), new Color(156, 238, 218, 235),
            () => this._showPrepHall(), 15
        );
        this._makeButton(
            this._hudLayer, 'RetreatBtn', 420, 326, 98, 34, '撤回主岛',
            new Color(52, 34, 34, 225), new Color(196, 132, 108, 220),
            () => this._retreatToOverworld(), 14
        );

        // 右下角战斗操作键
        const atkBtn = this._uiNode('AtkBtn', this._hudLayer);
        atkBtn.setPosition(546, -242, 0);
        atkBtn.addComponent(UITransform).setContentSize(112, 112);
        const atkG = atkBtn.addComponent(Graphics);
        atkG.fillColor = new Color(166, 36, 36, 230);
        atkG.strokeColor = new Color(245, 212, 146, 235);
        atkG.lineWidth = 3.5;
        atkG.circle(0, 0, 52);
        atkG.fill();
        atkG.stroke();
        this._addLabel(atkBtn, '攻击\n(左键/J)', 15, new Color(255, 248, 235, 255), 0, 0, true, 2);
        atkBtn.on(Node.EventType.TOUCH_START, () => { this._attackHeld = true; });
        atkBtn.on(Node.EventType.TOUCH_END, () => { this._attackHeld = false; });
        atkBtn.on(Node.EventType.TOUCH_CANCEL, () => { this._attackHeld = false; });

        this._makeButton(
            this._hudLayer, 'DodgeBtn', 432, -266, 82, 82, '翻滚\n(右键/K)',
            new Color(32, 92, 86, 230), new Color(165, 235, 218, 225),
            () => this._queueDodge(), 14
        );

        // 切武器按钮（带武器图标预览）
        const sw = this._makeButton(
            this._hudLayer, 'SwitchWeaponBtn', 514, -138, 198, 56, '',
            new Color(24, 48, 46, 236), new Color(196, 222, 186, 225),
            () => this._switchWeapon(), 13
        );
        this._weaponBtnIconNode = this._uiNode('WpnIcon', sw.node);
        this._weaponBtnIconNode.setPosition(-64, 0, 0);
        sw.lbl.node.setPosition(26, 0, 0);
        this._weaponBtnLbl = sw.lbl;

        const inter = this._makeButton(
            this._hudLayer, 'InteractBtn', 0, -294, 248, 44, '按 E 交互',
            new Color(32, 98, 84, 238), new Color(248, 222, 148, 245),
            () => this._tryInteract(), 16
        );
        this._interactBtn = inter.node;
        this._interactLbl = inter.lbl;
        this._interactBtn.active = false;
        this._bagBtnLbls = [];
        for (let si = 0; si < 3; si++) {
            const b = this._makeButton(
                this._hudLayer, `BagSlotBtn_${si}`, -210 + si * 138, -314, 128, 44, `[${si + 1}] 空槽`,
                si === 2 ? new Color(86, 46, 112, 232) : si === 1 ? new Color(128, 66, 36, 232) : new Color(34, 92, 74, 232),
                new Color(238, 214, 148, 235), () => this._usePortableSlot(si), 12
            );
            this._bagBtnLbls.push(b.lbl);
        }

        // 房间切换横幅
        this._bannerNode = this._uiNode('Banner', this._hudLayer);
        this._bannerNode.setPosition(0, 212, 0);
        const bnG = this._bannerNode.addComponent(Graphics);
        bnG.fillColor = new Color(16, 28, 30, 210);
        bnG.strokeColor = new Color(216, 198, 148, 220);
        bnG.lineWidth = 2;
        bnG.roundRect(-185, -22, 370, 44, 10);
        bnG.fill();
        bnG.stroke();
        this._bannerLbl = this._addLabel(this._bannerNode, '', 17, new Color(252, 242, 206, 255), 0, 0, true, 2);
        this._bannerNode.active = false;

        this._modalLayer = this._uiNode('ModalLayer', this._root);
    }

    public open(onToast?: (msg: string) => void): void {
        this._onToast = onToast;
        this._isOpen = true;
        this._root.active = true;
        this._keys.clear();
        this._attackHeld = false;
        AudioManager.inst.playBgm('dungeon');

        const dng = GameApp.inst?.saveData.dungeon;
        const anchors = dng?.unlockedAnchors?.length ? dng.unlockedAnchors : [1];
        this._selectedStartStage = anchors[0] ?? 1;
        this._showPrepHall();
    }

    private _closeOverlay(): void {
        this._isOpen = false;
        this._modalOpen = false;
        this._root.active = false;
        this._keys.clear();
        this._attackHeld = false;
        this._clearRuntimeEntities();
        AudioManager.inst.playBgm('overworld');
    }

    private _showPrepHall(): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();

        const mask = this._uiNode('PrepMask', this._modalLayer);
        mask.addComponent(UITransform).setContentSize(SCREEN_W, SCREEN_H);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(10, 18, 20, 238);
        mg.rect(-SCREEN_W / 2, -SCREEN_H / 2, SCREEN_W, SCREEN_H);
        mg.fill();
        mask.on(Node.EventType.TOUCH_START, () => {});

        const panel = this._uiNode('PrepPanel', this._modalLayer);
        const pg = panel.addComponent(Graphics);
        pg.fillColor = new Color(20, 34, 36, 250);
        pg.strokeColor = new Color(196, 178, 130, 235);
        pg.lineWidth = 3;
        pg.roundRect(-550, -322, 1100, 644, 16);
        pg.fill();
        pg.stroke();
        // B-10：应用国风深青墨石烫金九宫格底框，统一秘境大厅与主岛的纸墨视觉语言
        ArtLoader.applySlicedSprite(panel, 'ui_panel_ink_stone', 1116, 658, () => { pg.clear(); });

        if (!WeaponForgeSystem.inst.isUnlocked(this._selectedStarterWeapon)) {
            this._selectedStarterWeapon = 'bamboo_sword';
        }
        const unlockedWeapons = STARTER_WEAPON_LIST.filter((w) => WeaponForgeSystem.inst.isUnlocked(w));
        const hasSecondaryUnlocked = unlockedWeapons.length >= 2;
        if (!hasSecondaryUnlocked) {
            this._selectedSecondaryWeapon = null;
        } else if (
            this._selectedSecondaryWeapon &&
            (!WeaponForgeSystem.inst.isUnlocked(this._selectedSecondaryWeapon) || this._selectedSecondaryWeapon === this._selectedStarterWeapon)
        ) {
            this._selectedSecondaryWeapon = null;
        }

        // 顶部双页签导航栏：出征选关 / 神兵工坊
        this._addLabel(panel, '秘境备战大厅', 24, new Color(252, 240, 204, 255), -410, 282, true, 2.2);
        this._makeButton(
            panel, 'TabExpedition', -110, 282, 190, 40, '✦ 出征选关',
            this._prepTab === 'expedition' ? new Color(36, 122, 96, 250) : new Color(28, 44, 48, 235),
            this._prepTab === 'expedition' ? new Color(252, 224, 138, 255) : new Color(132, 162, 156, 200),
            () => { this._prepTab = 'expedition'; this._showPrepHall(); }, 15
        );
        this._makeButton(
            panel, 'TabForge', 100, 282, 210, 40, `⚒ 神兵工坊 (${unlockedWeapons.length}/${STARTER_WEAPON_LIST.length})`,
            this._prepTab === 'forge' ? new Color(128, 86, 36, 250) : new Color(28, 44, 48, 235),
            this._prepTab === 'forge' ? new Color(252, 224, 138, 255) : new Color(132, 162, 156, 200),
            () => { this._prepTab = 'forge'; this._showPrepHall(); }, 15
        );
        this._addLabel(
            panel,
            this._prepFeedback || 'WASD 移动 · 左键/J 攻击 · 右键/K 翻滚 · Q 切武器 · 1/2/3 灵植',
            12,
            this._prepFeedback ? new Color(142, 252, 204, 255) : new Color(176, 214, 204, 235),
            375, 282, !!this._prepFeedback, 1.3
        );

        const curSelCfg = getStageConfig(this._selectedStartStage);
        const curChap = curSelCfg.chapter;
        const appRef = GameApp.inst;
        const debugOn = !!(globalThis as unknown as { __DEBUG_VISIBLE__?: boolean }).__DEBUG_VISIBLE__;
        const highestCleared = appRef?.saveData.dungeon.bestStage ?? 0;
        const maxUnlockedChap = debugOn ? 10 : Math.min(10, Math.max(1, Math.floor(highestCleared / 10) + 1));

        if (this._prepTab === 'expedition') {
            // ===== 页签一：出征选关（左：十洲进度列表 | 右：战前整备与出征） =====
            this._addLabel(panel, debugOn ? '十洲秘境选择【测试模式：全十洲已解锁】' : '十洲秘境选择（通关当前洲解锁下一洲）', 15, debugOn ? new Color(138, 252, 206, 255) : new Color(252, 228, 152, 255), -275, 222, true, 1.4);
            const biomeMeta = [
                { ch: 1, name: '1.幽篁古墟', desc: '翠竹灵兽 · 难度★' },
                { ch: 2, name: '2.丹砂熔窟', desc: '灼岩火蛟 · 难度★★' },
                { ch: 3, name: '3.寒玉冰宫', desc: '冰面霜鹤 · 难度★★' },
                { ch: 4, name: '4.墨瘴泽渊', desc: '毒雾鬼蛛 · 难度★★★' },
                { ch: 5, name: '5.雷纹古塔', desc: '铜柱雷公 · 难度★★★' },
                { ch: 6, name: '6.裂隙天坛', desc: '时空主宰 · 难度★★★★' },
                { ch: 7, name: '7.流沙金墟', desc: '烈阳金王 · 难度★★★★' },
                { ch: 8, name: '8.沧溟龙宫', desc: '潮汐古蛟 · 难度★★★★' },
                { ch: 9, name: '9.赤铜机关城', desc: '发条巨像 · 难度★★★★★' },
                { ch: 10, name: '10.太虚星宫', desc: '星穹终帝 · 难度★★★★★' },
            ];
            biomeMeta.forEach((bm, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const bx = -402 + col * 252;
                const by = 162 - row * 78;
                const unlocked = bm.ch <= maxUnlockedChap;
                const isSel = curChap === bm.ch;
                const clearedThis = highestCleared >= bm.ch * 10;

                const card = this._uiNode(`ChapCard_${bm.ch}`, panel);
                card.setPosition(bx, by, 0);
                card.addComponent(UITransform).setContentSize(238, 66);
                const cg = card.addComponent(Graphics);
                cg.fillColor = isSel ? new Color(36, 98, 84, 252) : unlocked ? new Color(26, 46, 50, 240) : new Color(22, 26, 30, 220);
                cg.strokeColor = isSel ? new Color(252, 222, 128, 255) : unlocked ? new Color(110, 152, 144, 195) : new Color(74, 82, 86, 150);
                cg.lineWidth = isSel ? 2.8 : 1.6;
                cg.roundRect(-119, -33, 238, 66, 10);
                cg.fill(); cg.stroke();

                const tag = clearedThis ? ' ✓已通关' : unlocked ? '' : ' 🔒未解锁';
                this._addLabel(card, `${bm.name}${tag}`, 14, unlocked ? new Color(250, 238, 200, 255) : new Color(138, 148, 150, 200), 0, 12, true, 1.3);
                this._addLabel(card, unlocked ? bm.desc : `需通关第 ${bm.ch - 1} 洲解锁`, 11, unlocked ? new Color(176, 222, 214, 240) : new Color(128, 134, 138, 185), 0, -14, false, 1.1);

                card.on(Node.EventType.TOUCH_START, () => { card.setScale(0.96, 0.96, 1); });
                card.on(Node.EventType.TOUCH_CANCEL, () => { card.setScale(1, 1, 1); });
                card.on(Node.EventType.TOUCH_END, () => {
                    card.setScale(1, 1, 1);
                    AudioManager.inst.playSfx('tap');
                    if (!unlocked) {
                        this._prepFeedback = `🔒 需先通关第 ${bm.ch - 1} 洲大 Boss 才可解锁 ${bm.name}`;
                        this._onToast?.(this._prepFeedback);
                        this._showPrepHall();
                        return;
                    }
                    this._selectedStartStage = (bm.ch - 1) * 10 + 1;
                    this._prepFeedback = `✦ 已选定目标秘境：${bm.name}`;
                    this._showPrepHall();
                });
            });

            // 右侧：出征整备区（主武器 + 副武器槽 + 随身灵植袋 + 续关/节日挑战）
            const rightBox = this._uiNode('PrepRightBox', panel);
            rightBox.setPosition(272, 24, 0);
            const rbg = rightBox.addComponent(Graphics);
            rbg.fillColor = new Color(16, 28, 32, 235);
            rbg.strokeColor = new Color(128, 166, 158, 190);
            rbg.lineWidth = 2;
            rbg.roundRect(-248, -214, 496, 428, 12);
            rbg.fill(); rbg.stroke();

            this._addLabel(rightBox, `当前目标：${curSelCfg.biome.name}（10 生命 · 4 护盾）`, 16, new Color(252, 230, 154, 255), 0, 184, true, 1.5);

            // 主武器卡
            const mainDef = DUNGEON_WEAPONS[this._selectedStarterWeapon];
            this._addLabel(rightBox, `主武器：${mainDef.name}（${mainDef.tag} · 伤${mainDef.baseDamage}）`, 14, new Color(168, 246, 206, 255), -38, 138, true, 1.3);
            this._makeButton(rightBox, 'GoForgeMain', 176, 138, 110, 30, '去工坊更换', new Color(42, 74, 82, 240), new Color(188, 232, 220, 230),
                () => { this._prepTab = 'forge'; this._showPrepHall(); }, 12);

            // 副武器槽（未解锁第2把神兵时严格置灰不可选！）
            if (!hasSecondaryUnlocked) {
                this._addLabel(rightBox, '副武器槽：🔒 未激活（地牢拾取 / 工坊锻造第 2 把神兵解锁）', 12, new Color(148, 158, 162, 220), 0, 96, false, 1.1);
            } else {
                const secName = this._selectedSecondaryWeapon ? DUNGEON_WEAPONS[this._selectedSecondaryWeapon].name : '空（地牢拾取）';
                this._addLabel(rightBox, `副武器：${secName}`, 14, new Color(168, 220, 252, 255), -64, 96, true, 1.3);
                this._makeButton(rightBox, 'CycleSecWpn', 140, 96, 168, 30, '切换副武器', new Color(42, 76, 108, 240), new Color(178, 226, 255, 240),
                    () => {
                        const pool = unlockedWeapons.filter((w) => w !== this._selectedStarterWeapon);
                        const idx = this._selectedSecondaryWeapon ? pool.indexOf(this._selectedSecondaryWeapon) : -1;
                        this._selectedSecondaryWeapon = idx + 1 < pool.length ? pool[idx + 1] : null;
                        this._showPrepHall();
                    }, 12);
            }

            // 随身灵植袋（3 槽）
            this._addLabel(rightBox, '随身灵植袋（局内按 1 / 2 / 3 释放，点击装填）：', 13, new Color(252, 228, 152, 255), 0, 48, true, 1.2);
            const savedBag = appRef?.saveData.dungeon.portableBag ?? [null, null, null];
            const slotMeta: { idx: number; title: string; maxStack: number; slotNum: 1 | 2 | 3 }[] = [
                { idx: 0, title: '1号槽(凡品≤4)', maxStack: 4, slotNum: 1 },
                { idx: 1, title: '2号槽(灵品≤3)', maxStack: 3, slotNum: 2 },
                { idx: 2, title: '3号槽(绝品≤1)', maxStack: 1, slotNum: 3 },
            ];
            slotMeta.forEach((sm) => {
                const curPid = savedBag[sm.idx];
                const curDef = curPid ? DataManager.inst.getPlant(curPid) : undefined;
                const carry = curPid ? Math.min(sm.maxStack, appRef?.saveData.inventory[curPid] ?? 0) : 0;
                const btnText = curDef && carry > 0 ? `${sm.title}: ${curDef.name}×${carry}` : `${sm.title}: 点击装填`;
                const bagBtn = this._makeButton(rightBox, `PrepBag_${sm.idx}`, 0, 6 - sm.idx * 42, 444, 34, btnText,
                    new Color(32, 52, 56, 240),
                    carry > 0 ? new Color(214, 186, 108, 235) : new Color(96, 122, 118, 190),
                    () => { this._openBagSlotPickerModal(sm.idx, sm.slotNum); }, 12).node;
                if (curPid && carry > 0) {
                    const pIco = this._uiNode('BagPlantIco', bagBtn);
                    pIco.setPosition(-188, 0, 0);
                    ArtLoader.applySprite(pIco, this._getPlantArtKeyForDungeon(curPid), 26, 26);
                }
            });

            // 测试模式：开放小关直达（X-1 / X-4 / X-5中Boss / X-8 / X-10终Boss）
            if (debugOn) {
                const dbgSubs: { sub: number; tag: string }[] = [
                    { sub: 1, tag: `${curChap}-1` },
                    { sub: 4, tag: `${curChap}-4` },
                    { sub: 5, tag: `${curChap}-5中` },
                    { sub: 8, tag: `${curChap}-8` },
                    { sub: 10, tag: `${curChap}-10终` },
                ];
                dbgSubs.forEach((ds, i) => {
                    const targetSt = (curChap - 1) * 10 + ds.sub;
                    const isSelSub = this._selectedStartStage === targetSt;
                    this._makeButton(
                        rightBox, `DbgSub_${ds.sub}`, -176 + i * 88, -112, 82, 26, ds.tag,
                        isSelSub ? new Color(82, 128, 56, 250) : new Color(30, 48, 54, 238),
                        isSelSub ? new Color(252, 230, 138, 255) : new Color(152, 198, 190, 210),
                        () => { this._selectedStartStage = targetSt; this._showPrepHall(); }, 12
                    );
                });
                this._makeButton(
                    rightBox, 'StartDbgSel', 0, -148, 360, 38,
                    `进入 ${curSelCfg.biome.name} ${curSelCfg.label}（测试直达）`,
                    new Color(34, 126, 98, 250), new Color(252, 224, 138, 255),
                    () => this._startNewRun(), 15
                );
            } else {
                // B-5：友好小关续关模式——通关 X-1 后直接支持「继续探险 X-2」（旁置重打 X-1），告别进门白打挫败感！
                const chapBase = (curChap - 1) * 10;
                const nextSub = Math.min(10, Math.max(1, highestCleared - chapBase + 1));
                const canResume = nextSub > 1;
                this._makeButton(
                    rightBox, 'StartResume', canResume ? -92 : 0, -142, canResume ? 248 : 340, 46,
                    canResume ? `继续探险 ${curChap}-${nextSub}` : `从 ${curChap}-1 开始探险`,
                    new Color(34, 126, 98, 250), new Color(252, 224, 138, 255),
                    () => { this._selectedStartStage = chapBase + nextSub; this._startNewRun(); }, 16
                );
                if (canResume) {
                    this._makeButton(
                        rightBox, 'StartRestart', 124, -142, 168, 46,
                        `从 ${curChap}-1 重打`,
                        new Color(52, 82, 74, 244), new Color(216, 212, 184, 230),
                        () => { this._selectedStartStage = chapBase + 1; this._startNewRun(); }, 14
                    );
                }
            }

            // B-6：纯粹动森派现实公/农历限时节日 Boss 入口（非现实节日日期严格隐藏）
            const activeFest = DataManager.inst.getActiveFestival();
            if (activeFest) {
                this._makeButton(
                    rightBox, 'BtnFestBoss', 0, -190, 434, 34, `现实佳节限定 · ${activeFest.name}`,
                    new Color(168, 52, 42, 250), new Color(252, 224, 134, 255),
                    () => this._startFestivalBossRun(activeFest.bossKind as EnemyKind, activeFest.name, activeFest.dropSeedId, activeFest.dropDecorId, activeFest.rewardGold),
                    13
                );
            }
        } else {
            // ===== 页签二：神兵工坊（兵器锻造 + 主/副武器装配） =====
            const pageSize = 6;
            const totalPages = Math.max(1, Math.ceil(STARTER_WEAPON_LIST.length / pageSize));
            this._prepWeaponPage = Math.max(0, Math.min(totalPages - 1, this._prepWeaponPage));
            const pageWeapons = STARTER_WEAPON_LIST.slice(this._prepWeaponPage * pageSize, (this._prepWeaponPage + 1) * pageSize);

            const cardW = 330; const cardH = 148; const gapX = 18; const gapY = 16;
            pageWeapons.forEach((wid, idx) => {
                const def = DUNGEON_WEAPONS[wid];
                const forge = WeaponForgeSystem.inst.checkForge(wid);
                const col = idx % 3; const row = Math.floor(idx / 3);
                const cx = (col - 1) * (cardW + gapX); const cy = 148 - row * (cardH + gapY);
                const isMain = forge.unlocked && this._selectedStarterWeapon === wid;
                const isSec = forge.unlocked && this._selectedSecondaryWeapon === wid;

                const card = this._uiNode(`WeaponCard_${wid}`, panel);
                card.setPosition(cx, cy, 0);
                card.addComponent(UITransform).setContentSize(cardW, cardH);
                const cg = card.addComponent(Graphics);
                cg.fillColor = isMain ? new Color(36, 78, 70, 252) : isSec ? new Color(34, 60, 88, 250) : forge.unlocked ? new Color(26, 44, 48, 242) : forge.canForge ? new Color(62, 52, 26, 245) : new Color(24, 30, 34, 232);
                cg.strokeColor = isMain ? new Color(252, 214, 112, 255) : isSec ? new Color(138, 216, 255, 255) : forge.canForge ? new Color(248, 198, 92, 240) : new Color(110, 140, 134, 175);
                cg.lineWidth = (isMain || isSec) ? 3.0 : 1.8;
                cg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
                cg.fill(); cg.stroke();

                const iconBox = this._uiNode('Icon', card);
                iconBox.setPosition(-112, 24, 0);
                const sqIcon = def.id === 'frost_fan' || def.id === 'spirit_blade_box' || def.id === 'bagua_chakram' || def.id === 'drunken_gourd'; ArtLoader.applySprite(iconBox, def.artKey, sqIcon ? 58 : 82, sqIcon ? 48 : 34);

                const statusTag = isMain ? ' ✓主武器' : isSec ? ' ✓副武器' : forge.unlocked ? ' [已解锁]' : forge.canForge ? ' ★可锻造' : ' 🔒未锻造';
                this._addLabel(card, `${def.name}${statusTag}`, 15, forge.unlocked ? hexToColor(def.colorHex) : new Color(216, 206, 182, 235), 34, 46, true, 1.5);
                this._addLabel(card, `${def.tag} · 伤${def.baseDamage} · 蓝${def.energyCost}`, 11, new Color(188, 228, 220, 255), 34, 22, false, 1.2);
                const descLbl = this._addLabel(card, forge.unlocked ? def.desc : `配方：${forge.recipeText}`, 11, forge.canForge ? new Color(252, 228, 138, 255) : new Color(212, 222, 220, 235), 0, -14, false, 1.1);
                descLbl.overflow = Label.Overflow.SHRINK;
                descLbl.node.getComponent(UITransform)?.setContentSize(cardW - 24, 38);

                if (forge.unlocked) {
                    this._makeButton(card, 'SetMain', hasSecondaryUnlocked ? -72 : 0, -50, 128, 28, isMain ? '已为主武器' : '设为主武器',
                        isMain ? new Color(46, 98, 82, 220) : new Color(34, 112, 88, 245), new Color(242, 222, 152, 235),
                        () => {
                            if (this._selectedSecondaryWeapon === wid) this._selectedSecondaryWeapon = null;
                            this._selectedStarterWeapon = wid;
                            this._prepFeedback = `✓ 已将【${def.name}】设为主武器`;
                            this._showPrepHall();
                        }, 11);
                    if (hasSecondaryUnlocked) {
                        this._makeButton(card, 'SetSec', 72, -50, 128, 28, isSec ? '已为副武器' : '设为副武器',
                            isSec ? new Color(44, 78, 112, 220) : new Color(36, 68, 98, 245), new Color(168, 222, 252, 235),
                            () => {
                                if (this._selectedStarterWeapon === wid) {
                                    this._onToast?.('该兵器已装备在主武器槽');
                                    return;
                                }
                                this._selectedSecondaryWeapon = wid;
                                this._prepFeedback = `✓ 已将【${def.name}】设为副武器`;
                                this._showPrepHall();
                            }, 11);
                    }
                } else {
                    this._makeButton(card, 'ForgeWpn', 0, -50, 160, 28, forge.canForge ? '⚒ 立即锻造' : '材料不足',
                        forge.canForge ? new Color(148, 104, 38, 250) : new Color(46, 52, 56, 220),
                        forge.canForge ? new Color(255, 232, 146, 255) : new Color(128, 136, 140, 180),
                        () => {
                            const res = WeaponForgeSystem.inst.forgeWeapon(wid);
                            this._prepFeedback = res.ok ? `⚒ 锻造成功：已装备【${def.name}】` : res.message;
                            this._onToast?.(res.message);
                            if (res.ok) this._selectedStarterWeapon = wid;
                            this._showPrepHall();
                        }, 12);
                }
            });

            this._makeButton(panel, 'WpnPrev', -160, -142, 116, 34, '◀ 上页兵器', new Color(34, 62, 66, 238), new Color(148, 204, 196, 220),
                () => { this._prepWeaponPage = (this._prepWeaponPage + totalPages - 1) % totalPages; this._showPrepHall(); }, 13);
            this._addLabel(panel, `神兵图谱 ${this._prepWeaponPage + 1}/${totalPages}`, 14, new Color(224, 236, 230, 255), 0, -142, true, 1.3);
            this._makeButton(panel, 'WpnNext', 160, -142, 116, 34, '下页兵器 ▶', new Color(34, 62, 66, 238), new Color(148, 204, 196, 220),
                () => { this._prepWeaponPage = (this._prepWeaponPage + 1) % totalPages; this._showPrepHall(); }, 13);
        }

        // 底部统一操作栏
        this._makeButton(
            panel, 'CancelPrep', 0, -274, 200, 44, '暂不探险 · 返回主岛',
            new Color(58, 42, 42, 235), new Color(188, 140, 128, 220),
            () => this._closeOverlay(), 15
        );
    }
    private _startNewRun(): void {
        const debugOn = !!(globalThis as unknown as { __DEBUG_VISIBLE__?: boolean }).__DEBUG_VISIBLE__;
        const gate = debugOn ? { ok: true, cost: 0, message: '' } : SpiritQiSystem.inst.checkDungeonGate(this._selectedStartStage);
        if (!gate.ok) {
            this._onToast?.(gate.message);
            return;
        }
        if (gate.cost > 0) {
            SpiritQiSystem.inst.spendQi(gate.cost, `dungeon_stage_${this._selectedStartStage}`);
        }
        AdService.inst.resetRunCounters();
        this._modalOpen = false;
        this._modalLayer.removeAllChildren();

        const xuanmoFavor = Number(GameApp.inst?.saveData.npcFlags['favor_xuanmo'] ?? 0);
        this._buffs = {
            dmgMult: xuanmoFavor >= 150 ? 1.15 : 1,
            critBonus: 0,
            shieldMaxBonus: xuanmoFavor >= 30 ? 1 : 0,
            hpMaxBonus: 0,
            meleeRangeBonus: 0,
            killEnergyBonus: 0,
            extraShot: 0,
            speedBonus: 0,
            bounceCount: 0,
            splashLevel: 0,
            pierceBonus: 0,
        };
        this._maxHp = 10;
        this._hp = 10;
        this._maxShield = 4 + (xuanmoFavor >= 30 ? 1 : 0);
        this._shield = this._maxShield;
        this._maxEnergy = 180;
        this._energy = 180;
        this._runGold = 0;
        this._runIron = 0;
        this._runClearedStages = 0;

        const unlockedList = (GameApp.inst?.saveData.dungeon.unlockedWeapons ?? ['bamboo_sword']) as WeaponId[];
        const validSec = unlockedList.length >= 2 && this._selectedSecondaryWeapon && unlockedList.includes(this._selectedSecondaryWeapon) && this._selectedSecondaryWeapon !== this._selectedStarterWeapon
            ? this._selectedSecondaryWeapon
            : null;
        this._weapons = [
            { id: this._selectedStarterWeapon, rarity: 0 },
            validSec ? { id: validSec, rarity: 0 } : null,
        ];
        this._initRunPortableBag();
        this._activeWeaponIdx = 0;
        this._comboStep = 0;
        this._syncHeldWeaponSprite();

        this._enterStage(this._selectedStartStage);
    }

    private _syncHeldWeaponSprite(): void {
        const def = getWeaponDef(this._getActiveWeapon().id);
        this._playerRig?.syncWeapon(def);
        if (this._currentWeaponArtKey !== def.artKey) {
            this._currentWeaponArtKey = def.artKey;
            const w = def.kind === 'frost' || def.kind === 'homing' ? 42 : 56;
            const h = def.kind === 'frost' || def.kind === 'homing' ? 36 : 24;
            this._playerWeaponSpriteNode.removeAllChildren();
            ArtLoader.applySprite(this._playerWeaponSpriteNode, def.artKey, w, h);
        }
        if (this._weaponBtnIconKey !== def.artKey) {
            this._weaponBtnIconKey = def.artKey;
            const iw = def.kind === 'frost' || def.kind === 'homing' ? 42 : 54;
            const ih = def.kind === 'frost' || def.kind === 'homing' ? 34 : 24;
            this._weaponBtnIconNode.removeAllChildren();
            ArtLoader.applySprite(this._weaponBtnIconNode, def.artKey, iw, ih);
        }
    }

    private _enterStage(stageNum: number): void {
        this._stageNum = Math.max(1, Math.min(DUNGEON_TOTAL_STAGES, stageNum));
        this._stageCfg = getStageConfig(this._stageNum);
        // V7（方案一反差流）：整层日常房间保持静音（并同步 _bgmTheme='dungeon'），踏入 X-5 / X-10 首领房瞬间再骤然轰响战鼓 BGM！
        AudioManager.inst.playBgm('dungeon');
        this._floorMap = generateDungeonFloor(this._stageCfg);
        this._curRoomKey = this._floorMap.startKey;

        this._clearRuntimeEntities();
        this._buildSeamlessFloorWorld();

        const startRoom = this._floorMap.rooms.get(this._curRoomKey)!;
        this._crateNodes = this._roomCrateMap.get(startRoom.key) ?? [];
        this._spikeNodes = this._roomSpikeMap.get(startRoom.key) ?? [];
        this._px = startRoom.worldX;
        this._py = startRoom.worldY;
        this._dngPetX = this._px - 42;
        this._dngPetY = this._py - 10;
        this._dngPetVx = 0;
        this._dngPetVy = 0;
        this._dngPetFollowing = false;
        if (this._dngPetNode) this._dngPetNode.setPosition(this._dngPetX, this._dngPetY, 0);
        this._camX = this._px;
        this._camY = this._py;
        this._playerNode.setPosition(this._px, this._py, 0);
        this._worldLayer.setPosition(-this._camX, -this._camY, 0);

        this._rebuildDoorLabels();
        this._redrawMinimap();
        for (const s of this._bagSlots) s.cd = 0;
        this._refreshBagHudLabels();
        this._refreshHud();
        this._showBanner(`${this._stageCfg.biome.name} ${this._stageCfg.label} · 整层无缝探索`);
    }

    private _clearRuntimeEntities(): void {
        for (const e of this._enemies) {
            if (e.node?.isValid) e.node.destroy();
        }
        this._enemies = [];
        for (const h of this._hazards) { if (h.node?.isValid) h.node.destroy(); }
        this._hazards = [];
        this._pendingWaves = [];
        for (const tg of this._telegraphs) { if (tg.node?.isValid) tg.node.destroy(); }
        this._telegraphs = [];
        for (const p of this._projectiles) { if (p.node?.isValid) p.node.destroy(); }
        this._projectiles = [];
        this._slashArcs = [];
        this._lightningBolts = [];
        this._particles = [];
        for (const ap of this._ambientParticles) { if (ap.node?.isValid) ap.node.destroy(); }
        this._ambientParticles = [];
        this._ambientRoomKey = '';
        for (const wz of this._playerWineZones) { if (wz.node?.isValid) wz.node.destroy(); }
        this._playerWineZones = [];
        for (const cv of this._portableCovers) { if (cv.node?.isValid) cv.node.destroy(); }
        this._portableCovers = [];
        for (const tr of this._portableTurrets) { if (tr.node?.isValid) tr.node.destroy(); }
        this._portableTurrets = [];
        this._ringBursts = [];
        this._beamFx = [];
        for (const st of (this._delayedStrikes ?? [])) { if (st.node?.isValid) st.node.destroy(); }
        this._delayedStrikes = [];
        for (const fb of (this._flipbooks ?? [])) { if (fb.node?.isValid) fb.node.destroy(); }
        this._flipbooks = [];
        for (const sb of this._spriteBursts) { if (sb.node?.isValid) sb.node.destroy(); }
        this._spriteBursts = [];
        for (const d of this._drops) { if (d.node?.isValid) d.node.destroy(); }
        this._drops = [];
        this._dropLayer?.removeAllChildren();
        this._fxSpriteLayer?.removeAllChildren();
        this._hazardGroundLayer?.removeAllChildren();
        for (const ft of this._floatTexts) {
            if (ft.node?.isValid) ft.node.destroy();
        }
        this._floatTexts = [];
        for (const m of this._mines) { if (m.node?.isValid) m.node.destroy(); }
        this._mines = [];
        this._spikeNodes = [];
        this._crateNodes = [];
        this._chestNode = null;
        this._portalNode = null;
        this._roomGateNodes.clear();
        this._roomChestNodes.clear();
        this._roomCrateMap.clear();
        this._roomSpikeMap.clear();
        this._roomFogNodes.clear();
        this._fadingFogs = [];
        this._mechNodes.clear();
        this._iceVx = 0;
        this._iceVy = 0;
        this._hasteTimer = 0;
        this._warpCd = 0;
        this._mistOverlayGfx?.clear();
        this._roomPropsLayer.removeAllChildren();
        this._doorLabelsLayer.removeAllChildren();
        this._roomBaseGfx.clear();
    }

    private _tileFloorRect(parent: Node, artKey: string, cx: number, cy: number, w: number, h: number): void {
        const cols = Math.max(1, Math.round(w / 168));
        const rows = Math.max(1, Math.round(h / 168));
        const tw = w / cols;
        const th = h / rows;
        const startX = cx - w * 0.5 + tw * 0.5;
        const startY = cy - h * 0.5 + th * 0.5;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const tn = this._uiNode('FloorTile', parent);
                const tx = startX + c * tw;
                const ty = startY + r * th;
                tn.setPosition(tx, ty, 0);
                // 确定性哈希打散地砖旋转与镜像，彻底消除机械重复网格感
                const hVal = Math.abs(Math.imul(Math.round(tx) * 73856093 ^ Math.round(ty) * 19349663, 2654435761));
                const rotSteps = hVal % 4;
                const flipX = ((hVal >> 3) & 1) === 1 ? -1 : 1;
                const shade = 232 + ((hVal >> 5) % 24);
                tn.angle = rotSteps * 90;
                tn.setScale(flipX, 1, 1);
                const drawW = (rotSteps % 2 === 1 ? Math.ceil(th) : Math.ceil(tw)) + 3;
                const drawH = (rotSteps % 2 === 1 ? Math.ceil(tw) : Math.ceil(th)) + 3;
                ArtLoader.applySprite(tn, artKey, drawW, drawH, () => {
                    const sp = tn.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(shade, shade, shade, 255);
                });
            }
        }
    }

    private _placeWallSegment(parent: Node, artKey: string, x1: number, y1: number, x2: number, y2: number, thick: number, horizontal: boolean): void {
        const len = horizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
        if (len < 16) return;
        const segCount = Math.max(1, Math.round(len / 180));
        const step = len / segCount;
        for (let i = 0; i < segCount; i++) {
            const wn = this._uiNode('PerimWall', parent);
            if (horizontal) {
                wn.setPosition(Math.min(x1, x2) + (i + 0.5) * step, y1, 0);
                ArtLoader.applySprite(wn, artKey, Math.ceil(step) + 4, thick);
            } else {
                wn.setPosition(x1, Math.min(y1, y2) + (i + 0.5) * step, 0);
                ArtLoader.applySprite(wn, artKey, thick, Math.ceil(step) + 4);
            }
        }
    }

    private _buildSeamlessFloorWorld(): void {
        const terrain = BIOME_TERRAIN_ART[this._stageCfg?.biome?.id ?? 'bamboo_ruins'] ?? BIOME_TERRAIN_ART.bamboo_ruins;

        this._voidBgGfx.clear();
        this._voidBgGfx.fillColor = terrain.voidBg;
        this._voidBgGfx.rect(-SCREEN_W * 0.6, -SCREEN_H * 0.6, SCREEN_W * 1.2, SCREEN_H * 1.2);
        this._voidBgGfx.fill();

        const floorLayer = this._uiNode('SeamlessFloors', this._roomPropsLayer);
        const wallLayer = this._uiNode('SeamlessWalls', this._roomPropsLayer);
        const propLayer = this._uiNode('SeamlessProps', this._roomPropsLayer);
        const gateLayer = this._uiNode('SeamlessGates', this._roomPropsLayer);

        for (const cor of this._floorMap.corridors) {
            this._tileFloorRect(floorLayer, terrain.floorTile, cor.x, cor.y, cor.w + 18, cor.h + 18);
            const wallThick = 34;
            const trim = 44;
            if (cor.horizontal) {
                this._placeWallSegment(wallLayer, terrain.wallH, cor.x - cor.w * 0.5 + trim, cor.y + cor.h * 0.5 + 14, cor.x + cor.w * 0.5 - trim, cor.y + cor.h * 0.5 + 14, wallThick, true);
                this._placeWallSegment(wallLayer, terrain.wallH, cor.x - cor.w * 0.5 + trim, cor.y - cor.h * 0.5 - 14, cor.x + cor.w * 0.5 - trim, cor.y - cor.h * 0.5 - 14, wallThick, true);
                const ln = this._uiNode('CorridorLantern', propLayer);
                ln.setPosition(cor.x, cor.y + cor.h * 0.5 + 22, 0);
                ArtLoader.applySprite(ln, 'dng_ancient_lantern', 34, 48);
            } else {
                this._placeWallSegment(wallLayer, terrain.wallV, cor.x - cor.w * 0.5 - 14, cor.y - cor.h * 0.5 + trim, cor.x - cor.w * 0.5 - 14, cor.y + cor.h * 0.5 - trim, wallThick, false);
                this._placeWallSegment(wallLayer, terrain.wallV, cor.x + cor.w * 0.5 + 14, cor.y - cor.h * 0.5 + trim, cor.x + cor.w * 0.5 + 14, cor.y + cor.h * 0.5 - trim, wallThick, false);
                const ln = this._uiNode('CorridorLantern', propLayer);
                ln.setPosition(cor.x - cor.w * 0.5 - 20, cor.y, 0);
                ArtLoader.applySprite(ln, 'dng_ancient_lantern', 34, 48);
            }
        }

        const gapHalf = CORRIDOR_W * 0.5;
        const wallThick = 38;
        for (const room of this._floorMap.rooms.values()) {
            this._tileFloorRect(floorLayer, terrain.floorTile, room.worldX, room.worldY, room.halfW * 2, room.halfH * 2);

            const left = room.worldX - room.halfW;
            const right = room.worldX + room.halfW;
            const bot = room.worldY - room.halfH;
            const top = room.worldY + room.halfH;

            if (room.doors.N) {
                this._placeWallSegment(wallLayer, terrain.wallH, left - 18, top + 14, room.worldX - gapHalf, top + 14, wallThick, true);
                this._placeWallSegment(wallLayer, terrain.wallH, room.worldX + gapHalf, top + 14, right + 18, top + 14, wallThick, true);
            } else {
                this._placeWallSegment(wallLayer, terrain.wallH, left - 18, top + 14, right + 18, top + 14, wallThick, true);
            }
            if (room.doors.S) {
                this._placeWallSegment(wallLayer, terrain.wallH, left - 18, bot - 14, room.worldX - gapHalf, bot - 14, wallThick, true);
                this._placeWallSegment(wallLayer, terrain.wallH, room.worldX + gapHalf, bot - 14, right + 18, bot - 14, wallThick, true);
            } else {
                this._placeWallSegment(wallLayer, terrain.wallH, left - 18, bot - 14, right + 18, bot - 14, wallThick, true);
            }
            if (room.doors.W) {
                this._placeWallSegment(wallLayer, terrain.wallV, left - 14, bot - 18, left - 14, room.worldY - gapHalf, wallThick, false);
                this._placeWallSegment(wallLayer, terrain.wallV, left - 14, room.worldY + gapHalf, left - 14, top + 18, wallThick, false);
            } else {
                this._placeWallSegment(wallLayer, terrain.wallV, left - 14, bot - 18, left - 14, top + 18, wallThick, false);
            }
            if (room.doors.E) {
                this._placeWallSegment(wallLayer, terrain.wallV, right + 14, bot - 18, right + 14, room.worldY - gapHalf, wallThick, false);
                this._placeWallSegment(wallLayer, terrain.wallV, right + 14, room.worldY + gapHalf, right + 14, top + 18, wallThick, false);
            } else {
                this._placeWallSegment(wallLayer, terrain.wallV, right + 14, bot - 18, right + 14, top + 18, wallThick, false);
            }

            const gates: Node[] = [];
            const dirs: Dir4[] = ['N', 'S', 'W', 'E'];
            for (const d of dirs) {
                if (!room.doors[d]) continue;
                const gn = this._uiNode(`Gate_${room.key}_${d}`, gateLayer);
                if (d === 'N') { gn.setPosition(room.worldX, top + 8, 0); ArtLoader.applySprite(gn, 'dng_gate_h', CORRIDOR_W + 12, 42); }
                else if (d === 'S') { gn.setPosition(room.worldX, bot - 8, 0); ArtLoader.applySprite(gn, 'dng_gate_h', CORRIDOR_W + 12, 42); }
                else if (d === 'W') { gn.setPosition(left - 8, room.worldY, 0); ArtLoader.applySprite(gn, 'dng_gate_v', 42, CORRIDOR_W + 12); }
                else { gn.setPosition(right + 8, room.worldY, 0); ArtLoader.applySprite(gn, 'dng_gate_v', 42, CORRIDOR_W + 12); }
                gn.active = false;
                gates.push(gn);
            }
            this._roomGateNodes.set(room.key, gates);

            room.pits.forEach((pit, idx) => {
                const pitNode = this._uiNode(`Pit_${room.key}_${idx}`, propLayer);
                pitNode.setPosition(pit.x, pit.y, 0);
                const pitArt = pit.h > pit.w ? terrain.pitV : terrain.pitH;
                ArtLoader.applySprite(pitNode, pitArt, Math.round(pit.w + 14), Math.round(pit.h + 14));
            });

            room.walls.forEach((w, idx) => {
                const wn = this._uiNode(`Wall_${room.key}_${idx}`, propLayer);
                wn.setPosition(w.x, w.y, 0);
                const sh = this._uiNode('Shadow', wn).addComponent(Graphics);
                sh.fillColor = new Color(12, 18, 16, 118);
                sh.roundRect(-w.w / 2 + 2, -w.h / 2 - 5, w.w, w.h + 2, 5);
                sh.fill();
                const wallArt = w.h > w.w ? terrain.wallV : terrain.wallH;
                ArtLoader.applySprite(wn, wallArt, Math.round(w.w + 2), Math.round(w.h + 4));
            });

            room.pillars.forEach((p, idx) => {
                const pn = this._uiNode(`Pillar_${room.key}_${idx}`, propLayer);
                pn.setPosition(p.x, p.y, 0);
                ArtLoader.applySprite(pn, terrain.pillar, 46, 90);
            });

            const rSpikes: { idx: number; node: Node }[] = [];
            room.spikes.forEach((sp, idx) => {
                const sn = this._uiNode(`Spike_${room.key}_${idx}`, propLayer);
                sn.setPosition(sp.x, sp.y, 0);
                ArtLoader.applySprite(sn, 'dng_spike_trap', Math.round(sp.r * 2), Math.round(sp.r * 1.8));
                rSpikes.push({ idx, node: sn });
            });
            this._roomSpikeMap.set(room.key, rSpikes);

            const rCrates: { crateIdx: number; node: Node }[] = [];
            room.crates.forEach((c, idx) => {
                if (c.broken) return;
                const cn = this._uiNode(`Crate_${room.key}_${idx}`, propLayer);
                cn.setPosition(c.x, c.y, 0);
                ArtLoader.applySprite(cn, c.kind === 'barrel' ? 'dng_powder_jar' : 'dng_wood_crate', c.kind === 'barrel' ? 44 : 48, c.kind === 'barrel' ? 56 : 46);
                rCrates.push({ crateIdx: idx, node: cn });
            });
            this._roomCrateMap.set(room.key, rCrates);

            if (room.type === 'treasure') {
                const chestN = this._uiNode(`Chest_${room.key}`, propLayer);
                chestN.setPosition(room.worldX, room.worldY + 18, 0);
                ArtLoader.applySprite(chestN, room.chestOpened ? 'dng_chest_open' : 'dng_chest_closed', 78, 70);
                this._roomChestNodes.set(room.key, chestN);
            } else if (room.type === 'altar') {
                const an = this._uiNode(`Altar_${room.key}`, propLayer);
                an.setPosition(room.worldX, room.worldY + 26, 0);
                const sh = this._uiNode('Shadow', an).addComponent(Graphics);
                sh.fillColor = new Color(10, 16, 18, 115);
                sh.ellipse(0, -76, 58, 16);
                sh.fill();
                ArtLoader.applySprite(an, 'dng_spirit_statue', 144, 178);
                this._addLabel(an, room.altarUsed ? '古灵神像 · 已祈福' : '古灵神像 · 祈福', 15, new Color(165, 250, 232, 255), 0, 98, true, 2);
            } else if (room.type === 'shop') {
                const sn = this._uiNode(`Shop_${room.key}`, propLayer);
                sn.setPosition(room.worldX, room.worldY + 24, 0);
                const sh = this._uiNode('Shadow', sn).addComponent(Graphics);
                sh.fillColor = new Color(10, 14, 16, 110);
                sh.ellipse(0, -56, 62, 16);
                sh.fill();
                ArtLoader.applySprite(sn, 'dng_blacksmith', 144, 140);
                this._addLabel(sn, '秘境铁匠铺', 15, new Color(252, 226, 148, 255), 0, 78, true, 2);
            } else if (room.type === 'fountain') {
                const fn = this._uiNode(`Fountain_${room.key}`, propLayer);
                fn.setPosition(room.worldX, room.worldY + 18, 0);
                ArtLoader.applySprite(fn, 'dng_event_wishing_well', 152, 152);
                this._addLabel(fn, '灵泉许愿池 · 15金祈愿', 15, new Color(138, 248, 232, 255), 0, 88, true, 2);
            } else if (room.type === 'reforge') {
                const rn = this._uiNode(`Reforge_${room.key}`, propLayer);
                rn.setPosition(room.worldX, room.worldY + 18, 0);
                ArtLoader.applySprite(rn, 'dng_event_reforge_furnace', 144, 152);
                this._addLabel(rn, '玄铁重铸炉 · 12金重铸高阶武器 (每炉限2次)', 14, new Color(168, 252, 186, 255), 0, 88, true, 2);
            }

            // 6 大关专属可玩机关渲染
            for (const m of room.mechanics) {
                const mn = this._uiNode(`Mech_${m.kind}_${m.id}`, m.kind === 'ice_floor' || m.kind === 'thunder_pad' || m.kind === 'lava_vent' ? floorLayer : propLayer);
                mn.setPosition(m.x, m.y, 0);
                if (m.kind === 'ice_floor') {
                    const iw = m.w ?? 360;
                    const ih = m.h ?? 220;
                    ArtLoader.applySprite(mn, 'dng_ice_rink', Math.round(iw * 1.12), Math.round(ih * 1.12));
                } else if (m.kind === 'bamboo_clump') {
                    ArtLoader.applySprite(mn, 'dng_prop_bamboo_clump', 72, 72);
                } else if (m.kind === 'lava_vent') {
                    ArtLoader.applySprite(mn, 'dng_prop_lava_vent', 64, 64);
                } else if (m.kind === 'ice_crystal') {
                    ArtLoader.applySprite(mn, 'dng_prop_ice_crystal', 64, 64);
                } else if (m.kind === 'poison_pod') {
                    ArtLoader.applySprite(mn, 'dng_prop_poison_pod', 62, 62);
                } else if (m.kind === 'mist_lamp') {
                    ArtLoader.applySprite(mn, 'dng_ancient_lantern', 46, 62, () => {
                        const sp = mn.getChildByName('ArtSprite')?.getComponent(Sprite);
                        if (sp) sp.color = new Color(140, 148, 165, 255);
                    });
                    this._addLabel(mn, '古灯(攻击点亮)', 11, new Color(216, 220, 235, 220), 0, 40, true, 1.4);
                } else if (m.kind === 'thunder_coil') {
                    ArtLoader.applySprite(mn, 'dng_copper_pillar', 46, 90);
                } else if (m.kind === 'thunder_pad') {
                    ArtLoader.applySprite(mn, 'dng_prop_thunder_pad', 78, 78);
                } else if (m.kind === 'rift_portal') {
                    ArtLoader.applySprite(mn, 'vfx_portal_0', 96, 96);
                    this._attachLoopFlipbook(mn, 'vfx_portal', 8, 12);
                    this._addLabel(mn, '裂隙跃迁', 11, new Color(148, 252, 238, 235), 0, 44, true, 1.4);
                } else if (m.kind === 'rift_vortex') {
                    ArtLoader.applySprite(mn, 'fx_rift_vortex_soft', 108, 108);
                } else if (m.kind === 'celestial_pad') {
                    ArtLoader.applySprite(mn, 'fx_celestial_pad', 112, 112);
                    this._addLabel(mn, '太虚聚灵阵(回蓝+疾行)', 11, new Color(248, 234, 174, 240), 0, 48, true, 1.3);
                } else if (m.kind === 'spirit_ore') {
                    ArtLoader.applySprite(mn, 'drop_iron', 54, 54);
                    this._addLabel(mn, '灵脉矿簇(击碎采集)', 11, new Color(158, 248, 224, 240), 0, 36, true, 1.3);
                }
                this._mechNodes.set(m.id, mn);
            }

            // 未探索房间国风流动云雾迷雾（柔和半透暗纱 + 5 朵生态配色手绘水墨云团，靠近门洞平滑散开！）
            if (!room.visited) {
                const fogN = this._uiNode(`RoomFog_${room.key}`, gateLayer);
                fogN.setPosition(room.worldX, room.worldY, 0);
                fogN.addComponent(UIOpacity).opacity = 255;

                // 纯手绘多层水墨云团遮罩（已彻底移除代码矩形底框）

                // 按 6 大关生态定制云雾色调
                const biomeId = this._stageCfg?.biome?.id ?? 'bamboo_ruins';
                const cloudTint = biomeId === 'magma_cavern'
                    ? new Color(214, 138, 108, 232)
                    : biomeId === 'frost_palace'
                        ? new Color(188, 234, 252, 236)
                        : biomeId === 'mist_marsh'
                            ? new Color(172, 138, 214, 236)
                            : biomeId === 'thunder_pagoda'
                                ? new Color(204, 192, 148, 228)
                                : biomeId === 'rift_altar'
                                    ? new Color(138, 214, 218, 232)
                                    : new Color(176, 216, 206, 236);

                const cw = Math.round(room.halfW * 1.18);
                const ch = Math.round(room.halfH * 1.08);
                const cloudOffsets: [number, number, number, number][] = [
                    [0, 0, 1.18, 1.12],
                    [-room.halfW * 0.42, room.halfH * 0.34, 0.92, 0.88],
                    [room.halfW * 0.42, room.halfH * 0.32, 0.90, 0.86],
                    [-room.halfW * 0.40, -room.halfH * 0.34, 0.90, 0.86],
                    [room.halfW * 0.40, -room.halfH * 0.32, 0.92, 0.88],
                ];
                cloudOffsets.forEach(([ox, oy, sx, sy], cIdx) => {
                    const cn = this._uiNode(`Cloud_${cIdx}`, fogN);
                    cn.setPosition(ox, oy, 0);
                    cn.setScale(cIdx % 2 === 0 ? 1 : -1, 1, 1);
                    ArtLoader.applySprite(cn, 'dng_fog_cloud', Math.round(cw * sx), Math.round(ch * sy), () => {
                        const sp = cn.getChildByName('ArtSprite')?.getComponent(Sprite);
                        if (sp) sp.color = cloudTint;
                    });
                });
                this._roomFogNodes.set(room.key, fogN);
            }
        }
    }

    private _setRoomGatesLocked(roomKey: string, locked: boolean): void {
        const gates = this._roomGateNodes.get(roomKey);
        if (!gates) return;
        for (const g of gates) {
            if (g?.isValid) g.active = locked;
        }
    }

    private _dismissRoomFog(roomKey: string): void {
        const fog = this._roomFogNodes.get(roomKey);
        if (!fog) return;
        this._roomFogNodes.delete(roomKey);
        if (fog.isValid) {
            this._fadingFogs.push({ node: fog, life: 0.48, maxLife: 0.48 });
        }
    }

    private _stepCloudFogs(dt: number): void {
        // 未探索房间的云雾缓慢漂浮呼吸，呈现真实山岚流动感
        let idx = 0;
        for (const fog of this._roomFogNodes.values()) {
            idx++;
            if (!fog?.isValid) continue;
            const pulse = 1 + Math.sin(this._fxTime * 1.4 + idx) * 0.025;
            fog.setScale(pulse, pulse, 1);
            for (let i = 0; i < fog.children.length; i++) {
                const ch = fog.children[i];
                if (ch.name.startsWith('Cloud_')) {
                    ch.angle = Math.sin(this._fxTime * 0.65 + idx + i * 1.3) * 3.5;
                }
            }
        }
        // 正在散开的云雾平滑淡出并向四周扩散
        const kept: { node: Node; life: number; maxLife: number }[] = [];
        for (const f of this._fadingFogs) {
            f.life -= dt;
            if (f.life <= 0 || !f.node?.isValid) {
                if (f.node?.isValid) f.node.destroy();
                continue;
            }
            const t = Math.max(0, f.life / f.maxLife);
            const op = f.node.getComponent(UIOpacity);
            if (op) op.opacity = Math.round(t * 255);
            const sc = 1 + (1 - t) * 0.22;
            f.node.setScale(sc, sc, 1);
            kept.push(f);
        }
        this._fadingFogs = kept;
    }

    private _onPlayerEnteredRoom(room: FloorRoomData): void {
        this._curRoomKey = room.key;
        room.visited = true;
        this._dismissRoomFog(room.key);
        this._crateNodes = this._roomCrateMap.get(room.key) ?? [];
        this._spikeNodes = this._roomSpikeMap.get(room.key) ?? [];
        this._chestNode = this._roomChestNodes.get(room.key) ?? null;

        if (!room.cleared && room.waves.length > 0 && this._enemies.length === 0 && this._telegraphs.length === 0) {
            this._setRoomGatesLocked(room.key, true);
            this._pendingWaves = room.waves.map((w) => [...w]);
            this._spawnNextWave();
            if (room.type === 'boss') {
                const mb = DataManager.inst.getMiniBossByStage(this._stageNum);
                if (this._stageCfg.subStage === 10) {
                    AudioManager.inst.playBgm('boss');
                    AudioManager.inst.playSfx('boss_roar');
                    this._showBanner(`✦ 洲域终极首领降临 · ${this._stageCfg.biome.name}关底大Boss！`);
                } else if (this._stageCfg.subStage === 5) {
                    AudioManager.inst.playBgm('boss_alt');
                    AudioManager.inst.playSfx('boss_roar');
                    this._showBanner(`⚔ 中段首领降临 · ${mb ? mb.title : this._stageCfg.biome.name + '中Boss'}！`);
                } else {
                    this._showBanner(`⚔ 守关小首领 · ${mb ? mb.title : this._stageCfg.biome.name + '精英统领'}`);
                }
            } else {
                this._showBanner(`${this._stageCfg.biome.name} · ${room.templateName} (${room.shapeTag})`);
            }
        } else if (room.type === 'treasure') {
            this._showBanner(room.chestOpened ? '袖珍宝库 · 已开启' : '发现秘境宝库 · 靠近按 E 开启武器箱');
        } else if (room.type === 'altar') {
            this._showBanner(room.altarUsed ? '古灵神像 · 已祈福' : '发现古灵神像 · 靠近按 E 祈福三选一');
        } else if (room.type === 'shop') {
            this._showBanner('秘境铁匠铺 · 靠近按 E 买补给或升阶武器');
        } else if (room.type === 'fountain') {
            this._showBanner('发现灵泉许愿池 · 靠近按 E 投 15 金随机祈愿');
        } else if (room.type === 'reforge') {
            this._showBanner('玄铁重铸炉 · 12金随机重铸高阶武器（每炉限用2次，必出更高品质）');
        } else if ((room.type === 'portal' || room.type === 'boss') && room.cleared) {
            if (room.type === 'boss') this._setRoomGatesLocked(room.key, true);
            room.portalActive = true;
            this._spawnPortalVisual();
        }

        this._rebuildDoorLabels();
        this._redrawMinimap();
        this._refreshHud();
    }

    private _rebuildDoorLabels(): void {
        this._doorLabelsLayer.removeAllChildren();
        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room || room.type === 'boss') return;
        const dirs: Dir4[] = ['N', 'S', 'W', 'E'];
        for (const d of dirs) {
            const targetKey = room.doors[d];
            if (!targetKey) continue;
            const nb = this._floorMap.rooms.get(targetKey);
            if (!nb) continue;
            let status = '未探索';
            let txtCol = new Color(252, 232, 168, 245);
            if (nb.visited) {
                if (nb.type === 'treasure') status = nb.chestOpened ? '已开 ✓' : '未开';
                else if (nb.type === 'altar') status = nb.altarUsed ? '已祈福 ✓' : '未用';
                else status = nb.cleared ? '已清 ✓' : '战斗中';
                txtCol = new Color(165, 242, 212, 235);
            }
            const nameStr = nb.visited || nb.type === 'treasure' || nb.type === 'boss' || nb.type === 'portal' || nb.type === 'shop' || nb.type === 'altar' || nb.type === 'fountain' || nb.type === 'reforge'
                ? ROOM_TYPE_LABEL[nb.type]
                : '未知房间';
            const arrow = d === 'N' ? '↑ ' : d === 'S' ? '↓ ' : d === 'W' ? '← ' : '→ ';
            const lx = room.worldX + (d === 'W' ? -room.halfW + 68 : d === 'E' ? room.halfW - 68 : 0);
            const ly = room.worldY + (d === 'N' ? room.halfH - 22 : d === 'S' ? -room.halfH + 22 : 0);
            this._addLabel(this._doorLabelsLayer, `${arrow}${nameStr}·${status}`, 13, txtCol, lx, ly, true, 1.6);
        }
    }

    private _spawnPortalVisual(): void {
        if (this._portalNode?.isValid) return;
        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room) return;
        this._portalNode = this._uiNode('NextFloorPortal', this._roomPropsLayer);
        this._portalNode.setPosition(room.worldX, room.worldY + 20, 0);
        ArtLoader.applySprite(this._portalNode, 'vfx_portal_0', 136, 136);
        this._attachLoopFlipbook(this._portalNode, 'vfx_portal', 8, 12);
        this._addLabel(this._portalNode, '传送门 (按E进入下层)', 15, new Color(165, 252, 232, 255), 0, 72, true, 2);
    }

    private _redrawRoomGeometry(): void {
        this._roomBaseGfx.clear();
    }

    private _isPointWalkable(x: number, y: number, pad: number): boolean {
        const curRoom = this._floorMap?.rooms.get(this._curRoomKey);
        if (!curRoom) return false;
        if (!curRoom.cleared || curRoom.type === 'boss') {
            return (
                Math.abs(x - curRoom.worldX) <= curRoom.halfW - pad &&
                Math.abs(y - curRoom.worldY) <= curRoom.halfH - pad
            );
        }
        for (const r of this._floorMap.rooms.values()) {
            if (Math.abs(x - r.worldX) <= r.halfW - pad && Math.abs(y - r.worldY) <= r.halfH - pad) {
                return true;
            }
        }
        for (const c of this._floorMap.corridors) {
            if (Math.abs(x - c.x) <= c.w * 0.5 - (c.horizontal ? 0 : pad) &&
                Math.abs(y - c.y) <= c.h * 0.5 - (c.horizontal ? pad : 0)) {
                return true;
            }
        }
        return false;
    }

    private _isRoomDiscovered(room: FloorRoomData): boolean {
        if (room.visited) return true;
        const dirs: Dir4[] = ['N', 'S', 'W', 'E'];
        for (const d of dirs) {
            const nk = room.doors[d];
            if (nk && this._floorMap.rooms.get(nk)?.visited) return true;
        }
        return false;
    }

    private _redrawMinimap(): void {
        const g = this._minimapGfx;
        g.clear();
        this._minimapOverlayLayer.removeAllChildren();
        if (!this._floorMap) return;

        g.fillColor = new Color(12, 22, 24, 212);
        g.strokeColor = new Color(166, 194, 178, 195);
        g.lineWidth = 2;
        g.roundRect(-76, -60, 152, 120, 10);
        g.fill();
        g.stroke();

        const cell = 26;
        const box = 17;
        const toPos = (gx: number, gy: number): [number, number] => [(gx - 2) * cell, (gy - 2) * cell * 0.86];

        // 仅绘制已发现房间之间的走廊连线
        g.strokeColor = new Color(148, 178, 170, 175);
        g.lineWidth = 2.5;
        for (const r of this._floorMap.rooms.values()) {
            if (!this._isRoomDiscovered(r)) continue;
            const [x1, y1] = toPos(r.gx, r.gy);
            for (const d of ['E', 'N'] as Dir4[]) {
                const nk = r.doors[d];
                if (!nk) continue;
                const nb = this._floorMap.rooms.get(nk);
                if (!nb || !this._isRoomDiscovered(nb)) continue;
                if (!r.visited && !nb.visited) continue;
                const [x2, y2] = toPos(nb.gx, nb.gy);
                g.moveTo(x1, y1);
                g.lineTo(x2, y2);
            }
        }
        g.stroke();

        // 三态房间绘制：未发现隐藏 / 邻房未去(暗灰虚框+?) / 已探索(亮色实心+✓)
        for (const r of this._floorMap.rooms.values()) {
            if (!this._isRoomDiscovered(r)) continue;
            const [cx, cy] = toPos(r.gx, r.gy);

            if (!r.visited) {
                // 未探索邻房：暗灰框 + 问号（特殊房保留微弱色点提示方向）
                g.fillColor = new Color(46, 56, 60, 210);
                g.strokeColor = new Color(146, 166, 168, 185);
                g.lineWidth = 1.5;
                g.roundRect(cx - box / 2, cy - box / 2, box, box, 3);
                g.fill();
                g.stroke();

                const mark = r.type === 'treasure' ? '箱' : r.type === 'boss' ? '首' : r.type === 'portal' ? '门' : r.type === 'shop' ? '铁' : r.type === 'altar' ? '神' : '?';
                const mCol = r.type === 'treasure'
                    ? new Color(252, 212, 92, 235)
                    : r.type === 'boss'
                    ? new Color(252, 102, 102, 240)
                    : r.type === 'portal'
                    ? new Color(196, 152, 255, 240)
                    : new Color(204, 218, 218, 220);
                this._addLabel(this._minimapOverlayLayer, mark, 10, mCol, cx, cy, true, 0);
            } else {
                // 已探索房间：实心亮色（宝箱开过或神像用过后变柔和灰绿）
                let fill = new Color(82, 168, 144, 240);
                if (r.type === 'start') fill = new Color(64, 186, 148, 245);
                else if (r.type === 'treasure') fill = r.chestOpened ? new Color(116, 114, 92, 220) : new Color(246, 198, 68, 245);
                else if (r.type === 'altar') fill = r.altarUsed ? new Color(92, 116, 128, 220) : new Color(86, 182, 248, 245);
                else if (r.type === 'shop') fill = new Color(244, 142, 72, 245);
                else if (r.type === 'boss') fill = new Color(235, 68, 78, 250);
                else if (r.type === 'portal') fill = new Color(172, 112, 246, 250);

                g.fillColor = fill;
                g.roundRect(cx - box / 2, cy - box / 2, box, box, 3);
                g.fill();

                if (r.cleared && r.key !== this._curRoomKey) {
                    this._addLabel(this._minimapOverlayLayer, '✓', 10, new Color(250, 255, 252, 245), cx, cy, true, 0);
                }
            }

            if (r.key === this._curRoomKey) {
                g.strokeColor = new Color(255, 255, 255, 255);
                g.lineWidth = 2.6;
                g.roundRect(cx - box / 2 - 2, cy - box / 2 - 2, box + 4, box + 4, 4);
                g.stroke();
            }
        }

        const cur = this._floorMap.rooms.get(this._curRoomKey);
        if (cur) {
            this._minimapRoomLbl.string = `${ROOM_TYPE_LABEL[cur.type]}${cur.cleared ? ' · 已探索 ✓' : ' · 战斗中'}`;
        }
    }

    private _spawnSpriteFx(
        artKey: string,
        x: number,
        y: number,
        w: number,
        h: number,
        angleDeg: number,
        duration: number,
        startScale: number,
        endScale: number,
        spinSpeed = 0,
        tint?: Color,
        flipY = false
    ): void {
        const n = this._uiNode('FxSpr', this._fxSpriteLayer);
        n.setPosition(x, y, 0);
        n.angle = angleDeg;
        n.setScale(startScale, flipY ? -startScale : startScale, 1);
        const col = tint ?? new Color(255, 255, 255, 255);
        const entry: SpriteFxBurst = {
            node: n,
            sp: null,
            life: duration,
            maxLife: duration,
            startScale,
            endScale,
            spinSpeed,
            baseColor: col,
            flipY,
        };
        ArtLoader.applySprite(n, artKey, w, h, () => {
            const sp = n.getChildByName('ArtSprite')?.getComponent(Sprite) ?? null;
            if (sp) {
                sp.color = new Color(col.r, col.g, col.b, col.a);
                entry.sp = sp;
            }
        });
        this._spriteBursts.push(entry);
    }

    private _spawnPlayerAfterimage(): void {
        const curSp = this._playerSpriteNode.getChildByName('ArtSprite')?.getComponent(Sprite);
        const sf = curSp?.spriteFrame ?? this._idleSprites.side;
        if (!sf) return;
        const n = this._uiNode('DodgeGhost', this._fxSpriteLayer);
        n.setPosition(this._px, this._py + 12, 0);
        n.setScale(this._facingX, 1, 1);
        n.addComponent(UITransform).setContentSize(50, 64);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = sf;
        const col = new Color(116, 244, 218, 155);
        sp.color = col;
        this._spriteBursts.push({
            node: n,
            sp,
            life: 0.20,
            maxLife: 0.20,
            startScale: 1.0,
            endScale: 0.92,
            spinSpeed: 0,
            baseColor: col,
            flipY: false,
        });
    }

    private _createProjNode(kind: Projectile['kind'], x: number, y: number, angDeg: number, customArtKey?: string): Node {
        const n = this._uiNode(`Proj_${kind}`, this._fxSpriteLayer);
        n.setPosition(x, y, 0);
        n.angle = angDeg;
        if (customArtKey) {
            const sizeMap: Record<string, [number, number]> = {
                fx_proj_popcorn: [56, 44],
                fx_proj_guqin: [54, 52],
                fx_proj_bagua: [42, 42],
                fx_proj_tanghulu: [62, 24],
                fx_proj_lotus: [46, 36],
                fx_proj_gourd: [58, 44],
                fx_proj_flying_sword: [64, 24],
                fx_proj_ink_wave: [78, 66],
            };
            const [pw, ph] = sizeMap[customArtKey] ?? [52, 28];
            ArtLoader.applySprite(n, customArtKey, pw, ph);
            return n;
        }
        if (kind === 'arrow') {
            ArtLoader.applySprite(n, 'fx_proj_arrow', 54, 15);
        } else if (kind === 'homing') {
            ArtLoader.applySprite(n, 'fx_proj_flying_sword', 62, 24);
        } else if (kind === 'fire') {
            ArtLoader.applySprite(n, 'fx_proj_fire', 48, 18);
        } else if (kind === 'frost') {
            ArtLoader.applySprite(n, 'fx_proj_frost', 56, 18);
        } else if (kind === 'sword_wave') {
            ArtLoader.applySprite(n, 'fx_slash_jade', 76, 72);
        } else if (kind === 'enemy_sniper') {
            ArtLoader.applySprite(n, 'fx_proj_arrow', 64, 18, () => {
                const sp = n.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = new Color(255, 118, 108, 255);
            });
        } else {
            ArtLoader.applySprite(n, 'fx_enemy_orb', 28, 28, () => {
                if (kind === 'enemy_homing') {
                    const sp = n.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = new Color(138, 224, 255, 255);
                }
            });
        }
        return n;
    }

    private _spawnNextWave(): void {
        const wave = this._pendingWaves.shift();
        if (!wave || wave.length === 0) return;

        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room) return;
        wave.forEach((entry, idx) => {
            const angle = (idx / Math.max(1, wave.length)) * Math.PI * 2 + Math.random() * 0.6;
            const dist = 135 + Math.random() * 175;
            let sx = room.worldX + Math.cos(angle) * dist;
            let sy = room.worldY + Math.sin(angle) * (dist * 0.58);
            if (Math.hypot(sx - this._px, sy - this._py) < 135) {
                sx = room.worldX - (sx - room.worldX) * 0.85;
                sy = room.worldY - (sy - room.worldY) * 0.85;
            }
            sx = Math.max(room.worldX - room.halfW + 70, Math.min(room.worldX + room.halfW - 70, sx));
            sy = Math.max(room.worldY - room.halfH + 62, Math.min(room.worldY + room.halfH - 62, sy));
            // 避开深坑与石墙内部刷怪
            if (room) {
                for (const pit of room.pits) {
                    if (Math.abs(sx - pit.x) < pit.w * 0.5 + 24 && Math.abs(sy - pit.y) < pit.h * 0.5 + 24) {
                        sx = sx >= pit.x ? pit.x + pit.w * 0.5 + 32 : pit.x - pit.w * 0.5 - 32;
                    }
                }
                for (const w of room.walls) {
                    if (Math.abs(sx - w.x) < w.w * 0.5 + 24 && Math.abs(sy - w.y) < w.h * 0.5 + 24) {
                        sy = sy >= w.y ? w.y + w.h * 0.5 + 32 : w.y - w.h * 0.5 - 32;
                    }
                }
            }
            const tgNode = this._uiNode('SpawnCircle', this._fxSpriteLayer);
            tgNode.setPosition(sx, sy, 0);
            tgNode.setScale(0.35, 0.25, 1);
            ArtLoader.applySprite(tgNode, 'fx_magic_circle', entry.elite ? 104 : 84, entry.elite ? 104 : 84);
            let spawnKind: EnemyKind = entry.kind;
            if (room.type === 'boss' && entry.elite && !ENEMY_STATS[entry.kind]?.isBoss) {
                const mbCfg = DataManager.inst.getMiniBossByStage(this._stageNum);
                if (mbCfg && ENEMY_STATS[mbCfg.baseKind as EnemyKind]) {
                    spawnKind = mbCfg.baseKind as EnemyKind;
                }
            }
            this._telegraphs.push({ x: sx, y: sy, kind: spawnKind, elite: !!entry.elite, timer: 0.68, maxTimer: 0.68, node: tgNode });
        });
    }

    private _materializeEnemy(kind: EnemyKind, x: number, y: number, isElite = false): void {
        const stat = ENEMY_STATS[kind] ?? ENEMY_STATS.bamboo_imp;
        const curRoom = this._floorMap?.rooms.get(this._curRoomKey);
        const isStageMiniBoss = isElite && !stat.isBoss && curRoom?.type === 'boss';
        const mbDef = isStageMiniBoss ? DataManager.inst.getMiniBossByStage(this._stageNum) : undefined;

        const hpMult = calcStageHpMult(this._stageNum);
        const eliteMult = isStageMiniBoss
            ? Math.max(2.6, (mbDef?.hpMult ?? 1.2) * 2.35)
            : (isElite && !stat.isBoss ? 2.15 : 1.0);
        // V6：正式 Boss 血量上调至 2.15 倍，避免比小兵还脆！
        const maxHp = Math.max(36, Math.round(stat.baseHp * hpMult * (stat.isBoss ? 2.15 : 1.02) * eliteMult));

        const en = this._uiNode(`Enemy_${this._nextEnemyId}`, this._entityLayer);
        en.setPosition(x, y, 0);

        const sh = this._uiNode('Shadow', en).addComponent(Graphics);
        sh.fillColor = new Color(10, 16, 18, 120);
        const shScale = isStageMiniBoss ? 1.38 : 1.0;
        sh.ellipse(0, -stat.radius * 0.7 * shScale, stat.radius * 0.88 * shScale, stat.radius * 0.36 * shScale);
        sh.fill();

        const effectiveSprite = (mbDef?.artKey && mbDef.artKey.length > 0) ? mbDef.artKey : stat.spritePrefix;
        const scaleFactor = isElite && !stat.isBoss ? 1.38 : 1.0;
        const sprH = Math.round((stat.isBoss ? 124 : 68) * scaleFactor);
        const rig = new MonsterRigView(en, kind, stat.archetype, effectiveSprite, !!stat.isBoss, isElite && !stat.isBoss);
        const spNode = rig.bodySpriteHost;

        const hpBarGfx = this._uiNode('HpBar', en).addComponent(Graphics);
        hpBarGfx.node.setPosition(0, sprH * 0.62, 0);
        if (isStageMiniBoss && mbDef) {
            const tagColor = this._stageCfg.subStage === 9
                ? new Color(255, 196, 110, 255)
                : this._stageCfg.subStage === 4
                    ? new Color(255, 228, 138, 255)
                    : new Color(224, 246, 255, 255);
            this._addLabel(en, `★ ${mbDef.title}`, 12, tagColor, 0, sprH * 0.62 + 16, true, 1.5);
        }

        const enemy: ActiveEnemy = {
            id: this._nextEnemyId++,
            kind,
            archetype: stat.archetype,
            name: (() => {
                const mb = (isElite && !stat.isBoss) ? DataManager.inst.getMiniBossByStage(this._stageNum) : undefined;
                if (mb) return mb.affix !== 'none' ? `[${mb.affixLabel}]${mb.title}` : mb.title;
                return (isElite && !stat.isBoss && this._stageNum >= 31)
                    ? `[${ELITE_AFFIX_LABELS[(['iron_armor', 'splitter', 'mana_drain', 'thorns'] as EliteAffixId[])[(this._stageNum + this._nextEnemyId) % 4]]}]${stat.name}`
                    : stat.name;
            })(),
            x,
            y,
            vx: 0,
            vy: 0,
            hp: maxHp,
            maxHp,
            shieldHp: 0,
            speed: stat.speed * (stat.isBoss ? 0.92 : 0.96),
            radius: stat.isBoss ? 34 : 21,
            isBoss: !!stat.isBoss,
            isElite: isElite && !stat.isBoss,
            eliteTint: (() => {
                if (!isStageMiniBoss) return undefined;
                const sub = this._stageCfg?.subStage ?? 1;
                if (effectiveSprite.startsWith('boss_elite_')) {
                    // X-4 原色精英统领，X-9 压轴统领叠加暗金威压色调
                    return sub === 9 ? new Color(255, 224, 186, 255) : new Color(255, 255, 255, 255);
                }
                // X-1~3 / X-6~8 原型小首领：按小关赋予不同首领变体色调，与普通杂兵一眼区分
                const palette: Record<number, Color> = {
                    1: new Color(255, 232, 188, 255), // 鎏金首领
                    2: new Color(214, 246, 255, 255), // 寒玉首领
                    3: new Color(242, 212, 255, 255), // 紫微首领
                    6: new Color(255, 214, 192, 255), // 赤铜首领
                    7: new Color(198, 255, 224, 255), // 翠灵首领
                    8: new Color(255, 202, 222, 255), // 绯煞首领
                };
                return palette[sub] ?? new Color(255, 238, 198, 255);
            })(),
            skillToggle: 0,
            atkTimer: (isElite ? 0.65 : 0.85) + Math.random() * 0.75,
            windupTimer: 0,
            windupKind: 'none',
            windupAimAngle: 0,
            rushTimer: 0,
            stunTimer: 0,
            blinkHiddenTimer: 0,
            trailTick: 0,
            danmakuPattern: 0,
            bossSkillIdx: 0,
            bossEnraged: false,
            bossPhase: 1,
            affix: (mbDef && mbDef.affix !== 'none')
                ? mbDef.affix
                : (isElite && !stat.isBoss && this._stageNum >= 31)
                    ? (['iron_armor', 'splitter', 'mana_drain', 'thorns'] as EliteAffixId[])[(this._stageNum + this._nextEnemyId) % 4]
                    : 'none',
            flashTimer: 0,
            squashTimer: 0,
            freezeTimer: 0,
            burnTimer: 0,
            burnTick: 0,
            animTimer: 0,
            animFrame: 0,
            facingX: 1,
            node: en,
            spriteNode: spNode,
            rig,
            hpBarGfx,
            spritePrefix: effectiveSprite,
        };
        this._enemies.push(enemy);
        this._drawEnemyHpBar(enemy);
        this._ringBursts.push({ x, y, r: 8, maxR: 44, life: 0.28, maxLife: 0.28, color: new Color(250, 120, 110, 210) });
    }

    private _drawEnemyHpBar(e: ActiveEnemy): void {
        const g = e.hpBarGfx;
        g.clear();
        if (e.isBoss || e.blinkHiddenTimer > 0) return;
        const bw = 42;
        const bh = 6;
        const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
        g.fillColor = new Color(18, 22, 24, 210);
        g.roundRect(-bw / 2, 0, bw, bh, 2);
        g.fill();
        g.fillColor = e.freezeTimer > 0 ? new Color(103, 232, 249, 250) : new Color(238, 76, 76, 250);
        g.roundRect(-bw / 2 + 1, 1, Math.max(0, (bw - 2) * ratio), bh - 2, 1.5);
        g.fill();
        if (e.shieldHp > 0) {
            g.strokeColor = new Color(108, 214, 255, 245);
            g.lineWidth = 1.6;
            g.roundRect(-bw / 2 - 1, -1, bw + 2, bh + 2, 2.5);
            g.stroke();
        }
    }

    private _onKeyDown(e: EventKeyboard): void {
        if (!this._isOpen) return;
        this._keys.add(e.keyCode);
        if (this._modalOpen) return;
        if (e.keyCode === KeyCode.KEY_K || e.keyCode === KeyCode.SHIFT_LEFT) {
            this._queueDodge();
        } else if (e.keyCode === KeyCode.KEY_Q) {
            this._switchWeapon();
        } else if (e.keyCode === KeyCode.KEY_E) {
            this._tryInteract();
        } else if (e.keyCode === KeyCode.DIGIT_1) {
            this._usePortableSlot(0);
        } else if (e.keyCode === KeyCode.DIGIT_2) {
            this._usePortableSlot(1);
        } else if (e.keyCode === KeyCode.DIGIT_3) {
            this._usePortableSlot(2);
        }
    }

    private _onKeyUp(e: EventKeyboard): void {
        this._keys.delete(e.keyCode);
    }

    private _onMouseMove(e: EventMouse): void {
        if (!this._isOpen || this._modalOpen) return;
        const loc = e.getUILocation();
        this._mouseScreenX = loc.x - SCREEN_W * 0.5;
        this._mouseScreenY = loc.y - SCREEN_H * 0.5;
        this._mouseAimX = this._mouseScreenX + this._camX;
        this._mouseAimY = this._mouseScreenY + this._camY;
        this._mouseAimTimer = 2.6;
    }

    private _onMouseDown(e: EventMouse): void {
        if (!this._isOpen || this._modalOpen) return;
        const loc = e.getUILocation();
        this._mouseScreenX = loc.x - SCREEN_W * 0.5;
        this._mouseScreenY = loc.y - SCREEN_H * 0.5;
        this._mouseAimX = this._mouseScreenX + this._camX;
        this._mouseAimY = this._mouseScreenY + this._camY;
        this._mouseAimTimer = 2.6;
        if (e.getButton() === EventMouse.BUTTON_LEFT) {
            if (this._mouseScreenX > 190 && (this._mouseScreenY > 275 || this._mouseScreenY < -90)) return;
            this._attackHeld = true;
        } else if (e.getButton() === EventMouse.BUTTON_RIGHT) {
            this._queueDodge();
        }
    }

    private _onMouseUp(e: EventMouse): void {
        if (e.getButton() === EventMouse.BUTTON_LEFT) {
            this._attackHeld = false;
        }
    }

    private _switchWeapon(): void {
        if (this._modalOpen) return;
        if (!this._weapons[1]) {
            this._spawnFloatText(this._px, this._py + 38, '副武器槽未激活 · 宝箱或神兵工坊获取第2把神兵', new Color(212, 218, 222, 240), 13);
            return;
        }
        this._activeWeaponIdx = this._activeWeaponIdx === 0 ? 1 : 0;
        this._comboStep = 0;
        this._syncHeldWeaponSprite();
        this._refreshHud();
        const cur = this._getActiveWeapon();
        this._spawnFloatText(this._px, this._py + 38, getWeaponDisplayName(cur), new Color(252, 232, 152, 255), 14);
    }

    private _queueDodge(): void {
        if (this._modalOpen) return;
        this._dodgeBuffer = 0.14;
    }

    private _executeDodge(): void {
        let dx = this._joyDir.x;
        let dy = this._joyDir.y;
        if (this._keys.has(KeyCode.KEY_A) || this._keys.has(KeyCode.ARROW_LEFT)) dx -= 1;
        if (this._keys.has(KeyCode.KEY_D) || this._keys.has(KeyCode.ARROW_RIGHT)) dx += 1;
        if (this._keys.has(KeyCode.KEY_W) || this._keys.has(KeyCode.ARROW_UP)) dy += 1;
        if (this._keys.has(KeyCode.KEY_S) || this._keys.has(KeyCode.ARROW_DOWN)) dy -= 1;
        const len = Math.hypot(dx, dy);
        if (len > 0.05) {
            this._dodgeDir.set(dx / len, dy / len);
        } else {
            this._dodgeDir.set(Math.cos(this._aimAngle), Math.sin(this._aimAngle));
        }
        // 翻滚瞬间同步人物朝向，彻底告别翻完身面朝反方向的僵硬感
        if (Math.abs(this._dodgeDir.x) > 0.08) {
            this._facingX = this._dodgeDir.x < 0 ? -1 : 1;
        }
        this._dodgeTimer = 0.23;
        this._invulnTimer = Math.max(this._invulnTimer, 0.30);
        this._dodgeCd = 0.86;
        this._dodgeBuffer = 0;
        AudioManager.inst.playSfx('dodge');
    }

    private _getActiveWeapon(): WeaponInstance {
        return this._weapons[this._activeWeaponIdx] ?? this._weapons[0];
    }

    private _findNearestEnemy(maxRange: number): ActiveEnemy | null {
        let best: ActiveEnemy | null = null;
        let bestD = maxRange;
        for (const e of this._enemies) {
            if (e.hp <= 0 || e.blinkHiddenTimer > 0) continue;
            const d = Math.hypot(e.x - this._px, e.y - this._py);
            if (d < bestD) {
                bestD = d;
                best = e;
            }
        }
        return best;
    }

    private _performAttack(): void {
        const inst = this._getActiveWeapon();
        const def = getWeaponDef(inst.id);
        const lowMana = def.energyCost > 0 && this._energy < def.energyCost;

        if (!lowMana) {
            this._energy -= def.energyCost;
            this._atkCd = def.cooldown;
        } else {
            // V5：灵力不足时不再卡手拦截，也不硬编码提示“青竹剑”！自动转为弱化基础普攻
            this._atkCd = Math.max(0.24, def.cooldown * 1.12);
            if (this._lowManaTipCd <= 0) {
                this._lowManaTipCd = 2.2;
                this._spawnFloatText(this._px, this._py + 38, '灵力透支 · 弱化攻击中', new Color(162, 218, 255, 240), 13);
            }
        }
        this._weaponRecoil = 1.0;

        // 攻击瞬间同步左右朝向
        const aimCos = Math.cos(this._aimAngle);
        if (Math.abs(aimCos) > 0.05) this._facingX = aimCos < 0 ? -1 : 1;

        const rawBaseDmg = getWeaponDamage(inst, this._buffs.dmgMult);
        const baseDmg = lowMana ? Math.max(3, Math.round(rawBaseDmg * 0.45)) : rawBaseDmg;
        const critRate = lowMana ? 0.06 : getWeaponCrit(inst, this._buffs.critBonus);
        const rollCrit = (): [number, boolean] => {
            const isCrit = Math.random() < critRate;
            return [isCrit ? Math.round(baseDmg * 1.85) : baseDmg, isCrit];
        };

        const mainColor = lowMana ? new Color(172, 206, 224, 230) : hexToColor(def.colorHex, 255);
        const accentColor = hexToColor(def.accentHex, 255);

        if (def.kind === 'melee') {
            this._comboStep = (this._comboStep + 1) % 3;
            this._meleeSwingTimer = 0.22;
            this._meleeSwingSign = this._meleeSwingSign === 1 ? -1 : 1;
            const isFinisher = !lowMana && this._comboStep === 0;
            const slashR = (def.range + this._buffs.meleeRangeBonus) * (isFinisher ? 1.18 : 1.0);
            const span = isFinisher ? 2.45 : 1.95;
            const deg = (this._aimAngle * 180) / Math.PI;
            const slashSize = Math.round(slashR * 1.48);
            this._spawnSpriteFx(
                'fx_slash_jade',
                this._px + Math.cos(this._aimAngle) * 28,
                this._py + Math.sin(this._aimAngle) * 28,
                slashSize,
                slashSize,
                deg,
                0.20,
                0.78,
                isFinisher ? 1.24 : 1.08,
                this._meleeSwingSign * 110,
                isFinisher ? new Color(150, 255, 232, 255) : mainColor,
                this._meleeSwingSign < 0
            );
            AudioManager.inst.playSfx(this._getWeaponAttackSfx(def));

            let slashedCount = 0;
            this._projectiles = this._projectiles.filter((p) => {
                if (p.fromPlayer) return true;
                const d = Math.hypot(p.x - this._px, p.y - this._py);
                if (d > slashR + 14) return true;
                const ang = Math.atan2(p.y - this._py, p.x - this._px);
                let diff = ang - this._aimAngle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                if (Math.abs(diff) <= span * 0.62) {
                    if (p.node?.isValid) p.node.destroy();
                    slashedCount++;
                    this._emitParticles(p.x, p.y, 6, mainColor, 160);
                    return false;
                }
                return true;
            });
            if (slashedCount > 0) {
                this._spawnFloatText(this._px, this._py + 42, `劈弹×${slashedCount}`, new Color(130, 252, 224, 255), 14);
            }

            let meleeHitAny = false;
            for (const e of this._enemies) {
                if (e.hp <= 0 || e.blinkHiddenTimer > 0) continue;
                const d = Math.hypot(e.x - this._px, e.y - this._py);
                if (d > slashR + e.radius) continue;
                const ang = Math.atan2(e.y - this._py, e.x - this._px);
                let diff = ang - this._aimAngle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                if (Math.abs(diff) <= span * 0.62) {
                    meleeHitAny = true;
                    const [dmg, isCrit] = rollCrit();
                    this._damageEnemy(e, isFinisher ? Math.round(dmg * 1.35) : dmg, isCrit, Math.cos(ang) * 190, Math.sin(ang) * 190, this._px);
                }
            }
            if (!lowMana && meleeHitAny && this._buffs.splashLevel > 0) {
                this._triggerWeaponSplash(
                    this._px + Math.cos(this._aimAngle) * (slashR * 0.65),
                    this._py + Math.sin(this._aimAngle) * (slashR * 0.65),
                    baseDmg, mainColor
                );
            }
            this._damageCratesInRadius(this._px + Math.cos(this._aimAngle) * 55, this._py + Math.sin(this._aimAngle) * 55, slashR * 0.72, baseDmg);

            if (isFinisher) {
                const [dmg, isCrit] = rollCrit();
                const swx = this._px + Math.cos(this._aimAngle) * 28;
                const swy = this._py + Math.sin(this._aimAngle) * 28;
                this._projectiles.push({
                    fromPlayer: true,
                    kind: 'sword_wave',
                    node: this._createProjNode('sword_wave', swx, swy, (this._aimAngle * 180) / Math.PI, def.id === 'ink_judge_brush' ? 'fx_proj_ink_wave' : undefined),
                    x: swx,
                    y: swy,
                    vx: Math.cos(this._aimAngle) * def.projSpeed,
                    vy: Math.sin(this._aimAngle) * def.projSpeed,
                    damage: Math.round(dmg * 1.2),
                    isCrit,
                    radius: 26,
                    life: 0.58,
                    maxLife: 0.58,
                    pierceLeft: 6 + this._buffs.pierceBonus,
                    bounceLeft: this._buffs.bounceCount,
                    color: mainColor,
                    accent: accentColor,
                    trail: [],
                    hitIds: new Set(),
                });
            }
            return;
        }

        if (def.kind === 'lightning' && !lowMana) {
            AudioManager.inst.playSfx(this._getWeaponAttackSfx(def));
            this._triggerShake(0.10, 4.0);
            const maxJumps = def.burstCount + this._buffs.extraShot + this._buffs.bounceCount;
            const visited = new Set<number>();
            let curX = this._px + Math.cos(this._aimAngle) * 28;
            let curY = this._py + Math.sin(this._aimAngle) * 28;

            let hitAny = false;
            for (let j = 0; j < maxJumps; j++) {
                let target: ActiveEnemy | null = null;
                let bestD = j === 0 ? def.range : 275;
                for (const e of this._enemies) {
                    if (e.hp <= 0 || e.blinkHiddenTimer > 0 || visited.has(e.id)) continue;
                    const d = Math.hypot(e.x - curX, e.y - curY);
                    if (d < bestD) { bestD = d; target = e; }
                }
                if (!target) break;
                hitAny = true;
                visited.add(target.id);
                this._spawnLightningBolt(curX, curY, target.x, target.y, mainColor);
                const [dmg, isCrit] = rollCrit();
                this._damageEnemy(target, Math.round(dmg * (j === 0 ? 1.0 : 0.84)), isCrit, 0, 0, curX);
                this._ringBursts.push({ x: target.x, y: target.y, r: 8, maxR: 38, life: 0.20, maxLife: 0.20, color: accentColor });
                if (this._buffs.splashLevel > 0) {
                    this._triggerWeaponSplash(target.x, target.y, dmg, mainColor, target.id);
                }
                curX = target.x;
                curY = target.y;
            }
            if (!hitAny) {
                let rayX = curX;
                let rayY = curY;
                let rvx = Math.cos(this._aimAngle);
                let rvy = Math.sin(this._aimAngle);
                const segsLeft = 1 + Math.min(2, this._buffs.bounceCount);
                for (let seg = 0; seg < segsLeft; seg++) {
                    let endX = rayX;
                    let endY = rayY;
                    let hitWall = false;
                    const stepSz = 14;
                    const maxSteps = Math.floor(260 / stepSz);
                    for (let st = 1; st <= maxSteps; st++) {
                        const nx = rayX + rvx * stepSz * st;
                        const ny = rayY + rvy * stepSz * st;
                        if (!this._isPointWalkable(nx, ny, 6)) {
                            hitWall = true;
                            if (!this._isPointWalkable(nx, endY, 6)) rvx = -rvx;
                            if (!this._isPointWalkable(endX, ny, 6)) rvy = -rvy;
                            break;
                        }
                        endX = nx;
                        endY = ny;
                    }
                    this._spawnLightningBolt(rayX, rayY, endX, endY, mainColor);
                    this._damageCratesInRadius(endX, endY, 64, baseDmg);
                    if (this._buffs.splashLevel > 0) {
                        this._triggerWeaponSplash(endX, endY, baseDmg, mainColor);
                    }
                    if (!hitWall) break;
                    AudioManager.inst.playSfx('ricochet');
                    this._emitParticles(endX, endY, 5, accentColor, 140);
                    rayX = endX;
                    rayY = endY;
                }
            }
            return;
        }

        AudioManager.inst.playSfx(lowMana ? 'shoot' : this._getWeaponAttackSfx(def));
        if (!lowMana && def.kind === 'shotgun') this._triggerShake(0.08, 3.2);
        const count = lowMana ? 1 : (def.burstCount + this._buffs.extraShot);
        const spreadRad = lowMana ? 0 : (def.spreadDeg * Math.PI) / 180;
        const muzzleX = this._px + Math.cos(this._aimAngle) * 30;
        const muzzleY = this._py + Math.sin(this._aimAngle) * 30;
        const muzzleCol = !lowMana && def.id === 'popcorn_cannon'
            ? new Color(255, 250, 218, 255)
            : !lowMana && def.id === 'drunken_gourd'
                ? new Color(138, 240, 198, 255)
                : accentColor;
        this._emitParticles(muzzleX, muzzleY, !lowMana && def.kind === 'shotgun' ? 8 : 4, muzzleCol, 150);

        const speedMult = this._buffs.pierceBonus > 0 ? (1 + 0.15 * Math.min(2, this._buffs.pierceBonus)) : 1;
        const projSpd = Math.max(460, def.projSpeed || 640) * speedMult;
        const projRange = def.range || 480;

        for (let i = 0; i < count; i++) {
            const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
            const jitter = lowMana ? 0 : (Math.random() - 0.5) * 0.05;
            const ang = this._aimAngle + frac * spreadRad + jitter;
            const [dmg, isCrit] = rollCrit();
            const projKind =
                lowMana ? 'arrow' :
                def.kind === 'shotgun' ? 'fire' :
                def.kind === 'frost' ? 'frost' :
                def.kind === 'homing' ? 'homing' : 'arrow';
            const life = projRange / Math.max(120, projSpd);
            const basePierce = projKind === 'frost' ? 3 : projKind === 'homing' ? 2 : 1;

            const customProjArt = lowMana ? undefined : (
                def.id === 'popcorn_cannon' ? 'fx_proj_popcorn' :
                def.id === 'fuxi_guqin' ? 'fx_proj_guqin' :
                def.id === 'bagua_chakram' ? 'fx_proj_bagua' :
                def.id === 'tanghulu_repeater' ? 'fx_proj_tanghulu' :
                def.id === 'lotus_cannon' ? 'fx_proj_lotus' :
                def.id === 'drunken_gourd' ? 'fx_proj_gourd' :
                def.id === 'spirit_blade_box' ? 'fx_proj_flying_sword' : undefined
            );
            const spinSpeed = lowMana ? 0 : (
                def.id === 'bagua_chakram' ? 620 :
                def.id === 'popcorn_cannon' ? 240 :
                def.id === 'lotus_cannon' ? 160 : 0
            );

            this._projectiles.push({
                fromPlayer: true,
                kind: projKind,
                spinSpeed,
                weaponId: lowMana ? undefined : def.id,
                node: this._createProjNode(projKind, muzzleX, muzzleY, (ang * 180) / Math.PI, customProjArt),
                x: muzzleX,
                y: muzzleY,
                vx: Math.cos(ang) * projSpd,
                vy: Math.sin(ang) * projSpd,
                damage: dmg,
                isCrit,
                radius: projKind === 'frost' ? 11 : projKind === 'fire' ? 10 : 9,
                life,
                maxLife: life,
                pierceLeft: lowMana ? 1 : (basePierce + this._buffs.pierceBonus),
                bounceLeft: lowMana ? 0 : this._buffs.bounceCount,
                color: !lowMana && def.id === 'popcorn_cannon'
                    ? new Color(255, 248, 212, 255)
                    : !lowMana && def.id === 'drunken_gourd'
                        ? new Color(128, 232, 194, 255)
                        : mainColor,
                accent: accentColor,
                trail: [{ x: muzzleX, y: muzzleY }],
                hitIds: new Set(),
            });
        }
    }
    private _spawnLightningBolt(x1: number, y1: number, x2: number, y2: number, color: Color): void {
        const segs = 6;
        const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        for (let i = 1; i < segs; i++) {
            const t = i / segs;
            const off = (Math.random() - 0.5) * 34;
            pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
        }
        pts.push({ x: x2, y: y2 });
        this._lightningBolts.push({ pts, life: 0.20, maxLife: 0.20, color });
    }

    private _emitParticles(x: number, y: number, count: number, color: Color, speed: number): void {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = speed * (0.4 + Math.random() * 0.8);
            this._particles.push({
                x,
                y,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp,
                r: 2.5 + Math.random() * 3.2,
                life: 0.24 + Math.random() * 0.22,
                maxLife: 0.46,
                color,
            });
        }
    }

    private _spawnFloatText(x: number, y: number, text: string, color: Color, fontSize = 16): void {
        const n = this._uiNode('FT', this._floatTextLayer);
        n.setPosition(x + (Math.random() - 0.5) * 18, y, 0);
        const lbl = n.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = fontSize;
        lbl.lineHeight = fontSize + 4;
        lbl.isBold = true;
        lbl.color = color;
        const ol = n.addComponent(LabelOutline);
        ol.color = new Color(12, 16, 18, 240);
        ol.width = 2;
        this._floatTexts.push({ node: n, lbl, x: n.position.x, y, vy: 52, life: 0.68, maxLife: 0.68 });
    }

    private _triggerShake(duration: number, intensity: number): void {
        this._shakeTime = Math.max(this._shakeTime, duration);
        this._shakeIntensity = Math.max(this._shakeIntensity, intensity);
    }

    private _damageEnemy(e: ActiveEnemy, dmg: number, isCrit: boolean, kbX: number, kbY: number, hitFromX: number): void {
        if (e.hp <= 0 || e.blinkHiddenTimer > 0) return;

        // 重甲盾卫正面举盾格挡（非硬直期间正面受击减伤 68%）
        let finalDmg = dmg;
        if (e.archetype === 'shield' && e.stunTimer <= 0 && !e.isBoss) {
            const hitFromFront = (hitFromX - e.x) * e.facingX > 0;
            if (hitFromFront) {
                finalDmg = Math.max(1, Math.round(dmg * 0.32));
                this._emitParticles(e.x + e.facingX * 16, e.y, 6, new Color(142, 214, 255, 255), 140);
                this._spawnFloatText(e.x, e.y + 34, `格挡 -${finalDmg}`, new Color(156, 218, 255, 255), 13);
            }
        }

        // 召唤师赋予的临时灵盾优先吸收伤害
        if (e.shieldHp > 0) {
            const abs = Math.min(e.shieldHp, finalDmg);
            e.shieldHp -= abs;
            finalDmg -= abs;
        }

        if (finalDmg > 0) {
            e.hp -= finalDmg;
            if (!(e.archetype === 'shield' && e.stunTimer <= 0 && (hitFromX - e.x) * e.facingX > 0)) {
                this._spawnFloatText(
                    e.x,
                    e.y + 28,
                    isCrit ? `暴击 -${finalDmg}` : `-${finalDmg}`,
                    isCrit ? new Color(255, 216, 78, 255) : new Color(255, 250, 242, 255),
                    isCrit ? 20 : 15
                );
            }
        }

        e.flashTimer = 0.11;
        e.squashTimer = 0.14;
        if (!e.isBoss) {
            const kbMult = e.isElite ? 0.25 : 1.0;
            e.vx += kbX * kbMult;
            e.vy += kbY * kbMult;
        }
        this._drawEnemyHpBar(e);
        this._spawnSpriteFx(
            'fx_burst_explosion', e.x, e.y,
            isCrit ? 76 : 48, isCrit ? 76 : 48,
            Math.random() * 360, 0.18, 0.55, isCrit ? 1.25 : 0.95, 90,
            isCrit ? new Color(255, 225, 110, 255) : new Color(255, 244, 220, 220)
        );
        if (isCrit) {
            this._triggerShake(0.08, 3.4);
            this._hitStopTimer = Math.max(this._hitStopTimer, 0.028);
        }

        // V3 第四期：31 关起精英词缀对冲（霸体铁甲非暴击减伤 45%，反伤荆棘近距反伤）
        if (e.affix === 'iron_armor' && !isCrit && e.hp > 0) {
            const refund = Math.floor(dmg * 0.45);
            if (refund > 0) e.hp = Math.min(e.maxHp, e.hp + refund);
        }
        if (e.affix === 'thorns' && Math.hypot(this._px - e.x, this._py - e.y) < 115 && Math.random() < 0.28) {
            this._damagePlayer(1);
            this._spawnFloatText(this._px, this._py + 44, '荆棘反伤!', new Color(235, 132, 255, 255), 14);
        }

        // V6：90 场守关小首领半血狂暴变招（移速+16%、攻速+25%、爆发 8 向环形弹幕）
        if (!e.isBoss && e.isElite && !e.bossEnraged && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
            const curRm = this._floorMap?.rooms.get(this._curRoomKey);
            if (curRm?.type === 'boss') {
                e.bossEnraged = true;
                e.speed *= 1.16;
                this._triggerShake(0.16, 5.0);
                this._ringBursts.push({ x: e.x, y: e.y, r: 12, maxR: 112, life: 0.34, maxLife: 0.34, color: new Color(255, 168, 76, 240) });
                this._spawnFloatText(e.x, e.y + 46, `${e.name} · 半血狂暴！`, new Color(255, 188, 92, 255), 17);
                for (let k = 0; k < 8; k++) {
                    const a = (k / 8) * Math.PI * 2;
                    this._spawnEnemyBullet(e.x, e.y, a, 250, 1, new Color(255, 146, 86, 255), 'enemy_orb');
                }
            }
        }

        // V3 第四期：大 Boss 三阶段演进（66% 进入二阶狂暴，33% 进入三阶终极觉醒）
        if (e.isBoss && e.bossPhase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.66) {
            e.bossPhase = 2;
            e.bossEnraged = true;
            e.speed *= 1.18;
            this._triggerShake(0.24, 7.2);
            this._ringBursts.push({ x: e.x, y: e.y, r: 16, maxR: 140, life: 0.42, maxLife: 0.42, color: new Color(255, 132, 72, 245) });
            AudioManager.inst.playSfx('boss_roar');
            this._spawnFloatText(e.x, e.y + 56, '二阶段·灵压暴走！', new Color(255, 152, 88, 255), 22);
        } else if (e.isBoss && e.bossPhase === 2 && e.hp > 0 && e.hp <= e.maxHp * 0.33) {
            e.bossPhase = 3;
            e.speed *= 1.16;
            this._triggerShake(0.32, 9.5);
            this._ringBursts.push({ x: e.x, y: e.y, r: 20, maxR: 185, life: 0.52, maxLife: 0.52, color: new Color(255, 58, 72, 255) });
            AudioManager.inst.playSfx('boss_roar');
            this._spawnFloatText(e.x, e.y + 64, '三阶段·终极觉醒！', new Color(255, 86, 98, 255), 24);
            for (let k = 0; k < 12; k++) {
                const a = (k / 12) * Math.PI * 2;
                this._spawnEnemyBullet(e.x, e.y, a, 260, 1, new Color(255, 92, 118, 255), 'enemy_orb');
            }
        }

        if (e.hp <= 0) {
            this._onEnemyKilled(e);
        }
    }

    private _onEnemyKilled(e: ActiveEnemy): void {
        AudioManager.inst.playSfx(e.isBoss ? 'boss_victory' : 'hit');
        this._triggerShake(e.isBoss ? 0.28 : 0.10, e.isBoss ? 9 : 3.5);
        this._emitParticles(e.x, e.y, e.isBoss ? 26 : 12, new Color(142, 245, 216, 255), 220);
        this._hitStopTimer = Math.max(this._hitStopTimer, e.isBoss ? 0.08 : 0.025);
        this._spawnSpriteFx('fx_burst_explosion', e.x, e.y, e.isBoss ? 185 : 96, e.isBoss ? 185 : 96, Math.random() * 360, 0.30, 0.45, 1.35, 120);

        const goldCount = e.isBoss ? 8 : e.isElite ? 5 : 2;
        for (let i = 0; i < goldCount; i++) this._spawnDrop('gold', e.x, e.y, e.isBoss ? 5 : 3);
        const energyCount = e.isBoss ? 6 : 2;
        for (let i = 0; i < energyCount; i++) this._spawnDrop('energy', e.x, e.y, 10 + this._buffs.killEnergyBonus);
        if (e.isBoss || e.isElite || Math.random() < 0.26) this._spawnDrop('iron', e.x, e.y, e.isBoss ? 4 : e.isElite ? 2 : 1);
        if (e.isBoss || Math.random() < 0.12) this._spawnDrop('heal', e.x, e.y, 2);
        if (e.isElite && !e.isBoss) {
            const mb = DataManager.inst.getMiniBossByStage(this._stageNum);
            if (mb) CodexSystem.inst.unlock('bosses', mb.id, 1);
        }
        if (e.kind === 'bomb_ember' || e.kind === 'spark_orb' || e.kind === 'clock_bomb') {
            this._triggerBomberBlast(e);
        }
        if (e.isBoss) {
            CodexSystem.inst.unlock('bosses', e.kind, 1);
            const app = GameApp.inst;
            if (app?.ready) {
                if (this._activeFestReward && this._activeFestReward.bossKind === e.kind) {
                    const fr = this._activeFestReward;
                    this._activeFestReward = null;
                    app.addItem(fr.dropSeedId, 1);
                    app.addItem(fr.dropDecorId, 1);
                    app.addGold(fr.rewardGold);
                    app.persist(`fest_win_${fr.bossKind}`);
                    this._showBanner(`🎉 击败 ${fr.title}！获限定种子 + DIY装扮 + ${fr.rewardGold}金币！`);
                } else if (this._stageCfg.subStage === 10) {
                    app.addItem('accel_spirit_spring', 1);
                } else if (Math.random() < 0.35) {
                    app.addItem('accel_spring_dew', 1);
                }
            }
        }
        if (e.affix === 'splitter' && this._enemies.length < 10) {
            this._materializeEnemy(e.kind, e.x + 28, e.y + 18, false);
            this._materializeEnemy(e.kind, e.x - 28, e.y - 18, false);
            this._spawnFloatText(e.x, e.y + 38, '妖傀分裂!', new Color(180, 255, 160, 255), 15);
        }

        if (e.node?.isValid) e.node.destroy();
    }

    private _spawnDrop(kind: DropOrb['kind'], x: number, y: number, amount: number): void {
        const a = Math.random() * Math.PI * 2;
        const sp = 75 + Math.random() * 95;
        const n = this._uiNode(`Drop_${kind}`, this._dropLayer);
        n.setPosition(x, y, 0);
        const sh = this._uiNode('Shadow', n).addComponent(Graphics);
        sh.fillColor = new Color(10, 16, 18, 110);
        sh.ellipse(0, -10, 10, 4.5);
        sh.fill();
        const artKey = kind === 'gold' ? 'drop_gold' : kind === 'energy' ? 'drop_energy' : kind === 'heal' ? 'drop_heal' : 'drop_iron';
        const sz = kind === 'energy' ? 24 : 28;
        ArtLoader.applySprite(n, artKey, sz, sz);
        this._drops.push({
            kind,
            node: n,
            x,
            y,
            z: 8,
            vz: 145 + Math.random() * 65,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            amount,
            life: 20,
        });
    }

    private _damageCratesInRadius(cx: number, cy: number, radius: number, dmg: number): void {
        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room) return;
        this._damageBiomeMechanicsInRadius(room, cx, cy, radius, dmg);
        room.crates.forEach((c, idx) => {
            if (c.broken) return;
            if (Math.hypot(c.x - cx, c.y - cy) <= radius + 24) {
                c.hp -= dmg;
                this._emitParticles(c.x, c.y, 5, new Color(235, 195, 130, 255), 120);
                if (c.hp <= 0) {
                    c.broken = true;
                    const entry = this._crateNodes.find((cn) => cn.crateIdx === idx);
                    if (entry?.node?.isValid) entry.node.destroy();
                    if (c.kind === 'barrel') {
                        AudioManager.inst.playSfx('boom');
                        this._triggerShake(0.22, 8.5);
                        this._spawnSpriteFx('fx_burst_explosion', c.x, c.y, 195, 195, Math.random() * 360, 0.36, 0.40, 1.38, 110);
                        this._emitParticles(c.x, c.y, 22, new Color(255, 168, 72, 255), 260);
                        for (const e of this._enemies) {
                            if (e.hp > 0 && Math.hypot(e.x - c.x, e.y - c.y) <= 145) {
                                this._damageEnemy(e, Math.round(45 * this._buffs.dmgMult), true, 0, 0, c.x);
                            }
                        }
                    } else {
                        this._spawnDrop('energy', c.x, c.y, 12);
                        this._spawnDrop('gold', c.x, c.y, 4);
                    }
                }
            }
        });
    }

    private _damagePlayer(amount: number): void {
        if (this._godMode) return;
        if (this._invulnTimer > 0) return;
        this._invulnTimer = 0.72;
        this._shieldRegenDelay = 5.8;
        this._triggerShake(0.16, 6.5);
        AudioManager.inst.playSfx('hit');

        let rem = amount;
        if (this._shield > 0) {
            const absorbed = Math.min(this._shield, rem);
            this._shield -= absorbed;
            rem -= absorbed;
            this._spawnFloatText(this._px, this._py + 36, `护盾 -${absorbed}`, new Color(138, 206, 255, 255), 16);
            this._ringBursts.push({ x: this._px, y: this._py, r: 10, maxR: 46, life: 0.25, maxLife: 0.25, color: new Color(120, 198, 255, 225) });
        }
        if (rem > 0) {
            this._hp = Math.max(0, this._hp - rem);
            this._spawnFloatText(this._px, this._py + 52, `-${rem}`, new Color(255, 92, 92, 255), 19);
        }
        this._refreshHud();

        if (this._enemies.some((en) => en.hp > 0 && en.affix === 'mana_drain' && Math.hypot(en.x - this._px, en.y - this._py) < 220)) {
            this._energy = Math.max(0, this._energy - 18);
            this._spawnFloatText(this._px, this._py + 66, '吸灵 -18蓝', new Color(148, 196, 255, 255), 14);
        }
        if (this._hp <= 0) {
            AudioManager.inst.playSfx('player_down');
            if (AdService.inst.canShow('ad_dungeon_revive').ok) {
                this._showAdReviveModal();
            } else {
                this._showRunEndModal(false);
            }
        }
    }

    protected update(dt: number): void {
        if (!this._isOpen) return;
        const clampedDt = Math.min(0.05, dt);
        this._fxTime += clampedDt;

        if (this._bannerTimer > 0) {
            this._bannerTimer -= clampedDt;
            if (this._bannerTimer <= 0) this._bannerNode.active = false;
        }

        if (this._modalOpen) return;
        if (this._hitStopTimer > 0) { this._hitStopTimer -= clampedDt; return; }

        const lookX = this._mouseAimTimer > 0 ? Math.max(-68, Math.min(68, this._mouseScreenX * 0.10)) : 0;
        const lookY = this._mouseAimTimer > 0 ? Math.max(-42, Math.min(42, this._mouseScreenY * 0.10)) : 0;
        let targetCamX = this._px + lookX;
        let targetCamY = this._py + lookY;
        // 房内防黑边软限位：在房间内部战斗/走动时尽量居中当前房，避免屏幕半边露出大片虚空黑边
        const camRoom = this._floorMap?.rooms.get(this._curRoomKey);
        if (camRoom) {
            const insideRoom = Math.abs(this._px - camRoom.worldX) <= camRoom.halfW - 12 &&
                Math.abs(this._py - camRoom.worldY) <= camRoom.halfH - 12;
            if (insideRoom || !camRoom.cleared) {
                const maxOffX = Math.max(24, camRoom.halfW - 430);
                const maxOffY = Math.max(16, camRoom.halfH - 220);
                targetCamX = Math.max(camRoom.worldX - maxOffX, Math.min(camRoom.worldX + maxOffX, targetCamX));
                targetCamY = Math.max(camRoom.worldY - maxOffY, Math.min(camRoom.worldY + maxOffY, targetCamY));
            }
        }
        const camLerp = Math.min(1, clampedDt * 8.2);
        this._camX += (targetCamX - this._camX) * camLerp;
        this._camY += (targetCamY - this._camY) * camLerp;
        if (this._mouseAimTimer > 0) {
            this._mouseAimX = this._mouseScreenX + this._camX;
            this._mouseAimY = this._mouseScreenY + this._camY;
        }
        let shakeX = 0;
        let shakeY = 0;
        if (this._shakeTime > 0) {
            this._shakeTime -= clampedDt;
            const s = this._shakeIntensity * Math.max(0, this._shakeTime * 4);
            shakeX = (Math.random() - 0.5) * s * 2;
            shakeY = (Math.random() - 0.5) * s * 2;
        }
        this._worldLayer.setPosition(-this._camX + shakeX, -this._camY + shakeY, 0);

        this._stepPlayer(clampedDt);
        this._stepTelegraphs(clampedDt);
        this._stepEnemies(clampedDt);
        this._stepHazards(clampedDt);
        this._stepBiomeMechanics(clampedDt);
        this._stepCloudFogs(clampedDt);
        this._stepProjectiles(clampedDt);
        this._stepDropsAndFx(clampedDt);
        this._checkRoomClearAndDoors();
        this._renderDynamicFx();
        this._refreshHud();
    }

    private _stepPlayer(dt: number): void {
        this._tickPortableBag(dt);
        if (this._atkCd > 0) this._atkCd -= dt;
        if (this._lowManaTipCd > 0) this._lowManaTipCd = Math.max(0, this._lowManaTipCd - dt);
        if (this._dodgeCd > 0) this._dodgeCd -= dt;
        if (this._dodgeBuffer > 0) this._dodgeBuffer -= dt;
        if (this._invulnTimer > 0) this._invulnTimer -= dt;
        if (this._doorCooldown > 0) this._doorCooldown -= dt;
        if (this._mouseAimTimer > 0) this._mouseAimTimer -= dt;
        if (this._weaponRecoil > 0) this._weaponRecoil = Math.max(0, this._weaponRecoil - dt * 6);
        if (this._meleeSwingTimer > 0) this._meleeSwingTimer = Math.max(0, this._meleeSwingTimer - dt);

        // 翻滚输入缓冲生效
        if (this._dodgeBuffer > 0 && this._dodgeCd <= 0) {
            this._executeDodge();
        }

        // 脱战护盾自动回复
        if (this._shield < this._maxShield) {
            if (this._shieldRegenDelay > 0) {
                this._shieldRegenDelay -= dt;
            } else {
                this._shieldRegenTick += dt;
                if (this._shieldRegenTick >= 0.65) {
                    this._shieldRegenTick = 0;
                    this._shield = Math.min(this._maxShield, this._shield + 1);
                    this._ringBursts.push({ x: this._px, y: this._py, r: 8, maxR: 34, life: 0.24, maxLife: 0.24, color: new Color(110, 198, 255, 190) });
                }
            }
        }

        let vx = this._joyDir.x;
        let vy = this._joyDir.y;
        if (this._keys.has(KeyCode.KEY_A) || this._keys.has(KeyCode.ARROW_LEFT)) vx -= 1;
        if (this._keys.has(KeyCode.KEY_D) || this._keys.has(KeyCode.ARROW_RIGHT)) vx += 1;
        if (this._keys.has(KeyCode.KEY_W) || this._keys.has(KeyCode.ARROW_UP)) vy += 1;
        if (this._keys.has(KeyCode.KEY_S) || this._keys.has(KeyCode.ARROW_DOWN)) vy -= 1;

        const moveSpeed = 262 + this._buffs.speedBonus;
        let moving = false;
        let moveX = 0;
        let moveY = 0;
        if (this._dodgeTimer > 0) {
            this._dodgeTimer -= dt;
            moveX = this._dodgeDir.x * 560 * dt;
            moveY = this._dodgeDir.y * 560 * dt;
            moving = true;
            if (Math.floor(this._dodgeTimer * 24) !== Math.floor((this._dodgeTimer + dt) * 24)) this._spawnPlayerAfterimage();
        } else {
            const len = Math.hypot(vx, vy);
            if (len > 0.05) {
                vx /= len;
                vy /= len;
                moveX = vx * moveSpeed * dt;
                moveY = vy * moveSpeed * dt;
                moving = true;
            }
        }

        // 第 3 大关寒玉冰宫：踩在冰面上带惯性漂移，走位手感彻底区分！
        const iceRoom = this._floorMap?.rooms.get(this._curRoomKey);
        let onIce = false;
        if (iceRoom && this._dodgeTimer <= 0) {
            for (const m of iceRoom.mechanics) {
                if (m.kind === 'ice_floor' && m.w && m.h &&
                    Math.abs(this._px - m.x) <= m.w * 0.5 && Math.abs(this._py - m.y) <= m.h * 0.5) {
                    onIce = true;
                    break;
                }
            }
        }
        if (onIce) {
            const targetVx = dt > 0.0001 ? moveX / dt : 0;
            const targetVy = dt > 0.0001 ? moveY / dt : 0;
            const blend = Math.min(1, dt * 3.4);
            this._iceVx += (targetVx - this._iceVx) * blend;
            this._iceVy += (targetVy - this._iceVy) * blend;
            moveX = this._iceVx * dt;
            moveY = this._iceVy * dt;
        } else {
            this._iceVx *= Math.max(0, 1 - dt * 10);
            this._iceVy *= Math.max(0, 1 - dt * 10);
        }

        const nextX = this._px + moveX;
        if (this._isPointWalkable(nextX, this._py, PLAYER_RADIUS)) {
            this._px = nextX;
        }
        const nextY = this._py + moveY;
        if (this._isPointWalkable(this._px, nextY, PLAYER_RADIUS)) {
            this._py = nextY;
        }
        const activeRoom = this._floorMap?.rooms.get(this._curRoomKey);
        if (activeRoom && (!activeRoom.cleared || activeRoom.type === 'boss')) {
            this._px = Math.max(activeRoom.worldX - activeRoom.halfW + PLAYER_RADIUS, Math.min(activeRoom.worldX + activeRoom.halfW - PLAYER_RADIUS, this._px));
            this._py = Math.max(activeRoom.worldY - activeRoom.halfH + PLAYER_RADIUS, Math.min(activeRoom.worldY + activeRoom.halfH - PLAYER_RADIUS, this._py));
        }

        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (room) {
            for (const p of room.pillars) {
                const dx = this._px - p.x;
                const dy = this._py - p.y;
                const minDist = p.r + PLAYER_RADIUS - 2;
                const d = Math.hypot(dx, dy);
                if (d > 0.001 && d < minDist) {
                    this._px = p.x + (dx / d) * minDist;
                    this._py = p.y + (dy / d) * minDist;
                }
            }
            // 连片矮石墙矩形推离碰撞
            const pushOutRect = (rx: number, ry: number, rw: number, rh: number, pad: number) => {
                const hw = rw * 0.5 + pad;
                const hh = rh * 0.5 + pad;
                const dx = this._px - rx;
                const dy = this._py - ry;
                if (Math.abs(dx) < hw && Math.abs(dy) < hh) {
                    const ox = hw - Math.abs(dx);
                    const oy = hh - Math.abs(dy);
                    if (ox < oy) this._px += dx >= 0 ? ox : -ox;
                    else this._py += dy >= 0 ? oy : -oy;
                }
            };
            for (const w of room.walls) {
                pushOutRect(w.x, w.y, w.w, w.h, PLAYER_RADIUS - 2);
            }
            // 深坑断崖：走路被阻挡，但翻滚（this._dodgeTimer > 0）可直接凌空跃过！
            if (this._dodgeTimer <= 0) {
                for (const pit of room.pits) {
                    pushOutRect(pit.x, pit.y, pit.w, pit.h, PLAYER_RADIUS - 4);
                }
            }
            // 周期性定时地刺（0~2.2s 安全缩回 / 2.2~2.75s 抖动预警 / 2.75~4.0s 弹出致命）
            room.spikes.forEach((sp, idx) => {
                const phase = (this._fxTime + sp.phaseOffset) % 4.0;
                const sn = this._spikeNodes.find((s) => s.idx === idx)?.node;
                const spr = sn?.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (spr) {
                    if (phase < 2.2) spr.color = new Color(128, 138, 134, 135);
                    else if (phase < 2.75) spr.color = new Color(252, 206, 108, 225);
                    else spr.color = new Color(255, 118, 106, 255);
                }
                if (phase >= 2.75 && this._dodgeTimer <= 0 && Math.hypot(this._px - sp.x, this._py - sp.y) < sp.r * 0.72) {
                    this._damagePlayer(1);
                }
            });
        }

        this._playerNode.setPosition(this._px, this._py, 0);

        // 丝滑瞄准优先级：PC 鼠标指向 > 射程内最近敌人自动锁敌 > 当前移动方向
        const locked = this._findNearestEnemy(620);
        if (this._mouseAimTimer > 0) {
            this._aimAngle = Math.atan2(this._mouseAimY - this._py, this._mouseAimX - this._px);
        } else if (locked) {
            this._aimAngle = Math.atan2(locked.y - this._py, locked.x - this._px);
        } else if (moving && Math.hypot(moveX, moveY) > 0.01) {
            this._aimAngle = Math.atan2(moveY, moveX);
        }

        // 元气骑士式瞬时左右朝向（彻底消除 front/back 卡死与转不过来）
        if (this._mouseAimTimer > 0 || locked) {
            const c = Math.cos(this._aimAngle);
            if (Math.abs(c) > 0.08) this._facingX = c < 0 ? -1 : 1;
        } else if (Math.abs(moveX) > 0.05) {
            this._facingX = moveX < 0 ? -1 : 1;
        }

        // 驱动 Cocos 原生 2D 分段骨骼（60fps 真迈步 + 360° 团身翻滚 + 前臂武器挥砍与后坐力）
        const isDodging = this._dodgeTimer > 0;
        const dodgeProg = isDodging ? 1 - Math.max(0, this._dodgeTimer / 0.23) : 0;
        this._playerRig.step({
            dt,
            moving,
            moveX,
            moveY,
            facingX: this._facingX,
            aimAngle: this._aimAngle,
            dodging: isDodging,
            dodgeProgress: dodgeProg,
            weaponDef: getWeaponDef(this._getActiveWeapon().id),
            meleeSwingTimer: this._meleeSwingTimer,
            meleeSwingMax: 0.22,
            meleeSwingSign: this._meleeSwingSign,
            weaponRecoil: this._weaponRecoil,
        });
        // 跑步与翻滚脚下轻柔扬尘
        if (moving && Math.random() < (isDodging ? 0.55 : 0.18)) {
            this._emitParticles(this._px, this._py - 16, isDodging ? 3 : 1, new Color(228, 224, 212, 185), isDodging ? 95 : 42);
        }

        const wantAtk = this._attackHeld || this._keys.has(KeyCode.KEY_J) || this._keys.has(KeyCode.SPACE);
        if (wantAtk && this._atkCd <= 0) {
            this._performAttack();
        }
    }

    private _updateHeldWeaponTransform(): void {
        const def = getWeaponDef(this._getActiveWeapon().id);
        const aimLeft = Math.cos(this._aimAngle) < 0;
        const breathe = Math.sin(this._fxTime * 4.5) * 2.5;

        // 1. 青云飞剑匣：背负/悬浮在角色身后（层级置于角色身体之后，发射时轻震）
        if (def.kind === 'homing') {
            this._playerWeaponPivot.setSiblingIndex(1); // 阴影(0)之上、角色(2)之后
            const hoverY = 18 + Math.sin(this._fxTime * 3.8) * 3.5;
            const kickBack = this._weaponRecoil * 4;
            this._playerWeaponPivot.setPosition(-this._facingX * (18 + kickBack), hoverY, 0);
            this._playerWeaponPivot.angle = this._facingX > 0 ? (-14 + breathe * 0.5) : (14 - breathe * 0.5);
            this._playerWeaponPivot.setScale(this._facingX, 1, 1);
            this._playerWeaponSpriteNode.setPosition(0, 0, 0);
            return;
        }

        // 其余手持武器均置于角色前手层（最前）
        this._playerWeaponPivot.setSiblingIndex(2);

        // 2. 青竹斩灵剑：平时握于前手 42° 斜举戒备，挥砍时大弧度扫过
        if (def.kind === 'melee') {
            this._playerWeaponPivot.setPosition(this._facingX * 10, 4, 0);
            if (this._meleeSwingTimer > 0) {
                const prog = 1 - this._meleeSwingTimer / 0.22;
                const deg = (this._aimAngle * 180) / Math.PI + (-72 + prog * 154) * this._meleeSwingSign;
                this._playerWeaponPivot.angle = deg;
                this._playerWeaponPivot.setScale(1, aimLeft ? -1 : 1, 1);
                this._playerWeaponSpriteNode.setPosition(22, 0, 0);
            } else {
                const readyDeg = this._facingX > 0 ? (42 + breathe) : (138 - breathe);
                this._playerWeaponPivot.angle = readyDeg;
                this._playerWeaponPivot.setScale(1, this._facingX < 0 ? -1 : 1, 1);
                this._playerWeaponSpriteNode.setPosition(16, 2, 0);
            }
            return;
        }

        // 3. 九天惊雷杖：平时 68° 执杖立于身侧，施法瞬间前指落雷
        if (def.kind === 'lightning') {
            const casting = this._weaponRecoil > 0.05;
            this._playerWeaponPivot.setPosition(this._facingX * 11, 5, 0);
            const deg = casting
                ? (this._aimAngle * 180) / Math.PI
                : (this._facingX > 0 ? (68 + breathe) : (112 - breathe));
            this._playerWeaponPivot.angle = deg;
            this._playerWeaponPivot.setScale(1, (casting ? aimLeft : this._facingX < 0) ? -1 : 1, 1);
            this._playerWeaponSpriteNode.setPosition(casting ? (20 - this._weaponRecoil * 6) : 14, 0, 0);
            return;
        }

        // 4. 玄冰散华扇：平时轻摇握于胸前，释放冰棱瞬间向前甩扇展开
        if (def.kind === 'frost') {
            this._playerWeaponPivot.setPosition(this._facingX * 12, 6, 0);
            const fanSwing = this._weaponRecoil > 0.05 ? (-35 + (1 - this._weaponRecoil) * 75) : Math.sin(this._fxTime * 3.2) * 8;
            const deg = this._facingX > 0 ? (15 + fanSwing) : (-15 - fanSwing);
            this._playerWeaponPivot.angle = deg;
            this._playerWeaponPivot.setScale(this._facingX, 1, 1);
            this._playerWeaponSpriteNode.setPosition(8, 2, 0);
            return;
        }

        // 5. 疾风竹连弩 / 爆炎赤火铳：双手端持于身前随瞄准方向转动，开火向后震动回弹
        this._playerWeaponPivot.setPosition(this._facingX * 9, 4, 0);
        const deg = (this._aimAngle * 180) / Math.PI + (this._weaponRecoil > 0.05 ? 0 : breathe * 0.5);
        this._playerWeaponPivot.angle = deg;
        this._playerWeaponPivot.setScale(1, aimLeft ? -1 : 1, 1);
        this._playerWeaponSpriteNode.setPosition(16 - this._weaponRecoil * 7, 0, 0);
    }

    private _stepTelegraphs(dt: number): void {
        const remaining: SpawnTelegraph[] = [];
        for (const tg of this._telegraphs) {
            tg.timer -= dt;
            const prog = 1 - Math.max(0, tg.timer / tg.maxTimer);
            if (tg.node?.isValid) {
                tg.node.angle += dt * 160;
                const sc = 0.35 + prog * 0.72;
                tg.node.setScale(sc, sc * 0.72, 1);
            }
            if (tg.timer <= 0) {
                if (tg.node?.isValid) tg.node.destroy();
                this._materializeEnemy(tg.kind, tg.x, tg.y, tg.elite);
            } else {
                remaining.push(tg);
            }
        }
        this._telegraphs = remaining;
    }

    private _stepHazards(dt: number): void {
        // 墨灵延迟引爆「墨印定时雷」
        const keptMines: DelayedMine[] = [];
        for (const m of this._mines) {
            m.timer -= dt;
            if (m.node?.isValid) {
                m.node.angle += dt * 190;
                const prog = 1 - Math.max(0, m.timer / m.maxTimer);
                const sc = 0.75 + prog * 0.35;
                m.node.setScale(sc, sc * 0.76, 1);
            }
            if (m.timer <= 0) {
                if (m.node?.isValid) m.node.destroy();
                AudioManager.inst.playSfx('boom');
                this._triggerShake(0.14, 4.5);
                this._spawnSpriteFx('fx_burst_explosion', m.x, m.y, m.r * 2.2, m.r * 2.2, Math.random() * 360, 0.28, 0.45, 1.25, 110, new Color(216, 128, 255, 245));
                if (Math.hypot(this._px - m.x, this._py - m.y) < m.r) {
                    this._damagePlayer(1);
                }
            } else {
                keptMines.push(m);
            }
        }
        this._mines = keptMines;

        const kept: HazardZone[] = [];
        for (const h of this._hazards) {
            h.life -= dt;
            if (h.life <= 0) {
                if (h.node?.isValid) h.node.destroy();
                continue;
            }
            if (h.node?.isValid) {
                const age = h.maxLife - h.life;
                const popT = Math.min(1, age / 0.18);
                const fadeT = Math.min(1, h.life / 0.65);
                const op = h.node.getComponent(UIOpacity);
                if (op) op.opacity = Math.round(fadeT * (h.kind === 'frost' ? 158 : 178));
                const s = 0.76 + popT * 0.24;
                const sx = h.node.scale.x < 0 ? -s : s;
                h.node.setScale(sx, s, 1);
            }
            h.tick -= dt;
            if (h.tick <= 0 && Math.hypot(this._px - h.x, this._py - h.y) < h.r) {
                h.tick = 0.55;
                this._damagePlayer(1);
            }
            kept.push(h);
        }
        this._hazards = kept;
    }

    private _spawnHazardZone(x: number, y: number, r: number, life: number, kind: 'fire' | 'poison' | 'frost'): void {
        const hn = this._uiNode(`Hazard_${kind}`, this._hazardGroundLayer);
        hn.setPosition(x, y, 0);
        hn.angle = Math.random() * 360;
        const flip = Math.random() < 0.5 ? -1 : 1;
        hn.setScale(flip * 0.76, 0.76, 1);
        hn.addComponent(UIOpacity).opacity = kind === 'frost' ? 158 : 178;
        const artKey = kind === 'frost' ? 'fx_hazard_frost' : kind === 'poison' ? 'fx_hazard_poison' : 'fx_hazard_fire';
        const jitter = 0.86 + Math.random() * 0.26;
        const sz = Math.round(r * 2.25 * jitter);
        ArtLoader.applySprite(hn, artKey, sz, sz);
        this._hazards.push({ x, y, r, life, maxLife: life, kind, tick: 0.1, node: hn });
    }

    private _stepEnemies(dt: number): void {
        const alive: ActiveEnemy[] = [];
        for (const e of this._enemies) {
            if (e.hp <= 0) continue;
            alive.push(e);

            if (e.flashTimer > 0) e.flashTimer -= dt;
            if (e.freezeTimer > 0) e.freezeTimer -= dt;
            if (e.stunTimer > 0) e.stunTimer -= dt;
            if (e.burnTimer > 0) {
                e.burnTimer -= dt;
                e.burnTick += dt;
                if (e.burnTick >= 0.45) {
                    e.burnTick = 0;
                    this._damageEnemy(e, 5, false, 0, 0, e.x);
                    if (e.hp <= 0) continue;
                }
            }

            // 潜行瞬移型钻地隐身阶段
            if (e.blinkHiddenTimer > 0) {
                e.blinkHiddenTimer -= dt;
                e.node.active = false;
                if (e.blinkHiddenTimer <= 0) {
                    // 现身在玩家侧后方 82px 处并发动近身斩击
                    const backA = Math.random() * Math.PI * 2;
                    const br = this._floorMap?.rooms.get(this._curRoomKey);
                    const bxMin = br ? br.worldX - br.halfW + 40 : -ROOM_HALF_W + 40;
                    const bxMax = br ? br.worldX + br.halfW - 40 : ROOM_HALF_W - 40;
                    const byMin = br ? br.worldY - br.halfH + 40 : -ROOM_HALF_H + 40;
                    const byMax = br ? br.worldY + br.halfH - 40 : ROOM_HALF_H - 40;
                    e.x = Math.max(bxMin, Math.min(bxMax, this._px + Math.cos(backA) * 82));
                    e.y = Math.max(byMin, Math.min(byMax, this._py + Math.sin(backA) * 82));
                    e.node.active = true;
                    e.node.setPosition(e.x, e.y, 0);
                    this._ringBursts.push({ x: e.x, y: e.y, r: 8, maxR: 48, life: 0.25, maxLife: 0.25, color: new Color(196, 128, 255, 235) });
                    const angToP = Math.atan2(this._py - e.y, this._px - e.x);
                    this._spawnSpriteFx(
                        'fx_slash_jade', e.x + Math.cos(angToP) * 18, e.y + Math.sin(angToP) * 18,
                        96, 96, (angToP * 180) / Math.PI, 0.22, 0.72, 1.18, 120,
                        new Color(255, 86, 138, 245)
                    );
                    if (Math.hypot(this._px - e.x, this._py - e.y) < 76) this._damagePlayer(1);
                }
                continue;
            }

            const prevX = e.x;
            const prevY = e.y;
            const rigTint = e.flashTimer > 0
                ? new Color(255, 185, 185, 255)
                : e.freezeTimer > 0
                    ? new Color(150, 232, 255, 255)
                    : e.bossEnraged
                        ? new Color(255, 198, 180, 255)
                        : e.isElite
                            ? (e.eliteTint ?? new Color(255, 244, 212, 255))
                            : new Color(255, 255, 255, 255);

            const speedScale = e.freezeTimer > 0 ? 0.35 : e.stunTimer > 0 ? 0.1 : 1.0;
            const dx = this._px - e.x;
            const dy = this._py - e.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            if (e.windupTimer <= 0 && e.rushTimer <= 0) {
                e.facingX = dx < 0 ? -1 : 1;
            }

            // 突进型冲刺中
            if (e.rushTimer > 0) {
                e.rushTimer -= dt;
                e.x += Math.cos(e.windupAimAngle) * 440 * dt;
                e.y += Math.sin(e.windupAimAngle) * 440 * dt;
                if (e.rushTimer <= 0) {
                    // 冲刺末端近战爪击弧光
                    this._spawnSpriteFx(
                        'fx_slash_jade', e.x + Math.cos(e.windupAimAngle) * 20, e.y + Math.sin(e.windupAimAngle) * 20,
                        88, 88, (e.windupAimAngle * 180) / Math.PI, 0.20, 0.70, 1.15, 130,
                        new Color(255, 112, 86, 245)
                    );
                    if (Math.hypot(this._px - e.x, this._py - e.y) < 68) this._damagePlayer(1);
                }
            } else {
                e.vx *= Math.max(0, 1 - dt * 8);
                e.vy *= Math.max(0, 1 - dt * 8);

                // 按 6 大原型定制走位逻辑
                if (e.windupTimer <= 0 && e.stunTimer <= 0) {
                    if (e.archetype === 'danmaku' || e.archetype === 'summoner' || e.archetype === 'sniper') {
                        const ideal = e.archetype === 'sniper' ? 305 : e.archetype === 'summoner' ? 280 : 215;
                        if (dist > ideal + 25) {
                            e.x += (dx / dist) * e.speed * speedScale * dt;
                            e.y += (dy / dist) * e.speed * speedScale * dt;
                        } else if (dist < ideal - 45) {
                            e.x -= (dx / dist) * e.speed * 0.75 * speedScale * dt;
                            e.y -= (dy / dist) * e.speed * 0.75 * speedScale * dt;
                        } else {
                            // 侧向拉扯游走
                            const side = e.id % 2 === 0 ? 1 : -1;
                            e.x += (-dy / dist) * side * e.speed * 0.55 * speedScale * dt;
                            e.y += (dx / dist) * side * e.speed * 0.55 * speedScale * dt;
                        }
                    } else if (e.archetype === 'trail') {
                        // 地形留痕型：高速斜穿并沿途留下火焰/毒雾
                        e.x += (dx / dist) * e.speed * 1.15 * speedScale * dt;
                        e.y += (dy / dist) * e.speed * 1.15 * speedScale * dt;
                        e.trailTick -= dt;
                        if (e.trailTick <= 0 && this._hazards.length < 10) {
                            const tooClose = this._hazards.some((h) => Math.hypot(h.x - e.x, h.y - e.y) < 60);
                            if (!tooClose) {
                                e.trailTick = 0.65;
                                const bid = this._stageCfg.biome.id;
                                const hKind: 'fire' | 'poison' | 'frost' = bid === 'frost_palace'
                                    ? 'frost'
                                    : (bid === 'mist_marsh' || bid === 'bamboo_ruins')
                                        ? 'poison'
                                        : 'fire';
                                this._spawnHazardZone(e.x, e.y, 32, 2.3, hKind);
                            } else {
                                e.trailTick = 0.22;
                            }
                        }
                    } else if (dist > 44) {
                        e.x += (dx / dist) * e.speed * speedScale * dt;
                        e.y += (dy / dist) * e.speed * speedScale * dt;
                    }
                }
                e.x += e.vx * dt;
                e.y += e.vy * dt;
            }

            // 怪物地形碰撞：石墙/石柱阻挡所有怪，深潭水池阻挡全部非悬浮双足怪（附切向绕行滑步，彻底杜绝踩进水池）
            const curRoom = this._floorMap?.rooms.get(this._curRoomKey);
            if (curRoom) {
                const isFloatingEnemy = !e.isBoss && (e.kind === 'ink_spirit' || e.archetype === 'danmaku' || e.archetype === 'blink');
                const pushEnemyRect = (rx: number, ry: number, rw: number, rh: number, pad: number): void => {
                    const hw = rw * 0.5 + pad;
                    const hh = rh * 0.5 + pad;
                    const ddx = e.x - rx;
                    const ddy = e.y - ry;
                    if (Math.abs(ddx) < hw && Math.abs(ddy) < hh) {
                        const ox = hw - Math.abs(ddx);
                        const oy = hh - Math.abs(ddy);
                        if (ox < oy) {
                            e.x += ddx >= 0 ? ox : -ox;
                            // 沿水池/石墙竖边切向绕行，避免死顶墙面
                            const slideDir = this._py >= e.y ? 1 : -1;
                            e.y += slideDir * e.speed * 0.45 * dt;
                        } else {
                            e.y += ddy >= 0 ? oy : -oy;
                            const slideDir = this._px >= e.x ? 1 : -1;
                            e.x += slideDir * e.speed * 0.45 * dt;
                        }
                    }
                };
                for (const w of curRoom.walls) {
                    pushEnemyRect(w.x, w.y, w.w, w.h, e.radius - 2);
                }
                if (!isFloatingEnemy) {
                    for (const pit of curRoom.pits) {
                        pushEnemyRect(pit.x, pit.y, pit.w, pit.h, e.radius - 2);
                    }
                }
                for (const p of curRoom.pillars) {
                    const pdx = e.x - p.x;
                    const pdy = e.y - p.y;
                    const pd = Math.hypot(pdx, pdy);
                    const minD = e.radius + p.r - 2;
                    if (pd > 0.01 && pd < minD) {
                        e.x = p.x + (pdx / pd) * minD;
                        e.y = p.y + (pdy / pd) * minD;
                    }
                }
            }

            if (curRoom) {
                e.x = Math.max(curRoom.worldX - curRoom.halfW + e.radius, Math.min(curRoom.worldX + curRoom.halfW - e.radius, e.x));
                e.y = Math.max(curRoom.worldY - curRoom.halfH + e.radius, Math.min(curRoom.worldY + curRoom.halfH - e.radius, e.y));
            }
            e.node.setPosition(e.x, e.y, 0);

            e.animTimer += dt;
            if (e.animTimer >= 0.15) {
                e.animTimer -= 0.15;
                e.animFrame = (e.animFrame + 1) % 4;
                const frames = this._enemyFrames.get(e.spritePrefix);
                if (frames && frames[e.animFrame]) e.rig.setBodySpriteFrame(frames[e.animFrame]!);
            }
            if (e.squashTimer > 0) e.squashTimer = Math.max(0, e.squashTimer - dt);
            const eMoveX = e.x - prevX;
            const eMoveY = e.y - prevY;
            const movedDist = Math.hypot(eMoveX, eMoveY);
            e.rig.step({
                dt,
                moving: movedDist > 0.25,
                moveX: eMoveX,
                moveY: eMoveY,
                facingX: e.facingX,
                aimAngle: e.windupTimer > 0 ? e.windupAimAngle : Math.atan2(dy, dx),
                windupTimer: e.windupTimer,
                windupKind: e.windupKind,
                rushTimer: e.rushTimer,
                stunTimer: e.stunTimer,
                squashTimer: e.squashTimer,
                tint: rigTint,
                bossEnraged: e.bossEnraged,
            });

            // 阶段 C 战术职能：自爆怪（爆炎火灵 / 聚雷灯灵 / 发条自爆桶）贴脸即触发高爆自毁
            if ((e.kind === 'bomb_ember' || e.kind === 'spark_orb' || e.kind === 'clock_bomb') && dist < 74) {
                this._triggerBomberBlast(e);
                e.hp = 0;
                if (e.node?.isValid) e.node.destroy();
                continue;
            }
            if (dist < e.radius + PLAYER_RADIUS - 2) {
                this._damagePlayer(e.isBoss ? 3 : 1);
            }

            // 攻击蓄力与释放
            if (e.windupTimer > 0) {
                e.windupTimer -= dt;
                if (e.windupKind === 'sniper' && e.windupTimer > 0.27) {
                    e.windupAimAngle = Math.atan2(this._py - e.y, this._px - e.x);
                    e.facingX = Math.cos(e.windupAimAngle) < 0 ? -1 : 1;
                }
                if (e.windupTimer <= 0) {
                    this._executeEnemySkill(e);
                }
            } else if (e.rushTimer <= 0 && e.stunTimer <= 0) {
                const rageMult = e.bossPhase >= 3 ? 1.52 : e.bossEnraged ? 1.32 : 1.0;
                e.atkTimer -= dt * speedScale * rageMult;
                if (e.atkTimer <= 0) {
                    this._startEnemyWindup(e, Math.atan2(dy, dx));
                }
            }
        }
        this._enemies = alive;
    }

    private _startEnemyWindup(e: ActiveEnemy, aimAngle: number): void {
        e.windupAimAngle = aimAngle;
        if (e.isBoss) {
            const skill = e.bossSkillIdx % 3;
            e.bossSkillIdx++;
            if (skill === 0) {
                e.windupKind = 'danmaku';
                e.windupTimer = 0.40;
            } else if (skill === 1) {
                e.windupKind = 'boss_ring';
                e.windupTimer = 0.48;
                this._spawnSpriteFx('fx_magic_circle', e.x, e.y, 136, 136, 0, 0.48, 0.55, 1.15, 160, new Color(255, 110, 120, 215));
            } else {
                e.windupKind = 'boss_slam';
                e.windupTimer = 0.65;
                this._spawnSpriteFx('fx_magic_circle', e.x, e.y, 260, 200, 0, 0.65, 0.45, 1.05, 130, new Color(255, 96, 72, 225));
            }
            e.atkTimer = 1.28;
            return;
        }

        switch (e.archetype) {
            case 'rush':
                e.windupKind = 'rush';
                e.windupTimer = 0.45;
                e.atkTimer = 2.1 + Math.random() * 0.6;
                this._spawnSpriteFx('fx_magic_circle', e.x, e.y - 6, 76, 54, 0, 0.45, 0.55, 1.05, 180, new Color(255, 110, 86, 215));
                break;
            case 'danmaku':
                e.windupKind = 'danmaku';
                e.windupTimer = 0.34;
                e.atkTimer = 1.9 + Math.random() * 0.7;
                break;
            case 'shield':
                e.windupKind = 'slam';
                e.windupTimer = 0.55;
                e.atkTimer = 2.6 + Math.random() * 0.6;
                this._spawnSpriteFx('fx_magic_circle', e.x, e.y - 4, 210, 160, 0, 0.55, 0.45, 1.05, 140, new Color(255, 148, 76, 220));
                break;
            case 'blink':
                e.windupKind = 'blink';
                e.windupTimer = 0.30;
                e.atkTimer = 2.8 + Math.random() * 0.7;
                break;
            case 'sniper':
                e.windupKind = 'sniper';
                e.windupTimer = 1.05;
                e.atkTimer = 2.5 + Math.random() * 0.6;
                break;
            case 'summoner':
                e.windupKind = 'danmaku';
                e.windupTimer = 0.42;
                e.atkTimer = 2.7 + Math.random() * 0.6;
                break;
            case 'trail':
            default:
                e.windupKind = 'rush';
                e.windupTimer = 0.35;
                e.atkTimer = 2.2 + Math.random() * 0.6;
                break;
        }
    }

    private _executeEnemySkill(e: ActiveEnemy): void {
        const ang = e.windupAimAngle;
        const kind = e.windupKind;
        e.windupKind = 'none';

        e.skillToggle = (e.skillToggle + 1) % 2;

        const pattern = getEnemyAttackPattern(e.kind);

        // V6：解除 Boss 技能短路 Bug！Boss 按三连招轮换，将「专属元素大招」与「全屏弹幕/花瓣环/震地追踪雷/二三阶连发」深度组合！
        if (e.isBoss) {
            const p2 = e.bossPhase >= 2;
            const p3 = e.bossPhase >= 3;
            const guardPool: EnemyKind[] = [
                'bamboo_imp', 'fire_bat', 'snow_puppet', 'venom_frog', 'arc_sparrow',
                'rift_walker', 'sand_scorpion', 'coral_crab', 'gear_hound', 'star_knight',
            ];
            const guardKind = guardPool[Math.max(0, Math.min(9, (this._stageCfg?.chapter ?? 1) - 1))] ?? 'bamboo_imp';

            if (kind === 'danmaku') {
                // 招式 1：专属元素技能 + 7 发（三阶 9 发）高速扇形狙击弹幕
                if (pattern !== 'default') this._executePatternSkill(e, pattern, ang, kind);
                const fan = p3 ? [-0.56, -0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42, 0.56] : [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42];
                for (const off of fan) {
                    this._spawnEnemyBullet(e.x, e.y, ang + off, p2 ? 340 : 300, 2, new Color(255, 184, 72, 255), 'enemy_orb');
                }
            } else if (kind === 'boss_ring') {
                // 招式 2：双层交错花瓣弹幕（二/三阶叠加专属元素技 + 召唤本洲护卫）
                if (!p2 || pattern === 'default') AudioManager.inst.playSfx('m_beam');
                const cnt = p3 ? 18 : p2 ? 14 : 10;
                for (let i = 0; i < cnt; i++) {
                    const a = ang + (i / cnt) * Math.PI * 2;
                    this._spawnEnemyBullet(e.x, e.y, a, 235, 2, new Color(255, 102, 118, 255), 'enemy_orb');
                }
                if (p2) {
                    const innerCnt = 8;
                    for (let i = 0; i < innerCnt; i++) {
                        const a = ang + ((i + 0.5) / innerCnt) * Math.PI * 2;
                        this._spawnEnemyBullet(e.x, e.y, a, 175, 1, new Color(255, 198, 92, 255), 'enemy_orb');
                    }
                    if (pattern !== 'default') this._executePatternSkill(e, pattern, ang, kind);
                }
                if (p2 && this._enemies.length < 5) {
                    this._materializeEnemy(guardKind, e.x + 72, e.y - 42, false);
                }
            } else if (kind === 'boss_slam') {
                // 招式 3：震地冲击波 + 玩家脚下追踪阵雷（二阶 2 颗，三阶 3 颗）+ 元素连击
                AudioManager.inst.playSfx('boom');
                this._triggerShake(0.22, 7.5);
                this._spawnSpriteFx('fx_burst_explosion', e.x, e.y, 240, 240, Math.random() * 360, 0.34, 0.45, 1.35, 110, new Color(255, 110, 76, 245));
                if (Math.hypot(this._px - e.x, this._py - e.y) < 148) this._damagePlayer(3);
                const mineCount = p3 ? 3 : p2 ? 2 : 1;
                for (let m = 0; m < mineCount; m++) {
                    const mx = this._px + (m === 0 ? 0 : (Math.random() - 0.5) * 190);
                    const my = this._py + (m === 0 ? 0 : (Math.random() - 0.5) * 140);
                    const mn = this._uiNode('BossMine', this._fxSpriteLayer);
                    mn.setPosition(mx, my, 0);
                    ArtLoader.applySprite(mn, 'fx_magic_circle', 112, 112);
                    this._mines.push({ x: mx, y: my, r: 64, timer: 0.95 + m * 0.22, maxTimer: 0.95 + m * 0.22, node: mn });
                }
                if (pattern !== 'default') this._executePatternSkill(e, pattern, ang, kind);
            }
            return;
        }

        // 普通小怪 / 守关小首领：执行专属元素形态（狂暴小首领额外补射 3 发瞄准弹）
        if (pattern !== 'default' && this._executePatternSkill(e, pattern, ang, kind)) {
            if (e.isElite && e.bossEnraged) {
                for (const off of [-0.22, 0, 0.22]) {
                    this._spawnEnemyBullet(e.x, e.y, ang + off, 310, 1, new Color(255, 174, 86, 255), 'enemy_orb');
                }
            }
            return;
        }

        // 竹影射手双技能：远距红线高速狙击箭 / 贴脸被逼近时后跳并甩出 3 连扇形散箭
        if (e.archetype === 'sniper') {
            AudioManager.inst.playSfx('wpn_bow');
            const distToP = Math.hypot(this._px - e.x, this._py - e.y);
            if (distToP < 165) {
                e.vx = -Math.cos(ang) * 340;
                e.vy = -Math.sin(ang) * 340;
                for (const off of [-0.28, 0, 0.28]) {
                    this._spawnEnemyBullet(e.x, e.y, ang + off, 360, 1, new Color(255, 140, 110, 255), 'enemy_sniper');
                }
            } else {
                this._spawnEnemyBullet(e.x, e.y, ang, 560, 2, new Color(255, 108, 96, 255), 'enemy_sniper');
            }
            return;
        }

        // 竹精双技能：交替 直线突刺爪击 / 跳劈放出 3 发扇形飞竹刺
        if (e.archetype === 'rush' || e.archetype === 'trail') {
            if (e.skillToggle === 0 || e.isElite) {
                AudioManager.inst.playSfx('m_cleave');
                e.rushTimer = 0.34;
            }
            if (e.skillToggle === 1 || e.isElite) {
                AudioManager.inst.playSfx('shoot');
                for (const off of [-0.25, 0, 0.25]) {
                    this._spawnEnemyBullet(e.x, e.y, ang + off, 310, 1, new Color(138, 245, 168, 255), 'enemy_sniper');
                }
            }
            return;
        }

        // 墨灵双技能：交替 扇形5连妖弹 / 在玩家脚下埋设 1.2s 延迟引爆「墨印定时雷」
        if (e.archetype === 'danmaku') {
            AudioManager.inst.playSfx(e.skillToggle === 0 ? 'm_beam' : 'm_poison');
            if (e.skillToggle === 0) {
                for (const off of [-0.36, -0.18, 0, 0.18, 0.36]) {
                    this._spawnEnemyBullet(e.x, e.y, ang + off, 260, 1, new Color(255, 108, 128, 255), 'enemy_orb');
                }
            } else {
                const mn = this._uiNode('InkMine', this._fxSpriteLayer);
                mn.setPosition(this._px, this._py, 0);
                ArtLoader.applySprite(mn, 'fx_magic_circle', 112, 112);
                this._mines.push({ x: this._px, y: this._py, r: 62, timer: 1.20, maxTimer: 1.20, node: mn });
                if (e.isElite) {
                    for (let i = 0; i < 4; i++) {
                        this._spawnEnemyBullet(e.x, e.y, ang + i * (Math.PI * 0.5), 220, 1, new Color(196, 124, 255, 255), 'enemy_orb');
                    }
                }
            }
            return;
        }

        // 符纸石傀双技能：重锤砸地环形冲击 + 十字4向震波（或举盾前冲），砸地后 0.85s 破防窗口
        if (e.archetype === 'shield') {
            AudioManager.inst.playSfx('boom');
            this._triggerShake(0.16, 5.0);
            this._spawnSpriteFx('fx_burst_explosion', e.x, e.y, 188, 188, Math.random() * 360, 0.30, 0.45, 1.28, 100, new Color(255, 166, 84, 240));
            if (Math.hypot(this._px - e.x, this._py - e.y) < 112) this._damagePlayer(1);
            if (e.skillToggle === 1 || e.isElite) {
                for (let i = 0; i < 4; i++) {
                    this._spawnEnemyBullet(e.x, e.y, ang + i * (Math.PI * 0.5), 235, 1, new Color(255, 178, 86, 255), 'enemy_orb');
                }
            } else {
                e.vx = Math.cos(ang) * 280;
                e.vy = Math.sin(ang) * 280;
            }
            e.stunTimer = 0.85;
            return;
        }
        if (e.archetype === 'blink') {
            // 潜行钻地隐身 0.65s
            AudioManager.inst.playSfx('dodge');
            this._emitParticles(e.x, e.y, 10, new Color(188, 168, 138, 235), 140);
            e.blinkHiddenTimer = 0.65;
            return;
        }
        if (e.archetype === 'summoner') {
            // 给附近队友套灵盾 + 发射慢速追踪灵符
            AudioManager.inst.playSfx('m_beam');
            for (const ally of this._enemies) {
                if (ally.hp > 0 && ally.id !== e.id && Math.hypot(ally.x - e.x, ally.y - e.y) < 260) {
                    ally.shieldHp = Math.max(ally.shieldHp, 18);
                    this._drawEnemyHpBar(ally);
                    this._ringBursts.push({ x: ally.x, y: ally.y, r: 8, maxR: 36, life: 0.26, maxLife: 0.26, color: new Color(108, 224, 255, 220) });
                }
            }
            this._spawnEnemyBullet(e.x, e.y, ang, 185, 1, new Color(128, 228, 255, 255), 'enemy_homing');
        }
    }

    private _spawnEnemyBullet(
        x: number,
        y: number,
        ang: number,
        speed: number,
        dmg: number,
        color: Color,
        kind: 'enemy_orb' | 'enemy_homing' | 'enemy_sniper'
    ): void {
        this._projectiles.push({
            fromPlayer: false,
            kind,
            node: this._createProjNode(kind, x, y, (ang * 180) / Math.PI),
            x,
            y,
            vx: Math.cos(ang) * speed * 1.18,
            vy: Math.sin(ang) * speed * 1.18,
            damage: dmg,
            isCrit: false,
            radius: kind === 'enemy_homing' ? 9 : 8,
            life: kind === 'enemy_homing' ? 3.2 : 2.6,
            maxLife: 3.2,
            pierceLeft: 1,
            color,
            accent: new Color(255, 245, 220, 255),
            trail: [{ x, y }],
            hitIds: new Set(),
        });
    }

    private _damageBiomeMechanicsInRadius(room: FloorRoomData, cx: number, cy: number, radius: number, dmg: number): void {
        for (const m of room.mechanics) {
            if (m.broken) continue;
            if (Math.hypot(m.x - cx, m.y - cy) > radius + m.r) continue;
            if (m.kind === 'mist_lamp' && !m.lit) {
                m.lit = true;
                const mn = this._mechNodes.get(m.id);
                const sp = mn?.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = new Color(255, 236, 152, 255);
                this._ringBursts.push({ x: m.x, y: m.y, r: 10, maxR: 88, life: 0.35, maxLife: 0.35, color: new Color(255, 226, 128, 225) });
                this._spawnFloatText(m.x, m.y + 38, '驱雾古灯已点亮!', new Color(255, 232, 138, 255), 14);
                AudioManager.inst.playSfx('pickup');
                continue;
            }
            if (m.kind === 'bamboo_clump' || m.kind === 'ice_crystal' || m.kind === 'poison_pod' || m.kind === 'spirit_ore') {
                m.hp -= dmg;
                this._emitParticles(m.x, m.y, 5, m.kind === 'bamboo_clump' ? new Color(118, 224, 122, 240) : m.kind === 'ice_crystal' ? new Color(138, 232, 255, 240) : new Color(188, 118, 255, 240), 110);
                if (m.hp <= 0) {
                    m.broken = true;
                    const mn = this._mechNodes.get(m.id);
                    if (mn?.isValid) mn.destroy();
                    this._mechNodes.delete(m.id);
                    if (m.kind === 'bamboo_clump') {
                        this._spawnFloatText(m.x, m.y + 24, '劈开竹丛!', new Color(158, 246, 162, 255), 13);
                    } else if (m.kind === 'ice_crystal') {
                        // 寒冰晶块炸裂：冻结半径 145px 内所有敌人 2.6 秒！
                        this._ringBursts.push({ x: m.x, y: m.y, r: 14, maxR: 145, life: 0.32, maxLife: 0.32, color: new Color(128, 236, 255, 240) });
                        this._spawnFloatText(m.x, m.y + 28, '寒冰爆裂 · 冰冻!', new Color(138, 242, 255, 255), 14);
                        AudioManager.inst.playSfx('m_ice');
                        for (const e of this._enemies) {
                            if (e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) <= 145) {
                                e.freezeTimer = Math.max(e.freezeTimer, 2.6);
                                this._damageEnemy(e, 18, false, 0, 0, m.x);
                            }
                        }
                    } else if (m.kind === 'poison_pod') {
                        // 毒孢子囊爆裂：生成 5 秒毒雾圈，引怪去炸可造成持续高额毒伤！
                        this._spawnHazardZone(m.x, m.y, 76, 5.0, 'poison');
                        this._ringBursts.push({ x: m.x, y: m.y, r: 12, maxR: 86, life: 0.30, maxLife: 0.30, color: new Color(158, 242, 128, 230) });
                        this._spawnFloatText(m.x, m.y + 28, '毒孢爆裂!', new Color(178, 252, 138, 255), 14);
                        AudioManager.inst.playSfx('m_poison');
                        for (const e of this._enemies) {
                            if (e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) <= 95) {
                                this._damageEnemy(e, 26, false, 0, 0, m.x);
                            }
                        }
                    } else if (m.kind === 'spirit_ore') {
                        this._ringBursts.push({ x: m.x, y: m.y, r: 8, maxR: 62, life: 0.25, maxLife: 0.25, color: new Color(128, 246, 224, 240) });
                        this._spawnFloatText(m.x, m.y + 28, '采集灵脉矿 · 玄铁+1 灵力+24!', new Color(148, 252, 224, 255), 14);
                        AudioManager.inst.playSfx('coin');
                        this._runIron += 1;
                        this._energy = Math.min(this._maxEnergy, this._energy + 24);
                        this._refreshHud();
                    }
                }
            }
        }
    }

    private _stepBiomeMechanics(dt: number): void {
        if (this._hasteTimer > 0) this._hasteTimer = Math.max(0, this._hasteTimer - dt);
        if (this._warpCd > 0) this._warpCd = Math.max(0, this._warpCd - dt);
        this._mistOverlayGfx?.clear();

        const room = this._floorMap?.rooms.get(this._curRoomKey);
        if (!room || room.mechanics.length === 0) return;

        // 1. 固体机关阻挡玩家走位（竹丛、寒冰晶块、毒孢子囊、导电铜柱）
        for (const m of room.mechanics) {
            if (m.broken) continue;
            if (m.kind === 'bamboo_clump' || m.kind === 'ice_crystal' || m.kind === 'poison_pod' || m.kind === 'thunder_coil') {
                const dx = this._px - m.x;
                const dy = this._py - m.y;
                const d = Math.hypot(dx, dy);
                const minD = m.r + PLAYER_RADIUS - 4;
                if (d > 0.01 && d < minD) {
                    this._px = m.x + (dx / d) * minD;
                    this._py = m.y + (dy / d) * minD;
                }
            }
        }

        // 2. 第 2 大关：周期十字喷火口（预警 -> 十字火柱喷射）
        for (const m of room.mechanics) {
            if (m.kind !== 'lava_vent') continue;
            const phase = (this._fxTime + m.phaseOffset) % 3.6;
            const mn = this._mechNodes.get(m.id);
            const sp = mn?.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (phase < 2.0) {
                if (sp) sp.color = new Color(175, 165, 160, 255);
            } else if (phase < 2.75) {
                if (sp) sp.color = new Color(255, 198, 92, 255);
                if (Math.random() < 0.25) this._emitParticles(m.x, m.y, 1, new Color(255, 164, 62, 230), 65);
            } else {
                if (sp) sp.color = new Color(255, 108, 64, 255);
                if (Math.random() < 0.55) {
                    const dir = Math.floor(Math.random() * 4);
                    const ang = dir * Math.PI * 0.5;
                    const dist = 24 + Math.random() * 110;
                    this._emitParticles(m.x + Math.cos(ang) * dist, m.y + Math.sin(ang) * dist, 1, new Color(255, 122, 48, 245), 95);
                }
                // 十字火柱判定（长度 130px，宽度 28px）
                const inCross = (Math.abs(this._px - m.x) < 22 && Math.abs(this._py - m.y) < 130) ||
                    (Math.abs(this._py - m.y) < 22 && Math.abs(this._px - m.x) < 130);
                if (inCross && this._dodgeTimer <= 0) {
                    this._damagePlayer(1);
                }
            }
        }

        // 3. 第 4 大关：暗紫瘴雾遮罩 + 靠近/攻击点亮驱雾古灯
        let hasUnlitLamp = false;
        for (const m of room.mechanics) {
            if (m.kind !== 'mist_lamp') continue;
            if (!m.lit && Math.hypot(this._px - m.x, this._py - m.y) < 62) {
                this._damageBiomeMechanicsInRadius(room, m.x, m.y, 20, 1);
            }
            if (!m.lit) hasUnlitLamp = true;
        }
        if (hasUnlitLamp && !room.cleared && this._mistOverlayGfx) {
            this._mistOverlayGfx.fillColor = new Color(24, 12, 38, 128);
            this._mistOverlayGfx.rect(-SCREEN_W * 0.5, -SCREEN_H * 0.5, SCREEN_W, SCREEN_H);
            this._mistOverlayGfx.fill();
        }

        // 4. 第 5 大关：成对导电铜柱周期串联闪电链 + 雷纹疾行阵
        const coilsByPair = new Map<number, RoomMechanic[]>();
        for (const m of room.mechanics) {
            if (m.kind === 'thunder_coil') {
                const arr = coilsByPair.get(m.pairId) ?? [];
                arr.push(m);
                coilsByPair.set(m.pairId, arr);
            } else if (m.kind === 'thunder_pad') {
                if (Math.hypot(this._px - m.x, this._py - m.y) < m.r + 10) {
                    if (this._hasteTimer <= 0.2) {
                        this._spawnFloatText(this._px, this._py + 36, '⚡雷纹疾行!', new Color(138, 248, 255, 255), 14);
                    }
                    this._hasteTimer = 3.2;
                }
            }
        }
        for (const pair of coilsByPair.values()) {
            if (pair.length < 2) continue;
            const [a, b] = pair;
            const phase = (this._fxTime + a.phaseOffset) % 3.8;
            if (phase >= 2.7) {
                if (Math.random() < 0.45) {
                    this._spawnLightningBolt(a.x, a.y + 12, b.x, b.y + 12, new Color(128, 238, 255, 240));
                }
                // 检测玩家是否穿越两铜柱间连线
                const abx = b.x - a.x;
                const aby = b.y - a.y;
                const abLen2 = Math.max(1, abx * abx + aby * aby);
                const t = Math.max(0, Math.min(1, ((this._px - a.x) * abx + (this._py - a.y) * aby) / abLen2));
                const projX = a.x + t * abx;
                const projY = a.y + t * aby;
                if (this._dodgeTimer <= 0 && Math.hypot(this._px - projX, this._py - projY) < 22) {
                    this._damagePlayer(1);
                }
            }
        }

        // 5. 第 6 大关：成对双向时空传送阵 + 引力旋涡
        const portals = room.mechanics.filter((m) => m.kind === 'rift_portal');
        if (portals.length >= 2 && this._warpCd <= 0) {
            for (let i = 0; i < portals.length; i++) {
                const pA = portals[i];
                if (Math.hypot(this._px - pA.x, this._py - pA.y) < pA.r) {
                    const pB = portals[(i + 1) % portals.length];
                    this._px = pB.x;
                    this._py = pB.y;
                    this._warpCd = 1.8;
                    this._ringBursts.push({ x: pA.x, y: pA.y, r: 10, maxR: 62, life: 0.28, maxLife: 0.28, color: new Color(122, 248, 236, 235) });
                    this._ringBursts.push({ x: pB.x, y: pB.y, r: 10, maxR: 62, life: 0.28, maxLife: 0.28, color: new Color(122, 248, 236, 235) });
                    this._spawnFloatText(pB.x, pB.y + 34, '时空跃迁!', new Color(138, 252, 238, 255), 14);
                    AudioManager.inst.playSfx('coin');
                    break;
                }
            }
        }
        for (const m of room.mechanics) {
            if (m.kind === 'celestial_pad') {
                const cn = this._mechNodes.get(m.id);
                if (cn?.isValid) cn.angle += dt * 36;
                if (Math.hypot(this._px - m.x, this._py - m.y) < m.r + 14 && this._hasteTimer < 1.2) {
                    this._hasteTimer = 3.2;
                    this._energy = Math.min(this._maxEnergy, this._energy + 18);
                    this._ringBursts.push({ x: m.x, y: m.y, r: 10, maxR: 58, life: 0.30, maxLife: 0.30, color: new Color(246, 228, 148, 225) });
                    this._spawnFloatText(this._px, this._py + 36, '太虚聚灵 +18蓝 · 疾行!', new Color(252, 234, 154, 255), 14);
                }
                continue;
            }
            if (m.kind !== 'rift_vortex') continue;
            const vn = this._mechNodes.get(m.id);
            if (vn?.isValid) vn.angle += dt * 95;
            const dx = m.x - this._px;
            const dy = m.y - this._py;
            const d = Math.hypot(dx, dy);
            if (d > 22 && d < 185 && this._dodgeTimer <= 0) {
                const pull = (1 - d / 185) * 85 * dt;
                const nx = this._px + (dx / d) * pull;
                const ny = this._py + (dy / d) * pull;
                if (this._isPointWalkable(nx, ny, PLAYER_RADIUS)) {
                    this._px = nx;
                    this._py = ny;
                }
            }
        }
    }

    private _stepProjectiles(dt: number): void {
        const room = this._floorMap.rooms.get(this._curRoomKey);
        const kept: Projectile[] = [];

        for (const p of this._projectiles) {
            p.life -= dt;
            if (p.life <= 0) {
                if (p.node?.isValid) p.node.destroy();
                continue;
            }

            if (p.fromPlayer && p.kind === 'homing') {
                let best: ActiveEnemy | null = null;
                let bestD = 360;
                for (const e of this._enemies) {
                    if (e.hp <= 0 || e.blinkHiddenTimer > 0 || p.hitIds.has(e.id)) continue;
                    const d = Math.hypot(e.x - p.x, e.y - p.y);
                    if (d < bestD) { bestD = d; best = e; }
                }
                if (best) {
                    const desired = Math.atan2(best.y - p.y, best.x - p.x);
                    const curAng = Math.atan2(p.vy, p.vx);
                    const spd = Math.hypot(p.vx, p.vy);
                    let diff = desired - curAng;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    const nextAng = curAng + Math.max(-dt * 7.5, Math.min(dt * 7.5, diff));
                    p.vx = Math.cos(nextAng) * spd;
                    p.vy = Math.sin(nextAng) * spd;
                }
            } else if (!p.fromPlayer && p.kind === 'enemy_homing') {
                // 召唤师慢速追踪灵符（可被翻滚或近战劈散）
                const desired = Math.atan2(this._py - p.y, this._px - p.x);
                const curAng = Math.atan2(p.vy, p.vx);
                const spd = Math.hypot(p.vx, p.vy);
                let diff = desired - curAng;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                const nextAng = curAng + Math.max(-dt * 2.2, Math.min(dt * 2.2, diff));
                p.vx = Math.cos(nextAng) * spd;
                p.vy = Math.sin(nextAng) * spd;
            }

            const prevX = p.x;
            const prevY = p.y;
            p.x += p.vx * dt;
            p.y += p.vy * dt;

            const isBlockedByWallOrPillar = (tx: number, ty: number): boolean => {
                if (!this._isPointWalkable(tx, ty, 4)) return true;
                if (room && p.kind !== 'sword_wave' && p.kind !== 'homing') {
                    for (const pil of room.pillars) {
                        if (Math.hypot(tx - pil.x, ty - pil.y) < pil.r + p.radius * 0.6) return true;
                    }
                    for (const w of room.walls) {
                        if (Math.abs(tx - w.x) < w.w * 0.5 + p.radius * 0.5 && Math.abs(ty - w.y) < w.h * 0.5 + p.radius * 0.5) return true;
                    }
                }
                return false;
            };

            if (isBlockedByWallOrPillar(p.x, p.y)) {
                if (p.fromPlayer && (p.bounceLeft ?? 0) > 0) {
                    const hitX = isBlockedByWallOrPillar(p.x, prevY);
                    const hitY = isBlockedByWallOrPillar(prevX, p.y);
                    if (hitX) p.vx = -p.vx;
                    if (hitY) p.vy = -p.vy;
                    if (!hitX && !hitY) { p.vx = -p.vx; p.vy = -p.vy; }
                    p.x = prevX + p.vx * dt * 0.4;
                    p.y = prevY + p.vy * dt * 0.4;
                    p.bounceLeft = (p.bounceLeft ?? 1) - 1;
                    p.life = Math.min(p.maxLife + 0.45, p.life + 0.35);
                    p.hitIds.clear();
                    AudioManager.inst.playSfx('ricochet');
                    this._emitParticles(prevX, prevY, 6, p.accent, 150);
                } else {
                    if (p.fromPlayer && this._buffs.splashLevel > 0) {
                        this._triggerWeaponSplash(prevX, prevY, p.damage, p.color);
                    }
                    if (p.node?.isValid) p.node.destroy();
                    this._emitParticles(p.x, p.y, 4, p.color, 110);
                    continue;
                }
            }

            if (p.node?.isValid) {
                p.node.setPosition(p.x, p.y, 0);
                if (p.spinSpeed && p.spinSpeed > 0) {
                    p.node.angle += dt * p.spinSpeed;
                } else if (p.kind === 'enemy_orb' || p.kind === 'enemy_homing') {
                    p.node.angle += dt * 320;
                } else {
                    p.node.angle = (Math.atan2(p.vy, p.vx) * 180) / Math.PI;
                }
            }
            p.trail.push({ x: p.x, y: p.y });
            if (p.trail.length > (p.kind === 'homing' ? 9 : 5)) p.trail.shift();

            if (p.fromPlayer) {
                if (room) {
                    let hitMech = false;
                    for (const m of room.mechanics) {
                        if (m.broken) continue;
                        if (m.kind === 'bamboo_clump' || m.kind === 'ice_crystal' || m.kind === 'poison_pod' || m.kind === 'mist_lamp' || m.kind === 'spirit_ore') {
                            if (Math.hypot(p.x - m.x, p.y - m.y) < m.r + p.radius) {
                                this._damageBiomeMechanicsInRadius(room, m.x, m.y, 16, p.damage);
                                hitMech = true;
                                break;
                            }
                        }
                    }
                    if (hitMech && p.pierceLeft <= 1) { if (p.node?.isValid) p.node.destroy(); continue; }
                    let hitCrate = false;
                    for (const c of room.crates) {
                        if (!c.broken && Math.hypot(p.x - c.x, p.y - c.y) < 24 + p.radius) {
                            this._damageCratesInRadius(c.x, c.y, 12, p.damage);
                            hitCrate = true;
                            break;
                        }
                    }
                    if (hitCrate && p.pierceLeft <= 1) { if (p.node?.isValid) p.node.destroy(); continue; }
                }

                let consumed = false;
                for (const e of this._enemies) {
                    if (e.hp <= 0 || e.blinkHiddenTimer > 0 || p.hitIds.has(e.id)) continue;
                    if (Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + p.radius) {
                        p.hitIds.add(e.id);
                        const kbScale = p.kind === 'fire' ? 140 : 85;
                        const spd = Math.max(1, Math.hypot(p.vx, p.vy));
                        this._damageEnemy(e, p.damage, p.isCrit, (p.vx / spd) * kbScale, (p.vy / spd) * kbScale, p.x);
                        if (this._buffs.splashLevel > 0) {
                            this._triggerWeaponSplash(p.x, p.y, p.damage, p.color, e.id);
                        }

                        if (p.weaponId === 'popcorn_cannon') {
                            // 爆米花玉米炮专属命中：炸出一蓬奶白爆米花碎粒 + 金黄轻闪环
                            this._emitParticles(p.x, p.y, 10, new Color(255, 250, 224, 255), 210);
                            this._emitParticles(p.x, p.y, 5, new Color(255, 216, 98, 255), 160);
                            this._ringBursts.push({ x: p.x, y: p.y, r: 6, maxR: 38, life: 0.20, maxLife: 0.20, color: new Color(255, 244, 182, 235) });
                        } else if (p.weaponId === 'drunken_gourd') {
                            // 醉仙酒葫芦专属命中：青翠酒花飞溅 + 地面留下一滩 1.8s 敌伤灼烧灵酒火（绝不伤玩家！）
                            e.burnTimer = 2.6;
                            this._emitParticles(p.x, p.y, 8, new Color(132, 242, 196, 255), 175);
                            this._ringBursts.push({ x: p.x, y: p.y, r: 8, maxR: 46, life: 0.22, maxLife: 0.22, color: new Color(128, 236, 196, 225) });
                            if (this._playerWineZones.length < 6) {
                                this._spawnPlayerWineZone(p.x, p.y, 44, 1.8, Math.max(6, Math.round(p.damage * 0.45)));
                            }
                        } else if (p.kind === 'fire') {
                            e.burnTimer = 2.2;
                            this._ringBursts.push({ x: p.x, y: p.y, r: 6, maxR: 34, life: 0.18, maxLife: 0.18, color: new Color(255, 148, 62, 220) });
                        } else if (p.kind === 'frost') {
                            e.freezeTimer = Math.max(e.freezeTimer, 1.8);
                            this._ringBursts.push({ x: p.x, y: p.y, r: 6, maxR: 30, life: 0.20, maxLife: 0.20, color: new Color(110, 236, 255, 220) });
                        }

                        p.pierceLeft -= 1;
                        if (p.pierceLeft <= 0) {
                            consumed = true;
                            break;
                        }
                    }
                }
                if (consumed) { if (p.node?.isValid) p.node.destroy(); continue; }
            } else {
                // V12：随身灵植掩体（铁壳冬瓜/撑天竹/落花生）真实拦截抵挡敌方弹幕！
                let blockedByCover = false;
                for (const cv of this._portableCovers) {
                    if (Math.hypot(p.x - cv.x, p.y - cv.y) <= cv.r + p.radius) {
                        if (p.node?.isValid) p.node.destroy();
                        this._emitParticles(p.x, p.y, 6, new Color(142, 246, 198, 255), 140);
                        this._ringBursts.push({ x: p.x, y: p.y, r: 4, maxR: 22, life: 0.14, maxLife: 0.14, color: new Color(136, 246, 204, 210) });
                        blockedByCover = true;
                        break;
                    }
                }
                if (blockedByCover) continue;
                if (Math.hypot(p.x - this._px, p.y - this._py) <= PLAYER_RADIUS + p.radius - 3) {
                    if (p.node?.isValid) p.node.destroy();
                    this._damagePlayer(p.damage);
                    this._spawnSpriteFx('fx_burst_explosion', p.x, p.y, 52, 52, Math.random() * 360, 0.16, 0.5, 1.0, 90);
                    continue;
                }
            }

            kept.push(p);
        }
        this._projectiles = kept;
    }

    private _stepDropsAndFx(dt: number): void {
        this._stepBiomeAmbientParticles(dt);
        this._stepPortableDeployables(dt);

        const app = GameApp.inst;
        const petActive = app?.saveData.farm.petAdopted !== false;
        const petCollar = !!app?.saveData.farm.petCollarUpgraded;
        if (this._dngPetNode) this._dngPetNode.active = petActive;

        // 寻找最值得青云灵狐飞扑拾取的战利品（回血丹仅在主角不满血时拾取，满血留地绝不浪费！）
        let petTargetDrop: DropOrb | null = null;
        if (petActive) {
            let bestDist = 560;
            for (const cand of this._drops) {
                if (cand.z >= 20) continue;
                if (cand.kind === 'heal' && this._hp >= this._maxHp) continue;
                const dFox = Math.hypot(cand.x - this._dngPetX, cand.y - this._dngPetY);
                if (dFox < bestDist && Math.hypot(cand.x - this._px, cand.y - this._py) < 620) {
                    bestDist = dFox;
                    petTargetDrop = cand;
                }
            }
            // 动态跟随锚点始终落在主角面朝方向的斜后方（主角朝左时灵狐自然跟在右后侧，绝不挡脸！）
            const goalX = petTargetDrop ? petTargetDrop.x : this._px - this._facingX * 44;
            const goalY = petTargetDrop ? petTargetDrop.y : this._py - 10;
            const fdx = goalX - this._dngPetX;
            const fdy = goalY - this._dngPetY;
            const fd = Math.hypot(fdx, fdy);
            const distToPlayer = Math.hypot(this._px - this._dngPetX, this._py - this._dngPetY);

            // 双阈值迟滞舒适圈：距离 >54px 起步追随，<18px 平滑收步停稳，消除 4px 临界原地抽动
            if (petTargetDrop || distToPlayer < 24) {
                this._dngPetFollowing = true;
            } else if (fd > 54) {
                this._dngPetFollowing = true;
            } else if (fd < 18) {
                this._dngPetFollowing = false;
            }

            const maxSpd = (petCollar ? 500 : 375) * (petTargetDrop ? 1.15 : 0.84);
            let targetVx = 0;
            let targetVy = 0;
            if ((petTargetDrop || this._dngPetFollowing) && fd > 2) {
                const slowR = petTargetDrop ? 28 : 56;
                const desiredSpd = maxSpd * Math.min(1, Math.max(0.20, fd / slowR));
                targetVx = (fdx / fd) * desiredSpd;
                targetVy = (fdy / fd) * desiredSpd;
            }
            const steer = Math.min(1, dt * (petTargetDrop ? 11.5 : 8.5));
            this._dngPetVx += (targetVx - this._dngPetVx) * steer;
            this._dngPetVy += (targetVy - this._dngPetVy) * steer;
            this._dngPetX += this._dngPetVx * dt;
            this._dngPetY += this._dngPetVy * dt;

            const curSpd = Math.hypot(this._dngPetVx, this._dngPetVy);
            const foxMoving = curSpd > 18;
            this._dngPetNode?.setPosition(this._dngPetX, this._dngPetY, 0);

            // 实时 Y 轴深度遮挡排序：走到主角身后自动落入后层，不再踩在主角腿面上
            if (this._dngPetNode && this._playerNode) {
                const pIdx = this._playerNode.getSiblingIndex();
                const fIdx = this._dngPetNode.getSiblingIndex();
                if (this._dngPetY > this._py + 3 && fIdx > pIdx) {
                    this._dngPetNode.setSiblingIndex(pIdx);
                } else if (this._dngPetY < this._py - 3 && fIdx < pIdx) {
                    this._playerNode.setSiblingIndex(fIdx);
                }
            }

            this._dngPetRig?.step({
                dt,
                moving: foxMoving,
                moveDx: foxMoving ? this._dngPetVx : fdx,
                moveDy: foxMoving ? this._dngPetVy : fdy,
                speedRatio: Math.min(1, curSpd / Math.max(1, maxSpd)),
                idleFacingX: this._facingX,
                excited: !!petTargetDrop,
                pickupSnap: !!petTargetDrop && fd < 28,
            });
        }

        if (this._fullHpHealTipCd > 0) this._fullHpHealTipCd = Math.max(0, this._fullHpHealTipCd - dt);
        const keptDrops: DropOrb[] = [];
        for (const d of this._drops) {
            d.life -= dt;
            if (d.life <= 0) {
                if (d.node?.isValid) d.node.destroy();
                continue;
            }
            // 抛物线落地弹跳物理
            if (d.z > 0 || d.vz > 0) {
                d.vz -= 520 * dt;
                d.z += d.vz * dt;
                if (d.z <= 0) {
                    d.z = 0;
                    d.vz = Math.abs(d.vz) > 45 ? Math.abs(d.vz) * 0.42 : 0;
                }
            }
            d.vx *= Math.max(0, 1 - dt * 5);
            d.vy *= Math.max(0, 1 - dt * 5);
            const dx = this._px - d.x;
            const dy = this._py - d.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const skipHealPull = d.kind === 'heal' && this._hp >= this._maxHp;
            if (!skipHealPull && dist < 185 && d.z < 12) {
                const pull = (1 - dist / 185) * 480 + 180;
                d.x += (dx / dist) * pull * dt;
                d.y += (dy / dist) * pull * dt;
            } else {
                d.x += d.vx * dt;
                d.y += d.vy * dt;
            }
            if (d.node?.isValid) {
                const bob = d.z > 0 ? d.z : Math.sin(this._fxTime * 5 + d.x) * 2.5;
                d.node.setPosition(d.x, d.y + bob, 0);
                const pulse = 1 + Math.sin(this._fxTime * 6 + d.y) * 0.08;
                d.node.setScale(pulse, pulse, 1);
            }
            const foxDist = petActive ? Math.hypot(this._dngPetX - d.x, this._dngPetY - d.y) : 9999;
            if (skipHealPull && dist < 38 && d.z < 12 && this._fullHpHealTipCd <= 0) {
                this._fullHpHealTipCd = 4.5;
                this._spawnFloatText(d.x, d.y + 28, '回血葫芦 (生命已满·留地备用)', new Color(255, 196, 178, 245), 12);
            }
            if (!skipHealPull && (dist < 28 || (d.z < 18 && foxDist < 34))) {
                const fxX = d.x;
                const fxY = d.y;
                if (d.node?.isValid) d.node.destroy();
                AudioManager.inst.playSfx(d.kind === 'gold' || d.kind === 'iron' ? 'coin' : 'pickup');
                this._spawnSpriteFx('fx_burst_explosion', fxX, fxY + 8, 34, 34, Math.random() * 360, 0.14, 0.5, 1.0, 90, new Color(255, 240, 165, 200));
                if (d.kind === 'gold') {
                    this._runGold += d.amount;
                    this._spawnFloatText(fxX, fxY + 26, `+${d.amount} 金`, new Color(252, 220, 96, 255), 13);
                } else if (d.kind === 'energy') {
                    this._energy = Math.min(this._maxEnergy, this._energy + d.amount);
                } else if (d.kind === 'heal') {
                    this._hp = Math.min(this._maxHp, this._hp + d.amount);
                    this._spawnFloatText(this._px, this._py + 34, `+${d.amount} 生命`, new Color(102, 244, 146, 255), 14);
                } else if (d.kind === 'iron') {
                    this._runIron += d.amount;
                    this._spawnFloatText(fxX, fxY + 28, `+${d.amount} 玄铁`, new Color(180, 224, 255, 255), 14);
                }
                continue;
            }
            keptDrops.push(d);
        }
        this._drops = keptDrops;

        this._slashArcs = this._slashArcs.filter((s) => { s.life -= dt; return s.life > 0; });
        this._lightningBolts = this._lightningBolts.filter((b) => { b.life -= dt; return b.life > 0; });
        this._beamFx = this._beamFx.filter((b) => {
            b.life -= dt;
            return b.life > 0;
        });
        const nextStrikes: typeof this._delayedStrikes = [];
        // 驱动 Flipbook 序列帧动画特效（itch.io 像素/奇幻帧动画）
        this._flipbooks = this._flipbooks.filter((fb) => {
            if (!fb.node?.isValid) return false;
            fb.elapsed += dt;
            const rawIdx = Math.floor(fb.elapsed * fb.fps);
            if (!fb.loop && rawIdx >= fb.frames) {
                fb.node.destroy();
                return false;
            }
            const idx = fb.loop ? (rawIdx % fb.frames) : rawIdx;
            if (idx !== fb.lastIdx) {
                fb.lastIdx = idx;
                void ArtLoader.loadSpriteFrame(`${fb.prefix}_${idx}`).then((sf) => {
                    if (sf && fb.node?.isValid) {
                        const sp = fb.node.getChildByName('ArtSprite')?.getComponent(Sprite);
                        if (sp) sp.spriteFrame = sf;
                    }
                });
            }
            return true;
        });

        for (const st of this._delayedStrikes) {
            st.timer -= dt;
            if (st.node?.isValid) {
                const p = 1 - Math.max(0, Math.min(1, st.timer / st.maxTimer));
                st.node.angle = (st.node.angle + dt * (90 + p * 160)) % 360;
                const sc = 0.55 + p * 0.55;
                st.node.setScale(sc, sc, 1);
            }
            if (st.timer <= 0) {
                if (st.node?.isValid) st.node.destroy();
                if (st.kind === 'thunder') {
                    AudioManager.inst.playSfx('m_thunder');
                    this._triggerShake(0.14, 4.5);
                    this._playFlipbook('vfx_thunder', st.x, st.y + 16, st.r * 2.4, 0, 18);
                    this._emitParticles(st.x, st.y, 10, new Color(168, 232, 255, 255), 180);
                    if (Math.hypot(this._px - st.x, this._py - st.y) <= st.r) this._damagePlayer(st.dmg);
                } else if (st.kind === 'poison') {
                    AudioManager.inst.playSfx('m_poison');
                    this._playFlipbook('vfx_poison', st.x, st.y, st.r * 2.3, 0, 16);
                    this._spawnHazardZone(st.x, st.y, st.r, 4.2, 'poison');
                    if (Math.hypot(this._px - st.x, this._py - st.y) <= st.r) this._damagePlayer(st.dmg);
                } else if (st.kind === 'ice') {
                    AudioManager.inst.playSfx('m_ice');
                    this._playFlipbook('vfx_ice', st.x, st.y, st.r * 2.4, 0, 18);
                    this._spawnHazardZone(st.x, st.y, st.r, 3.2, 'frost');
                    if (Math.hypot(this._px - st.x, this._py - st.y) <= st.r) this._damagePlayer(st.dmg);
                }
            } else {
                nextStrikes.push(st);
            }
        }
        this._delayedStrikes = nextStrikes;

        this._ringBursts = this._ringBursts.filter((r) => {
            r.life -= dt;
            const t = 1 - Math.max(0, r.life / r.maxLife);
            r.r = 6 + (r.maxR - 6) * t;
            return r.life > 0;
        });
        this._spriteBursts = this._spriteBursts.filter((sb) => {
            sb.life -= dt;
            if (sb.life <= 0) {
                if (sb.node?.isValid) sb.node.destroy();
                return false;
            }
            const t = 1 - sb.life / sb.maxLife;
            const sc = sb.startScale + (sb.endScale - sb.startScale) * t;
            if (sb.node?.isValid) {
                sb.node.setScale(sc, sb.flipY ? -sc : sc, 1);
                if (sb.spinSpeed !== 0) sb.node.angle += sb.spinSpeed * dt;
            }
            if (sb.sp) {
                const al = Math.floor((1 - t) * sb.baseColor.a);
                sb.sp.color = new Color(sb.baseColor.r, sb.baseColor.g, sb.baseColor.b, al);
            }
            return true;
        });
        this._particles = this._particles.filter((pt) => {
            pt.life -= dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vx *= Math.max(0, 1 - dt * 5);
            pt.vy *= Math.max(0, 1 - dt * 5);
            return pt.life > 0;
        });
        this._floatTexts = this._floatTexts.filter((ft) => {
            ft.life -= dt;
            ft.y += ft.vy * dt;
            ft.vy *= Math.max(0, 1 - dt * 2.5);
            ft.node.setPosition(ft.x, ft.y, 0);
            if (ft.life <= 0) {
                if (ft.node?.isValid) ft.node.destroy();
                return false;
            }
            return true;
        });
    }

    private _checkRoomClearAndDoors(): void {
        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room) return;

        if (!room.cleared && this._enemies.length === 0 && this._telegraphs.length === 0) {
            if (this._pendingWaves.length > 0) {
                this._spawnNextWave();
            } else {
                room.cleared = true;
                if (room.type !== 'boss') {
                    this._setRoomGatesLocked(room.key, false);
                } else {
                    this._setRoomGatesLocked(room.key, true);
                }
                this._projectiles = this._projectiles.filter((p) => {
                    if (!p.fromPlayer) {
                        if (p.node?.isValid) p.node.destroy();
                        return false;
                    }
                    return true;
                });
                this._rebuildDoorLabels();
                this._redrawMinimap();
                this._showBanner(room.type === 'boss' ? '首领讨伐完毕 · 下层传送门已开启！' : '房间清理完毕 · 封印门闸已开启');
                AudioManager.inst.playSfx('room_clear');

                if (room.type === 'portal' || room.type === 'boss') {
                    room.portalActive = true;
                    this._spawnPortalVisual();
                    this._recordStageClearProgress();
                }
            }
        }

        if (room.cleared && room.type !== 'boss') {
            for (const candidate of this._floorMap.rooms.values()) {
                if (candidate.key === this._curRoomKey) continue;
                // 玩家走到走廊中段靠近门洞（距房间边界 140px 内）就提前揭开迷雾，绝不出现人走进黑块里的情况！
                if (Math.abs(this._px - candidate.worldX) <= candidate.halfW + 140 &&
                    Math.abs(this._py - candidate.worldY) <= candidate.halfH + 140) {
                    this._dismissRoomFog(candidate.key);
                }
                if (Math.abs(this._px - candidate.worldX) <= candidate.halfW - 24 &&
                    Math.abs(this._py - candidate.worldY) <= candidate.halfH - 24) {
                    this._onPlayerEnteredRoom(candidate);
                    return;
                }
            }
        }

        const interText = this._getInteractPrompt(room);
        this._interactBtn.active = !!interText;
        if (interText) this._interactLbl.string = interText;
    }

    private _getInteractPrompt(room: FloorRoomData): string | null {
        const rx = this._px - room.worldX;
        const ry = this._py - room.worldY;
        if (room.type === 'treasure' && !room.chestOpened && Math.hypot(rx, ry - 18) < 92) {
            return '按 E 开启秘境武器宝箱';
        }
        if (room.type === 'altar' && !room.altarUsed && Math.hypot(rx, ry - 26) < 126) {
            return '按 E 祈福 · 灵泉三选一';
        }
        if (room.type === 'shop' && Math.hypot(rx, ry - 24) < 118) {
            return '按 E 打开秘境铁匠铺';
        }
        if (room.type === 'fountain' && room.fountainWishesLeft > 0 && Math.hypot(rx, ry - 18) < 115) {
            return `按 E 许愿池投币 (15金 · 剩${room.fountainWishesLeft}次)`;
        }
        if (room.type === 'reforge' && room.reforgeUsesLeft > 0 && Math.hypot(rx, ry - 18) < 115) {
            return `按 E 重铸高阶武器 (12金 · 剩余 ${room.reforgeUsesLeft}/2 次)`;
        }
        if (room.portalActive && Math.hypot(rx, ry - 20) < 88) {
            return this._stageNum >= DUNGEON_TOTAL_STAGES ? '按 E 凯旋通关!' : '按 E 进入下一层';
        }
        return null;
    }

    private _tryInteract(): void {
        if (this._modalOpen) return;
        const room = this._floorMap.rooms.get(this._curRoomKey);
        if (!room) return;
        const rx = this._px - room.worldX;
        const ry = this._py - room.worldY;

        if (room.type === 'treasure' && !room.chestOpened && Math.hypot(rx, ry - 18) < 92) {
            room.chestOpened = true;
            if (this._chestNode?.isValid) ArtLoader.applySprite(this._chestNode, 'dng_chest_open', 78, 70);
            this._redrawMinimap();
            this._rebuildDoorLabels();
            const drop = room.chestWeapon ?? rollWeaponDrop(this._stageNum);
            this._showWeaponPickupModal(drop, '开启秘境宝箱');
            return;
        }
        if (room.type === 'altar' && !room.altarUsed && Math.hypot(rx, ry - 26) < 126) {
            this._showAltarModal(room);
            return;
        }
        if (room.type === 'shop' && Math.hypot(rx, ry - 24) < 118) {
            this._showShopModal(room);
            return;
        }
        if (room.type === 'fountain' && room.fountainWishesLeft > 0 && Math.hypot(rx, ry - 18) < 115) {
            if (this._runGold < 15) {
                this._spawnFloatText(this._px, this._py + 36, '金币不足 (需15金)', new Color(255, 138, 128, 255), 14);
                return;
            }
            this._runGold -= 15;
            room.fountainWishesLeft -= 1;
            AudioManager.inst.playSfx('coin');
            const roll = Math.random();
            if (roll < 0.34) {
                this._hp = Math.min(this._maxHp, this._hp + 2);
                this._shield = this._maxShield;
                this._spawnFloatText(this._px, this._py + 40, '灵泉赐福 · 生命+2 护盾回满!', new Color(128, 252, 168, 255), 15);
            } else if (roll < 0.68) {
                this._buffs.dmgMult += 0.12;
                this._buffs.critBonus += 0.05;
                this._spawnFloatText(this._px, this._py + 40, '灵泉神佑 · 伤害+12% 暴击+5%!', new Color(255, 224, 122, 255), 15);
            } else {
                const drop = rollWeaponDrop(this._stageNum + 3);
                this._showWeaponPickupModal(drop, '灵泉许愿池爆出珍稀武器');
            }
            this._refreshHud();
            return;
        }
        if (room.type === 'reforge' && room.reforgeUsesLeft > 0 && Math.hypot(rx, ry - 18) < 115) {
            if (this._runGold < 12) {
                this._spawnFloatText(this._px, this._py + 36, '金币不足 (需12金)', new Color(255, 138, 128, 255), 14);
                return;
            }
            this._runGold -= 12;
            room.reforgeUsesLeft -= 1;
            const newWpn = rollWeaponDrop(this._stageNum + 5);
            this._weapons[this._activeWeaponIdx] = newWpn;
            this._syncHeldWeaponSprite();
            AudioManager.inst.playSfx('harvest');
            const def = getWeaponDef(newWpn.id);
            this._spawnFloatText(this._px, this._py + 42, `重铸成功 · ${def.name}!`, new Color(168, 255, 192, 255), 15);
            this._refreshHud();
            return;
        }
        if (room.portalActive && Math.hypot(rx, ry - 20) < 88) {
            if (this._stageNum >= DUNGEON_TOTAL_STAGES) {
                this._showRunEndModal(true);
            } else if (this._stageNum % 10 === 0) {
                // 打通一洲关底大 Boss（X-10）后弹出「洲域凯旋结算页」，可选回主岛种地整备或乘胜追击！
                this._showChapterClearModal();
            } else {
                this._enterStage(this._stageNum + 1);
            }
        }
    }

    private _showWeaponPickupModal(drop: WeaponInstance, title: string): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const def = getWeaponDef(drop.id);
        const curW = this._getActiveWeapon();
        const offIdx: 0 | 1 = this._activeWeaponIdx === 0 ? 1 : 0;
        const offW = this._weapons[offIdx];

        const panel = this._createModalPanel(560, 350, title);
        const iconNode = this._uiNode('DropWpnIcon', panel);
        iconNode.setPosition(0, 94, 0);
        ArtLoader.applySprite(iconNode, def.artKey, 108, 46);

        this._addLabel(panel, getWeaponDisplayName(drop), 22, hexToColor(RARITY_COLORS[drop.rarity]), 0, 44, true, 2);
        this._addLabel(panel, `${def.tag}  ·  伤害 ${getWeaponDamage(drop, this._buffs.dmgMult)}  ·  耗蓝 ${def.energyCost}`, 15, new Color(214, 240, 232, 255), 0, 12, false, 1.4);
        this._addLabel(panel, def.desc, 13, new Color(236, 236, 230, 245), 0, -22, false, 1.2);

        this._makeButton(panel, 'EquipMain', -160, -104, 200, 46, `替换当前(${getWeaponDef(curW.id).name})`, new Color(36, 118, 92, 245), new Color(252, 224, 138, 255), () => {
            this._weapons[this._activeWeaponIdx] = drop;
            this._syncHeldWeaponSprite();
            this._closeModal();
            this._refreshHud();
        }, 13);
        const offLabel = offW ? `替换副手(${getWeaponDef(offW.id).name})` : '装入副武器槽 (激活Q切)';
        this._makeButton(panel, 'EquipOff', 64, -104, 200, 46, offLabel, new Color(42, 82, 116, 245), new Color(172, 224, 252, 255), () => {
            this._weapons[offIdx] = drop;
            this._closeModal();
            this._refreshHud();
            if (!offW) {
                this._spawnFloatText(this._px, this._py + 42, '✦ 副武器槽已激活 · 按 Q 切换双武器!', new Color(148, 242, 255, 255), 14);
            }
        }, 13);
        this._makeButton(panel, 'DropLeave', 214, -104, 82, 46, '放弃', new Color(68, 46, 46, 235), new Color(196, 146, 140, 220), () => {
            this._closeModal();
        }, 14);
    }

    private _showAltarModal(room: FloorRoomData): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const panel = this._createModalPanel(840, 360, '古灵神像 · 选择 1 项强化祝福');

        const mechIds = new Set(['ricochet_shot', 'element_splash', 'pierce_edge']);
        const mechPool = ALTAR_BLESSINGS.filter((b) => mechIds.has(b.id)).sort(() => Math.random() - 0.5);
        const statPool = ALTAR_BLESSINGS.filter((b) => !mechIds.has(b.id)).sort(() => Math.random() - 0.5);
        // 每次三选一保底必刷至少 1 项弹射/溅射/穿透机制质变祝福！
        const shuffled = [mechPool[0], statPool[0], statPool[1]].filter(Boolean).sort(() => Math.random() - 0.5);
        shuffled.forEach((b, idx) => {
            const cx = (idx - 1) * 256;
            const card = this._uiNode(`Bless_${b.id}`, panel);
            card.setPosition(cx, -12, 0);
            card.addComponent(UITransform).setContentSize(236, 210);
            const cg = card.addComponent(Graphics);
            cg.fillColor = new Color(28, 48, 52, 245);
            cg.strokeColor = hexToColor(b.color, 240);
            cg.lineWidth = 2.8;
            cg.roundRect(-118, -105, 236, 210, 12);
            cg.fill();
            cg.stroke();

            this._addLabel(card, b.title, 20, hexToColor(b.color), 0, 52, true, 1.8);
            const dLbl = this._addLabel(card, b.desc, 14, new Color(235, 242, 240, 250), 0, -6, false, 1.2);
            dLbl.overflow = Label.Overflow.SHRINK;
            dLbl.node.getComponent(UITransform)?.setContentSize(206, 72);

            this._makeButton(card, 'Pick', 0, -72, 140, 38, '领悟此祝福', new Color(36, 118, 94, 245), new Color(250, 224, 142, 255), () => {
                room.altarUsed = true;
                b.apply(this);
                this._closeModal();
                this._redrawMinimap();
                this._rebuildDoorLabels();
                this._showBanner(`已获得祝福：${b.title}`);
                this._refreshHud();
            }, 14);
        });
    }

    private _showShopModal(room: FloorRoomData): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const offerCount = room.shopOffers.length;
        const panelW = offerCount >= 4 ? 950 : 760;
        const cardW = offerCount >= 4 ? 206 : 212;
        const spacing = offerCount >= 4 ? 222 : 232;
        const panel = this._createModalPanel(panelW, 370, `秘境铁匠铺 · 本局金币 ${this._runGold}`);

        room.shopOffers.forEach((offer: ShopOffer, idx: number) => {
            const cx = (idx - (offerCount - 1) / 2) * spacing;
            const card = this._uiNode(`Offer_${offer.id}`, panel);
            card.setPosition(cx, -4, 0);
            const cg = card.addComponent(Graphics);
            cg.fillColor = offer.kind === 'mod' ? new Color(36, 46, 68, 248) : new Color(28, 44, 48, 245);
            cg.strokeColor = offer.kind === 'mod' ? new Color(128, 214, 255, 240) : new Color(214, 182, 116, 220);
            cg.lineWidth = 2.2;
            cg.roundRect(-cardW / 2, -98, cardW, 196, 12);
            cg.fill();
            cg.stroke();

            const curW = this._getActiveWeapon();
            const isMaxTier = offer.kind === 'upgrade' && curW.rarity >= 4;
            const title = offer.kind === 'weapon' && offer.weapon
                ? getWeaponDisplayName(offer.weapon)
                : offer.kind === 'upgrade'
                    ? `升阶武器 (${curW.rarity}/4 → ${Math.min(4, curW.rarity + 1)}/4)`
                    : offer.label;
            const tLbl = this._addLabel(card, title, 14, offer.kind === 'mod' ? new Color(152, 232, 255, 255) : new Color(252, 234, 174, 255), 0, 48, true, 1.5);
            tLbl.overflow = Label.Overflow.SHRINK;
            tLbl.node.getComponent(UITransform)?.setContentSize(cardW - 18, 44);
            const subInfo = offer.kind === 'upgrade'
                ? (isMaxTier ? '已达最高 4/4 阶 (满阶)' : `售价：${offer.cost}金 · 伤害+22%`)
                : offer.kind === 'mod'
                    ? `售价：${offer.cost}金 · 本局永久生效`
                    : `售价：${offer.cost} 金币`;
            this._addLabel(card, subInfo, 12, new Color(188, 232, 220, 255), 0, 4, false, 1.2);

            const canBuy = !offer.bought && !isMaxTier && this._runGold >= offer.cost;
            this._makeButton(
                card, 'Buy', 0, -56, 142, 40,
                offer.bought ? '已售罄' : isMaxTier ? '已满阶(4/4)' : '购买',
                canBuy ? new Color(38, 122, 92, 245) : new Color(62, 66, 68, 220),
                canBuy ? new Color(252, 224, 138, 255) : new Color(128, 136, 138, 180),
                () => {
                    if (!canBuy) return;
                    this._runGold -= offer.cost;
                    offer.bought = true;
                    AudioManager.inst.playSfx('coin');
                    if (offer.kind === 'heal') {
                        this._hp = Math.min(this._maxHp, this._hp + 4);
                        this._showShopModal(room);
                    } else if (offer.kind === 'upgrade') {
                        const cur = this._getActiveWeapon();
                        if (cur.rarity < 4) cur.rarity = (cur.rarity + 1) as WeaponRarity;
                        this._showBanner(`铁匠锻造成功：${getWeaponDisplayName(cur)}`);
                        this._showShopModal(room);
                    } else if (offer.kind === 'mod' && offer.modId) {
                        if (offer.modId === 'bounce') {
                            this.applyBuffBounce(2);
                            this._showBanner('✦ 铭文生效：子弹撞墙弹射 +2 / 雷链折跃 +2!');
                        } else if (offer.modId === 'splash') {
                            this.applyBuffSplash(1);
                            this._showBanner('✦ 铭文生效：全武器命中触发 45% 元素溅射波!');
                        } else if (offer.modId === 'pierce') {
                            this.applyBuffPierce(1);
                            this._showBanner('✦ 铭文生效：弹道额外穿透 +1，弹速 +15%!');
                        }
                        this._showShopModal(room);
                    } else if (offer.kind === 'weapon' && offer.weapon) {
                        this._showWeaponPickupModal(offer.weapon, '铁匠锻造武器');
                    }
                    this._refreshHud();
                },
                15
            );
        });

        this._makeButton(panel, 'CloseShop', 0, -142, 160, 40, '离开铁匠铺', new Color(58, 44, 44, 235), new Color(192, 152, 136, 220), () => this._closeModal(), 15);
    }

    private _createModalPanel(w: number, h: number, title: string): Node {
        const mask = this._uiNode('Mask', this._modalLayer);
        mask.addComponent(UITransform).setContentSize(SCREEN_W, SCREEN_H);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(8, 14, 16, 195);
        mg.rect(-SCREEN_W / 2, -SCREEN_H / 2, SCREEN_W, SCREEN_H);
        mg.fill();
        mask.on(Node.EventType.TOUCH_START, () => {});

        const panel = this._uiNode('Panel', this._modalLayer);
        const pg = panel.addComponent(Graphics);
        pg.fillColor = new Color(20, 34, 38, 250);
        pg.strokeColor = new Color(216, 196, 142, 240);
        pg.lineWidth = 3;
        pg.roundRect(-w / 2, -h / 2, w, h, 14);
        pg.fill();
        pg.stroke();
        this._addLabel(panel, title, 22, new Color(252, 240, 202, 255), 0, h / 2 - 36, true, 2);
        return panel;
    }

    private _closeModal(): void {
        this._modalOpen = false;
        this._modalLayer.removeAllChildren();
    }

    private _renderDynamicFx(): void {
        const g = this._fxGfx;
        g.clear();

        // 0. 地形留痕（火海 / 毒雾）
        // 地面火焰/寒霜/毒雾留痕已全部改用羽化手绘 Sprite 渲染

        // 1. 翻滚残影已升级为角色剪影 Sprite 节点

        // 2. 自动锁敌环 / PC 鼠标准星
        if (this._mouseAimTimer > 0) {
            g.strokeColor = new Color(252, 232, 138, 210);
            g.lineWidth = 2;
            g.circle(this._mouseAimX, this._mouseAimY, 10);
            g.stroke();
            g.moveTo(this._mouseAimX - 14, this._mouseAimY);
            g.lineTo(this._mouseAimX + 14, this._mouseAimY);
            g.moveTo(this._mouseAimX, this._mouseAimY - 14);
            g.lineTo(this._mouseAimX, this._mouseAimY + 14);
            g.stroke();
        } else {
            const locked = this._findNearestEnemy(620);
            if (locked) {
                const pulse = 1 + Math.sin(this._fxTime * 8) * 0.12;
                const r = (locked.radius + 7) * pulse;
                g.strokeColor = new Color(252, 214, 98, 195);
                g.lineWidth = 2;
                g.ellipse(locked.x, locked.y - 12, r, r * 0.52);
                g.stroke();
            }
        }

        // 3. 刷怪预警已升级为旋转国风符文法阵 Sprite

        // 4. 敌人专属原型预警与金边精英光环
        for (const e of this._enemies) {
            if (e.blinkHiddenTimer > 0) continue;
            if (e.isElite) {
                const ep = 1 + Math.sin(this._fxTime * 7 + e.id) * 0.1;
                g.strokeColor = new Color(255, 212, 72, 220);
                g.lineWidth = 2.8;
                g.ellipse(e.x, e.y - 16, (e.radius + 8) * ep, (e.radius + 8) * 0.46 * ep);
                g.stroke();
            }
            if (e.archetype === 'shield' && e.stunTimer <= 0 && !e.isBoss) {
                const shieldA = e.facingX > 0 ? 0 : Math.PI;
                g.strokeColor = new Color(118, 212, 255, 220);
                g.lineWidth = 4;
                g.arc(e.x, e.y, e.radius + 7, shieldA - 0.85, shieldA + 0.85, false);
                g.stroke();
            }
            if (e.windupTimer > 0) {
                if (e.windupKind === 'sniper') {
                    // 竹影射手双层发光狙击瞄准细线（锁定最后 0.27s 闪亮白金）
                    const lockedPhase = e.windupTimer <= 0.27;
                    const tx = e.x + Math.cos(e.windupAimAngle) * 560;
                    const ty = e.y + 4 + Math.sin(e.windupAimAngle) * 560;
                    g.strokeColor = lockedPhase ? new Color(255, 142, 96, 130) : new Color(255, 62, 62, 75);
                    g.lineWidth = lockedPhase ? 5.0 : 3.2;
                    g.moveTo(e.x, e.y + 4);
                    g.lineTo(tx, ty);
                    g.stroke();
                    g.strokeColor = lockedPhase ? new Color(255, 252, 230, 245) : new Color(255, 118, 108, 210);
                    g.lineWidth = 1.4;
                    g.moveTo(e.x, e.y + 4);
                    g.lineTo(tx, ty);
                    g.stroke();
                } else if (e.windupKind === 'rush') {
                    // 突进型轻量化虚线方向引导（配合脚下旋转八卦法阵，不再画粗红矩形）
                    const cos = Math.cos(e.windupAimAngle);
                    const sin = Math.sin(e.windupAimAngle);
                    g.strokeColor = new Color(255, 152, 112, 165);
                    g.lineWidth = 2.2;
                    for (let seg = 0; seg < 4; seg++) {
                        const d0 = 28 + seg * 32;
                        const d1 = d0 + 18;
                        g.moveTo(e.x + cos * d0, e.y + sin * d0);
                        g.lineTo(e.x + cos * d1, e.y + sin * d1);
                    }
                    g.stroke();
                }
            }
        }

        // 5. 掉落物已升级为独立手绘 PNG 精灵节点

        // 5.5 预警落点已升级为柔光旋转国风符文法阵 Sprite（告别几何蓝紫圈！）

        // 5.6 实时双层发光能量射线 / 锯齿天雷（彻底替代静态模糊贴纸）
        for (const b of this._beamFx) {
            const ratio = Math.max(0, b.life / b.maxLife);
            const drawPath = (w: number, col: Color): void => {
                g.strokeColor = new Color(col.r, col.g, col.b, Math.floor(col.a * ratio));
                g.lineWidth = Math.max(1.5, w * ratio);
                if (b.jagged) {
                    const segs = 7;
                    for (let i = 0; i <= segs; i++) {
                        const t = i / segs;
                        const jx = (i === 0 || i === segs) ? 0 : Math.sin(this._fxTime * 42 + i * 2.3) * 14;
                        const px = b.x1 + (b.x2 - b.x1) * t + jx;
                        const py = b.y1 + (b.y2 - b.y1) * t;
                        if (i === 0) g.moveTo(px, py);
                        else g.lineTo(px, py);
                    }
                } else {
                    g.moveTo(b.x1, b.y1);
                    g.lineTo(b.x2, b.y2);
                }
                g.stroke();
            };
            drawPath(b.width * 1.9, new Color(b.color.r, b.color.g, b.color.b, 115));
            drawPath(b.width, b.color);
            drawPath(b.width * 0.36, b.coreColor);
        }

        // 6. 近战双层月牙剑气
        for (const s of this._slashArcs) {
            const ratio = s.life / s.maxLife;
            const steps = 16;
            const startA = s.angle - s.span * 0.5;
            g.strokeColor = new Color(s.color.r, s.color.g, s.color.b, Math.floor(ratio * 185));
            g.lineWidth = 18 * ratio + 4;
            for (let i = 0; i <= steps; i++) {
                const a = startA + (i / steps) * s.span;
                const px = s.x + Math.cos(a) * s.radius * 0.86;
                const py = s.y + Math.sin(a) * s.radius * 0.86;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.stroke();
            g.strokeColor = new Color(s.accent.r, s.accent.g, s.accent.b, Math.floor(ratio * 245));
            g.lineWidth = 5 * ratio + 1.5;
            for (let i = 0; i <= steps; i++) {
                const a = startA + (i / steps) * s.span;
                const px = s.x + Math.cos(a) * s.radius * 0.94;
                const py = s.y + Math.sin(a) * s.radius * 0.94;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.stroke();
        }

        // 7. 连锁锯齿天雷
        for (const b of this._lightningBolts) {
            const ratio = b.life / b.maxLife;
            g.strokeColor = new Color(b.color.r, b.color.g, b.color.b, Math.floor(ratio * 190));
            g.lineWidth = 8 * ratio + 2;
            b.pts.forEach((pt, idx) => (idx === 0 ? g.moveTo(pt.x, pt.y) : g.lineTo(pt.x, pt.y)));
            g.stroke();
            g.strokeColor = new Color(255, 255, 255, Math.floor(ratio * 255));
            g.lineWidth = 2.6;
            b.pts.forEach((pt, idx) => (idx === 0 ? g.moveTo(pt.x, pt.y) : g.lineTo(pt.x, pt.y)));
            g.stroke();
        }

        // 8. 弹道主体已升级为发光手绘精灵，此处仅保留柔和流光尾迹
        for (const p of this._projectiles) {
            if (p.trail.length > 1 && p.fromPlayer) {
                g.strokeColor = new Color(p.color.r, p.color.g, p.color.b, 82);
                g.lineWidth = p.kind === 'sword_wave' ? 12 : 4.5;
                p.trail.forEach((t, idx) => (idx === 0 ? g.moveTo(t.x, t.y) : g.lineTo(t.x, t.y)));
                g.stroke();
            }
        }

        // 9. 冲击波光环与粒子
        for (const r of this._ringBursts) {
            const al = Math.floor((r.life / r.maxLife) * r.color.a);
            g.strokeColor = new Color(r.color.r, r.color.g, r.color.b, al);
            g.lineWidth = 3.2;
            g.circle(r.x, r.y, r.r);
            g.stroke();
        }
        for (const pt of this._particles) {
            const al = Math.floor((pt.life / pt.maxLife) * 255);
            g.fillColor = new Color(pt.color.r, pt.color.g, pt.color.b, al);
            g.circle(pt.x, pt.y, pt.r * (pt.life / pt.maxLife) + 1);
            g.fill();
        }
    }

    private _refreshHud(): void {
        const g = this._hudBarsGfx;
        g.clear();

        g.fillColor = new Color(14, 24, 26, 210);
        g.strokeColor = new Color(166, 194, 178, 190);
        g.lineWidth = 2;
        g.roundRect(-622, 232, 236, 114, 10);
        g.fill();
        g.stroke();

        const drawBar = (y: number, ratio: number, fill: Color) => {
            const x = -608;
            const w = 208;
            const h = 18;
            g.fillColor = new Color(26, 34, 38, 235);
            g.roundRect(x, y - h / 2, w, h, 5);
            g.fill();
            g.fillColor = fill;
            g.roundRect(x + 2, y - h / 2 + 2, Math.max(0, (w - 4) * Math.max(0, Math.min(1, ratio))), h - 4, 4);
            g.fill();
        };

        drawBar(326, this._hp / Math.max(1, this._maxHp), new Color(224, 66, 66, 250));
        drawBar(300, this._shield / Math.max(1, this._maxShield), new Color(104, 174, 236, 250));
        drawBar(274, this._energy / Math.max(1, this._maxEnergy), new Color(56, 132, 224, 250));

        this._hpLbl.string = `生命 ${this._hp}/${this._maxHp}`;
        this._shieldLbl.string = `护盾 ${this._shield}/${this._maxShield}`;
        this._energyLbl.string = `灵力 ${Math.floor(this._energy)}/${this._maxEnergy}`;
        this._stageLbl.string = `${this._stageCfg.biome.name} ${this._stageCfg.label} (${this._stageNum}/${DUNGEON_TOTAL_STAGES})`;
        this._lootLbl.string = `金币 ${this._runGold}  ·  玄铁 +${this._runIron}`;

        const curW = this._getActiveWeapon();
        this._weaponBtnLbl.string = `${getWeaponDisplayName(curW)}\n(Q切 · 耗蓝${getWeaponDef(curW.id).energyCost})`;
        this._syncHeldWeaponSprite();

        const curRoomHud = this._floorMap?.rooms.get(this._curRoomKey);
        const boss = this._enemies.find((e) => e.isBoss && e.hp > 0)
            ?? (curRoomHud?.type === 'boss' ? this._enemies.find((e) => e.isElite && e.hp > 0) : undefined);
        this._bossBarNode.active = !!boss;
        if (boss) {
            const prefixTag = boss.isBoss ? '' : '【守关小首领】';
            const phaseTag = boss.bossPhase === 3 ? ' [三阶觉醒]' : boss.bossPhase === 2 ? ' [二阶狂暴]' : (!boss.isBoss && boss.bossEnraged ? ' [狂暴]' : '');
            this._bossBarLbl.string = `${prefixTag}${boss.name}${phaseTag}  ${boss.hp}/${boss.maxHp}`;
            const bg = this._bossBarGfx;
            bg.clear();
            bg.fillColor = new Color(22, 16, 18, 220);
            bg.strokeColor = new Color(246, 198, 120, 235);
            bg.lineWidth = 2;
            bg.roundRect(-210, -10, 420, 16, 6);
            bg.fill();
            bg.stroke();
            bg.fillColor = boss.bossEnraged ? new Color(252, 86, 48, 250) : new Color(228, 64, 58, 250);
            bg.roundRect(-207, -7, 414 * Math.max(0, boss.hp / Math.max(1, boss.maxHp)), 10, 4);
            bg.fill();
        }
    }

    private _showBanner(msg: string): void {
        this._bannerLbl.string = msg;
        this._bannerNode.active = true;
        this._bannerTimer = 2.4;
    }

    private _recordStageClearProgress(): void {
        this._runClearedStages += 1;
        const app = GameApp.inst;
        if (!app?.ready) return;
        const dng = app.saveData.dungeon;
        if (this._stageNum > (dng.highestClearedStage ?? 0)) dng.highestClearedStage = this._stageNum;
        const biomeIdx = Math.floor((this._stageNum - 1) / 10) + 1;
        if (this._stageNum % 10 === 0 && dng.deepestLayer < biomeIdx) dng.deepestLayer = biomeIdx;
        const anchors = new Set<number>(dng.unlockedAnchors ?? [1]);
        anchors.add(1);
        for (const b of DUNGEON_BIOMES) {
            const startSt = (b.chapter - 1) * 10 + 1;
            if (this._stageNum >= startSt) anchors.add(startSt);
        }
        dng.unlockedAnchors = Array.from(anchors).sort((a, b) => a - b);
        if (this._runClearedStages > (dng.bestStreak ?? 0)) dng.bestStreak = this._runClearedStages;
        if (this._stageNum >= DUNGEON_TOTAL_STAGES) dng.grandCleared = true;
        app.persist('dungeon');
    }

    private _settleLootToSave(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if (this._runGold > 0) app.saveData.gold = (app.saveData.gold ?? 0) + this._runGold;
        if (this._runIron > 0) {
            app.saveData.inventory['xuan_iron'] = (app.saveData.inventory['xuan_iron'] ?? 0) + this._runIron;
            if (app.saveData.farm.unlockedTier < 2 && app.saveData.inventory['xuan_iron'] >= 3) {
                app.saveData.farm.unlockedTier = 2;
            }
        }
        app.persist('dungeon');
    }

    private _retreatToOverworld(): void {
        this._settleLootToSave();
        const msg = `秘境归来：带回金币 +${this._runGold}，玄铁 +${this._runIron}`;
        this._closeOverlay();
        this._onToast?.(msg);
    }


    /** V4：单洲 10 关大 Boss 通关结算页（兼顾农场双循环与肉鸽连打体验） */
    private _showChapterClearModal(): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const ch = this._stageCfg.chapter;
        const nextCfg = getStageConfig(this._stageNum + 1);

        const panel = this._createModalPanel(560, 320, `✦ 第 ${ch} 洲凯旋 · ${this._stageCfg.biome.name} 已平定!`);
        this._addLabel(panel, `本洲斩获：金币 +${this._runGold}   ·   玄铁 +${this._runIron}`, 17, new Color(252, 226, 138, 255), 0, 62, true, 1.5);
        this._addLabel(panel, `下一洲「${nextCfg.biome.name}」已解锁！建议回主岛锻造神兵、补满灵植再战`, 13, new Color(196, 236, 226, 245), 0, 22, false, 1.2);
        this._addLabel(panel, '（若选择乘胜追击，本洲战利品将先自动安全入库，并恢复 3 点生命）', 12, new Color(162, 206, 198, 220), 0, -10, false, 1.1);

        this._makeButton(panel, 'ChapHome', -126, -92, 224, 50, '🏡 凯旋回主岛 (推荐)', new Color(36, 126, 94, 250), new Color(252, 226, 138, 255), () => {
            this._settleLootToSave();
            const g = this._runGold; const ir = this._runIron;
            this._runGold = 0; this._runIron = 0;
            this._closeOverlay();
            this._onToast?.(`第 ${ch} 洲凯旋入库：金币 +${g}，玄铁 +${ir}`);
        }, 15);

        this._makeButton(panel, 'ChapContinue', 126, -92, 224, 50, `⚔ 乘胜追击 (${nextCfg.label})`, new Color(46, 86, 118, 248), new Color(182, 232, 255, 255), () => {
            this._settleLootToSave();
            this._runGold = 0;
            this._runIron = 0;
            this._hp = Math.min(this._maxHp, this._hp + 3);
            this._shield = this._maxShield;
            this._closeModal();
            this._enterStage(this._stageNum + 1);
            this._showBanner(`战利品已安全入库！直入 ${nextCfg.biome.name} ${nextCfg.label}`);
        }, 14);
    }

    private _showRunEndModal(victory: boolean): void {
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        this._settleLootToSave();

        const panel = this._createModalPanel(480, 290, victory ? '秘境大捷 · 百关十洲全通!' : '力竭撤退 · 战利品已带回');
        this._addLabel(panel, `本次推进至：${this._stageCfg.biome.name} ${this._stageCfg.label}`, 17, new Color(224, 242, 236, 255), 0, 50, true, 1.5);
        this._addLabel(panel, `带回战利品：金币 +${this._runGold}  ·  玄铁 +${this._runIron}`, 16, new Color(252, 224, 138, 255), 0, 12, true, 1.5);

        this._makeButton(panel, 'Retry', -105, -78, 175, 48, '重选武器再战', new Color(36, 122, 92, 245), new Color(252, 224, 138, 255), () => {
            this._showPrepHall();
        }, 16);
        this._makeButton(panel, 'BackHome', 105, -78, 175, 48, '返回农场主岛', new Color(64, 48, 48, 240), new Color(206, 162, 148, 225), () => {
            this._closeOverlay();
            this._onToast?.(`秘境结算完成：金币 +${this._runGold}，玄铁 +${this._runIron}`);
        }, 16);
    }

    private _cyclePrepBagSlot(slotIdx: number, slotNum: 1 | 2 | 3): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if (!app.saveData.dungeon.portableBag || app.saveData.dungeon.portableBag.length !== 3) {
            app.saveData.dungeon.portableBag = [null, null, null];
        }
        const candidates = DataManager.inst.getAllPlants().filter((p) => {
            if ((app.saveData.inventory[p.id] ?? 0) <= 0) return false;
            if (p.battleSlot) return p.battleSlot === slotNum;
            const tier = p.tier ?? (p.rarity === 'solar_limited' ? 'legend' : p.rarity === 'rare' ? 'rare' : p.rarity === 'uncommon' ? 'spirit' : 'common');
            if (slotNum === 1) return tier === 'common';
            if (slotNum === 2) return tier === 'spirit' || tier === 'rare';
            return tier === 'legend' || tier === 'rare';
        });
        const cur = app.saveData.dungeon.portableBag[slotIdx];
        if (candidates.length === 0) {
            app.saveData.dungeon.portableBag[slotIdx] = null;
            this._onToast?.(`仓库暂无可装入 ${slotNum} 号槽的成熟灵植，请先种田收获`);
            return;
        }
        const curIdx = candidates.findIndex((c) => c.id === cur);
        const nextPlant = curIdx + 1 < candidates.length ? candidates[curIdx + 1] : null;
        app.saveData.dungeon.portableBag[slotIdx] = nextPlant ? nextPlant.id : null;
        app.persist('dungeon_bag_cfg');
    }

    private _initRunPortableBag(): void {
        const app = GameApp.inst;
        const cfgBag = app?.saveData.dungeon.portableBag ?? [null, null, null];
        const maxStacks = [4, 3, 1];
        const maxCds = [4.5, 5.0, 9.0];
        for (let i = 0; i < 3; i++) {
            const pid = cfgBag[i] ?? null;
            const stock = pid && app?.ready ? (app.saveData.inventory[pid] ?? 0) : 0;
            this._bagSlots[i] = { plantId: stock > 0 ? pid : null, count: Math.min(maxStacks[i], stock), maxStack: maxStacks[i], cd: 0, maxCd: maxCds[i] };
        }
        this._refreshBagHudLabels();
    }

    private _tickPortableBag(dt: number): void {
        let dirty = false;
        for (const s of this._bagSlots) {
            if (s.cd > 0) { s.cd = Math.max(0, s.cd - dt); dirty = true; }
        }
        if (dirty) this._refreshBagHudLabels();
    }

    private _refreshBagHudLabels(): void {
        for (let i = 0; i < 3; i++) {
            const lbl = this._bagBtnLbls[i];
            const s = this._bagSlots[i];
            if (!lbl || !s) continue;
            if (!s.plantId || s.count <= 0) { lbl.string = `[${i + 1}] 空槽`; continue; }
            const name = DataManager.inst.getPlant(s.plantId)?.name ?? '灵植';
            const shortName = name.length > 4 ? name.slice(0, 4) : name;
            lbl.string = s.cd > 0.1 ? `[${i + 1}] ${shortName} ${s.cd.toFixed(1)}s` : `[${i + 1}] ${shortName}×${s.count}`;
        }
    }

    private _getPlantArtKeyForDungeon(plantId: string): string {
        const map: Record<string, string> = {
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
        return map[plantId] ?? 'crop_spring_greens';
    }

    private _describePlantDungeonEffect(plant: import('../core/GameTypes').PlantDef, slotNum: 1 | 2 | 3): string {
        const du = plant.dungeonUse;
        if (du?.type === 'deployable_cover') return `种下灵植掩体 · 挡敌弹 ${du.blockBulletsSec ?? 6}s`;
        if (du?.type === 'throwable_grenade') return `投掷爆破 · 伤${du.damage ?? 75}${du.breaksCrackedWall ? ' · 炸裂纹墙' : ''}`;
        if (du?.type === 'throwable_frost_ring') return `冰环控场 · 冻结周围妖魔 ${du.freezeSec ?? 3}s`;
        if (du?.type === 'portable_turret') return `召唤炮台 · 自动连射 ${du.durationSec ?? 18}s`;
        if (du?.type === 'instant_elixir') {
            const parts: string[] = [];
            if (du.restoreMana) parts.push(`回蓝+${du.restoreMana}`);
            if (du.clearBulletsRadiusTiles) parts.push('震散弹幕');
            return parts.length > 0 ? `瞬间生效 · ${parts.join(' · ')}` : '护体回春 +2血/+2盾';
        }
        return slotNum === 1 ? '护体回春 · +2血/+2盾 + 清弹' : slotNum === 2 ? '战术爆裂 · 范围重创妖魔' : '绝品清屏 · 全屏重创 + 回蓝';
    }

    /** V12：备战大厅「随身灵植自选弹窗」（可视化点选，告别盲点轮换！） */
    private _openBagSlotPickerModal(slotIdx: number, slotNum: 1 | 2 | 3): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if (!app.saveData.dungeon.portableBag || app.saveData.dungeon.portableBag.length !== 3) {
            app.saveData.dungeon.portableBag = [null, null, null];
        }
        const candidates = DataManager.inst.getAllPlants().filter((p) => {
            if ((app.saveData.inventory[p.id] ?? 0) <= 0) return false;
            if (p.battleSlot) return p.battleSlot === slotNum;
            const tier = p.tier ?? (p.rarity === 'solar_limited' ? 'legend' : p.rarity === 'rare' ? 'rare' : p.rarity === 'uncommon' ? 'spirit' : 'common');
            if (slotNum === 1) return tier === 'common';
            if (slotNum === 2) return tier === 'spirit' || tier === 'rare';
            return tier === 'legend' || tier === 'rare';
        });

        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const curPid = app.saveData.dungeon.portableBag[slotIdx];
        const slotNames: Record<number, string> = { 1: '1号槽（凡品/续航·限带4）', 2: '2号槽（灵品/战术·限带3）', 3: '3号槽（绝品/清屏·限带1）' };
        const panel = this._createModalPanel(880, 520, `自选装填 · ${slotNames[slotNum]}`);

        if (candidates.length === 0) {
            this._addLabel(panel, '仓库暂无可装入该槽位的成熟灵植，请先回主岛种田收获！', 16, new Color(246, 224, 162, 255), 0, 20, true, 1.4);
        } else {
            const shown = candidates.slice(0, 9);
            shown.forEach((p, idx) => {
                const col = idx % 3;
                const row = Math.floor(idx / 3);
                const cx = (col - 1) * 272;
                const cy = 128 - row * 116;
                const isEq = curPid === p.id;
                const stock = app.saveData.inventory[p.id] ?? 0;

                const card = this._uiNode(`PickPlant_${p.id}`, panel);
                card.setPosition(cx, cy, 0);
                card.addComponent(UITransform).setContentSize(256, 102);
                const cg = card.addComponent(Graphics);
                cg.fillColor = isEq ? new Color(36, 98, 78, 248) : new Color(28, 46, 50, 242);
                cg.strokeColor = isEq ? new Color(252, 226, 134, 255) : new Color(138, 178, 164, 220);
                cg.lineWidth = isEq ? 2.8 : 1.6;
                cg.roundRect(-128, -51, 256, 102, 10);
                cg.fill();
                cg.stroke();

                const ico = this._uiNode('PlantIco', card);
                ico.setPosition(-92, 0, 0);
                ArtLoader.applySprite(ico, this._getPlantArtKeyForDungeon(p.id), 52, 52);

                const titleTxt = isEq ? `✓ ${p.name} (库存${stock})` : `${p.name} (库存${stock})`;
                this._addLabel(card, titleTxt, 14, isEq ? new Color(255, 236, 152, 255) : new Color(242, 248, 244, 255), 26, 22, true, 1.3);
                const effLbl = this._addLabel(card, this._describePlantDungeonEffect(p, slotNum), 11, new Color(176, 232, 214, 245), 26, -14, false, 1.0);
                effLbl.overflow = Label.Overflow.SHRINK;
                effLbl.node.getComponent(UITransform)?.setContentSize(172, 34);

                card.on(Node.EventType.TOUCH_END, () => {
                    AudioManager.inst.playSfx('tap');
                    app.saveData.dungeon.portableBag[slotIdx] = p.id;
                    app.persist('dungeon_bag_cfg');
                    this._showPrepHall();
                });
            });
        }

        this._makeButton(panel, 'ClearBagSlot', -120, -214, 180, 40, '清空此槽位',
            new Color(118, 62, 52, 240), new Color(236, 182, 162, 230),
            () => {
                app.saveData.dungeon.portableBag[slotIdx] = null;
                app.persist('dungeon_bag_cfg');
                this._showPrepHall();
            }, 14);
        this._makeButton(panel, 'BackPrep', 120, -214, 180, 40, '返回整备大厅',
            new Color(44, 82, 78, 240), new Color(196, 228, 214, 230),
            () => this._showPrepHall(), 14);
    }

    private _spawnPlayerWineZone(x: number, y: number, r: number, life: number, dmg: number): void {
        const hn = this._uiNode('PlayerWineFire', this._hazardGroundLayer);
        hn.setPosition(x, y, 0);
        hn.angle = Math.random() * 360;
        hn.addComponent(UIOpacity).opacity = 165;
        ArtLoader.applySprite(hn, 'fx_hazard_fire', r * 2.1, r * 2.1, () => {
            const sp = hn.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = new Color(118, 238, 198, 220);
        });
        this._playerWineZones.push({ x, y, r, life, maxLife: life, tick: 0.15, dmg, node: hn });
    }

    private _stepPortableDeployables(dt: number): void {
        // 1. 醉仙酒葫芦地面灼烧灵酒火（只伤敌人，绝不伤玩家）
        const keptWine: typeof this._playerWineZones = [];
        for (const wz of this._playerWineZones) {
            wz.life -= dt;
            if (wz.life <= 0) { if (wz.node?.isValid) wz.node.destroy(); continue; }
            wz.tick -= dt;
            if (wz.tick <= 0) {
                wz.tick = 0.45;
                for (const e of this._enemies) {
                    if (e.hp > 0 && Math.hypot(e.x - wz.x, e.y - wz.y) <= wz.r + e.radius) {
                        this._damageEnemy(e, wz.dmg, false, 0, 0, wz.x);
                    }
                }
            }
            if (wz.node?.isValid) {
                const op = wz.node.getComponent(UIOpacity);
                if (op) op.opacity = Math.round(165 * Math.min(1, wz.life / 0.45));
            }
            keptWine.push(wz);
        }
        this._playerWineZones = keptWine;

        // 2. 随身灵植护盾掩体（铁壳冬瓜/撑天竹/落花生）
        const keptCovers: typeof this._portableCovers = [];
        for (const cv of this._portableCovers) {
            cv.life -= dt;
            if (cv.life <= 0) { if (cv.node?.isValid) cv.node.destroy(); continue; }
            if (cv.node?.isValid) {
                const pulse = 1 + Math.sin(this._fxTime * 5) * 0.04;
                cv.node.setScale(pulse, pulse, 1);
            }
            keptCovers.push(cv);
        }
        this._portableCovers = keptCovers;

        // 3. 便携灵植炮台（穿云笋自动索敌连射竹箭！）
        const keptTurrets: typeof this._portableTurrets = [];
        for (const tr of this._portableTurrets) {
            tr.life -= dt;
            if (tr.life <= 0) { if (tr.node?.isValid) tr.node.destroy(); continue; }
            tr.cd -= dt;
            if (tr.cd <= 0) {
                let best: ActiveEnemy | null = null;
                let bestD = 420;
                for (const e of this._enemies) {
                    if (e.hp <= 0 || e.blinkHiddenTimer > 0) continue;
                    const d = Math.hypot(e.x - tr.x, e.y - tr.y);
                    if (d < bestD) { bestD = d; best = e; }
                }
                if (best) {
                    tr.cd = tr.interval;
                    const ang = Math.atan2(best.y - tr.y, best.x - tr.x);
                    const spd = 620;
                    AudioManager.inst.playSfx('wpn_bow');
                    this._projectiles.push({
                        fromPlayer: true,
                        kind: 'arrow',
                        node: this._createProjNode('arrow', tr.x, tr.y + 8, (ang * 180) / Math.PI),
                        x: tr.x, y: tr.y + 8,
                        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
                        radius: 8, damage: Math.round(tr.dmg * this._buffs.dmgMult), isCrit: false,
                        life: 0.9, maxLife: 0.9, pierceLeft: 1, bounceLeft: 0, hitIds: new Set<number>(),
                        color: new Color(128, 246, 174, 255), accent: new Color(216, 255, 224, 255), trail: [{ x: tr.x, y: tr.y + 8 }],
                    });
                    if (tr.node?.isValid) tr.node.setScale(1.16, 0.88, 1);
                }
            } else if (tr.node?.isValid) {
                tr.node.setScale(1, 1, 1);
            }
            keptTurrets.push(tr);
        }
        this._portableTurrets = keptTurrets;
    }

    /** V12：完整实装 plants.json 5 大地牢战术灵植效果（回春回蓝 / 种下挡弹掩体 / 投掷爆破炸裂墙 / 寒霜3秒冻怪 / 召唤18s穿云笋炮台） */
    private _usePortableSlot(slotIdx: number): void {
        if (this._modalOpen || !this._isOpen) return;
        const slot = this._bagSlots[slotIdx];
        if (!slot || !slot.plantId || slot.count <= 0) { this._showBanner(`随身 ${slotIdx + 1} 号槽暂无可用灵植`); return; }
        if (slot.cd > 0) return;

        const plant = DataManager.inst.getPlant(slot.plantId);
        const app = GameApp.inst;
        slot.count -= 1;
        slot.cd = slot.maxCd;
        if (app?.ready && (app.saveData.inventory[slot.plantId] ?? 0) > 0) app.addItem(slot.plantId, -1);

        const px = this._px;
        const py = this._py;
        const du = plant?.dungeonUse;
        const pName = plant?.name ?? '灵植';
        const artKey = this._getPlantArtKeyForDungeon(slot.plantId);

        if (du?.type === 'deployable_cover') {
            AudioManager.inst.playSfx('plant');
            const dur = du.blockBulletsSec ?? 6.5;
            const cx = px + Math.cos(this._aimAngle) * 58;
            const cy = py + Math.sin(this._aimAngle) * 58;
            const cn = this._uiNode('PortableCover', this._entityLayer);
            cn.setPosition(cx, cy, 0);
            const dome = cn.addComponent(Graphics);
            dome.fillColor = new Color(118, 242, 198, 62);
            dome.strokeColor = new Color(136, 252, 212, 225);
            dome.lineWidth = 2.6;
            dome.circle(0, 0, 44);
            dome.fill();
            dome.stroke();
            ArtLoader.applySprite(cn, artKey, 56, 56);
            this._portableCovers.push({ x: cx, y: cy, r: 44, life: dur, maxLife: dur, node: cn });
            if (du.clearBulletsRadiusTiles) this._clearEnemyBulletsInRadius(cx, cy, du.clearBulletsRadiusTiles * 56);
            this._ringBursts.push({ x: cx, y: cy, r: 10, maxR: 62, life: 0.28, maxLife: 0.28, color: new Color(132, 252, 206, 235) });
            this._showBanner(`🛡 展开【${pName}】灵盾掩体（${dur}秒拦截敌方弹幕）！`);
        } else if (du?.type === 'portable_turret') {
            AudioManager.inst.playSfx('plant');
            const dur = du.durationSec ?? 18;
            const tn = this._uiNode('PortableTurret', this._entityLayer);
            tn.setPosition(px, py - 10, 0);
            const ring = tn.addComponent(Graphics);
            ring.strokeColor = new Color(132, 246, 176, 210);
            ring.lineWidth = 2.2;
            ring.circle(0, -14, 24);
            ring.stroke();
            ArtLoader.applySprite(tn, artKey, 48, 62);
            this._portableTurrets.push({ x: px, y: py - 10, life: dur, maxLife: dur, cd: 0.25, dmg: du.damage ?? 16, interval: du.attackIntervalSec ?? 0.9, node: tn });
            this._showBanner(`🎋 召唤【${pName}】自动箭塔（持续 ${dur} 秒自动索敌射击）！`);
        } else if (du?.type === 'throwable_frost_ring') {
            AudioManager.inst.playSfx('m_ice');
            const rad = (du.aoeRadiusTiles ?? 2.8) * 68;
            const freezeSec = du.freezeSec ?? 3.0;
            const dmg = Math.round(48 * this._buffs.dmgMult);
            this._playFlipbook('vfx_ice', px, py, Math.round(rad * 1.4), 0, 18);
            this._ringBursts.push({ x: px, y: py, r: 16, maxR: rad, life: 0.42, maxLife: 0.42, color: new Color(132, 238, 255, 245) });
            let frozenCnt = 0;
            for (const e of this._enemies) {
                if (e.hp <= 0) continue;
                if (Math.hypot(e.x - px, e.y - py) <= rad) {
                    e.freezeTimer = Math.max(e.freezeTimer, freezeSec);
                    this._damageEnemy(e, dmg, false, 0, 0, px);
                    frozenCnt += 1;
                }
            }
            this._showBanner(`❄ 引爆【${pName}】寒霜结界！冻结 ${frozenCnt} 名妖魔 ${freezeSec} 秒！`);
        } else if (du?.type === 'throwable_grenade') {
            AudioManager.inst.playSfx('boom');
            this._triggerShake(0.24, 7.5);
            const tx = px + Math.cos(this._aimAngle) * 145;
            const ty = py + Math.sin(this._aimAngle) * 145;
            const rad = Math.max(165, (du.aoeRadiusTiles ?? 2.4) * 76);
            const dmg = Math.round((du.damage ?? 85) * this._buffs.dmgMult);
            this._playFlipbook('vfx_explode', tx, ty, Math.round(rad * 1.1), 0, 20);
            this._ringBursts.push({ x: tx, y: ty, r: 16, maxR: rad, life: 0.36, maxLife: 0.36, color: new Color(255, 168, 72, 245) });
            this._emitParticles(tx, ty, 24, new Color(255, 192, 86, 255), 280);
            let hitCnt = 0;
            for (const e of this._enemies) {
                if (e.hp <= 0) continue;
                if (Math.hypot(e.x - tx, e.y - ty) <= rad) {
                    const ang = Math.atan2(e.y - ty, e.x - tx);
                    this._damageEnemy(e, dmg, true, Math.cos(ang) * 280, Math.sin(ang) * 280, tx);
                    hitCnt += 1;
                }
            }
            this._damageCratesInRadius(tx, ty, rad * 0.85, dmg);
            if (du.clearBulletsRadiusTiles) this._clearEnemyBulletsInRadius(tx, ty, du.clearBulletsRadiusTiles * 72);
            this._showBanner(`💥 抛掷【${pName}】爆裂重创 ${hitCnt} 名妖魔！`);
        } else if (du?.type === 'instant_elixir') {
            AudioManager.inst.playSfx('pickup');
            const mana = du.restoreMana ?? 40;
            this._hp = Math.min(this._maxHp, this._hp + (slotIdx === 2 ? 3 : 2));
            this._shield = Math.min(this._maxShield, this._shield + 2);
            this._energy = Math.min(this._maxEnergy, this._energy + mana);
            const clrR = (du.clearBulletsRadiusTiles ?? 3.0) * 68;
            this._clearEnemyBulletsInRadius(px, py, clrR);
            this._playFlipbook('vfx_heal', px, py, 148, 0, 16);
            this._ringBursts.push({ x: px, y: py, r: 14, maxR: clrR, life: 0.36, maxLife: 0.36, color: new Color(118, 248, 198, 240) });
            this._showBanner(`✦ 服用【${pName}】回蓝+${mana} · 生命护盾回复并震散弹幕！`);
        } else if (slotIdx === 0) {
            AudioManager.inst.playSfx('pickup');
            this._hp = Math.min(this._maxHp, this._hp + 2);
            this._shield = Math.min(this._maxShield, this._shield + 2);
            this._clearEnemyBulletsInRadius(px, py, 220);
            this._playFlipbook('vfx_heal', px, py, 136, 0, 16);
            this._ringBursts.push({ x: px, y: py, r: 14, maxR: 200, life: 0.32, maxLife: 0.32, color: new Color(132, 248, 196, 235) });
            this._showBanner(`【${pName}】护体回春 +2血/+2盾 并震散弹幕！`);
        } else if (slotIdx === 1) {
            AudioManager.inst.playSfx('boom');
            const dmg = Math.round(78 * this._buffs.dmgMult);
            this._playFlipbook('vfx_explode', px, py, 220, 0, 20);
            this._ringBursts.push({ x: px, y: py, r: 14, maxR: 260, life: 0.34, maxLife: 0.34, color: new Color(255, 174, 82, 240) });
            let hitCnt = 0;
            for (const e of this._enemies) {
                if (e.hp <= 0) continue;
                if (Math.hypot(e.x - px, e.y - py) <= 280) {
                    const ang = Math.atan2(e.y - py, e.x - px);
                    this._damageEnemy(e, dmg, true, Math.cos(ang) * 260, Math.sin(ang) * 260, px);
                    hitCnt += 1;
                }
            }
            this._clearEnemyBulletsInRadius(px, py, 180);
            this._showBanner(`抛掷【${pName}】爆裂重创 ${hitCnt} 名妖魔！`);
        } else {
            AudioManager.inst.playSfx('boom');
            const dmg = Math.round(150 * this._buffs.dmgMult);
            this._energy = Math.min(this._maxEnergy, this._energy + 60);
            this._clearEnemyBulletsInRadius(px, py, 960);
            this._playFlipbook('vfx_star', px, py, 260, 0, 18);
            this._ringBursts.push({ x: px, y: py, r: 20, maxR: 380, life: 0.44, maxLife: 0.44, color: new Color(252, 224, 128, 245) });
            let hitCnt = 0;
            for (const e of this._enemies) {
                if (e.hp <= 0) continue;
                const ang = Math.atan2(e.y - py, e.x - px);
                this._damageEnemy(e, dmg, true, Math.cos(ang) * 320, Math.sin(ang) * 320, px);
                hitCnt += 1;
            }
            this._showBanner(`✦ 绝品【${pName}】清屏绽放！重创 ${hitCnt} 敌 · 灵力+60`);
        }
        this._refreshHud();
        this._refreshBagHudLabels();
    }

    private _clearEnemyBulletsInRadius(cx: number, cy: number, radius: number): void {
        const kept: Projectile[] = [];
        for (const p of this._projectiles) {
            if (!p.fromPlayer && Math.hypot(p.x - cx, p.y - cy) <= radius) p.node.destroy();
            else kept.push(p);
        }
        this._projectiles = kept;
    }


    private _showAdReviveModal(): void {
        this._modalOpen = true;
        this._attackHeld = false;
        this._keys.clear();
        this._modalLayer.removeAllChildren();

        const mask = this._uiNode('ReviveMask', this._modalLayer);
        mask.addComponent(UITransform).setContentSize(SCREEN_W, SCREEN_H);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(12, 16, 20, 224);
        mg.rect(-SCREEN_W / 2, -SCREEN_H / 2, SCREEN_W, SCREEN_H);
        mg.fill();
        mask.on(Node.EventType.TOUCH_START, () => {});

        const box = this._uiNode('ReviveBox', this._modalLayer);
        const bg = box.addComponent(Graphics);
        bg.fillColor = new Color(24, 38, 42, 252);
        bg.strokeColor = new Color(246, 208, 126, 245);
        bg.lineWidth = 3.5;
        bg.roundRect(-270, -155, 540, 310, 16);
        bg.fill();
        bg.stroke();

        this._addLabel(box, '力竭倒地 · 灵契续命', 24, new Color(252, 228, 152, 255), 0, 102, true, 2);
        this._addLabel(box, '观看激励广告（测试期 Mock 模拟）可原地满血满盾复活', 15, new Color(224, 242, 236, 255), 0, 48, false, 1.3);
        this._addLabel(box, '复活附带：2 秒无敌 + 全屏清弹冲击波（每局限 1 次）', 14, new Color(168, 228, 212, 255), 0, 16, false, 1.2);

        this._makeButton(
            box, 'BtnAdRevive', 0, -48, 320, 48, '激励广告(Mock) 原地满血复活',
            new Color(34, 134, 98, 252), new Color(252, 224, 138, 255),
            () => {
                void AdService.inst.showRewarded('ad_dungeon_revive').then((res) => {
                    this._onToast?.(res.message);
                    if (res.ok && res.rewarded) {
                        this._modalOpen = false;
                        this._modalLayer.removeAllChildren();
                        this._hp = this._maxHp;
                        this._shield = this._maxShield;
                        this._energy = Math.min(this._maxEnergy, this._energy + 80);
                        this._invulnTimer = 2.2;
                        this._clearEnemyBulletsInRadius(this._px, this._py, 1100);
                        this._ringBursts.push({ x: this._px, y: this._py, r: 20, maxR: 260, life: 0.5, maxLife: 0.5, color: new Color(120, 248, 204, 245) });
                        this._refreshHud();
                        this._showBanner('✦ 灵契复活成功！2秒无敌并震散全屏弹幕！');
                    }
                });
            },
            16
        );

        this._makeButton(
            box, 'BtnGiveUp', 0, -112, 200, 38, '放弃复活，直接结算',
            new Color(92, 46, 46, 235), new Color(214, 152, 142, 220),
            () => this._showRunEndModal(false),
            14
        );
    }


    private _startFestivalBossRun(bossKind: EnemyKind, festTitle: string, dropSeedId: string, dropDecorId: string, rewardGold: number): void {
        this._startNewRun();
        AudioManager.inst.playBgm('boss_alt');
        const curRoom = this._floorMap?.rooms.get(this._curRoomKey);
        if (curRoom) {
            curRoom.cleared = false;
            this._setRoomGatesLocked(curRoom.key, true);
        }
        const bx = (curRoom?.worldX ?? this._px) + 180;
        const by = curRoom?.worldY ?? this._py;
        this._activeFestReward = { bossKind, title: festTitle, dropSeedId, dropDecorId, rewardGold };
        this._materializeEnemy(bossKind, bx, by, false);
        this._refreshHud();
        this._showBanner(`✦ ${festTitle} 降临！击败它赢取限定种子、装扮与 ${rewardGold} 金币！`);
    }


    /** 阶段 B（动态俯视角重制版）：8 大专属怪物攻击形态——真位移弹道/预警倒计时/双层发光射线/月牙重劈 */
    private _executePatternSkill(e: ActiveEnemy, pattern: EnemyAttackPattern, ang: number, windupKind: string): boolean {
        const distToP = Math.hypot(this._px - e.x, this._py - e.y);
        const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
        const angleToP = Math.atan2(this._py - e.y, this._px - e.x);

        // 阶段 C 战术职能：治疗/增益祭司优先为附近受伤友军回血并套盾（逼玩家先切后排！）
        if (e.kind === 'frost_priest' || e.kind === 'rift_priest' || e.kind === 'coral_healer' || e.kind === 'star_priest') {
            let healedAny = false;
            for (const ally of this._enemies) {
                if (ally.hp > 0 && ally.id !== e.id && Math.hypot(ally.x - e.x, ally.y - e.y) < 300) {
                    const healAmt = Math.max(12, Math.round(ally.maxHp * 0.16));
                    ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
                    ally.shieldHp = Math.max(ally.shieldHp, 26);
                    this._drawEnemyHpBar(ally);
                    this._playFlipbook('vfx_heal', ally.x, ally.y, 92, 0, 16);
                    healedAny = true;
                }
            }
            if (healedAny) {
                this._spawnFloatText(e.x, e.y + 34, '✦ 灵疗护盾!', new Color(138, 255, 198, 255), 13);
            }
        }
        // 阶段 C 9-5 中 Boss「天工赤铜卫」：出招时顺手召唤发条自爆桶施压
        if (e.kind === 'boss_ch9_mid_clock' && this._enemies.length < 4 && Math.random() < 0.45) {
            this._materializeEnemy('clock_bomb', e.x + (Math.random() > 0.5 ? 68 : -68), e.y + 24, false);
        }

        switch (pattern) {
            case 'bamboo_arrow': {
                // 弓箭手/狙击系：高速实体竹箭（贴脸后跳3箭扇射，远距高速狙击箭）
                AudioManager.inst.playSfx('wpn_bow');
                if (e.isBoss || distToP < 165) {
                    if (!e.isBoss) { e.vx = -Math.cos(ang) * 260; e.vy = -Math.sin(ang) * 260; }
                    const offsets = e.isBoss ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
                    for (const off of offsets) {
                        this._spawnEnemyBullet(e.x, e.y, ang + off, 430, 1, new Color(138, 252, 178, 255), 'enemy_sniper');
                    }
                } else {
                    this._spawnEnemyBullet(e.x, e.y, ang, 580, 2, new Color(128, 255, 168, 255), 'enemy_sniper');
                }
                return true;
            }
            case 'flame_breath': {
                // 火系法师/熔蛟/年兽：扇形动态烈焰弹流（5~7团真位移火球+火星粒子+地面灼烧痕）
                AudioManager.inst.playSfx('m_fire');
                this._triggerShake(e.isBoss ? 0.16 : 0.08, e.isBoss ? 4.5 : 2.5);
                const count = e.isBoss ? 7 : 5;
                for (let i = 0; i < count; i++) {
                    const spread = ((i / (count - 1)) - 0.5) * 0.52;
                    const spd = 250 + (i % 3) * 55;
                    this._spawnEnemyBullet(e.x, e.y, ang + spread, spd, e.isBoss ? 2 : 1, new Color(255, 118, 48, 255), 'enemy_orb');
                }
                this._playFlipbook('vfx_fire', e.x + Math.cos(ang) * 56, e.y + Math.sin(ang) * 56, e.isBoss ? 156 : 112, (ang * 180) / Math.PI, 18);
                this._spawnHazardZone(e.x + Math.cos(ang) * 115, e.y + Math.sin(ang) * 115, e.isBoss ? 64 : 46, 3.0, 'fire');
                return true;
            }
            case 'thunder_strike': {
                // 雷系法师/机关/雷公：先在脚下出 0.65s 倒计时预警圈，再降锯齿天雷柱（公平躲避窗口！）
                const strikes = e.isBoss ? 3 : (e.isElite ? 2 : 1);
                for (let s = 0; s < strikes; s++) {
                    const tx = this._px + (s === 0 ? 0 : (Math.random() - 0.5) * 185);
                    const ty = this._py + (s === 0 ? 0 : (Math.random() - 0.5) * 145);
                    this._addDelayedStrike(tx, ty, e.isBoss ? 66 : 56, 0.65 + s * 0.16, e.isBoss ? 2 : 1, 'thunder');
                }
                return true;
            }
            case 'ice_spike': {
                // 冰系棱镜/冰卫/霜鹤：沿瞄准线依次延迟顶出的 3~4 道寒冰突刺预警
                const steps = e.isBoss ? 4 : 3;
                for (let i = 1; i <= steps; i++) {
                    const sx = e.x + Math.cos(ang) * (i * 76);
                    const sy = e.y + Math.sin(ang) * (i * 76);
                    this._addDelayedStrike(sx, sy, 48, 0.28 + i * 0.14, 1, 'ice');
                }
                return true;
            }
            case 'heavy_cleave': {
                // 近战重甲/盾卫/巨像：利落双层月牙重劈刀光 + 方向粒子 + 突进
                AudioManager.inst.playSfx('m_cleave');
                this._triggerShake(e.isBoss ? 0.18 : 0.12, e.isBoss ? 6.0 : 3.5);
                const r = e.isBoss ? 148 : 108;
                this._slashArcs.push({
                    x: e.x, y: e.y, angle: ang, span: 1.95, radius: r,
                    life: 0.24, maxLife: 0.24,
                    color: new Color(245, 92, 68, 240),
                    accent: new Color(255, 228, 138, 255),
                });
                this._playFlipbook('vfx_cleave', e.x + Math.cos(ang) * 58, e.y + Math.sin(ang) * 58, e.isBoss ? 168 : 122, (ang * 180) / Math.PI, 20);
                if (distToP <= r && angleDiff(angleToP, ang) <= 1.0) {
                    this._damagePlayer(e.isBoss ? 3 : 1);
                }
                e.vx = Math.cos(ang) * 230;
                e.vy = Math.sin(ang) * 230;
                return true;
            }
            case 'poison_lob': {
                // 毒沼/瘴气怪：0.70s 落点预警圈 → 炸开冒泡毒池（不再瞬间贴脸扣血）
                const lobCnt = e.isBoss ? 3 : 1;
                for (let i = 0; i < lobCnt; i++) {
                    const tx = this._px + (i === 0 ? 0 : (Math.random() - 0.5) * 190);
                    const ty = this._py + (i === 0 ? 0 : (Math.random() - 0.5) * 150);
                    this._addDelayedStrike(tx, ty, e.isBoss ? 72 : 56, 0.70 + i * 0.14, 1, 'poison');
                }
                return true;
            }
            case 'tidal_wave': {
                // 沧溟龙宫/端午青鳞蛟：真位移扇形推进碧波水浪弹阵（遇墙即停，不再倒挂静态浮世绘海浪！）
                AudioManager.inst.playSfx('m_water');
                this._triggerShake(0.10, 3.2);
                const waveCnt = e.isBoss ? 7 : 5;
                for (let i = 0; i < waveCnt; i++) {
                    const off = ((i / (waveCnt - 1)) - 0.5) * 0.64;
                    this._spawnEnemyBullet(e.x, e.y, ang + off, 295, e.isBoss ? 2 : 1, new Color(72, 224, 236, 255), 'enemy_orb');
                }
                this._ringBursts.push({ x: e.x, y: e.y, r: 16, maxR: 86, life: 0.28, maxLife: 0.28, color: new Color(88, 228, 245, 220) });
                this._playFlipbook('vfx_water', e.x + Math.cos(ang) * 62, e.y + Math.sin(ang) * 62, e.isBoss ? 160 : 118, (ang * 180) / Math.PI, 18);
                return true;
            }
            case 'solar_beam': {
                // 第 7 洲流沙金墟专属：金橙色烈阳沙束射线 + 炙焰爆裂（不再串台紫色星光！）
                AudioManager.inst.playSfx('m_beam');
                this._triggerShake(e.isBoss ? 0.16 : 0.08, e.isBoss ? 5.0 : 2.6);
                const beamAngles = e.isBoss ? [ang, ang + 0.36, ang - 0.36] : [ang];
                const beamLen = e.isBoss ? 330 : 265;
                for (const ba of beamAngles) {
                    const ex = e.x + Math.cos(ba) * beamLen;
                    const ey = e.y + Math.sin(ba) * beamLen;
                    this._beamFx.push({
                        x1: e.x, y1: e.y, x2: ex, y2: ey,
                        width: e.isBoss ? 14 : 9, life: 0.28, maxLife: 0.28,
                        color: new Color(255, 184, 56, 238),
                        coreColor: new Color(255, 250, 214, 255),
                    });
                    this._playFlipbook('vfx_fire', e.x + Math.cos(ba) * 105, e.y + Math.sin(ba) * 105, e.isBoss ? 124 : 88, (ba * 180) / Math.PI, 18);
                    if (distToP <= beamLen && angleDiff(angleToP, ba) <= 0.18) {
                        this._damagePlayer(e.isBoss ? 3 : 1);
                    }
                }
                return true;
            }
            case 'star_beam': {
                // 裂隙天坛/太虚星宫：利落双层发光星穹能量射线（Boss 为十字 4 向激光，彻底替代模糊长条贴纸！）
                AudioManager.inst.playSfx('m_beam');
                this._triggerShake(e.isBoss ? 0.18 : 0.09, e.isBoss ? 5.5 : 2.8);
                const beamAngles = e.isBoss ? [ang, ang + Math.PI * 0.5, ang + Math.PI, ang + Math.PI * 1.5] : [ang];
                const beamLen = e.isBoss ? 340 : 270;
                for (const ba of beamAngles) {
                    const ex = e.x + Math.cos(ba) * beamLen;
                    const ey = e.y + Math.sin(ba) * beamLen;
                    this._beamFx.push({
                        x1: e.x, y1: e.y, x2: ex, y2: ey,
                        width: e.isBoss ? 14 : 10, life: 0.30, maxLife: 0.30,
                        color: new Color(156, 118, 255, 235),
                        coreColor: new Color(255, 244, 196, 255),
                    });
                    this._playFlipbook('vfx_star', e.x + Math.cos(ba) * 120, e.y + Math.sin(ba) * 120, e.isBoss ? 136 : 98, (ba * 180) / Math.PI, 20);
                    if (distToP <= beamLen && angleDiff(angleToP, ba) <= 0.18) {
                        this._damagePlayer(e.isBoss ? 3 : 1);
                    }
                }
                return true;
            }
            default:
                return false;
        }
    }


    /** 阶段 C：自爆怪贴脸或死亡时触发范围爆破 */
    private _triggerBomberBlast(e: ActiveEnemy): void {
        AudioManager.inst.playSfx('boom');
        this._triggerShake(0.16, 5.2);
        const blastR = e.kind === 'clock_bomb' ? 118 : 98;
        const col = e.kind === 'spark_orb'
            ? new Color(128, 224, 255, 245)
            : e.kind === 'clock_bomb'
                ? new Color(255, 198, 92, 245)
                : new Color(255, 112, 62, 245);
        this._playFlipbook('vfx_explode', e.x, e.y, blastR * 2.1, 0, 18);
        this._ringBursts.push({ x: e.x, y: e.y, r: 14, maxR: blastR, life: 0.28, maxLife: 0.28, color: col });
        this._emitParticles(e.x, e.y, 14, col, 210);
        if (e.kind === 'bomb_ember') {
            this._spawnHazardZone(e.x, e.y, 64, 3.2, 'fire');
        }
        if (Math.hypot(this._px - e.x, this._py - e.y) <= blastR) {
            this._damagePlayer(2);
        }
    }


    /** 通用序列帧特效播放器（播放 itch.io 64x64 序列帧 PNG，支持旋转与自动回收） */
    private _playFlipbook(prefix: string, x: number, y: number, size: number, angleDeg = 0, fps = 18, frames = 8): void {
        if (!this._entityLayer?.isValid) return;
        const n = new Node(`Vfx_${prefix}`);
        n.layer = Layers.Enum.UI_2D;
        n.parent = this._entityLayer;
        n.setPosition(x, y, 0);
        n.angle = angleDeg;
        ArtLoader.applySprite(n, `${prefix}_0`, size, size);
        this._flipbooks.push({ node: n, prefix, frames, fps, elapsed: 0, lastIdx: 0, loop: false });
    }

    /** 为传送门/星界旋涡等常驻节点挂载循环序列帧动画（Pipoya 192x192 柔光法阵） */
    private _attachLoopFlipbook(node: Node, prefix: string, frames = 8, fps = 12): void {
        this._flipbooks.push({ node, prefix, frames, fps, elapsed: Math.random() * 0.5, lastIdx: -1, loop: true });
    }

    /** 柔光旋转符文法阵预警（替代 Graphics.circle() 几何蓝紫圈） */
    private _addDelayedStrike(x: number, y: number, r: number, delay: number, dmg: number, kind: 'thunder' | 'poison' | 'ice'): void {
        let node: Node | undefined;
        if (this._entityLayer?.isValid) {
            node = new Node(`Telegraph_${kind}`);
            node.layer = Layers.Enum.UI_2D;
            node.parent = this._entityLayer;
            node.setPosition(x, y, 0);
            node.setSiblingIndex(0);
            const tint = kind === 'thunder'
                ? new Color(255, 224, 96, 185)
                : kind === 'poison'
                    ? new Color(172, 245, 118, 175)
                    : new Color(108, 232, 255, 185);
            ArtLoader.applySprite(node, 'fx_magic_circle', r * 2.15, r * 2.15, () => {
                const sp = node?.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            });
        }
        this._delayedStrikes.push({ x, y, r, timer: delay, maxTimer: delay, dmg, kind, node });
    }

    /** DBG 20 位全 Boss 一键检阅台（10 章节大 Boss + 5 中 Boss + 5 节日 Boss + 无敌开关） */
    public openBossReviewModal(): void {
        if (!this._isOpen) {
            this.open();
        }
        if (!this._floorMap) {
            this._selectedStartStage = 1;
            this._startNewRun();
        }
        this._modalOpen = true;
        this._modalLayer.removeAllChildren();
        const panel = this._createModalPanel(1060, 620, 'Boss 检阅台 · 全 26 位正式 Boss（含全新 2~6 洲独立中 Boss 与双层骨骼）');

        const godLabel = this._godMode ? '无敌模式：已开启 ✓' : '无敌模式：已关闭';
        this._makeButton(
            panel, 'GodModeBtn', -370, 260, 210, 34, godLabel,
            this._godMode ? new Color(36, 132, 86, 245) : new Color(86, 62, 58, 240),
            new Color(252, 224, 138, 255),
            () => {
                this._godMode = !this._godMode;
                this.openBossReviewModal();
            },
            13
        );

        const sections: { title: string; y: number; cols: number; items: { kind: EnemyKind; label: string }[] }[] = [
            {
                title: '【10 洲章节大 Boss (X-10)】',
                y: 205,
                cols: 5,
                items: [
                    { kind: 'boss_stone_spirit', label: '1洲·古石灵' },
                    { kind: 'boss_magma_wyrm', label: '2洲·丹砂火蛟' },
                    { kind: 'boss_frost_crane', label: '3洲·寒玉冰鹤' },
                    { kind: 'boss_ghost_spider', label: '4洲·幽冥鬼蛛' },
                    { kind: 'boss_thunder_lord', label: '5洲·九霄雷公' },
                    { kind: 'boss_rift_overlord', label: '6洲·裂隙主宰' },
                    { kind: 'boss_sand_emperor', label: '7洲·沙海金王' },
                    { kind: 'boss_abyss_dragon', label: '8洲·沧溟古蛟' },
                    { kind: 'boss_bronze_titan', label: '9洲·赤铜巨像' },
                    { kind: 'boss_star_emperor', label: '10洲·太虚星帝' },
                ],
            },
            {
                title: '【11 位独立中 Boss (X-5 · 全独立原画)】',
                y: 55,
                cols: 6,
                items: [
                    { kind: 'boss_giant_bamboo', label: '1-5·巨竹妖王' },
                    { kind: 'boss_magma_furnace', label: '2-5·赤焰炉灵' },
                    { kind: 'boss_frost_turtle', label: '3-5·寒玉冰龟' },
                    { kind: 'boss_ink_lotus', label: '4-5·百目墨莲' },
                    { kind: 'boss_thunder_lion', label: '5-5·镇塔雷狮' },
                    { kind: 'boss_twin_melee', label: '6-5·界卫曜刃' },
                    { kind: 'boss_twin_ranged', label: '6-5·界卫玄枢' },
                    { kind: 'boss_ch7_mid_scarab', label: '7-5·烈阳金龟' },
                    { kind: 'boss_ch8_mid_kelp', label: '8-5·玄藻海将' },
                    { kind: 'boss_ch9_mid_clock', label: '9-5·天工赤铜' },
                    { kind: 'boss_ch10_mid_star', label: '10-5·星辉天将' },
                ],
            },
            {
                title: '【5 位限定节日 Boss】',
                y: -115,
                cols: 5,
                items: [
                    { kind: 'boss_fest_nian', label: '春节·赤炎年兽' },
                    { kind: 'boss_fest_lantern', label: '元宵·百面灯妖' },
                    { kind: 'boss_fest_dragonboat', label: '端午·青鳞龙蛟' },
                    { kind: 'boss_fest_moon_rabbit', label: '中秋·广寒玉兔' },
                    { kind: 'boss_fest_christmas_deer', label: '圣诞·霜星麋鹿' },
                ],
            },
        ];

        for (const sec of sections) {
            this._addLabel(panel, sec.title, 14, new Color(252, 226, 148, 255), -405, sec.y + 22, true, 1.5);
            const btnW = sec.cols >= 6 ? 156 : 186;
            const gapX = sec.cols >= 6 ? 166 : 198;
            const startX = -((sec.cols - 1) * gapX) / 2;
            sec.items.forEach((it, idx) => {
                const col = idx % sec.cols;
                const row = Math.floor(idx / sec.cols);
                const bx = startX + col * gapX;
                const by = sec.y - 14 - row * 44;
                this._makeButton(
                    panel, `Rev_${it.kind}`, bx, by, btnW, 36, it.label,
                    new Color(32, 74, 82, 240), new Color(188, 232, 218, 230),
                    () => {
                        this._closeModal();
                        this._spawnReviewBoss(it.kind, it.label);
                    },
                    12
                );
            });
        }

        this._makeButton(panel, 'CloseReview', 0, -264, 170, 40, '关闭检阅台', new Color(64, 44, 44, 240), new Color(212, 168, 146, 230), () => this._closeModal(), 15);
    }

    private _spawnReviewBoss(bossKind: EnemyKind, label: string): void {
        const room = this._floorMap?.rooms.get(this._curRoomKey);
        if (!room) return;
        for (const e of this._enemies) { if (e.node?.isValid) e.node.destroy(); }
        this._enemies = [];
        for (const p of this._projectiles) { if (p.node?.isValid) p.node.destroy(); }
        this._projectiles = [];
        for (const m of this._mines) { if (m.node?.isValid) m.node.destroy(); }
        this._mines = [];
        for (const h of this._hazards) { if (h.node?.isValid) h.node.destroy(); }
        this._hazards = [];
        for (const st of this._delayedStrikes) { if (st.node?.isValid) st.node.destroy(); }
        this._delayedStrikes = [];
        for (const tg of this._telegraphs) { if (tg.node?.isValid) tg.node.destroy(); }
        this._telegraphs = [];
        this._beamFx = [];

        room.cleared = false;
        room.waves = [];
        this._px = room.worldX - 180;
        this._py = room.worldY;
        const midReviewSet = new Set<EnemyKind>([
            'boss_giant_bamboo', 'boss_magma_furnace', 'boss_frost_turtle', 'boss_ink_lotus',
            'boss_thunder_lion', 'boss_twin_melee', 'boss_twin_ranged',
            'boss_ch7_mid_scarab', 'boss_ch8_mid_kelp', 'boss_ch9_mid_clock', 'boss_ch10_mid_star',
        ]);
        const useAlt = bossKind.includes('fest_') || midReviewSet.has(bossKind);
        AudioManager.inst.playBgm(useAlt ? 'boss_alt' : 'boss');
        this._materializeEnemy(bossKind, room.worldX + 160, room.worldY, false);
        this._refreshHud();
        this._showBanner(`【Boss 检阅】${label} 已登场（可在检阅台开启无敌模式观察双层骨骼与连招）`);
    }

    /** V5：16 把神兵专属清爽攻击音效（4 把炮铳全部拆分为独立悦耳音色，零沉闷低频） */
    private _getWeaponAttackSfx(def: { id: string; kind: string }): import('../core/AudioManager').SfxKind {
        if (def.id === 'fuxi_guqin') return 'wpn_guqin';
        if (def.id === 'golden_hoe' || def.id === 'lion_dance_hammer') return 'wpn_heavy';
        if (def.id === 'popcorn_cannon') return 'wpn_popcorn';
        if (def.id === 'tanghulu_repeater') return 'shoot';
        if (def.id === 'flame_shotgun') return 'wpn_firegun';
        if (def.id === 'drunken_gourd') return 'wpn_gourd';
        if (def.id === 'lotus_cannon') return 'wpn_lotus';
        if (def.id === 'christmas_pine_staff') return 'wpn_starstaff';
        if (def.kind === 'melee') return 'sword';
        if (def.kind === 'arrow') return 'wpn_bow';
        if (def.kind === 'shotgun') return 'wpn_firegun';
        if (def.kind === 'lightning') return 'wpn_thunder';
        if (def.kind === 'frost') return 'wpn_frost';
        if (def.kind === 'homing') return 'wpn_homing';
        return 'shoot';
    }

    /** V5：武器「爆裂溅射」范围元素冲击波（适用枪械/雷杖/近战） */
    private _triggerWeaponSplash(cx: number, cy: number, srcDmg: number, color: Color, skipEnemyId = -1): void {
        const lv = this._buffs.splashLevel;
        if (lv <= 0) return;
        const radius = 68 + (lv - 1) * 16;
        const splashDmg = Math.max(3, Math.round(srcDmg * (0.45 + (lv - 1) * 0.15)));
        this._ringBursts.push({ x: cx, y: cy, r: 10, maxR: radius, life: 0.22, maxLife: 0.22, color });
        this._emitParticles(cx, cy, 5, color, 130);
        for (const e of this._enemies) {
            if (e.hp <= 0 || e.blinkHiddenTimer > 0 || e.id === skipEnemyId) continue;
            if (Math.hypot(e.x - cx, e.y - cy) <= radius + e.radius) {
                this._damageEnemy(e, splashDmg, false, 0, 0, cx);
            }
        }
    }


    /** V14（方案 A）：十洲地牢手绘微型氛围粒子精灵池（竹叶+林间灵尘/星尘火星/六出细雪/龙宫灵泡，空中层级与自然飘摇） */
    private _stepBiomeAmbientParticles(dt: number): void {
        const room = this._floorMap?.rooms.get(this._curRoomKey);
        if (!room) return;
        const ch = this._stageCfg?.chapter ?? 1;
        const targetCount = 12;
        const hw = room.halfW - 36;
        const hh = room.halfH - 36;
        const roomChanged = this._ambientRoomKey !== this._curRoomKey;
        if (roomChanged) {
            this._ambientRoomKey = this._curRoomKey;
        }

        const resolveSlotArtKey = (slotIdx: number): string => {
            if (ch === 1) return slotIdx % 3 === 2 ? 'fx_amb_spark' : 'fx_amb_leaf';
            if (ch === 3) return 'fx_amb_snow';
            if (ch === 8) return 'fx_amb_bubble';
            return 'fx_amb_spark';
        };

        const tintForSlot = (artKey: string): Color => {
            if (ch === 1) {
                return artKey === 'fx_amb_leaf'
                    ? new Color(242, 255, 238, 255)
                    : new Color(212, 255, 192, 255);
            }
            if (ch === 2 || ch === 9) return new Color(255, 178, 104, 255);
            if (ch === 3) return new Color(232, 250, 255, 255);
            if (ch === 4) return new Color(202, 174, 250, 255);
            if (ch === 5) return new Color(160, 238, 255, 255);
            if (ch === 6) return new Color(194, 228, 252, 255);
            if (ch === 7) return new Color(255, 222, 150, 255);
            if (ch === 8) return new Color(214, 250, 255, 255);
            return new Color(255, 242, 184, 255);
        };

        const recycleOrCreate = (existing: typeof this._ambientParticles[number] | null, slotIdx: number, randPos: boolean) => {
            const artKey = resolveSlotArtKey(slotIdx);
            let x = room.worldX + (Math.random() * 2 - 1) * hw;
            let y = room.worldY + (Math.random() * 2 - 1) * hh;
            if (!randPos) {
                if (ch === 1 && artKey === 'fx_amb_leaf') {
                    // 斜向竹风：从上沿或左沿均匀入场，避免房间左下角空白
                    if (Math.random() < 0.65) {
                        x = room.worldX + (Math.random() * 2 - 1) * hw;
                        y = room.worldY + hh;
                    } else {
                        x = room.worldX - hw;
                        y = room.worldY + (Math.random() * 2 - 1) * hh;
                    }
                } else if (ch === 7) {
                    x = room.worldX - hw;
                    y = room.worldY + (Math.random() * 2 - 1) * hh;
                } else if (ch === 2 || ch === 8 || ch === 9) {
                    y = room.worldY - hh;
                } else {
                    y = room.worldY + hh;
                }
            }

            let vx = (Math.random() - 0.5) * 18;
            let vy = -15 - Math.random() * 13;
            let sz = 18 + Math.random() * 8;
            let baseAngle = Math.random() * 360;
            let vRot = (Math.random() - 0.5) * 36;

            if (ch === 1) {
                if (artKey === 'fx_amb_leaf') {
                    vx = 18 + Math.random() * 18;
                    vy = -16 - Math.random() * 12;
                    sz = 22 + Math.random() * 9;
                    baseAngle = -20 + (Math.random() - 0.5) * 55;
                    vRot = (Math.random() - 0.5) * 18;
                } else {
                    vx = 8 + Math.random() * 12;
                    vy = 8 + Math.random() * 12;
                    sz = 14 + Math.random() * 6;
                    vRot = 24;
                }
            } else if (ch === 2 || ch === 9) {
                vx = (Math.random() - 0.5) * 18;
                vy = 22 + Math.random() * 20;
                sz = 16 + Math.random() * 8;
            } else if (ch === 3) {
                vx = -8 + Math.random() * 16;
                vy = -18 - Math.random() * 15;
                sz = 16 + Math.random() * 8;
                vRot = (Math.random() < 0.5 ? 1 : -1) * (18 + Math.random() * 16);
            } else if (ch === 7) {
                vx = 42 + Math.random() * 32;
                vy = -6 + Math.random() * 12;
                sz = 15 + Math.random() * 7;
            } else if (ch === 8) {
                vx = (Math.random() - 0.5) * 12;
                vy = 20 + Math.random() * 18;
                sz = 18 + Math.random() * 9;
                baseAngle = 0;
                vRot = 0;
            }

            let node = existing?.node;
            const targetParent = this._fxSpriteLayer ?? this._hazardGroundLayer;
            if (!node || !node.isValid) {
                node = this._uiNode('AmbParticle', targetParent);
                node.addComponent(UIOpacity).opacity = 0;
            } else if (node.parent !== targetParent) {
                node.parent = targetParent;
            }
            node.setPosition(x, y, 0);
            node.angle = baseAngle;
            node.setScale(1, 1, 1);

            const tint = tintForSlot(artKey);
            if (!existing || existing.artKey !== artKey || !node.getChildByName('ArtSprite')) {
                node.removeAllChildren();
                const capturedNode = node;
                ArtLoader.applySprite(capturedNode, artKey, sz, sz, () => {
                    const sp = capturedNode.getChildByName('ArtSprite')?.getComponent(Sprite);
                    if (sp) sp.color = tint;
                });
            } else {
                const spNode = node.getChildByName('ArtSprite');
                spNode?.getComponent(UITransform)?.setContentSize(sz, sz);
                const sp = spNode?.getComponent(Sprite);
                if (sp) sp.color = tint;
            }

            const baseAlpha = artKey === 'fx_amb_leaf'
                ? 0.62 + Math.random() * 0.26
                : artKey === 'fx_amb_bubble'
                    ? 0.58 + Math.random() * 0.26
                    : 0.48 + Math.random() * 0.32;

            return { x, y, vx, vy, sz, angle: baseAngle, baseAngle, vRot, phase: Math.random() * 6.28, alpha: baseAlpha, artKey, node };
        };

        while (this._ambientParticles.length < targetCount) {
            this._ambientParticles.push(recycleOrCreate(null, this._ambientParticles.length, true));
        }

        for (let i = 0; i < this._ambientParticles.length; i++) {
            const p = this._ambientParticles[i];
            const wantedArt = resolveSlotArtKey(i);
            if (roomChanged || p.artKey !== wantedArt) {
                this._ambientParticles[i] = recycleOrCreate(p, i, true);
                continue;
            }

            p.phase += dt * 2.1;
            const sway = p.artKey === 'fx_amb_leaf' ? Math.sin(p.phase * 1.1) * 14 : Math.sin(p.phase) * 9;
            p.x += (p.vx + sway) * dt;
            p.y += p.vy * dt;

            if (p.artKey === 'fx_amb_leaf') {
                p.baseAngle += p.vRot * dt;
                p.angle = p.baseAngle + Math.sin(p.phase * 1.15) * 22;
            } else if (p.artKey === 'fx_amb_bubble') {
                p.angle = 0;
            } else {
                p.angle += p.vRot * dt;
            }

            const nx = Math.abs(p.x - room.worldX) / Math.max(1, hw);
            const ny = Math.abs(p.y - room.worldY) / Math.max(1, hh);
            const edgeFade = Math.max(0, 1 - Math.max(0, Math.max(nx, ny) - 0.78) / 0.22);
            const twinkle = p.artKey === 'fx_amb_leaf'
                ? 0.86 + 0.14 * Math.sin(p.phase * 1.2)
                : 0.72 + 0.28 * Math.sin(p.phase * 1.5);

            if (nx > 1.05 || ny > 1.05) {
                this._ambientParticles[i] = recycleOrCreate(p, i, false);
            } else if (p.node?.isValid) {
                p.node.setPosition(p.x, p.y, 0);
                p.node.angle = p.angle;
                if (p.artKey === 'fx_amb_leaf') {
                    p.node.setScale(1, 0.72 + 0.28 * Math.cos(p.phase * 1.45), 1);
                } else if (p.artKey === 'fx_amb_bubble') {
                    const s = 0.93 + 0.07 * Math.sin(p.phase * 2.0);
                    p.node.setScale(s, s, 1);
                }
                const op = p.node.getComponent(UIOpacity);
                if (op) op.opacity = Math.round(205 * p.alpha * edgeFade * twinkle);
            }
        }
    }
}
