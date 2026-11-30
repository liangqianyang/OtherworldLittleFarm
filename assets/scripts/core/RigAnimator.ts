/**
 * 《异界小农场 2.0》Cocos 原生 2D 分段骨骼动画器（元气骑士式侧向骨骼 · 全 6 大关覆盖版）
 * - 纯 Cocos UI_2D Sprite 父子关节树，0 WASM 依赖、100% 兼容 TapTap 小游戏、自动合批
 * - PlayerRigView：元气骑士式瞬时左右翻转 + 180° 双腿双臂真迈步 + 360° 团身翻滚 + 竖背飞剑匣 + 竖持惊雷杖 + 360° 武器瞄准
 * - MonsterRigView：全 6 大关 30+ 怪物原生骨骼动画（按大关色系着色迈步双腿 + 独立举盾/挥锤/刺矛/拉弩关节 + 飞行/悬浮怪飘浮轨迹）
 */

import { Color, Graphics, Layers, Node, Sprite, SpriteFrame } from 'cc';
import { ArtLoader } from './ArtLoader';
import { type WeaponDef } from '../gameplay/dungeon/DungeonWeapons';
import { type EnemyArchetype, type EnemyKind } from '../gameplay/dungeon/DungeonConfig';

export interface RigPoseInput {
    dt: number;
    moving: boolean;
    moveX?: number;
    moveY?: number;
    facingX: number;       // 1 = 右, -1 = 左
    aimAngle: number;      // 世界瞄准弧度
    dodging: boolean;
    dodgeProgress: number; // 0..1
    weaponDef: WeaponDef;
    meleeSwingTimer: number;
    meleeSwingMax: number;
    meleeSwingSign: number;
    weaponRecoil: number;  // 0..1
}

export class PlayerRigView {
    public readonly root: Node;
    private readonly _pelvis: Node;
    private readonly _torso: Node;
    private readonly _head: Node;
    private readonly _pack: Node;
    private readonly _backWeaponSlot: Node;
    private readonly _legBack: Node;
    private readonly _legFront: Node;
    private readonly _armBack: Node;
    private readonly _armFront: Node;
    private readonly _handWeaponSlot: Node;

    private _time = 0;
    private _runPhase = 0;
    private _landSquash = 0;
    private _wasDodging = false;
    private _curWeaponArtKey = '';
    private _curWeaponIsBack = false;
    private _curFacingDir: 'side' | 'front' | 'back' = 'side';
    private _headFrames: Partial<Record<'side' | 'front' | 'back', SpriteFrame>> = {};
    private _torsoFrames: Partial<Record<'side' | 'front' | 'back', SpriteFrame>> = {};

    constructor(parent: Node) {
        this.root = this._mkNode('PlayerRigRoot', parent);

        // 接地柔和阴影
        const shadow = this._mkNode('Shadow', this.root).addComponent(Graphics);
        shadow.fillColor = new Color(10, 16, 18, 128);
        shadow.ellipse(0, -20, 17, 7);
        shadow.fill();

        // 骨盆主节点（负责步态上下弹跳、360° 翻滚旋转、落地压缩弹性）
        this._pelvis = this._mkNode('Pelvis', this.root);
        this._pelvis.setPosition(0, -2, 0);

        // 1. 后背层：行囊斗笠 / 竖背青云飞剑匣
        this._pack = this._mkNode('BackPack', this._pelvis);
        this._pack.setPosition(-12, 16, 0);
        ArtLoader.applySprite(this._pack, 'rig_p_pack', 28, 30);

        this._backWeaponSlot = this._mkNode('BackWeaponSlot', this._pelvis);
        this._backWeaponSlot.setPosition(-14, 20, 0);
        this._backWeaponSlot.angle = 82; // 剑匣竖直背负在身后（略带侠客斜背角）
        this._backWeaponSlot.active = false;

        // 2. 后肢层（略暗色调增强 2.5D 立体层次）
        this._legBack = this._mkLimb('LegBack', this._pelvis, -2, -2, 'rig_p_leg', 14, 24, new Color(214, 210, 204, 255));
        this._armBack = this._mkLimb('ArmBack', this._pelvis, 2, 18, 'rig_p_arm', 13, 22, new Color(214, 210, 204, 255));

        // 3. 前腿
        this._legFront = this._mkLimb('LegFront', this._pelvis, 2, -2, 'rig_p_leg', 14, 24, new Color(255, 255, 255, 255));

        // 4. 躯干 + 头部
        this._torso = this._mkNode('Torso', this._pelvis);
        this._torso.setPosition(0, 11, 0);
        ArtLoader.applySprite(this._torso, 'rig_p_torso', 24, 30);

        this._head = this._mkNode('Head', this._torso);
        this._head.setPosition(1, 23, 0);
        ArtLoader.applySprite(this._head, 'rig_p_head', 30, 30);

        // 5. 前臂 + 手部武器挂点（武器真正握在手腕末端！）
        this._armFront = this._mkLimb('ArmFront', this._torso, -1, 7, 'rig_p_arm', 14, 23, new Color(255, 255, 255, 255));
        this._handWeaponSlot = this._mkNode('HandWeaponSlot', this._armFront);
        this._handWeaponSlot.setPosition(2, -18, 0);

        // 预加载正/背/侧三向头身贴图，供主岛四方向全骨骼行走无缝切换
        void ArtLoader.loadSpriteFrame('rig_p_head').then((sf) => { if (sf) this._headFrames.side = sf; });
        void ArtLoader.loadSpriteFrame('rig_p_head_front').then((sf) => { if (sf) this._headFrames.front = sf; });
        void ArtLoader.loadSpriteFrame('rig_p_head_back').then((sf) => { if (sf) this._headFrames.back = sf; });
        void ArtLoader.loadSpriteFrame('rig_p_torso').then((sf) => { if (sf) this._torsoFrames.side = sf; });
        void ArtLoader.loadSpriteFrame('rig_p_torso_front').then((sf) => { if (sf) this._torsoFrames.front = sf; });
        void ArtLoader.loadSpriteFrame('rig_p_torso_back').then((sf) => { if (sf) this._torsoFrames.back = sf; });
    }

    private _mkNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _mkLimb(
        name: string,
        parent: Node,
        px: number,
        py: number,
        artKey: string,
        w: number,
        h: number,
        tint: Color
    ): Node {
        const joint = this._mkNode(name, parent);
        joint.setPosition(px, py, 0);
        const sprHolder = this._mkNode('Spr', joint);
        sprHolder.setPosition(0, -h * 0.42, 0);
        ArtLoader.applySprite(sprHolder, artKey, w, h, () => {
            const sp = sprHolder.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = tint;
        });
        return joint;
    }

    public syncWeapon(def: WeaponDef): void {
        const isBack = def.kind === 'homing';
        if (this._curWeaponArtKey === def.artKey && this._curWeaponIsBack === isBack) return;
        this._curWeaponArtKey = def.artKey;
        this._curWeaponIsBack = isBack;

        this._handWeaponSlot.removeAllChildren();
        this._backWeaponSlot.removeAllChildren();

        if (isBack) {
            this._pack.active = false;
            this._backWeaponSlot.active = true;
            // 剑匣旋转 82° 竖直背在身后，细长贴合背部轮廓
            this._backWeaponSlot.angle = 82;
            ArtLoader.applySprite(this._backWeaponSlot, def.artKey, 40, 24);
        } else {
            this._pack.active = true;
            this._backWeaponSlot.active = false;
            const w = def.kind === 'frost' ? 32 : def.kind === 'lightning' ? 58 : 52;
            const h = def.kind === 'frost' ? 24 : def.kind === 'lightning' ? 18 : 21;
            const wpnHolder = this._mkNode('WpnSpr', this._handWeaponSlot);
            const gripOffset = def.kind === 'lightning' ? w * 0.12 : w * 0.34;
            wpnHolder.setPosition(gripOffset, 0, 0);
            ArtLoader.applySprite(wpnHolder, def.artKey, w, h);
        }
    }

    public step(input: RigPoseInput): void {
        const { dt, moving, facingX, aimAngle, dodging, dodgeProgress, weaponDef } = input;
        this._time += dt;
        this.syncWeapon(weaponDef);

        // 元气骑士式顺滑左右整套骨骼翻转
        this.root.setScale(facingX, 1, 1);

        if (this._wasDodging && !dodging) {
            this._landSquash = 1.0;
        }
        this._wasDodging = dodging;
        if (this._landSquash > 0) {
            this._landSquash = Math.max(0, this._landSquash - dt * 5.5);
        }

        // === 状态 1：真实 360° 团身前滚翻 ===
        if (dodging) {
            const p = Math.max(0, Math.min(1, dodgeProgress));
            const arcY = Math.sin(p * Math.PI) * 14;
            this._pelvis.setPosition(0, 4 + arcY, 0);
            this._pelvis.angle = -p * 360;
            this._pelvis.setScale(0.92, 0.88, 1);

            this._torso.angle = -22;
            this._head.angle = -18;
            this._legFront.angle = 58;
            this._legBack.angle = 44;
            this._armFront.angle = 65;
            this._armBack.angle = 45;
            this._handWeaponSlot.angle = 20;
            return;
        }

        // === 状态 2：待机呼吸 & 真迈步跑步 ===
        const sq = Math.sin(this._landSquash * Math.PI);
        this._pelvis.angle = 0;
        this._pelvis.setScale(1 + sq * 0.16, 1 - sq * 0.14, 1);

        if (moving) {
            this._runPhase += dt * 15.5;
            const stride = Math.sin(this._runPhase);
            const hop = Math.abs(Math.cos(this._runPhase)) * 4.5;

            this._pelvis.setPosition(0, -2 + hop, 0);
            this._torso.angle = -9 + Math.sin(this._runPhase * 2) * 2.5;
            this._head.angle = 7 + Math.cos(this._runPhase * 2) * 2.0;
            this._pack.angle = 6 + Math.sin(this._runPhase * 2 - 0.8) * 4.5;
            this._backWeaponSlot.setPosition(-14 - input.weaponRecoil * 3, 20 + Math.sin(this._runPhase * 2) * 2.2, 0);
            this._backWeaponSlot.angle = 82 + Math.sin(this._runPhase * 2 - 0.6) * 3.5;

            this._legFront.angle = stride * 38;
            this._legBack.angle = -stride * 38;
            this._armBack.angle = -stride * 34;
        } else {
            const breathe = Math.sin(this._time * 3.4);
            this._pelvis.setPosition(0, -2 + breathe * 1.1, 0);
            this._torso.angle = breathe * 1.8;
            this._head.angle = -breathe * 1.6;
            this._pack.angle = breathe * 1.4;
            this._backWeaponSlot.setPosition(-14 - input.weaponRecoil * 3, 20 + breathe * 2.0, 0);
            this._backWeaponSlot.angle = 82 + breathe * 1.8;

            this._legFront.angle = 4;
            this._legBack.angle = -5;
            this._armBack.angle = -8 + breathe * 3;
        }

        // === 上半身前臂 + 手持武器融合动作 ===
        const localAimRad = facingX > 0 ? aimAngle : Math.atan2(Math.sin(aimAngle), -Math.cos(aimAngle));
        const localAimDeg = (localAimRad * 180) / Math.PI;

        if (weaponDef.kind === 'homing') {
            this._armFront.angle = moving ? Math.sin(this._runPhase) * 32 : (10 + Math.sin(this._time * 3.4) * 3);
            return;
        }

        if (weaponDef.kind === 'melee') {
            if (input.meleeSwingTimer > 0) {
                const prog = 1 - input.meleeSwingTimer / Math.max(0.01, input.meleeSwingMax);
                const swing = (-78 + prog * 165) * input.meleeSwingSign;
                this._armFront.angle = localAimDeg + 90 + swing;
                this._handWeaponSlot.angle = -85;
            } else {
                this._armFront.angle = 36 + Math.sin(this._time * 4) * 3;
                this._handWeaponSlot.angle = -8;
            }
            return;
        }

        if (weaponDef.kind === 'frost') {
            const fanSwing = input.weaponRecoil > 0.05 ? (-40 + (1 - input.weaponRecoil) * 90) : Math.sin(this._time * 3.5) * 10;
            this._armFront.angle = 48 + fanSwing;
            this._handWeaponSlot.angle = -45;
            return;
        }

        if (weaponDef.kind === 'lightning') {
            // 惊雷杖：竖直执杖握在身前，施法瞬间前臂微举
            if (input.weaponRecoil > 0.05) {
                this._armFront.angle = 52 + input.weaponRecoil * 22;
                this._handWeaponSlot.angle = 30 - input.weaponRecoil * 16;
            } else {
                const sway = moving ? Math.sin(this._runPhase) * 10 : Math.sin(this._time * 3.2) * 2.5;
                this._armFront.angle = 24 + sway;
                this._handWeaponSlot.angle = 64 - sway;
            }
            return;
        }

        const recoilKick = input.weaponRecoil * 14;
        this._armFront.angle = localAimDeg + 90 + recoilKick;
        this._handWeaponSlot.angle = -90;
    }

    private _applyDirectionSprites(dir: 'side' | 'front' | 'back'): void {
        const hSp = this._head.getChildByName('ArtSprite')?.getComponent(Sprite);
        const hSf = this._headFrames[dir];
        if (hSp && hSf && hSp.spriteFrame !== hSf) hSp.spriteFrame = hSf;

        const tSp = this._torso.getChildByName('ArtSprite')?.getComponent(Sprite);
        const tSf = this._torsoFrames[dir];
        if (tSp && tSf && tSp.spriteFrame !== tSf) tSp.spriteFrame = tSf;

        if (this._curFacingDir !== dir) {
            this._curFacingDir = dir;
            if (dir === 'side') {
                this._pack.active = true;
                this._pack.setPosition(-12, 16, 0);
                this._pack.setSiblingIndex(0);
                this._head.setPosition(1, 23, 0);
                this._legBack.setPosition(-2, -2, 0);
                this._legFront.setPosition(2, -2, 0);
                this._armBack.setPosition(2, 18, 0);
                this._armFront.setPosition(-1, 7, 0);
            } else if (dir === 'front') {
                this._pack.active = true;
                this._pack.setPosition(0, 15, 0);
                this._pack.setSiblingIndex(0);
                this._head.setPosition(0, 23, 0);
                this._legBack.setPosition(-5, -2, 0);
                this._legFront.setPosition(5, -2, 0);
                this._armBack.setPosition(-10, 17, 0);
                this._armFront.setPosition(10, 6, 0);
            } else {
                // 背面朝上行走：行囊背在身前（渲染层级置顶于躯干之后）
                this._pack.active = true;
                this._pack.setPosition(0, 14, 0);
                this._pack.setSiblingIndex(this._pelvis.children.length - 1);
                this._head.setPosition(0, 23, 0);
                this._legBack.setPosition(-5, -2, 0);
                this._legFront.setPosition(5, -2, 0);
                this._armBack.setPosition(-10, 17, 0);
                this._armFront.setPosition(10, 6, 0);
            }
        }
    }

    /** 阶段 A（四向完全体）：主岛专用全骨骼驱动，完整适配上/下/左/右四朝向步态与挥臂交互 */
    public stepOverworld(
        dt: number,
        moving: boolean,
        facingDir: 'front' | 'back' | 'side',
        facingX: number,
        actionTimer = 0,
        actionMax = 0.28
    ): void {
        this._time += dt;
        this._handWeaponSlot.active = false;
        this._backWeaponSlot.active = false;
        this._applyDirectionSprites(facingDir);

        this.root.setScale(facingDir === 'side' ? (facingX >= 0 ? 1 : -1) : 1, 1, 1);
        this._pelvis.angle = 0;
        this._pelvis.setScale(1, 1, 1);

        if (moving) {
            this._runPhase += dt * 13.5;
            const stride = Math.sin(this._runPhase);
            const hop = Math.abs(Math.cos(this._runPhase)) * 3.8;
            this._pelvis.setPosition(0, -2 + hop, 0);

            if (facingDir === 'side') {
                this._torso.angle = -6 + Math.sin(this._runPhase * 2) * 2.0;
                this._head.angle = 5 + Math.cos(this._runPhase * 2) * 1.6;
                this._pack.angle = 4 + Math.sin(this._runPhase * 2 - 0.8) * 3.8;
                this._legFront.angle = stride * 34;
                this._legBack.angle = -stride * 34;
                this._armBack.angle = -stride * 30;
                this._armFront.angle = stride * 30;
            } else {
                // 正/背面行走：左右腿交替微抬 + 双臂对称前后摆动 + 轻微左右摇曳
                this._torso.angle = stride * 3.2;
                this._head.angle = -stride * 2.2;
                this._pack.angle = stride * 2.8;
                this._legFront.setPosition(5, -2 + Math.max(0, stride) * 4.5, 0);
                this._legBack.setPosition(-5, -2 + Math.max(0, -stride) * 4.5, 0);
                this._legFront.angle = stride * 12;
                this._legBack.angle = -stride * 12;
                this._armFront.angle = -stride * 22;
                this._armBack.angle = stride * 22;
            }
        } else {
            const breathe = Math.sin(this._time * 3.2);
            this._pelvis.setPosition(0, -2 + breathe * 1.1, 0);
            this._torso.angle = breathe * 1.6;
            this._head.angle = -breathe * 1.4;
            this._pack.angle = breathe * 1.2;
            if (facingDir === 'side') {
                this._legFront.angle = 3;
                this._legBack.angle = -4;
                this._armBack.angle = -6 + breathe * 2.5;
                this._armFront.angle = 6 - breathe * 2.5;
            } else {
                this._legFront.setPosition(5, -2, 0);
                this._legBack.setPosition(-5, -2, 0);
                this._legFront.angle = 0;
                this._legBack.angle = 0;
                this._armBack.angle = 4 + breathe * 2.2;
                this._armFront.angle = -4 - breathe * 2.2;
            }
        }

        if (actionTimer > 0 && actionMax > 0) {
            const p = 1 - Math.max(0, Math.min(1, actionTimer / actionMax));
            const swing = Math.sin(p * Math.PI);
            this._torso.angle = (facingDir === 'side' ? -14 : -8) * swing;
            this._armFront.angle = -58 + swing * 128;
            this._armBack.angle = 18 * swing;
        }
    }
}

export interface MonsterRigPoseInput {
    dt: number;
    moving: boolean;
    moveX?: number;
    moveY?: number;
    facingX: number;
    aimAngle: number;
    windupTimer: number;
    windupKind: string;
    rushTimer: number;
    stunTimer: number;
    squashTimer: number;
    tint: Color;
    bossEnraged?: boolean;
}

type MonsterWeaponMode = 'none' | 'spear' | 'shield_hammer' | 'crossbow';
type BossRigMode = 'none' | 'beast' | 'humanoid';

/** 阶段 D · Tier 1：全部 20 位 Boss 分层骨骼配置（含赤炎年兽等五大节日 Boss + 10 章节大 Boss + 5 中 Boss） */
const BEAST_BOSS_PREFIXES = new Set<string>([]);

const HUMANOID_BOSS_PREFIXES = new Set<string>([]);

/** 阶段 D · Tier 3：悬浮 / 治疗祭司类 */
const FLOATING_MONSTER_KINDS = new Set<EnemyKind>([
    'ink_spirit',
    'fire_bat',
    'ice_prism',
    'miasma_flower',
    'arc_sparrow',
    'star_puppet',
    'rift_walker',
    'boss_frost_crane',
    'boss_ink_lotus',
    'pearl_jelly',
    'lantern_drone',
    'void_phoenix',
    'astral_orb',
    'dune_wraith',
    'boss_fest_lantern',
    'frost_priest',
    'spark_orb',
    'rift_priest',
    'coral_healer',
    'star_priest',
]);

/** 阶段 D · Tier 3：自爆冲锋类（贴脸前高频膨胀闪烁） */
const BOMBER_MONSTER_KINDS = new Set<EnemyKind>([
    'bomb_ember',
    'spark_orb',
    'clock_bomb',
]);

/** 阶段 D · Tier 3：固定炮台图腾类（底座稳固、蓄力震颤充能） */
const TURRET_MONSTER_KINDS = new Set<EnemyKind>([
    'venom_totem',
    'sand_obelisk',
]);

/** 四足/自带完整全身腿部的手绘妖兽：不额外挂载人形双腿 */
const SELF_LEGGED_MONSTER_KINDS = new Set<EnemyKind>([
    'magma_turtle',
    'venom_frog',
    'sand_scorpion',
    'sun_scarab',
    'coral_crab',
    'kelp_guard',
    'gear_hound',
    'clock_knight',
    'star_knight',
    'boss_magma_wyrm',
    'boss_frost_turtle',
    'boss_ghost_spider',
    'boss_thunder_lion',
    'boss_sand_emperor',
    'boss_abyss_dragon',
    'boss_bronze_titan',
    'boss_star_emperor',
    'boss_fest_nian',
    'boss_fest_dragonboat',
    'boss_fest_moon_rabbit',
    'boss_fest_christmas_deer',
    'bomb_ember',
    'venom_totem',
    'sand_obelisk',
    'clock_bomb',
    'boss_ch7_mid_scarab',
    'boss_ch8_mid_kelp',
    'boss_ch9_mid_clock',
    'boss_ch10_mid_star',
]);

/** 原画默认朝左绘制的小怪：仅对 bodySpriteHost 水平镜像，确保身体与武器均正面对准主角 */
const LEFT_FACING_ART_KINDS = new Set<EnemyKind>([]);

function getBossAuraColor(prefix: string): Color {
    if (prefix.includes('nian') || prefix.includes('magma') || prefix.includes('sand') || prefix.includes('scarab')) {
        return new Color(255, 118, 56, 175);
    }
    if (prefix.includes('frost') || prefix.includes('christmas')) {
        return new Color(112, 232, 255, 175);
    }
    if (prefix.includes('thunder') || prefix.includes('bronze') || prefix.includes('clock') || prefix.includes('lantern')) {
        return new Color(255, 212, 86, 175);
    }
    if (prefix.includes('abyss') || prefix.includes('dragonboat') || prefix.includes('kelp') || prefix.includes('bamboo')) {
        return new Color(86, 238, 198, 175);
    }
    return new Color(186, 128, 255, 175);
}

type DualLayerProfile = 'none' | 'humanoid' | 'beast' | 'plant' | 'floating' | 'turret' | 'bomber';

const DUAL_FLOATING_PREFIXES = new Set<string>([
    'boss_ch2_magma_furnace', 'boss_ch3_frost_crane', 'boss_ch6_twin_ranged', 'boss_fest_lantern',
    'mob_ch1_ink_spirit', 'mob_ch2_fire_bat', 'mob_ch3_ice_prism', 'mob_ch3_frost_priest',
    'mob_ch5_arc_sparrow', 'mob_ch6_rift_walker', 'mob_ch6_star_puppet', 'mob_ch6_rift_priest',
    'mob_ch7_dune_wraith', 'mob_ch8_pearl_jelly', 'mob_ch8_coral_healer',
    'mob_ch9_lantern_drone', 'mob_ch10_void_phoenix', 'mob_ch10_astral_orb', 'mob_ch10_star_priest',
]);

const DUAL_PLANT_PREFIXES = new Set<string>([
    'boss_ch4_ink_lotus', 'mob_ch4_miasma_flower',
]);

const DUAL_TURRET_PREFIXES = new Set<string>([
    'mob_ch4_venom_totem', 'mob_ch7_sand_obelisk',
]);

const DUAL_BOMBER_PREFIXES = new Set<string>([
    'mob_ch2_bomb_ember', 'mob_ch5_spark_orb', 'mob_ch9_clock_bomb',
]);

const DUAL_BEAST_PREFIXES = new Set<string>([
    'boss_ch2_magma_wyrm', 'boss_ch3_frost_turtle', 'boss_ch4_ghost_spider', 'boss_ch5_thunder_lion',
    'boss_ch8_abyss_dragon', 'boss_fest_nian', 'boss_fest_dragonboat', 'boss_fest_christmas_deer',
    'mob_ch2_magma_turtle', 'mob_ch4_venom_frog', 'mob_ch7_sand_scorpion', 'mob_ch7_sun_scarab',
    'mob_ch8_coral_crab', 'mob_ch9_gear_hound',
]);

function getDualLayerProfile(spritePrefix: string): DualLayerProfile {
    if (!spritePrefix.startsWith('boss_') && !spritePrefix.startsWith('mob_ch')) return 'none';
    if (DUAL_TURRET_PREFIXES.has(spritePrefix)) return 'turret';
    if (DUAL_BOMBER_PREFIXES.has(spritePrefix)) return 'bomber';
    if (DUAL_FLOATING_PREFIXES.has(spritePrefix)) return 'floating';
    if (DUAL_PLANT_PREFIXES.has(spritePrefix)) return 'plant';
    if (DUAL_BEAST_PREFIXES.has(spritePrefix)) return 'beast';
    return 'humanoid';
}

export class MonsterRigView {
    public readonly root: Node;
    public readonly bodySpriteHost: Node;

    private readonly _pelvis: Node;
    private readonly _bodyPivot: Node;
    private readonly _legBack: Node | null = null;
    private readonly _legFront: Node | null = null;
    private readonly _weaponJoint: Node | null = null;
    private readonly _shieldJoint: Node | null = null;

    // 阶段 D · Tier 1：Boss 多图层分层骨骼关节（含赤炎年兽等全部 20 位 Boss）
    private readonly _bossRigMode: BossRigMode;
    private readonly _dualProfile: DualLayerProfile;
    private readonly _dualBaseJoint: Node | null = null;
    private readonly _dualUpperJoint: Node | null = null;
    private readonly _bossAuraNode: Node | null = null;
    private readonly _bossBackJoint: Node | null = null;
    private readonly _bossLimbsJoint: Node | null = null;
    private readonly _bossTorsoJoint: Node | null = null;
    private readonly _bossHeadJoint: Node | null = null;
    private readonly _bossWeaponJoint: Node | null = null;
    private readonly _bossPartHosts: Node[] = [];
    private readonly _bossAuraBaseColor: Color;

    private readonly _isFloating: boolean;
    private readonly _isSelfLegged: boolean;
    private readonly _isBomber: boolean;
    private readonly _isTurret: boolean;
    private readonly _artFacesLeft: boolean;
    private readonly _isBoss: boolean;
    private readonly _scaleFactor: number;
    private readonly _weaponMode: MonsterWeaponMode;
    private readonly _legBaseTintFront: Color;
    private readonly _legBaseTintBack: Color;

    private _time = Math.random() * 6.28;
    private _walkPhase = Math.random() * 6.28;
    private _bodyBaseY = 0;
    private _wasWindup = false;
    private _strikeTimer = 0;

    constructor(
        parent: Node,
        kind: EnemyKind,
        archetype: EnemyArchetype,
        spritePrefix: string,
        isBoss: boolean,
        isElite: boolean
    ) {
        this._isBoss = isBoss;
        this._scaleFactor = isElite && !isBoss ? 1.38 : 1.0;
        this._isFloating = FLOATING_MONSTER_KINDS.has(kind);
        this._isSelfLegged = SELF_LEGGED_MONSTER_KINDS.has(kind);
        this._isBomber = BOMBER_MONSTER_KINDS.has(kind);
        this._isTurret = TURRET_MONSTER_KINDS.has(kind);
        this._bossAuraBaseColor = getBossAuraColor(spritePrefix);

        this._dualProfile = getDualLayerProfile(spritePrefix);
        if (isBoss && BEAST_BOSS_PREFIXES.has(spritePrefix)) {
            this._bossRigMode = 'beast';
        } else if (isBoss && HUMANOID_BOSS_PREFIXES.has(spritePrefix)) {
            this._bossRigMode = 'humanoid';
        } else {
            this._bossRigMode = 'none';
        }
        // V7：所有 boss_* 含 16 张新首领图均已统一规范朝右，且不挂载任何小兵武器或假腿！
        this._artFacesLeft = this._bossRigMode === 'none' && this._dualProfile === 'none' && LEFT_FACING_ART_KINDS.has(kind);

        if (isBoss || this._dualProfile !== 'none') {
            this._weaponMode = 'none';
        } else if (kind === 'paper_golem') {
            this._weaponMode = 'shield_hammer';
        } else if (kind === 'bamboo_imp') {
            this._weaponMode = 'spear';
        } else if (kind === 'bamboo_archer') {
            this._weaponMode = 'crossbow';
        } else {
            this._weaponMode = 'none';
        }

        if (kind === 'magma_turtle' || kind === 'fire_taoist' || kind === 'boss_magma_furnace' || kind === 'boss_magma_wyrm') {
            this._legBaseTintFront = new Color(186, 104, 78, 255);
            this._legBaseTintBack = new Color(132, 68, 52, 255);
        } else if (kind === 'snow_puppet' || kind === 'frost_mirror_guard' || kind === 'boss_frost_turtle') {
            this._legBaseTintFront = new Color(152, 212, 232, 255);
            this._legBaseTintBack = new Color(104, 158, 182, 255);
        } else if (kind === 'venom_frog' || kind === 'shadow_ink_assassin' || kind === 'boss_ghost_spider') {
            this._legBaseTintFront = new Color(142, 114, 178, 255);
            this._legBaseTintBack = new Color(98, 76, 128, 255);
        } else if (kind === 'thunder_drummer' || kind === 'bronze_guardian' || kind === 'boss_thunder_lion' || kind === 'boss_thunder_lord') {
            this._legBaseTintFront = new Color(172, 188, 148, 255);
            this._legBaseTintBack = new Color(120, 134, 102, 255);
        } else if (kind === 'mana_eater' || kind === 'boss_twin_melee' || kind === 'boss_twin_ranged' || kind === 'boss_rift_overlord') {
            this._legBaseTintFront = new Color(118, 168, 188, 255);
            this._legBaseTintBack = new Color(78, 116, 138, 255);
        } else if (kind === 'paper_golem' || archetype === 'shield') {
            this._legBaseTintFront = new Color(166, 174, 162, 255);
            this._legBaseTintBack = new Color(124, 132, 122, 255);
        } else {
            this._legBaseTintFront = new Color(146, 188, 128, 255);
            this._legBaseTintBack = new Color(104, 140, 92, 255);
        }

        this.root = this._mkNode('MonsterRigRoot', parent);
        this._pelvis = this._mkNode('Pelvis', this.root);

        const s = this._scaleFactor;
        const sprW = Math.round((isBoss ? 132 : 62) * s);
        const sprH = Math.round((isBoss ? 132 : 64) * s);

        // ===== V7 档位 1：全 36 位首领（26 正式 Boss + 10 精英统领）柔和双层无缝骨骼 =====
        if (this._dualProfile !== 'none') {
            const boxSize = isBoss ? 136 : spritePrefix.startsWith('boss_') ? 116 : isElite ? 96 : 70;
            this._bodyBaseY = Math.round(boxSize * 0.08);
            this._bodyPivot = this._mkNode('BodyPivot', this._pelvis);
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);

            // 1. 下盘底座关节（足底/四足/根须，锚点位于脚底 -0.44*H，反向偏移对齐原画零接缝）
            const footPivotY = -0.44 * boxSize;
            this._dualBaseJoint = this._mkBossPart('DualBase', this._bodyPivot, 0, footPivotY, `rig2_${spritePrefix}_base`, boxSize, boxSize);

            // 2. 上半身躯干兵器关节（锚点位于腰部，渲染在下盘之上，17% 羽化重叠确保转角 0 白缝）
            const waistRatio = this._dualProfile === 'beast' ? -0.18 : this._dualProfile === 'plant' ? -0.14 : -0.12;
            const waistPivotY = waistRatio * boxSize;
            this._dualUpperJoint = this._mkBossPart('DualUpper', this._bodyPivot, 0, waistPivotY, `rig2_${spritePrefix}_upper`, boxSize, boxSize);

            this.bodySpriteHost = this._dualUpperJoint;
            return;
        }

        // ===== Tier 1：20 位 Boss 专属多图层分层骨骼（含赤炎年兽） =====
        if (this._bossRigMode !== 'none') {
            this._bodyBaseY = Math.round(8 * s);

            // V6: 移除红圈光环，保持 Boss 原画轮廓纯净

            this._bodyPivot = this._mkNode('BodyPivot', this._pelvis);
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);

            if (this._bossRigMode === 'beast') {
                // 四足/神兽/赤炎年兽分层骨骼：尾焰层 -> 下肢四足层 -> 躯干核心 -> 独立咆哮头颅
                this._bossBackJoint = this._mkBossPart('BossTail', this._bodyPivot, -0.18 * sprW, 0.0, `rigb_${spritePrefix}_tail`, sprW, sprH);
                this._bossLimbsJoint = this._mkBossPart('BossLimbs', this._bodyPivot, 0, -0.20 * sprH, `rigb_${spritePrefix}_limbs`, sprW, sprH);
                this._bossTorsoJoint = this._mkBossPart('BossTorso', this._bodyPivot, 0, 0, `rigb_${spritePrefix}_torso`, sprW, sprH);
                this._bossHeadJoint = this._mkBossPart('BossHead', this._bodyPivot, 0.12 * sprW, 0.08 * sprH, `rigb_${spritePrefix}_head`, sprW, sprH);
            } else {
                // 人形/甲胄/机甲/灯妖分层骨骼：背翼光环层 -> 下肢底座 -> 躯干胸甲 -> 独立头冠 -> 独立兵器右臂
                this._bossBackJoint = this._mkBossPart('BossBack', this._bodyPivot, -0.14 * sprW, 0.06 * sprH, `rigb_${spritePrefix}_back`, sprW, sprH);
                this._bossLimbsJoint = this._mkBossPart('BossLimbs', this._bodyPivot, 0, -0.22 * sprH, `rigb_${spritePrefix}_limbs`, sprW, sprH);
                this._bossTorsoJoint = this._mkBossPart('BossTorso', this._bodyPivot, 0, 0, `rigb_${spritePrefix}_torso`, sprW, sprH);
                this._bossHeadJoint = this._mkBossPart('BossHead', this._bodyPivot, 0, 0.20 * sprH, `rigb_${spritePrefix}_head`, sprW, sprH);
                this._bossWeaponJoint = this._mkBossPart('BossWeapon', this._bodyPivot, 0.16 * sprW, 0.02 * sprH, `rigb_${spritePrefix}_weapon`, sprW, sprH);
            }
            this.bodySpriteHost = this._bossTorsoJoint;
            return;
        }

        // ===== Tier 2 & Tier 3：常规小怪与非分层中 Boss =====
        if (!this._isFloating && !this._isSelfLegged && !spritePrefix.startsWith('boss_')) {
            const legW = Math.round((isBoss ? 22 : 12) * s);
            const legH = Math.round((isBoss ? 34 : 21) * s);
            const hipY = Math.round((isBoss ? -24 : -11) * s);
            const hipSpread = Math.round((isBoss ? 13 : 6) * s);
            this._legBack = this._mkLimb('LegBack', this._pelvis, -hipSpread, hipY, 'rig_p_leg', legW, legH, this._legBaseTintBack);
            this._legFront = this._mkLimb('LegFront', this._pelvis, hipSpread, hipY, 'rig_p_leg', legW, legH, this._legBaseTintFront);
            this._bodyBaseY = Math.round((isBoss ? 8 : 6) * s);
        } else {
            this._bodyBaseY = Math.round(6 * s);
        }

        // V4: 移除脚底扭曲旋转红圈，保持 Boss 轮廓干净利落

        this._bodyPivot = this._mkNode('BodyPivot', this._pelvis);
        this._bodyPivot.setPosition(0, this._bodyBaseY, 0);
        this.bodySpriteHost = this._mkNode('BodySpr', this._bodyPivot);
        if (this._artFacesLeft) this.bodySpriteHost.setScale(-1, 1, 1);
        ArtLoader.applySprite(this.bodySpriteHost, spritePrefix, sprW, sprH);

        if (this._weaponMode === 'shield_hammer') {
            this._weaponJoint = this._mkNode('HammerJoint', this._bodyPivot);
            this._weaponJoint.setPosition(-14 * s, 4 * s, 0);
            const hSpr = this._mkNode('HammerSpr', this._weaponJoint);
            hSpr.setPosition(-6 * s, 14 * s, 0);
            ArtLoader.applySprite(hSpr, 'rig_golem_hammer', Math.round(42 * s), Math.round(42 * s));

            this._shieldJoint = this._mkNode('ShieldJoint', this._bodyPivot);
            this._shieldJoint.setPosition(18 * s, -2 * s, 0);
            ArtLoader.applySprite(this._shieldJoint, 'rig_golem_shield', Math.round(36 * s), Math.round(46 * s));
        } else if (this._weaponMode === 'spear') {
            this._weaponJoint = this._mkNode('SpearJoint', this._bodyPivot);
            this._weaponJoint.setPosition(6 * s, -4 * s, 0);
            const sSpr = this._mkNode('SpearSpr', this._weaponJoint);
            sSpr.setPosition(18 * s, 0, 0);
            ArtLoader.applySprite(sSpr, 'rig_imp_spear', Math.round(68 * s), Math.round(20 * s));
        } else if (this._weaponMode === 'crossbow') {
            this._weaponJoint = this._mkNode('CrossbowJoint', this._bodyPivot);
            this._weaponJoint.setPosition(10 * s, -2 * s, 0);
            const cSpr = this._mkNode('CrossbowSpr', this._weaponJoint);
            cSpr.setPosition(12 * s, 0, 0);
            ArtLoader.applySprite(cSpr, 'wpn_wind_crossbow', Math.round(42 * s), Math.round(18 * s));
        }
    }

    /** 创建像素精确对齐的 Boss 分层关节（关节位于解剖锚点，贴图反向偏移以实现 0 接缝旋转） */
    private _mkBossPart(
        name: string,
        parent: Node,
        pivotX: number,
        pivotY: number,
        artKey: string,
        w: number,
        h: number
    ): Node {
        const joint = this._mkNode(name, parent);
        joint.setPosition(pivotX, pivotY, 0);
        const host = this._mkNode('PartHost', joint);
        host.setPosition(-pivotX, -pivotY, 0);
        ArtLoader.applySprite(host, artKey, w, h);
        this._bossPartHosts.push(host);
        return joint;
    }

    private _mkNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _mkLimb(
        name: string,
        parent: Node,
        px: number,
        py: number,
        artKey: string,
        w: number,
        h: number,
        tint: Color
    ): Node {
        const joint = this._mkNode(name, parent);
        joint.setPosition(px, py, 0);
        const sprHolder = this._mkNode('Spr', joint);
        sprHolder.setPosition(0, -h * 0.42, 0);
        ArtLoader.applySprite(sprHolder, artKey, w, h, () => {
            const sp = sprHolder.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = tint;
        });
        return joint;
    }

    public setBodySpriteFrame(frame: SpriteFrame): void {
        if (this._bossRigMode !== 'none' || this._dualProfile !== 'none') return;
        const sp = this.bodySpriteHost.getChildByName('ArtSprite')?.getComponent(Sprite);
        if (sp) sp.spriteFrame = frame;
    }

    private _applyTint(tint: Color): void {
        if (this._bossRigMode !== 'none' || this._dualProfile !== 'none') {
            for (const host of this._bossPartHosts) {
                const sp = host.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            }
            return;
        }
        const bodySp = this.bodySpriteHost.getChildByName('ArtSprite')?.getComponent(Sprite);
        if (bodySp) bodySp.color = tint;

        const mulColor = (base: Color): Color => new Color(
            Math.round((base.r * tint.r) / 255),
            Math.round((base.g * tint.g) / 255),
            Math.round((base.b * tint.b) / 255),
            tint.a
        );
        if (this._legFront) {
            const sp = this._legFront.getChildByName('Spr')?.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = mulColor(this._legBaseTintFront);
        }
        if (this._legBack) {
            const sp = this._legBack.getChildByName('Spr')?.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = mulColor(this._legBaseTintBack);
        }
    }

    public step(input: MonsterRigPoseInput): void {
        const { dt, moving, facingX, aimAngle, windupTimer, rushTimer, stunTimer, squashTimer, tint, bossEnraged } = input;
        this._time += dt;
        if (this._isBoss && bossEnraged) {
            const pulse = 0.5 + 0.5 * Math.sin(this._time * 9.0);
            const rageTint = new Color(
                Math.min(255, Math.round(tint.r * 1.0)),
                Math.max(150, Math.round(tint.g * (0.82 + 0.14 * pulse))),
                Math.max(135, Math.round(tint.b * (0.76 + 0.14 * pulse))),
                tint.a
            );
            this._applyTint(rageTint);
        } else {
            this._applyTint(tint);
        }

        // 蓄力结束瞬间自动触发 0.24s 出招爆发收招动作（让所有怪/Boss 都有三段式打击节奏！）
        if (this._wasWindup && windupTimer <= 0) {
            this._strikeTimer = 0.24;
        }
        this._wasWindup = windupTimer > 0;
        if (this._strikeTimer > 0) {
            this._strikeTimer = Math.max(0, this._strikeTimer - dt);
        }

        const sq = squashTimer > 0 ? Math.sin((squashTimer / 0.14) * Math.PI) : 0;
        this.root.setScale(facingX * (1 + sq * 0.18), 1 - sq * 0.14, 1);

        const s = this._scaleFactor;
        const localAimRad = facingX > 0 ? aimAngle : Math.atan2(Math.sin(aimAngle), -Math.cos(aimAngle));
        const localAimDeg = (localAimRad * 180) / Math.PI;

        if (this._isBoss && this._bossAuraNode) {
            this._bossAuraNode.angle = (this._bossAuraNode.angle + dt * (bossEnraged ? 115 : 42)) % 360;
            const auraPulse = (bossEnraged ? 1.16 : 0.96) + Math.sin(this._time * 5.0) * (bossEnraged ? 0.10 : 0.05);
            this._bossAuraNode.setScale(auraPulse, auraPulse * 0.52, 1);
            const sp = this._bossAuraNode.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) {
                sp.color = bossEnraged
                    ? new Color(255, 86, 68, 225)
                    : windupTimer > 0
                        ? new Color(255, 224, 118, 220)
                        : this._bossAuraBaseColor;
            }
        }

        // ===== V7 档位 1：全 36 位首领柔和双层无缝骨骼实时驱动（4 大解剖形态，0 白缝、0 穿帮） =====
        if (this._dualProfile !== 'none') {
            this._stepDualLayerBossRig(dt, moving, windupTimer, rushTimer, stunTimer, !!bossEnraged);
            return;
        }

        // ===== Tier 1：20 位 Boss 分层骨骼实时驱动（含赤炎年兽等五大节日 Boss） =====
        if (this._bossRigMode !== 'none') {
            this._stepLayeredBossRig(dt, moving, windupTimer, rushTimer, stunTimer, !!bossEnraged);
            return;
        }

        // ===== Tier 3：固定炮台图腾（底座稳固、蓄力震颤、开火压缩回弹） =====
        if (this._isTurret) {
            this._pelvis.setPosition(0, 0, 0);
            if (windupTimer > 0) {
                const shake = Math.sin(this._time * 48) * 2.8;
                this._bodyPivot.setPosition(shake, this._bodyBaseY, 0);
                this._bodyPivot.angle = Math.sin(this._time * 36) * 3.5;
                this._bodyPivot.setScale(1.08, 0.90, 1);
            } else if (this._strikeTimer > 0) {
                const pop = Math.sin((this._strikeTimer / 0.24) * Math.PI);
                this._bodyPivot.setPosition(0, this._bodyBaseY + pop * 5, 0);
                this._bodyPivot.angle = 0;
                this._bodyPivot.setScale(0.92 + pop * 0.04, 1.16 * pop + (1 - pop), 1);
            } else {
                const br = Math.sin(this._time * 3.2);
                this._bodyPivot.setPosition(0, this._bodyBaseY, 0);
                this._bodyPivot.angle = 0;
                this._bodyPivot.setScale(1 + br * 0.03, 1 - br * 0.025, 1);
            }
            return;
        }

        // ===== Tier 3：自爆怪（高速前倾冲刺 + 高频引信闪烁膨胀） =====
        if (this._isBomber) {
            this._walkPhase += dt * (moving ? 16.5 : 8.0);
            const pulse = 1 + Math.sin(this._time * 18.0) * 0.09;
            const hop = moving ? Math.abs(Math.sin(this._walkPhase)) * 5.2 : Math.sin(this._time * 6) * 1.8;
            this._pelvis.setPosition(0, hop, 0);
            this._bodyPivot.angle = moving ? -12 + Math.sin(this._walkPhase) * 8 : Math.sin(this._time * 10) * 5;
            this._bodyPivot.setScale(pulse, 2 - pulse + 0.04, 1);
            return;
        }

        // ===== Tier 3：四足/自带腿妖兽（沉稳步态 + 蓄力后仰 + 扑击前探） =====
        if (this._isSelfLegged) {
            const strikeP = this._strikeTimer > 0 ? Math.sin((this._strikeTimer / 0.24) * Math.PI) : 0;
            if (windupTimer > 0) {
                this._pelvis.setPosition(0, -2, 0);
                this._bodyPivot.angle = 12;
                this._bodyPivot.setScale(0.92, 1.10, 1);
            } else if (rushTimer > 0 || strikeP > 0) {
                this._pelvis.setPosition(0, 3 * strikeP, 0);
                this._bodyPivot.angle = -15 * Math.max(strikeP, rushTimer > 0 ? 1 : 0);
                this._bodyPivot.setScale(1.12, 0.90, 1);
            } else if (moving) {
                this._walkPhase += dt * (this._isBoss ? 6.4 : 11.2);
                const stepWave = Math.abs(Math.sin(this._walkPhase));
                const sway = Math.sin(this._walkPhase);
                this._pelvis.setPosition(0, stepWave * (this._isBoss ? 2.0 : 3.4), 0);
                this._bodyPivot.angle = sway * (this._isBoss ? 2.2 : 4.6);
                this._bodyPivot.setScale(1 + (1 - stepWave) * 0.03, 1 + stepWave * 0.025 - (1 - stepWave) * 0.02, 1);
            } else {
                const br = Math.sin(this._time * 2.8);
                this._pelvis.setPosition(0, br * 1.2, 0);
                this._bodyPivot.angle = br * 1.2;
                this._bodyPivot.setScale(1 + br * 0.03, 1 - br * 0.025, 1);
            }
            return;
        }

        // ===== Tier 3：悬浮 / 治疗祭司类（8 字优雅漂浮 + 施法蓄力上浮） =====
        if (this._isFloating) {
            const bob = Math.sin(this._time * 4.4) * (this._isBoss ? 7.5 : 5.4);
            const driftX = Math.cos(this._time * 2.2) * 2.2;
            this._pelvis.setPosition(driftX, bob + (windupTimer > 0 ? 6 : 0), 0);
            if (windupTimer > 0) {
                this._bodyPivot.angle = 14;
                this._bodyPivot.setScale(0.90, 1.14, 1);
            } else if (rushTimer > 0 || this._strikeTimer > 0) {
                this._bodyPivot.angle = -16;
                this._bodyPivot.setScale(1.14, 0.88, 1);
            } else {
                this._bodyPivot.angle = moving ? -9 + Math.sin(this._time * 6.0) * 4.2 : Math.sin(this._time * 3.0) * 3.0;
                this._bodyPivot.setScale(1, 1, 1);
            }
            return;
        }

        // ===== Tier 2：人形/持械小怪（双腿迈步 + 独立武器三段式挥刺） =====
        const strideRate = rushTimer > 0 ? 22 : (this._isBoss ? 9.5 : 13.5);
        if (moving || rushTimer > 0) {
            this._walkPhase += dt * strideRate;
        }
        const stride = (moving || rushTimer > 0) ? Math.sin(this._walkPhase) : 0;
        const hop = (moving || rushTimer > 0)
            ? Math.abs(Math.cos(this._walkPhase)) * (this._isBoss ? 5.2 : 3.8)
            : Math.sin(this._time * 3.2) * 1.1;

        this._pelvis.setPosition(0, hop, 0);

        if (this._legFront && this._legBack) {
            const amp = rushTimer > 0 ? 48 : (this._isBoss ? 28 : 38);
            if (stunTimer > 0) {
                this._legFront.angle = 10;
                this._legBack.angle = -10;
            } else if (windupTimer > 0) {
                this._legFront.angle = 22;
                this._legBack.angle = -26;
            } else if (moving || rushTimer > 0) {
                this._legFront.angle = stride * amp;
                this._legBack.angle = -stride * amp;
            } else {
                this._legFront.angle = 5;
                this._legBack.angle = -5;
            }
        }

        const strikeActive = rushTimer > 0 || this._strikeTimer > 0;
        if (windupTimer > 0) {
            this._bodyPivot.setPosition(-3 * s, this._bodyBaseY - 2 * s, 0);
            this._bodyPivot.angle = 14;
            this._bodyPivot.setScale(0.92, 1.1, 1);
        } else if (strikeActive) {
            this._bodyPivot.setPosition(4 * s, this._bodyBaseY - 2 * s, 0);
            this._bodyPivot.angle = -16;
            this._bodyPivot.setScale(1.12, 0.9, 1);
        } else if (stunTimer > 0) {
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);
            this._bodyPivot.angle = Math.sin(this._time * 26) * 9;
            this._bodyPivot.setScale(1, 1, 1);
        } else {
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);
            this._bodyPivot.angle = moving ? (-7 + Math.sin(this._walkPhase * 2) * 2.5) : Math.sin(this._time * 3.2) * 1.8;
            this._bodyPivot.setScale(1, 1, 1);
        }

        if (this._weaponMode === 'shield_hammer') {
            if (this._shieldJoint) {
                if (windupTimer > 0) {
                    this._shieldJoint.setPosition(22 * s, 1 * s, 0);
                    this._shieldJoint.angle = -8;
                } else {
                    this._shieldJoint.setPosition(18 * s, (-2 + stride * 2.5) * s, 0);
                    this._shieldJoint.angle = -stride * 7;
                }
            }
            if (this._weaponJoint) {
                if (windupTimer > 0) {
                    this._weaponJoint.angle = 68;
                } else if (strikeActive) {
                    this._weaponJoint.angle = -72;
                } else {
                    this._weaponJoint.angle = -14 + stride * 22;
                }
            }
        } else if (this._weaponMode === 'spear' && this._weaponJoint) {
            if (windupTimer > 0) {
                this._weaponJoint.setPosition(-5 * s, -2 * s, 0);
                this._weaponJoint.angle = 18;
            } else if (strikeActive) {
                this._weaponJoint.setPosition(16 * s, -4 * s, 0);
                this._weaponJoint.angle = -4;
            } else {
                this._weaponJoint.setPosition(6 * s, (-4 + stride * 2) * s, 0);
                this._weaponJoint.angle = -6 + stride * 12;
            }
        } else if (this._weaponMode === 'crossbow' && this._weaponJoint) {
            const clampedAim = Math.max(-55, Math.min(55, localAimDeg));
            this._weaponJoint.angle = clampedAim;
            this._weaponJoint.setPosition((windupTimer > 0 ? 7 : 10) * s, -2 * s, 0);
        }
    }

    /** 阶段 D · Tier 1：驱动 20 位 Boss 的独立多图层分层骨骼（头颅咆哮、尾焰/披风摆动、四足踏步、兵器挥劈、狂暴灵环） */
    private _stepLayeredBossRig(
        dt: number,
        moving: boolean,
        windupTimer: number,
        rushTimer: number,
        stunTimer: number,
        bossEnraged: boolean
    ): void {
        const rageMult = bossEnraged ? 1.38 : 1.0;
        const t = this._time * rageMult;
        if (moving) {
            this._walkPhase += dt * (this._bossRigMode === 'beast' ? 7.2 : 6.4) * rageMult;
        }
        const walkSin = moving ? Math.sin(this._walkPhase) : 0;
        const walkAbs = moving ? Math.abs(Math.sin(this._walkPhase)) : 0;
        const breathe = Math.sin(t * 2.8);
        const strikeP = this._strikeTimer > 0 ? Math.sin((this._strikeTimer / 0.24) * Math.PI) : 0;
        const isStriking = rushTimer > 0 || strikeP > 0;

        // 1. 底层元素光环旋转与狂暴脉冲
        if (this._bossAuraNode) {
            this._bossAuraNode.angle = (this._bossAuraNode.angle + dt * (bossEnraged ? 115 : 42)) % 360;
            const auraPulse = (bossEnraged ? 1.18 : 0.96) + Math.sin(t * 5.2) * (bossEnraged ? 0.12 : 0.05);
            this._bossAuraNode.setScale(auraPulse, auraPulse * 0.54, 1);
            const sp = this._bossAuraNode.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) {
                sp.color = bossEnraged
                    ? new Color(255, 86, 68, 225)
                    : windupTimer > 0
                        ? new Color(255, 224, 118, 220)
                        : this._bossAuraBaseColor;
            }
        }

        // 2. 骨盆整体贴地沉稳起伏（彻底杜绝大 Boss 一蹦一蹦）
        const pelvisLift = this._isFloating
            ? Math.sin(t * 3.8) * 6.5
            : (moving ? walkAbs * 2.4 : breathe * 1.1);
        this._pelvis.setPosition(0, pelvisLift, 0);

        if (stunTimer > 0) {
            const wob = Math.sin(this._time * 24) * 7;
            this._bodyPivot.angle = wob;
            if (this._bossHeadJoint) this._bossHeadJoint.angle = -14 + wob;
            return;
        }

        if (this._bossRigMode === 'beast') {
            // === 神兽/四足/赤炎年兽多关节独立驱动 ===
            if (windupTimer > 0) {
                // 蓄力：后坐压低 + 仰头咆哮 + 尾焰高翘 + 前爪微抬蓄势
                this._bodyPivot.angle = 7;
                this._bodyPivot.setScale(0.95, 1.07, 1);
                if (this._bossTorsoJoint) this._bossTorsoJoint.setScale(1.04, 0.96, 1);
                if (this._bossHeadJoint) this._bossHeadJoint.angle = 17 + Math.sin(this._time * 24) * 3.5;
                if (this._bossBackJoint) this._bossBackJoint.angle = -18 + Math.sin(this._time * 18) * 5;
                if (this._bossLimbsJoint) this._bossLimbsJoint.angle = 9;
            } else if (isStriking) {
                // 爆发/扑击/喷火：猛然前探 + 头颅前甩撕咬/喷吐 + 尾巴甩直
                const k = Math.max(strikeP, rushTimer > 0 ? 0.9 : 0);
                this._bodyPivot.angle = -10 * k;
                this._bodyPivot.setScale(1 + 0.10 * k, 1 - 0.08 * k, 1);
                if (this._bossTorsoJoint) this._bossTorsoJoint.setScale(1.05, 0.96, 1);
                if (this._bossHeadJoint) this._bossHeadJoint.angle = -16 * k;
                if (this._bossBackJoint) this._bossBackJoint.angle = 16 * k;
                if (this._bossLimbsJoint) this._bossLimbsJoint.angle = -12 * k;
            } else {
                // 待机/贴地踏步：四足交替微摆、头颅独立呼吸点头、尾焰延迟相位流畅摆动
                this._bodyPivot.angle = moving ? (-2.5 + walkSin * 2.2) : breathe * 1.0;
                this._bodyPivot.setScale(1, 1, 1);
                if (this._bossTorsoJoint) {
                    this._bossTorsoJoint.setScale(1 + breathe * 0.025, 1 - breathe * 0.02, 1);
                }
                if (this._bossHeadJoint) {
                    this._bossHeadJoint.angle = moving ? (-walkSin * 4.5 + breathe * 2.5) : (-breathe * 3.8);
                }
                if (this._bossBackJoint) {
                    this._bossBackJoint.angle = Math.sin(t * 4.2 - 1.1) * (moving ? 14 : 9);
                }
                if (this._bossLimbsJoint) {
                    this._bossLimbsJoint.angle = moving ? walkSin * 9.5 : 0;
                }
            }
        } else {
            // === 人形/甲胄/机甲/灯妖 Boss 多关节独立驱动 ===
            if (windupTimer > 0) {
                // 蓄力：后仰蓄势 + 兵器高举 + 背翼/披风张开
                this._bodyPivot.angle = 8;
                this._bodyPivot.setScale(0.94, 1.08, 1);
                if (this._bossHeadJoint) this._bossHeadJoint.angle = 8;
                if (this._bossWeaponJoint) this._bossWeaponJoint.angle = 36 + Math.sin(this._time * 22) * 3;
                if (this._bossBackJoint) this._bossBackJoint.angle = -16 + Math.sin(this._time * 16) * 4;
                if (this._bossLimbsJoint) this._bossLimbsJoint.angle = 5;
            } else if (isStriking) {
                // 爆发：前冲压低 + 兵器猛力下劈/后坐回弹
                const k = Math.max(strikeP, rushTimer > 0 ? 0.9 : 0);
                this._bodyPivot.angle = -10 * k;
                this._bodyPivot.setScale(1 + 0.09 * k, 1 - 0.07 * k, 1);
                if (this._bossHeadJoint) this._bossHeadJoint.angle = -8 * k;
                if (this._bossWeaponJoint) this._bossWeaponJoint.angle = -42 * k;
                if (this._bossBackJoint) this._bossBackJoint.angle = 14 * k;
                if (this._bossLimbsJoint) this._bossLimbsJoint.angle = -8 * k;
            } else {
                // 待机/行进：披风/双翼柔顺飘荡、兵器随步态微摆、头冠独立微倾
                this._bodyPivot.angle = moving ? (-3.0 + walkSin * 2.2) : breathe * 1.2;
                this._bodyPivot.setScale(1, 1, 1);
                if (this._bossTorsoJoint) {
                    this._bossTorsoJoint.setScale(1 + breathe * 0.02, 1 - breathe * 0.018, 1);
                }
                if (this._bossHeadJoint) {
                    this._bossHeadJoint.angle = -breathe * 3.0 - walkSin * 2.2;
                }
                if (this._bossWeaponJoint) {
                    this._bossWeaponJoint.angle = moving ? (-6 + walkSin * 14) : (breathe * 5.5);
                }
                if (this._bossBackJoint) {
                    this._bossBackJoint.angle = Math.sin(t * 3.8 - 0.9) * (moving ? 13 : 8);
                }
                if (this._bossLimbsJoint) {
                    this._bossLimbsJoint.angle = moving ? walkSin * 8.0 : 0;
                }
            }
        }
    }

    /** V7 档位 1：全 36 位首领柔和双层无缝骨骼（下盘稳健踏步/扎根 + 上半身呼吸/蓄力/劈斩独立错动，限幅 ±11° 绝无接缝） */
    private _stepDualLayerBossRig(
        dt: number,
        moving: boolean,
        windupTimer: number,
        rushTimer: number,
        stunTimer: number,
        bossEnraged: boolean
    ): void {
        const rageMult = bossEnraged ? 1.32 : 1.0;
        const t = this._time * rageMult;
        const strideSpeed = this._dualProfile === 'humanoid' ? 8.2 : this._dualProfile === 'beast' ? 7.4 : 4.8;
        if (moving || rushTimer > 0) {
            this._walkPhase += dt * strideSpeed * (rushTimer > 0 ? 1.45 : 1.0) * rageMult;
        }
        const walkSin = (moving || rushTimer > 0) ? Math.sin(this._walkPhase) : 0;
        const walkAbs = (moving || rushTimer > 0) ? Math.abs(Math.sin(this._walkPhase)) : 0;
        const breathe = Math.sin(t * 2.8);
        const strikeP = this._strikeTimer > 0 ? Math.sin((this._strikeTimer / 0.24) * Math.PI) : 0;
        const isStriking = rushTimer > 0 || strikeP > 0;
        const strikeK = Math.max(strikeP, rushTimer > 0 ? 0.85 : 0);

        if (stunTimer > 0) {
            const wob = Math.sin(this._time * 24) * 5.5;
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = wob * 0.5;
            if (this._dualUpperJoint) this._dualUpperJoint.angle = wob;
            if (this._dualBaseJoint) this._dualBaseJoint.angle = 0;
            return;
        }

        if (this._dualProfile === 'turret') {
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = 0;
            if (this._dualBaseJoint) { this._dualBaseJoint.angle = 0; this._dualBaseJoint.setScale(1, 1, 1); }
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = Math.sin(this._time * 36) * 3.5;
                    this._dualUpperJoint.setScale(1.06, 0.94, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = 0;
                    this._dualUpperJoint.setScale(0.94, 1.09, 1);
                } else {
                    this._dualUpperJoint.angle = 0;
                    this._dualUpperJoint.setScale(1 + breathe * 0.02, 1 - breathe * 0.02, 1);
                }
            }
            return;
        }

        if (this._dualProfile === 'bomber') {
            const pulse = 1 + Math.sin(this._time * 16.0) * 0.07;
            this._pelvis.setPosition(0, moving ? walkAbs * 4.2 : Math.sin(this._time * 6) * 1.4, 0);
            this._bodyPivot.angle = moving ? (-8 + walkSin * 4.5) : 0;
            if (this._dualBaseJoint) this._dualBaseJoint.angle = moving ? walkSin * 6 : 0;
            if (this._dualUpperJoint) {
                this._dualUpperJoint.angle = moving ? (-5 - walkSin * 4) : Math.sin(this._time * 10) * 3.5;
                this._dualUpperJoint.setScale(pulse, 2 - pulse, 1);
            }
            return;
        }

        if (this._dualProfile === 'floating') {
            // 浮空灵体（赤焰炉灵/冰鹤/双子远程/走马灯妖）：优雅 8 字悬空 + 下摆尾焰/飘带延迟跟随
            const bobY = Math.sin(t * 3.8) * 6.5 + (windupTimer > 0 ? 5.5 : 0);
            const driftX = Math.cos(t * 1.9) * 2.4;
            this._pelvis.setPosition(driftX, bobY, 0);
            this._bodyPivot.angle = moving ? -4.5 : Math.sin(t * 2.4) * 2.0;
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = 8.5;
                    this._dualUpperJoint.setScale(0.95, 1.07, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -10.5 * strikeK;
                    this._dualUpperJoint.setScale(1 + 0.07 * strikeK, 1 - 0.05 * strikeK, 1);
                } else {
                    this._dualUpperJoint.angle = Math.sin(t * 3.0) * 3.2;
                    this._dualUpperJoint.setScale(1 + breathe * 0.025, 1 - breathe * 0.02, 1);
                }
            }
            if (this._dualBaseJoint) {
                this._dualBaseJoint.angle = Math.sin(t * 3.8 - 1.0) * 6.0;
                this._dualBaseJoint.setScale(1 - breathe * 0.02, 1 + breathe * 0.03, 1);
            }
            return;
        }

        if (this._dualProfile === 'plant') {
            // 扎根妖植（百目墨莲）：根须稳锁地面，花冠独立摇曳/蓄力后缩/喷吐前甩
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = 0;
            if (this._dualBaseJoint) {
                this._dualBaseJoint.angle = 0;
                const sqBase = windupTimer > 0 ? 1.06 : isStriking ? 0.96 : (1 + breathe * 0.02);
                this._dualBaseJoint.setScale(sqBase, 2 - sqBase, 1);
            }
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = 10 + Math.sin(this._time * 22) * 2.2;
                    this._dualUpperJoint.setScale(0.92, 1.08, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -11 * strikeK;
                    this._dualUpperJoint.setScale(1 + 0.09 * strikeK, 1 - 0.06 * strikeK, 1);
                } else {
                    this._dualUpperJoint.angle = Math.sin(t * 3.2) * (moving ? 6.5 : 4.2);
                    this._dualUpperJoint.setScale(1 + breathe * 0.03, 1 - breathe * 0.025, 1);
                }
            }
            return;
        }

        if (this._dualProfile === 'beast') {
            // 四足巨兽（冰龟/雷狮/年兽/火蛟/鬼面蛛/古蛟/麋鹿）：贴地沉稳踏步 + 上半身蓄力咆哮/前扑
            this._pelvis.setPosition(0, moving ? walkAbs * 2.6 : breathe * 0.8, 0);
            this._bodyPivot.angle = moving ? walkSin * 1.8 : 0;
            if (this._dualBaseJoint) {
                this._dualBaseJoint.angle = moving ? walkSin * 4.8 : 0;
                this._dualBaseJoint.setScale(1 + (1 - walkAbs) * 0.025, 1 - (1 - walkAbs) * 0.02, 1);
            }
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = 9.5 + Math.sin(this._time * 20) * 1.8;
                    this._dualUpperJoint.setScale(0.95, 1.07, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -10.5 * strikeK;
                    this._dualUpperJoint.setScale(1 + 0.08 * strikeK, 1 - 0.06 * strikeK, 1);
                } else {
                    this._dualUpperJoint.angle = moving ? (-2.2 - walkSin * 3.2) : (-breathe * 2.4);
                    this._dualUpperJoint.setScale(1 + breathe * 0.028, 1 - breathe * 0.022, 1);
                }
            }
            return;
        }

        // 人形重甲武将（10 位精英统领 + 双子近战 + 关底人形大 Boss）：足底踏步稳健 + 腰部蓄力后仰与出招前劈
        this._pelvis.setPosition(0, moving ? walkAbs * 3.4 : breathe * 0.9, 0);
        this._bodyPivot.angle = moving ? (-2.0 + walkSin * 1.5) : 0;
        if (this._dualBaseJoint) {
            this._dualBaseJoint.angle = moving ? walkSin * 4.2 : 0;
            this._dualBaseJoint.setScale(1, 1 + walkAbs * 0.02, 1);
        }
        if (this._dualUpperJoint) {
            if (windupTimer > 0) {
                this._dualUpperJoint.angle = 9.5;
                this._dualUpperJoint.setScale(0.95, 1.07, 1);
            } else if (isStriking) {
                this._dualUpperJoint.angle = -11.0 * strikeK;
                this._dualUpperJoint.setScale(1 + 0.08 * strikeK, 1 - 0.05 * strikeK, 1);
            } else {
                this._dualUpperJoint.angle = moving ? (-3.0 - walkSin * 3.6) : (breathe * 2.2);
                this._dualUpperJoint.setScale(1 + breathe * 0.024, 1 - breathe * 0.02, 1);
            }
        }
    }
}
