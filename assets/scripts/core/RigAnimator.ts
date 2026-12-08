/**
 * 《异界小农场 2.0》Cocos 原生 2D 分段骨骼动画器（元气骑士式侧向骨骼 · 全 6 大关覆盖版）
 * - 纯 Cocos UI_2D Sprite 父子关节树，0 WASM 依赖、100% 兼容 TapTap 小游戏、自动合批
 * - PlayerRigView：元气骑士式瞬时左右翻转 + 180° 双腿双臂真迈步 + 360° 团身翻滚 + 竖背飞剑匣 + 竖持惊雷杖 + 360° 武器瞄准
 * - MonsterRigView：全 6 大关 30+ 怪物原生骨骼动画（按大关色系着色迈步双腿 + 独立举盾/挥锤/刺矛/拉弩关节 + 飞行/悬浮怪飘浮轨迹）
 */

import { Color, Graphics, Layers, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { ArtLoader } from './ArtLoader';
import { RIG3_BIPED_META, RIG3_WHEELED_META, type Rig3BipedMeta, type Rig3WheeledMeta } from './Rig3Metadata';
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

    private _setLimbTint(joint: Node, color: Color): void {
        const sp = joint.getChildByName('Spr')?.getChildByName('ArtSprite')?.getComponent(Sprite);
        if (sp) sp.color = color;
    }

    private _applyDirectionSprites(dir: 'side' | 'front' | 'back'): void {
        const hSp = this._head.getChildByName('ArtSprite')?.getComponent(Sprite);
        const hSf = this._headFrames[dir];
        if (hSp && hSf && hSp.spriteFrame !== hSf) hSp.spriteFrame = hSf;

        const tSp = this._torso.getChildByName('ArtSprite')?.getComponent(Sprite);
        const tSf = this._torsoFrames[dir];
        if (tSp && tSf && tSp.spriteFrame !== tSf) tSp.spriteFrame = tSf;

        const isFrontOrBack = dir !== 'side';
        const farShade = new Color(214, 210, 204, 255);
        this._setLimbTint(this._legBack, isFrontOrBack ? Color.WHITE : farShade);
        this._setLimbTint(this._armBack, isFrontOrBack ? Color.WHITE : farShade);

        // 确保正/背视角下右臂始终位于无袖马甲肩线之后（与左臂深度对称，消除右肩鼓包）
        if (isFrontOrBack) {
            if (this._armFront.getSiblingIndex() !== 0) this._armFront.setSiblingIndex(0);
        } else {
            const lastIdx = Math.max(0, this._torso.children.length - 1);
            if (this._armFront.getSiblingIndex() !== lastIdx) this._armFront.setSiblingIndex(lastIdx);
        }

        if (this._curFacingDir !== dir) {
            this._curFacingDir = dir;
            if (dir === 'side') {
                this._pack.active = true;
                this._pack.setPosition(-12, 14, 0);
                this._pack.setScale(1, 1, 1);
                this._pack.setSiblingIndex(0);
                this._head.setPosition(1, 23, 0);
                this._legBack.setPosition(-2, -2, 0);
                this._legBack.setScale(1, 1, 1);
                this._legFront.setPosition(2, -2, 0);
                this._legFront.setScale(1, 1, 1);
                this._armBack.setPosition(2, 18, 0);
                this._armBack.setScale(1, 1, 1);
                this._armFront.setPosition(-1, 7, 0);
                this._armFront.setScale(1, 1, 1);
            } else if (dir === 'front') {
                this._pack.active = true;
                this._pack.setPosition(0, 12, 0);
                this._pack.setScale(0.88, 0.88, 1);
                this._pack.setSiblingIndex(0);
                this._head.setPosition(0, 23, 0);
                // 左腿水平镜像对称（不再双脚齐刷刷朝右顺拐！）
                this._legBack.setPosition(-5, -2, 0);
                this._legBack.setScale(-1, 1, 1);
                this._legFront.setPosition(5, -2, 0);
                this._legFront.setScale(1, 1, 1);
                // 双臂严格左右镜像对称、略收袖宽，从青衣马甲两侧肩口自然垂落
                this._armBack.setPosition(-10.5, 18, 0);
                this._armBack.setScale(-0.82, 0.92, 1);
                this._armFront.setPosition(10.5, 7, 0);
                this._armFront.setScale(0.82, 0.92, 1);
            } else {
                // 背面朝上行走：草帽行囊下移至腰背肩胛处并微缩，绝不遮挡后脑勺发带！
                this._pack.active = true;
                this._pack.setPosition(0, 8.5, 0);
                this._pack.setScale(0.84, 0.84, 1);
                this._pack.setSiblingIndex(this._pelvis.children.length - 1);
                this._head.setPosition(0, 23, 0);
                this._legBack.setPosition(-5, -2, 0);
                this._legBack.setScale(-1, 1, 1);
                this._legFront.setPosition(5, -2, 0);
                this._legFront.setScale(1, 1, 1);
                this._armBack.setPosition(-10.5, 18, 0);
                this._armBack.setScale(-0.82, 0.92, 1);
                this._armFront.setPosition(10.5, 7, 0);
                this._armFront.setScale(0.82, 0.92, 1);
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

/**
 * V12 主岛专用三向 60fps 贴地无缝骨骼（正面 / 侧面 / 背面同频自然行走，彻底去除高抬腿）
 * - 侧面（左/右）：原汁原味 7 片无缝骨骼，60fps 摆腿摆臂；
 * - 正面 / 背面（下/上）：与侧面完全同频（11.8 rad/s），双脚始终贴近地面做前后纵深迈步（前脚贴地前探微大提亮，后脚低幅后撤微缩加景深阴影，绝不高抬腿），
 *   双臂行走时自然向身侧收拢并异侧前后摆动，步伐节奏、重心起伏与斗笠惯性和左/右走高度一致！
 */
export class OverworldPlayerRigView {
    public readonly root: Node;
    private readonly _shadow: Node;
    private readonly _flipRoot: Node;

    private readonly _frontRoot: Node;
    private readonly _fHat: Node;
    private readonly _fLegLayer: Node;
    private readonly _fLegL: Node;
    private readonly _fLegR: Node;
    private readonly _fArmL: Node;
    private readonly _fArmR: Node;
    private readonly _fTorso: Node;
    private readonly _fHead: Node;

    private readonly _sideRoot: Node;
    private readonly _sPack: Node;
    private readonly _sArmBack: Node;
    private readonly _sLegBack: Node;
    private readonly _sLegFront: Node;
    private readonly _sTorso: Node;
    private readonly _sHead: Node;
    private readonly _sArmFront: Node;

    private readonly _backRoot: Node;
    private readonly _bLegLayer: Node;
    private readonly _bLegL: Node;
    private readonly _bLegR: Node;
    private readonly _bArmL: Node;
    private readonly _bArmR: Node;
    private readonly _bTorso: Node;
    private readonly _bHead: Node;
    private readonly _bHat: Node;

    private _time = 0;
    private _walkPhase = 0;
    private _moveBlend = 0;
    private readonly _rootOpacity: UIOpacity;
    private _dirLoaded: Record<'front' | 'side' | 'back', number> = { front: 0, side: 0, back: 0 };
    private _activeDir: 'front' | 'side' | 'back' = 'front';

    // 原始画布 112×148，按等比 0.57143 缩放到 64×84.57（与主岛 NPC 比例一致）
    private static readonly SRC_W = 112;
    private static readonly SRC_H = 148;
    private static readonly RENDER_W = 64;
    private static readonly RENDER_H = 84.57;
    private static readonly PX_SCALE = 64 / 112;

    constructor(parent: Node) {
        this.root = this._mkNode('OverworldPlayerRigRoot', parent);
        this._rootOpacity = this.root.addComponent(UIOpacity);
        this._rootOpacity.opacity = 0;

        this._shadow = this._mkNode('Shadow', this.root);
        this._shadow.setPosition(0, -39, 0);
        const sg = this._shadow.addComponent(Graphics);
        sg.fillColor = new Color(24, 34, 28, 78);
        sg.ellipse(0, 0, 17, 5.5);
        sg.fill();

        this._flipRoot = this._mkNode('FlipRoot', this.root);

        // 1. 正面关节树（斗笠 -> 独立双腿排序层 -> 双臂 -> 躯干 -> 头部）
        this._frontRoot = this._mkNode('FrontRoot', this._flipRoot);
        this._fHat = this._mkPivotPart('FHat', this._frontRoot, 56, 64, 'rig_ow_f_hat', 'front');
        this._fLegLayer = this._mkNode('FLegLayer', this._frontRoot);
        this._fLegL = this._mkPivotPart('FLegL', this._fLegLayer, 46, 108, 'rig_ow_f_leg_l', 'front');
        this._fLegR = this._mkPivotPart('FLegR', this._fLegLayer, 65, 108, 'rig_ow_f_leg_r', 'front');
        this._fArmL = this._mkPivotPart('FArmL', this._frontRoot, 42, 69, 'rig_ow_f_arm_l', 'front');
        this._fArmR = this._mkPivotPart('FArmR', this._frontRoot, 70, 69, 'rig_ow_f_arm_r', 'front');
        this._fTorso = this._mkPivotPart('FTorso', this._frontRoot, 56, 98, 'rig_ow_f_torso', 'front');
        this._fHead = this._mkPivotPart('FHead', this._frontRoot, 56, 60, 'rig_ow_f_head', 'front');

        // 2. 侧面 7 片无缝骨骼树（原汁原味保留）
        this._sideRoot = this._mkNode('SideRoot', this._flipRoot);
        this._sPack = this._mkPivotPart('SPack', this._sideRoot, 49, 66, 'rig_ow_s_pack', 'side');
        this._sArmBack = this._mkPivotPart('SArmBack', this._sideRoot, 62, 69, 'rig_ow_s_arm_back', 'side');
        this._sLegBack = this._mkPivotPart('SLegBack', this._sideRoot, 58, 108, 'rig_ow_s_leg_back', 'side');
        this._sLegFront = this._mkPivotPart('SLegFront', this._sideRoot, 58, 108, 'rig_ow_s_leg_front', 'side');
        this._sTorso = this._mkPivotPart('STorso', this._sideRoot, 58, 98, 'rig_ow_s_torso', 'side');
        this._sHead = this._mkPivotPart('SHead', this._sideRoot, 61, 59, 'rig_ow_s_head', 'side');
        this._sArmFront = this._mkPivotPart('SArmFront', this._sideRoot, 58, 69, 'rig_ow_s_arm_front', 'side');

        // 3. 背面关节树（独立双腿排序层 -> 双臂 -> 躯干 -> 后脑勺 -> 背负草帽）
        this._backRoot = this._mkNode('BackRoot', this._flipRoot);
        this._bLegLayer = this._mkNode('BLegLayer', this._backRoot);
        this._bLegL = this._mkPivotPart('BLegL', this._bLegLayer, 46, 108, 'rig_ow_b_leg_l', 'back');
        this._bLegR = this._mkPivotPart('BLegR', this._bLegLayer, 65, 108, 'rig_ow_b_leg_r', 'back');
        this._bArmL = this._mkPivotPart('BArmL', this._backRoot, 43, 73, 'rig_ow_b_arm_l', 'back');
        this._bArmR = this._mkPivotPart('BArmR', this._backRoot, 69, 73, 'rig_ow_b_arm_r', 'back');
        this._bTorso = this._mkPivotPart('BTorso', this._backRoot, 56, 98, 'rig_ow_b_torso', 'back');
        this._bHead = this._mkPivotPart('BHead', this._backRoot, 56, 56, 'rig_ow_b_head', 'back');
        this._bHat = this._mkPivotPart('BHat', this._backRoot, 56, 64, 'rig_ow_b_hat', 'back');

        this._frontRoot.active = true;
        this._sideRoot.active = false;
        this._backRoot.active = false;
    }

    private _syncReadyOpacity(): void {
        if (!this._rootOpacity?.isValid) return;
        this._rootOpacity.opacity = this._dirLoaded[this._activeDir] >= 7 ? 255 : 0;
    }

    private _mkNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    /** 将 112×148 原画像素枢轴 (px, py) 映射为 Cocos 精确关节坐标，子节点反向归位实现 0 接缝旋转 */
    private _mkPivotPart(name: string, parent: Node, px: number, py: number, artKey: string, dirGroup: 'front' | 'side' | 'back'): Node {
        const sc = OverworldPlayerRigView.PX_SCALE;
        const jx = (px - OverworldPlayerRigView.SRC_W * 0.5) * sc;
        const jy = (OverworldPlayerRigView.SRC_H * 0.5 - py) * sc;
        const joint = this._mkNode(name, parent);
        joint.setPosition(jx, jy, 0);
        (joint as unknown as { _baseX: number; _baseY: number })._baseX = jx;
        (joint as unknown as { _baseX: number; _baseY: number })._baseY = jy;

        const host = this._mkNode('Host', joint);
        host.setPosition(-jx, -jy, 0);
        ArtLoader.applySprite(host, artKey, OverworldPlayerRigView.RENDER_W, OverworldPlayerRigView.RENDER_H, () => {
            this._dirLoaded[dirGroup] += 1;
            this._syncReadyOpacity();
        });
        return joint;
    }

    private _setOffset(joint: Node, dx: number, dy: number): void {
        const base = joint as unknown as { _baseX: number; _baseY: number };
        joint.setPosition(base._baseX + dx, base._baseY + dy, 0);
    }

    private _setJointShade(joint: Node, factor: number): void {
        const sp = joint.getChildByName('Host')?.getChildByName('ArtSprite')?.getComponent(Sprite);
        if (!sp) return;
        const v = Math.max(180, Math.min(255, Math.round(255 * factor)));
        const cur = sp.color;
        if (cur.r !== v || cur.g !== v || cur.b !== v) {
            sp.color = new Color(v, v, Math.max(176, v - 3), 255);
        }
    }

    public stepOverworld(
        dt: number,
        moving: boolean,
        facingDir: 'front' | 'back' | 'side',
        facingX: number,
        actionTimer = 0,
        actionMax = 0.28
    ): void {
        this._time += dt;
        const targetBlend = moving ? 1 : 0;
        this._moveBlend += (targetBlend - this._moveBlend) * Math.min(1, dt * 11.5);
        if (this._moveBlend > 0.01) {
            this._walkPhase += dt * 11.8 * (0.45 + 0.55 * this._moveBlend);
        }

        const b = this._moveBlend;
        const stride = Math.sin(this._walkPhase) * b;
        const hop = Math.abs(Math.cos(this._walkPhase)) * 2.6 * b;
        const breathe = Math.sin(this._time * 3.0) * (1 - b * 0.65);

        const actP = actionTimer > 0 && actionMax > 0
            ? Math.sin((1 - Math.max(0, Math.min(1, actionTimer / actionMax))) * Math.PI)
            : 0;

        if (this._activeDir !== facingDir) {
            this._activeDir = facingDir;
            this._syncReadyOpacity();
        }
        this._frontRoot.active = facingDir === 'front';
        this._sideRoot.active = facingDir === 'side';
        this._backRoot.active = facingDir === 'back';
        this._flipRoot.setScale(facingDir === 'side' ? (facingX >= 0 ? 1 : -1) : 1, 1, 1);

        if (facingDir === 'side') {
            const shScale = 1 - hop * 0.032;
            this._shadow.setScale(shScale, shScale, 1);
            this._shadow.setPosition(0, -39, 0);

            const lean = -3.8 * b - 9.0 * actP;
            const upperY = hop + breathe * 0.75;
            const legY = hop * 0.30;

            this._setOffset(this._sPack, -b * 0.5, upperY * 1.15);
            this._sPack.angle = lean + 2.5 * b + Math.sin(this._walkPhase * 2 - 0.7) * 2.8 * b + breathe * 1.2;

            this._setOffset(this._sLegBack, 0, legY);
            this._sLegBack.angle = -stride * 27;

            this._setOffset(this._sLegFront, 0, legY);
            this._sLegFront.angle = stride * 27;

            this._setOffset(this._sTorso, 0, upperY);
            this._sTorso.angle = lean + Math.sin(this._walkPhase * 2) * 1.4 * b + breathe * 1.1;

            this._setOffset(this._sHead, 0, upperY + breathe * 0.35);
            this._sHead.angle = -lean * 0.55 + Math.cos(this._walkPhase * 2) * 1.2 * b - breathe * 1.0;

            this._setOffset(this._sArmBack, 0, upperY);
            this._sArmBack.angle = -stride * 25 + breathe * 2.0 + actP * 22;

            this._setOffset(this._sArmFront, 0, upperY);
            this._sArmFront.angle = actP > 0.01
                ? (-18 + actP * 78)
                : (stride * 25 - breathe * 2.0);
            return;
        }

        // 正面 / 背面：60fps 贴地纵深迈步（绝不高抬腿！靠贴地前后错位 + 远腿微缩暗影 + 自然收臂异侧摆动呈现真实步态）
        const sc = OverworldPlayerRigView.PX_SCALE;
        const fbHop = Math.abs(Math.cos(this._walkPhase)) * 3.0 * sc * b;
        const upperY = fbHop + breathe * 0.65;
        const swayX = stride * 1.4 * sc;

        const shScale = 1 - fbHop * 0.032;
        this._shadow.setScale(shScale, shScale, 1);
        this._shadow.setPosition(swayX * 0.55, -39, 0);

        if (facingDir === 'front') {
            const backL = Math.max(0, stride);
            const fwdL = Math.max(0, -stride);
            const backR = Math.max(0, -stride);
            const fwdR = Math.max(0, stride);

            this._setOffset(this._fHat, swayX * 0.8, upperY * 1.12);
            this._fHat.angle = -stride * 1.8 + Math.sin(this._walkPhase * 2 - 0.7) * 1.5 * b + breathe * 0.7;

            // 双脚贴地内收前后错步（前脚贴地前迈微大提亮，后脚仅小幅后撤 1.8px 并压暗景深，杜绝高抬腿）
            this._setOffset(this._fLegL, swayX * 0.3 + 1.8 * sc * b, (backL * 3.2 - fwdL * 2.8) * sc + fbHop * 0.2);
            this._fLegL.setScale(1 + fwdL * 0.03 - backL * 0.07, 1 + fwdL * 0.05 - backL * 0.09, 1);
            this._fLegL.angle = 2.5 * fwdL - 2.0 * backL;
            this._setJointShade(this._fLegL, 1 - backL * 0.20);

            this._setOffset(this._fLegR, swayX * 0.3 - 1.8 * sc * b, (backR * 3.2 - fwdR * 2.8) * sc + fbHop * 0.2);
            this._fLegR.setScale(1 + fwdR * 0.03 - backR * 0.07, 1 + fwdR * 0.05 - backR * 0.09, 1);
            this._fLegR.angle = -2.5 * fwdR + 2.0 * backR;
            this._setJointShade(this._fLegR, 1 - backR * 0.20);

            if (backL > backR) {
                this._fLegL.setSiblingIndex(0);
                this._fLegR.setSiblingIndex(1);
            } else {
                this._fLegR.setSiblingIndex(0);
                this._fLegL.setSiblingIndex(1);
            }

            // 双臂行走时自然向身侧收拢并异侧前后摆动
            const armLFwd = stride;
            const armRFwd = -stride;
            this._setOffset(this._fArmL, swayX * 0.7 + 1.0 * sc * b, upperY - armLFwd * 3.0 * sc);
            this._fArmL.setScale(1 + armLFwd * 0.04, 1 + armLFwd * 0.10, 1);
            this._fArmL.angle = 12 * b + armLFwd * 6 + breathe * 1.1 - actP * 16;
            this._setJointShade(this._fArmL, armLFwd >= 0 ? 1 : (1 - Math.abs(armLFwd) * 0.15));

            this._setOffset(this._fArmR, swayX * 0.7 - 1.0 * sc * b, upperY - armRFwd * 3.0 * sc);
            this._fArmR.setScale(1 + armRFwd * 0.04, 1 + armRFwd * 0.10, 1);
            this._fArmR.angle = actP > 0.01
                ? (actP * 58)
                : (-12 * b - armRFwd * 6 - breathe * 1.1);
            this._setJointShade(this._fArmR, armRFwd >= 0 ? 1 : (1 - Math.abs(armRFwd) * 0.15));

            this._setOffset(this._fTorso, swayX, upperY);
            this._fTorso.angle = -stride * 1.8 - actP * 4.5 + breathe * 0.6;

            this._setOffset(this._fHead, swayX * 0.8, upperY + breathe * 0.3);
            this._fHead.angle = stride * 1.2 - breathe * 0.6;
            return;
        }

        // 背面（朝上行走）：同样贴地前后迈步（远脚前伸微缩暗影、近脚贴地蹬步提亮，绝不高抬后踢）
        const nearL = Math.max(0, stride);
        const farL = Math.max(0, -stride);
        const nearR = Math.max(0, -stride);
        const farR = Math.max(0, stride);

        this._setOffset(this._bLegL, swayX * 0.3 + 1.8 * sc * b, (farL * 3.2 - nearL * 2.4) * sc + fbHop * 0.2);
        this._bLegL.setScale(1 + nearL * 0.03 - farL * 0.07, 1 + nearL * 0.04 - farL * 0.09, 1);
        this._bLegL.angle = 2.0 * nearL - 2.0 * farL;
        this._setJointShade(this._bLegL, 1 - farL * 0.20);

        this._setOffset(this._bLegR, swayX * 0.3 - 1.8 * sc * b, (farR * 3.2 - nearR * 2.4) * sc + fbHop * 0.2);
        this._bLegR.setScale(1 + nearR * 0.03 - farR * 0.07, 1 + nearR * 0.04 - farR * 0.09, 1);
        this._bLegR.angle = -2.0 * nearR + 2.0 * farR;
        this._setJointShade(this._bLegR, 1 - farR * 0.20);

        if (farL > farR) {
            this._bLegL.setSiblingIndex(0);
            this._bLegR.setSiblingIndex(1);
        } else {
            this._bLegR.setSiblingIndex(0);
            this._bLegL.setSiblingIndex(1);
        }

        const armLNear = -stride;
        const armRNear = stride;
        this._setOffset(this._bArmL, swayX * 0.7 + 0.8 * sc * b, upperY - armLNear * 2.8 * sc);
        this._bArmL.setScale(1 + armLNear * 0.04, 1 + armLNear * 0.10, 1);
        this._bArmL.angle = 12 * b + armLNear * 6 + breathe * 1.1 - actP * 16;
        this._setJointShade(this._bArmL, armLNear >= 0 ? 1 : (1 - Math.abs(armLNear) * 0.15));

        this._setOffset(this._bArmR, swayX * 0.7 - 0.8 * sc * b, upperY - armRNear * 2.8 * sc);
        this._bArmR.setScale(1 + armRNear * 0.04, 1 + armRNear * 0.10, 1);
        this._bArmR.angle = actP > 0.01
            ? (actP * 58)
            : (-12 * b - armRNear * 6 - breathe * 1.1);
        this._setJointShade(this._bArmR, armRNear >= 0 ? 1 : (1 - Math.abs(armRNear) * 0.15));

        this._setOffset(this._bTorso, swayX, upperY);
        this._bTorso.angle = -stride * 1.8 - actP * 4.5 + breathe * 0.6;

        this._setOffset(this._bHead, swayX * 0.8, upperY + breathe * 0.3);
        this._bHead.angle = stride * 1.1 - breathe * 0.6;

        this._setOffset(this._bHat, swayX * 0.95, upperY * 1.12);
        this._bHat.angle = -stride * 2.0 + Math.sin(this._walkPhase * 2 - 0.7) * 1.6 * b + breathe * 0.7;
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
    animSpeedScale?: number;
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
    'def_kite_spirit',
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
    'mob_ch8_coral_crab', 'mob_ch9_gear_hound', 'def_burrow_mole', 'def_wheelbarrow_boar',
    'def_catapult_cart',
]);

/** V8 视觉逐一核验：原画默认朝左绘制的 8 位防线/首领（确保防线内全部朝左攻向灵植、地牢内正对主角） */
const LEFT_FACING_DUAL_PREFIXES = new Set<string>([
    'def_catapult_cart',
    'def_basket_imp',
    'def_dew_thief',
    'mob_ch4_venom_frog',
    'mob_ch8_coral_crab',
    'mob_ch10_void_phoenix',
    'boss_ch1_stone_spirit',
    'boss_fest_dragonboat',
    'boss_fest_moon_rabbit',
    'boss_fest_christmas_deer',
    'boss_ch10_star_emperor',
]);

function getDualLayerProfile(spritePrefix: string): DualLayerProfile {
    if (!spritePrefix.startsWith('boss_') && !spritePrefix.startsWith('mob_ch') && !spritePrefix.startsWith('def_')) return 'none';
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

    // V8 升级：22 种双腿真实交替迈步骨骼（rig3_*）+ 3 种 360° 车轮旋转机械骨骼（rig3w_*）
    private readonly _rig3BipedMeta: Rig3BipedMeta | null = null;
    private _rig3BoxSize = 96;
    private readonly _rig3LegBack: Node | null = null;
    private readonly _rig3LegFront: Node | null = null;
    private readonly _rig3Upper: Node | null = null;
    private readonly _rig3WheelMeta: Rig3WheeledMeta | null = null;
    private readonly _rig3WheelBody: Node | null = null;
    private readonly _rig3WheelArm: Node | null = null;
    private readonly _rig3WheelNodes: Node[] = [];
    private _wheelAngle = 0;
    private _moveBlend = 0;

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
        isElite: boolean,
        customBoxSize?: number
    ) {
        this._isBoss = isBoss;
        this._scaleFactor = isElite && !isBoss ? 1.38 : 1.0;
        this._isFloating = FLOATING_MONSTER_KINDS.has(kind);
        this._isSelfLegged = SELF_LEGGED_MONSTER_KINDS.has(kind);
        this._isBomber = BOMBER_MONSTER_KINDS.has(kind);
        this._isTurret = TURRET_MONSTER_KINDS.has(kind);
        this._bossAuraBaseColor = getBossAuraColor(spritePrefix);

        this._dualProfile = getDualLayerProfile(spritePrefix);
        this._rig3BipedMeta = RIG3_BIPED_META[spritePrefix] ?? null;
        this._rig3WheelMeta = RIG3_WHEELED_META[spritePrefix] ?? null;
        if (isBoss && BEAST_BOSS_PREFIXES.has(spritePrefix)) {
            this._bossRigMode = 'beast';
        } else if (isBoss && HUMANOID_BOSS_PREFIXES.has(spritePrefix)) {
            this._bossRigMode = 'humanoid';
        } else {
            this._bossRigMode = 'none';
        }
        // V8：精准校准全部原画默认朝左的 8 位怪物/首领，杜绝塔防中背对植物倒走！
        this._artFacesLeft =
            LEFT_FACING_DUAL_PREFIXES.has(spritePrefix) ||
            (this._bossRigMode === 'none' && this._dualProfile === 'none' && LEFT_FACING_ART_KINDS.has(kind));

        if (isBoss || this._dualProfile !== 'none' || this._rig3BipedMeta || this._rig3WheelMeta) {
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

        // ===== V8 档位 0A：22 种双腿真实交替迈步 4 关节骨骼（rig3_*） =====
        if (this._rig3BipedMeta) {
            const boxSize = customBoxSize ?? (isBoss ? 136 : spritePrefix.startsWith('boss_') ? 116 : isElite ? 96 : 70);
            this._rig3BoxSize = boxSize;
            this._bodyBaseY = Math.round(boxSize * 0.08);
            this._bodyPivot = this._mkNode('BodyPivot', this._pelvis);
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);

            const hipY = this._rig3BipedMeta.hipY * boxSize;
            const backX = this._rig3BipedMeta.backX * boxSize;
            const frontX = this._rig3BipedMeta.frontX * boxSize;

            this._rig3LegBack = this._mkBossPart('Rig3LegBack', this._bodyPivot, backX, hipY, `rig3_${spritePrefix}_leg_back`, boxSize, boxSize);
            this._rig3LegFront = this._mkBossPart('Rig3LegFront', this._bodyPivot, frontX, hipY, `rig3_${spritePrefix}_leg_front`, boxSize, boxSize);
            this._rig3Upper = this._mkBossPart('Rig3Upper', this._bodyPivot, 0, hipY, `rig3_${spritePrefix}_upper`, boxSize, boxSize);
            (this._rig3LegBack as unknown as { _bx: number; _by: number })._bx = backX;
            (this._rig3LegBack as unknown as { _bx: number; _by: number })._by = hipY;
            (this._rig3LegFront as unknown as { _bx: number; _by: number })._bx = frontX;
            (this._rig3LegFront as unknown as { _bx: number; _by: number })._by = hipY;
            (this._rig3Upper as unknown as { _bx: number; _by: number })._bx = 0;
            (this._rig3Upper as unknown as { _bx: number; _by: number })._by = hipY;

            this.bodySpriteHost = this._rig3Upper;
            return;
        }

        // ===== V8 档位 0B：3 种车轮 360° 真实旋转与投石臂骨骼（rig3w_*） =====
        if (this._rig3WheelMeta) {
            const boxSize = customBoxSize ?? (isBoss ? 136 : spritePrefix.startsWith('boss_') ? 116 : isElite ? 96 : 76);
            this._bodyBaseY = Math.round(boxSize * 0.08);
            this._bodyPivot = this._mkNode('BodyPivot', this._pelvis);
            this._bodyPivot.setPosition(0, this._bodyBaseY, 0);

            if (this._rig3WheelMeta.hasArm) {
                const apx = (this._rig3WheelMeta.armPivotX ?? 0) * boxSize;
                const apy = (this._rig3WheelMeta.armPivotY ?? 0) * boxSize;
                this._rig3WheelArm = this._mkBossPart('Rig3wArm', this._bodyPivot, apx, apy, `rig3w_${spritePrefix}_arm`, boxSize, boxSize);
            }
            this._rig3WheelBody = this._mkBossPart('Rig3wBody', this._bodyPivot, 0, -0.22 * boxSize, `rig3w_${spritePrefix}_body`, boxSize, boxSize);
            for (let wi = 0; wi < this._rig3WheelMeta.wheels.length; wi++) {
                const ws = this._rig3WheelMeta.wheels[wi];
                const wn = this._mkNode(`Rig3wWheel_${wi}`, this._bodyPivot);
                wn.setPosition(ws.x * boxSize, ws.y * boxSize, 0);
                const wDim = Math.max(10, Math.round(ws.sizeRatio * boxSize));
                ArtLoader.applySprite(wn, `rig3w_${spritePrefix}_wheel`, wDim, wDim);
                this._bossPartHosts.push(wn);
                this._rig3WheelNodes.push(wn);
            }
            this.bodySpriteHost = this._rig3WheelBody;
            return;
        }

        // ===== V7 档位 1：全首领与小怪柔和双层无缝骨骼 =====
        if (this._dualProfile !== 'none') {
            const boxSize = customBoxSize ?? (isBoss ? 136 : spritePrefix.startsWith('boss_') ? 116 : isElite ? 96 : 70);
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
        if (this._bossRigMode !== 'none' || this._dualProfile !== 'none' || this._rig3BipedMeta || this._rig3WheelMeta) return;
        const sp = this.bodySpriteHost.getChildByName('ArtSprite')?.getComponent(Sprite);
        if (sp) sp.spriteFrame = frame;
    }

    private _applyTint(tint: Color): void {
        if (this._bossRigMode !== 'none' || this._dualProfile !== 'none' || this._rig3BipedMeta || this._rig3WheelMeta) {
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
        const { dt, moving, facingX, aimAngle, windupTimer, rushTimer, stunTimer, squashTimer, tint, bossEnraged, animSpeedScale } = input;
        const animDt = dt * Math.max(0.12, Math.min(1.8, animSpeedScale ?? 1));
        this._time += animDt;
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
        const isMultiPart = !!(this._rig3BipedMeta || this._rig3WheelMeta || this._dualProfile !== 'none' || this._bossRigMode !== 'none');
        const visualFacing = isMultiPart && this._artFacesLeft ? -facingX : facingX;
        const sqX = isMultiPart ? 0.10 : 0.18;
        const sqY = isMultiPart ? 0.08 : 0.14;
        this.root.setScale(visualFacing * (1 + sq * sqX), 1 - sq * sqY, 1);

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

        // ===== V8 档位 0A：22 种双腿真实交替迈步 4 关节骨骼 =====
        if (this._rig3BipedMeta) {
            this._stepRig3Biped(animDt, moving, windupTimer, rushTimer, stunTimer, !!bossEnraged);
            return;
        }

        // ===== V8 档位 0B：3 种 360° 车轮旋转与投石臂机械骨骼 =====
        if (this._rig3WheelMeta) {
            this._stepRig3Wheeled(animDt, moving, windupTimer, rushTimer, stunTimer, !!bossEnraged);
            return;
        }

        // ===== V7 档位 1：全首领与小怪柔和双层无缝骨骼实时驱动 =====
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

    /** V8 档位 0A：22 种双腿真实交替迈步 4 关节骨骼（接地双腿大跨步 + 平滑停步立定 + 蓄力扎马步/出招猛扑） */
    private _stepRig3Biped(
        dt: number,
        moving: boolean,
        windupTimer: number,
        rushTimer: number,
        stunTimer: number,
        bossEnraged: boolean
    ): void {
        const meta = this._rig3BipedMeta!;
        const rageMult = bossEnraged ? 1.28 : 1.0;
        const fwdSign = this._artFacesLeft ? -1 : 1; // +1=原画朝右(前倾为负角), -1=原画朝左(前倾为正角)
        const targetMove = (moving || rushTimer > 0) && stunTimer <= 0 && windupTimer <= 0 ? 1 : 0;
        this._moveBlend += (targetMove - this._moveBlend) * Math.min(1, dt * 11.0);

        const strideRate = (this._isBoss ? 7.2 : 9.6) * (rushTimer > 0 ? 1.45 : 1.0) * rageMult;
        if (this._moveBlend > 0.01) {
            this._walkPhase += dt * strideRate * (0.45 + 0.55 * this._moveBlend);
        }

        const b = this._moveBlend;
        const stride = Math.sin(this._walkPhase) * b;
        // 消除“一蹦一蹦”的跳跳糖感：正常步行重心仅微起伏 0.8~1.0px，靠双腿交替大步幅展现行走
        const stepBounce = Math.abs(Math.cos(this._walkPhase)) * (this._isBoss ? 0.8 : 1.0) * b;
        const breathe = Math.sin(this._time * 3.0 * rageMult) * (1 - b * 0.55);
        const strikeP = this._strikeTimer > 0 ? Math.sin((this._strikeTimer / 0.24) * Math.PI) : 0;
        const isStriking = rushTimer > 0 || strikeP > 0;
        const strikeK = Math.max(strikeP, rushTimer > 0 ? 0.85 : 0);

        const resetLegPos = (leg: Node | null, dy: number, dx = 0) => {
            if (!leg) return;
            const base = leg as unknown as { _bx: number; _by: number };
            leg.setPosition(base._bx + dx, base._by + dy, 0);
        };

        if (stunTimer > 0) {
            const wob = Math.sin(this._time * 24) * 6.5;
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = wob * 0.35;
            if (this._rig3LegFront) this._rig3LegFront.angle = 8 * fwdSign;
            if (this._rig3LegBack) this._rig3LegBack.angle = -8 * fwdSign;
            resetLegPos(this._rig3LegFront, 0);
            resetLegPos(this._rig3LegBack, 0);
            if (this._rig3Upper) {
                this._rig3Upper.angle = wob;
                this._rig3Upper.setScale(1, 1, 1);
            }
            return;
        }

        // 脚底接地步态重心：绝不悬空飘浮，仅在跨步峰值轻抬 2~3px
        const lungeX = isStriking ? strikeK * 5.2 * fwdSign : 0;
        this._pelvis.setPosition(lungeX, stepBounce, 0);
        this._bodyPivot.angle = (-2.2 * b + stride * 1.6) * fwdSign;

        // 以竖直中轴为基准做对称迈步（先抵消宽站姿原画自带的外八偏角，彻底根治螃蟹劈叉，与地牢人形怪迈步手感一致）
        const backNeutral = Math.max(-22, Math.min(22, -(meta.backRestAngle ?? 0) * 0.85)) * b;
        const frontNeutral = Math.max(-22, Math.min(22, -(meta.frontRestAngle ?? 0) * 0.85)) * b;
        const hipGap = meta.frontX - meta.backX;
        const tuckX = Math.max(0, (hipGap - 0.16) * 0.30) * this._rig3BoxSize * b;
        const amp = Math.min(22, Math.max(15, meta.strideAmp * 0.90)) * (rushTimer > 0 ? 1.18 : 1.0);
        if (windupTimer > 0) {
            // 蓄力/拉弓/举盾：双脚稳稳扎马步定住，上半身后仰蓄势
            if (this._rig3LegFront) this._rig3LegFront.angle = 7 * fwdSign;
            if (this._rig3LegBack) this._rig3LegBack.angle = -8 * fwdSign;
            resetLegPos(this._rig3LegFront, 0.8, 0);
            resetLegPos(this._rig3LegBack, 0.8, 0);
            if (this._rig3Upper) {
                this._rig3Upper.angle = (10.5 + Math.sin(this._time * 22) * 1.5) * fwdSign;
                this._rig3Upper.setScale(0.95, 1.06, 1);
            }
        } else if (isStriking) {
            // 出招劈斩/放箭回弹：前脚蹬地、上半身前探，保持髋部咬合不脱节
            if (this._rig3LegFront) this._rig3LegFront.angle = 9 * strikeK * fwdSign;
            if (this._rig3LegBack) this._rig3LegBack.angle = -10 * strikeK * fwdSign;
            resetLegPos(this._rig3LegFront, 0.8, 0);
            resetLegPos(this._rig3LegBack, 0.8, 0);
            if (this._rig3Upper) {
                this._rig3Upper.angle = -12.5 * strikeK * fwdSign;
                this._rig3Upper.setScale(1 + 0.08 * strikeK, 1 - 0.05 * strikeK, 1);
            }
        } else {
            // 围绕竖直中轴自然交替前后摆腿（宽马步人形怪同步内收髋距，行走时双腿从重心下方自然交错迈过）
            const legAng = b < 0.04 ? 0 : stride * amp;
            if (this._rig3LegFront) this._rig3LegFront.angle = frontNeutral + legAng;
            if (this._rig3LegBack) this._rig3LegBack.angle = backNeutral - legAng;
            resetLegPos(this._rig3LegFront, 0, -tuckX);
            resetLegPos(this._rig3LegBack, 0, tuckX);

            if (this._rig3Upper) {
                this._rig3Upper.angle = (-2.4 * b - stride * 2.1 + breathe * 1.8) * fwdSign;
                this._rig3Upper.setScale(1 + breathe * 0.022, 1 - breathe * 0.018, 1);
            }
        }
    }

    /** V8 档位 0B：3 种机械/推车单位（车轮 360° 随移速真实滚动 + 车身避震颠簸 + 投石臂蓄力后拉与甩石发射！） */
    private _stepRig3Wheeled(
        dt: number,
        moving: boolean,
        windupTimer: number,
        rushTimer: number,
        stunTimer: number,
        bossEnraged: boolean
    ): void {
        const fwdSign = this._artFacesLeft ? -1 : 1;
        const isRolling = (moving || rushTimer > 0) && stunTimer <= 0 && windupTimer <= 0;
        const strikeP = this._strikeTimer > 0 ? Math.sin((this._strikeTimer / 0.24) * Math.PI) : 0;
        const isStriking = rushTimer > 0 || strikeP > 0;
        const strikeK = Math.max(strikeP, rushTimer > 0 ? 0.85 : 0);

        if (isRolling) {
            const rollSpeed = (rushTimer > 0 ? 320 : 215) * (bossEnraged ? 1.25 : 1.0);
            // 原画朝右(scaleX=-1左行)时本地顺时针(-angle) -> 视觉逆时针滚向左；原画朝左(scaleX=+1左行)时本地逆时针(+angle)滚向左
            this._wheelAngle = (this._wheelAngle + dt * rollSpeed * (this._artFacesLeft ? 1 : -1)) % 360;
            this._walkPhase += dt * 11.5;
        }
        for (const wn of this._rig3WheelNodes) {
            wn.angle = this._wheelAngle;
        }

        if (stunTimer > 0) {
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = Math.sin(this._time * 24) * 4.5;
            return;
        }

        // 车身行驶避震微颠，驻足停射时完全稳锁地面
        const rumble = isRolling ? Math.abs(Math.sin(this._walkPhase)) * 1.8 : 0;
        this._pelvis.setPosition(isStriking ? strikeK * 4.0 * fwdSign : 0, rumble, 0);
        this._bodyPivot.angle = isRolling ? Math.sin(this._walkPhase * 2) * 1.4 : 0;

        if (this._rig3WheelBody) {
            if (windupTimer > 0) {
                this._rig3WheelBody.angle = 3.5 * fwdSign;
                this._rig3WheelBody.setScale(0.97, 1.04, 1);
            } else if (isStriking) {
                this._rig3WheelBody.angle = -5.5 * strikeK * fwdSign;
                this._rig3WheelBody.setScale(1 + 0.06 * strikeK, 1 - 0.05 * strikeK, 1);
            } else {
                const br = Math.sin(this._time * 3.4);
                this._rig3WheelBody.angle = isRolling ? (-2.2 * fwdSign) : 0;
                this._rig3WheelBody.setScale(1 + br * 0.015, 1 - br * 0.015, 1);
            }
        }

        // 投石机关车专属抛石臂：蓄力缓缓向后拉紧 (-24°)，发射瞬间向前猛甩 (+36°)！
        if (this._rig3WheelArm) {
            if (windupTimer > 0) {
                this._rig3WheelArm.angle = (-24 + Math.sin(this._time * 28) * 2.0) * (-fwdSign);
            } else if (isStriking) {
                this._rig3WheelArm.angle = 36 * strikeK * (-fwdSign);
            } else {
                this._rig3WheelArm.angle = isRolling ? Math.sin(this._walkPhase) * 3.8 : Math.sin(this._time * 2.6) * 1.6;
            }
        }
    }

    /** V7/V8 档位 1：其余双层无缝骨骼（浮空/妖植/四足/长袍施法者，同步校准 fwdSign 与接地节奏） */
    private _stepDualLayerBossRig(
        dt: number,
        moving: boolean,
        windupTimer: number,
        rushTimer: number,
        stunTimer: number,
        bossEnraged: boolean
    ): void {
        const rageMult = bossEnraged ? 1.32 : 1.0;
        const fwdSign = this._artFacesLeft ? -1 : 1;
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
            this._bodyPivot.angle = moving ? ((-8 + walkSin * 4.5) * fwdSign) : 0;
            if (this._dualBaseJoint) this._dualBaseJoint.angle = moving ? walkSin * 6 : 0;
            if (this._dualUpperJoint) {
                this._dualUpperJoint.angle = moving ? ((-5 - walkSin * 4) * fwdSign) : Math.sin(this._time * 10) * 3.5;
                this._dualUpperJoint.setScale(pulse, 2 - pulse, 1);
            }
            return;
        }

        if (this._dualProfile === 'floating') {
            const bobY = Math.sin(t * 3.8) * 6.5 + (windupTimer > 0 ? 5.5 : 0);
            const driftX = Math.cos(t * 1.9) * 2.4;
            this._pelvis.setPosition(driftX, bobY, 0);
            this._bodyPivot.angle = moving ? (-4.5 * fwdSign) : Math.sin(t * 2.4) * 2.0;
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = 8.5 * fwdSign;
                    this._dualUpperJoint.setScale(0.95, 1.07, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -10.5 * strikeK * fwdSign;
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
            this._pelvis.setPosition(0, 0, 0);
            this._bodyPivot.angle = 0;
            if (this._dualBaseJoint) {
                this._dualBaseJoint.angle = 0;
                const sqBase = windupTimer > 0 ? 1.06 : isStriking ? 0.96 : (1 + breathe * 0.02);
                this._dualBaseJoint.setScale(sqBase, 2 - sqBase, 1);
            }
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = (10 + Math.sin(this._time * 22) * 2.2) * fwdSign;
                    this._dualUpperJoint.setScale(0.92, 1.08, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -11 * strikeK * fwdSign;
                    this._dualUpperJoint.setScale(1 + 0.09 * strikeK, 1 - 0.06 * strikeK, 1);
                } else {
                    this._dualUpperJoint.angle = Math.sin(t * 3.2) * (moving ? 6.5 : 4.2);
                    this._dualUpperJoint.setScale(1 + breathe * 0.03, 1 - breathe * 0.025, 1);
                }
            }
            return;
        }

        if (this._dualProfile === 'beast') {
            // 兽型双层骨骼：锁紧腰缝禁止上下反向扭转，改用整体弹性挤压拉伸 + 同向轻摆
            const mobGain = this._isBoss ? 1.0 : 1.25;
            this._pelvis.setPosition(isStriking ? strikeK * 4.2 * fwdSign : 0, moving ? walkAbs * 1.1 * mobGain : breathe * 0.6, 0);
            this._bodyPivot.angle = moving ? walkSin * 2.2 * mobGain : 0;
            if (this._dualBaseJoint) {
                this._dualBaseJoint.angle = moving ? walkSin * 2.0 * mobGain : 0;
                this._dualBaseJoint.setScale(1 + (1 - walkAbs) * 0.045, 1 - (1 - walkAbs) * 0.035, 1);
            }
            if (this._dualUpperJoint) {
                if (windupTimer > 0) {
                    this._dualUpperJoint.angle = (9.5 + Math.sin(this._time * 22) * 1.6) * fwdSign;
                    this._dualUpperJoint.setScale(0.95, 1.07, 1);
                } else if (isStriking) {
                    this._dualUpperJoint.angle = -11.5 * strikeK * fwdSign;
                    this._dualUpperJoint.setScale(1 + 0.09 * strikeK, 1 - 0.06 * strikeK, 1);
                } else {
                    this._dualUpperJoint.angle = moving ? ((-1.8 + walkSin * 1.6 * mobGain) * fwdSign) : (-breathe * 1.8 * fwdSign);
                    this._dualUpperJoint.setScale(1 + breathe * 0.026, 1 - breathe * 0.022, 1);
                }
            }
            return;
        }

        // 长袍施法者 / 悬浮冥巫：取消上下反向扭腰，以同向柔和衣摆飘曳 + 弹性呼吸驱动
        const mobGain = this._isBoss ? 1.0 : 1.25;
        this._pelvis.setPosition(isStriking ? strikeK * 4.2 * fwdSign : 0, moving ? walkAbs * 1.0 * mobGain : breathe * 0.7, 0);
        this._bodyPivot.angle = moving ? ((-2.0 + walkSin * 1.6 * mobGain) * fwdSign) : 0;
        if (this._dualBaseJoint) {
            this._dualBaseJoint.angle = moving ? walkSin * 1.8 * mobGain : breathe * 1.1;
            this._dualBaseJoint.setScale(1 + (1 - walkAbs) * 0.035, 1 - (1 - walkAbs) * 0.025, 1);
        }
        if (this._dualUpperJoint) {
            if (windupTimer > 0) {
                this._dualUpperJoint.angle = 9.5 * fwdSign;
                this._dualUpperJoint.setScale(0.95, 1.07, 1);
            } else if (isStriking) {
                this._dualUpperJoint.angle = -12.0 * strikeK * fwdSign;
                this._dualUpperJoint.setScale(1 + 0.09 * strikeK, 1 - 0.05 * strikeK, 1);
            } else {
                this._dualUpperJoint.angle = moving ? ((-2.0 + walkSin * 1.4 * mobGain) * fwdSign) : (breathe * 1.8 * fwdSign);
                this._dualUpperJoint.setScale(1 + breathe * 0.025, 1 - breathe * 0.02, 1);
            }
        }
    }
}

export interface SpiritFoxPoseInput {
    dt: number;
    moving: boolean;
    moveDx: number;
    moveDy: number;
    /** 归一化实时速率比（0..1）：<0.55 为轻快对角小碎步（Trot），>=0.55 自动过渡为欢快四足腾跃奔跑（Gallop） */
    speedRatio?: number;
    /** 静止时希望保持的水平朝向（1 = 朝右，-1 = 朝左），避免停下时背对主角 */
    idleFacingX?: number;
    idleDir?: 'side' | 'front' | 'back';
    excited?: boolean;
    pickupSnap?: boolean;
}

/**
 * 伴生灵宠「青云灵狐」V9：7 部件 100% 手绘水彩四足真步态骨骼
 * 层级（后→前）：灵尾 -> 远后腿 -> 远前爪 -> 云纹铃铛躯干 -> 近后腿 -> 近前爪 -> 独立狐首
 * - 慢速随行采用四足对角交替小碎步（Diagonal Trot），高速追宝平滑切换为前后双足腾跃飞奔（Gallop）；
 * - 带阻尼收腿过渡（_moveBlend）、防抖朝向迟滞（_turnCooldown）与待机歪头摇尾小动作，彻底告别静态纸片滑行！
 */
export class SpiritFoxRigView {
    public readonly root: Node;

    private readonly _shadowNode: Node;
    private readonly _flipRoot: Node;
    private readonly _bodyPivot: Node;
    private readonly _partsRoot: Node;
    private readonly _tailJoint: Node;
    private readonly _legBf: Node;
    private readonly _legFf: Node;
    private readonly _legBn: Node;
    private readonly _legFn: Node;
    private readonly _headJoint: Node;

    private _time = 0;
    private _runPhase = 0;
    private _moveBlend = 0;
    private _gallopBlend = 0;
    private _facingX = 1;
    private _turnCooldown = 0;
    private _turnSquash = 0;
    private _snapTimer = 0;
    private _curiousTimer = 3.6;
    private _curiousAnim = 0;
    private readonly _rootOpacity: UIOpacity;
    private _loadedParts = 0;

    private static readonly SRC_SZ = 128;
    private static readonly RENDER_SZ = 54;
    private static readonly PX_SCALE = 54 / 128;
    private static readonly SPINE_PIVOT_Y = -6.75; // (64 - 80) * (54 / 128) 躯干真实重心高度

    constructor(parent: Node, visualScale = 1.0) {
        this.root = this._mkNode('SpiritFoxRigRoot', parent);
        this.root.setScale(visualScale, visualScale, 1);
        // 原子级整身显隐：全部 7 片手绘部件就绪后再同帧显现，绝无缺腿残影
        this._rootOpacity = this.root.addComponent(UIOpacity);
        this._rootOpacity.opacity = 0;
        const onPartReady = () => {
            this._loadedParts += 1;
            if (this._loadedParts >= 7 && this._rootOpacity?.isValid) {
                this._rootOpacity.opacity = 255;
            }
        };

        // 柔和接地阴影（随腾跃高度实时微缩）
        this._shadowNode = this._mkNode('Shadow', this.root);
        this._shadowNode.setPosition(0, -21, 0);
        const shadow = this._shadowNode.addComponent(Graphics);
        shadow.fillColor = new Color(18, 30, 26, 72);
        shadow.ellipse(0, 0, 17.5, 5.2);
        shadow.fill();

        // 翻转仅作用于 _flipRoot，确保父节点上的头顶气泡文字绝不被镜像！
        this._flipRoot = this._mkNode('FlipRoot', this.root);
        this._bodyPivot = this._mkNode('BodyPivot', this._flipRoot);
        this._bodyPivot.setPosition(0, SpiritFoxRigView.SPINE_PIVOT_Y, 0);
        this._partsRoot = this._mkNode('PartsRoot', this._bodyPivot);
        this._partsRoot.setPosition(0, -SpiritFoxRigView.SPINE_PIVOT_Y, 0);

        // 1. 蓬松灵尾关节（160x160 居中枢轴 -> 渲染 68x68，精准对齐原画尾根 (-9.3, -3.4)）
        this._tailJoint = this._mkNode('TailJoint', this._partsRoot);
        this._tailJoint.setPosition(-9.3, -3.4, 0);
        ArtLoader.applySprite(this._tailJoint, 'rig_fox_tail', 68, 68, onPartReady);

        // 2. 远端双腿（位于肚皮后层，迈步绝不穿帮）
        this._legBf = this._mkFoxPivotPart('LegBF', this._partsRoot, 59, 98, 'rig_fox_leg_bf', onPartReady);
        this._legFf = this._mkFoxPivotPart('LegFF', this._partsRoot, 99, 97, 'rig_fox_leg_ff', onPartReady);

        // 3. 云纹躯干 + 红绳金铃项圈
        const torsoNode = this._mkNode('TorsoSpr', this._partsRoot);
        ArtLoader.applySprite(torsoNode, 'rig_fox_torso', SpiritFoxRigView.RENDER_SZ, SpiritFoxRigView.RENDER_SZ, onPartReady);

        // 4. 近端双腿（毛发羽化肩胯关节，旋转零接缝）
        this._legBn = this._mkFoxPivotPart('LegBN', this._partsRoot, 43, 91, 'rig_fox_leg_bn', onPartReady);
        this._legFn = this._mkFoxPivotPart('LegFN', this._partsRoot, 83, 95, 'rig_fox_leg_fn', onPartReady);

        // 5. 独立狐首（沿天然下颌线衔接在红项圈上方，支持奔跑昂首、待机歪头与叼宝轻扑）
        this._headJoint = this._mkFoxPivotPart('HeadJoint', this._partsRoot, 88, 63, 'rig_fox_head', onPartReady);
    }

    private _mkNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _mkFoxPivotPart(
        name: string,
        parent: Node,
        px: number,
        py: number,
        artKey: string,
        onReady: () => void
    ): Node {
        const sc = SpiritFoxRigView.PX_SCALE;
        const jx = (px - SpiritFoxRigView.SRC_SZ * 0.5) * sc;
        const jy = (SpiritFoxRigView.SRC_SZ * 0.5 - py) * sc;
        const joint = this._mkNode(name, parent);
        joint.setPosition(jx, jy, 0);
        (joint as unknown as { _bx: number; _by: number })._bx = jx;
        (joint as unknown as { _bx: number; _by: number })._by = jy;

        const host = this._mkNode('Host', joint);
        host.setPosition(-jx, -jy, 0);
        ArtLoader.applySprite(host, artKey, SpiritFoxRigView.RENDER_SZ, SpiritFoxRigView.RENDER_SZ, onReady);
        return joint;
    }

    private _setJointOffset(joint: Node, dx: number, dy: number): void {
        const b = joint as unknown as { _bx: number; _by: number };
        joint.setPosition(b._bx + dx, b._by + dy, 0);
    }

    public triggerPickupSnap(): void {
        this._snapTimer = 0.26;
    }

    public step(input: SpiritFoxPoseInput): void {
        const { dt, moving, moveDx, speedRatio, idleFacingX, excited, pickupSnap } = input;
        this._time += dt;
        if (pickupSnap) this._snapTimer = 0.26;
        if (this._snapTimer > 0) this._snapTimer = Math.max(0, this._snapTimer - dt);
        if (this._turnCooldown > 0) this._turnCooldown = Math.max(0, this._turnCooldown - dt);
        if (this._turnSquash > 0) this._turnSquash = Math.max(0, this._turnSquash - dt * 9.0);

        // 防抖水平朝向切换（带 0.14s 冷却与转身微缩过渡，杜绝临界抽搐瞬翻）
        let desiredFace = this._facingX;
        if (moving && Math.abs(moveDx) > 3.5) {
            desiredFace = moveDx < 0 ? -1 : 1;
        } else if (!moving && idleFacingX !== undefined && idleFacingX !== 0) {
            desiredFace = idleFacingX < 0 ? -1 : 1;
        }
        if (desiredFace !== this._facingX && this._turnCooldown <= 0) {
            this._facingX = desiredFace;
            this._turnCooldown = 0.14;
            this._turnSquash = 1.0;
        }
        const turnScaleX = 1 - this._turnSquash * 0.14;
        this._flipRoot.setScale(this._facingX * turnScaleX, 1 + this._turnSquash * 0.05, 1);

        // 平滑步态混合：停步时四肢自然归零，慢走->奔跑平滑切换对角碎步与四足腾跃
        const targetMove = moving ? 1 : 0;
        this._moveBlend += (targetMove - this._moveBlend) * Math.min(1, dt * 11.5);
        const spdNorm = speedRatio !== undefined ? Math.max(0, Math.min(1, speedRatio)) : (excited ? 0.9 : 0.45);
        const targetGallop = moving && (excited || spdNorm > 0.58) ? Math.min(1, (spdNorm - 0.35) * 1.55) : 0;
        this._gallopBlend += (targetGallop - this._gallopBlend) * Math.min(1, dt * 8.5);

        const m = this._moveBlend;
        const g = this._gallopBlend;
        if (m > 0.01) {
            const freq = (11.5 + spdNorm * 6.2) * (0.45 + 0.55 * m);
            this._runPhase += dt * freq;
        }

        // 待机灵动小动作：每 4.5~7 秒偶尔好奇歪头 + 摇尾两下
        if (m < 0.08 && !excited && this._snapTimer <= 0) {
            this._curiousTimer -= dt;
            if (this._curiousTimer <= 0) {
                this._curiousTimer = 4.6 + Math.random() * 2.8;
                this._curiousAnim = 0.95;
            }
        }
        if (this._curiousAnim > 0) {
            this._curiousAnim = Math.max(0, this._curiousAnim - dt);
        }
        const curiousK = this._curiousAnim > 0 ? Math.sin((1 - this._curiousAnim / 0.95) * Math.PI) : 0;

        const breathe = Math.sin(this._time * 3.1) * (1 - m * 0.7);
        const snapP = this._snapTimer > 0 ? Math.sin((1 - this._snapTimer / 0.26) * Math.PI) : 0;

        // 1. 对角小碎步（Trot：近前+远后同相，远前+近后反相）
        const s = Math.sin(this._runPhase);
        const c = Math.cos(this._runPhase);
        const trotFn = s * 20.5;
        const trotBf = s * 19.5;
        const trotFf = -s * 20.5;
        const trotBn = -s * 19.5;
        const trotHop = Math.abs(c) * 2.2;
        const trotPitch = -1.6 + Math.sin(this._runPhase * 2) * 1.8;

        // 2. 欢快四足腾跃步态（Gallop：前双爪前扑伸展时后双腿后蹬，收腹腾空时前后聚拢）
        const galFn = c * 26.5;
        const galFf = Math.cos(this._runPhase - 0.35) * 20.0;
        const galBn = -c * 26.0;
        const galBf = -Math.cos(this._runPhase - 0.35) * 19.5;
        const galHop = Math.max(0, s) * 5.8 + 0.8;
        const galPitch = c * 6.8;

        // 按 _gallopBlend 平滑融合 Trot 与 Gallop，再乘以 _moveBlend 并叠加叼宝轻扑（snapP）
        const fnDeg = ((1 - g) * trotFn + g * galFn) * m + snapP * 22;
        const ffDeg = ((1 - g) * trotFf + g * galFf) * m + snapP * 13;
        const bnDeg = ((1 - g) * trotBn + g * galBn) * m - snapP * 16;
        const bfDeg = ((1 - g) * trotBf + g * galBf) * m - snapP * 11;

        this._legFn.angle = fnDeg;
        this._legFf.angle = ffDeg;
        this._legBn.angle = bnDeg;
        this._legBf.angle = bfDeg;

        // 抬爪微屈膝位移（前摆抬爪略提 1.2px，踩地落稳归零，步伐更灵巧轻盈）
        this._setJointOffset(this._legFn, 0, Math.max(0, fnDeg / 26) * 1.2);
        this._setJointOffset(this._legFf, 0, Math.max(0, ffDeg / 26) * 1.0);
        this._setJointOffset(this._legBn, 0, Math.max(0, bnDeg / 26) * 1.2);
        this._setJointOffset(this._legBf, 0, Math.max(0, bfDeg / 26) * 1.0);

        const hopY = ((1 - g) * trotHop + g * galHop) * m + snapP * 3.4 + breathe * 0.65;
        const spinePitch = ((1 - g) * trotPitch + g * galPitch) * m - snapP * 7.5 + breathe * 0.9 + curiousK * 1.5;

        const stretchX = 1 + (g * c * 0.032 * m) - breathe * 0.012 + snapP * 0.05;
        const stretchY = 1 - (g * c * 0.028 * m) + breathe * 0.016 - snapP * 0.04;

        this._bodyPivot.setPosition(0, SpiritFoxRigView.SPINE_PIVOT_Y + hopY, 0);
        this._bodyPivot.setScale(stretchX, stretchY, 1);
        this._bodyPivot.angle = spinePitch;

        // 狐首惯性反向稳姿 + 待机好奇歪头 + 叼宝俯冲轻咬
        this._headJoint.angle =
            -spinePitch * 0.48 +
            Math.sin(this._runPhase - 0.6) * 2.8 * m +
            curiousK * 7.5 -
            snapP * 9.5 -
            breathe * 1.1;

        // 蓬松灵尾：跑动时压低流线随步伐滞后起伏，待机与好奇时轻柔摇摆
        const wagFreq = excited ? 9.5 : curiousK > 0.05 ? 8.8 : 3.2;
        const wagAmp = excited ? 15.0 : curiousK > 0.05 ? 14.0 : 8.5;
        const idleWag = Math.sin(this._time * wagFreq) * wagAmp * (1 - m * 0.45);
        const runTail = (-10.5 * g - Math.sin(this._runPhase - 0.8) * (7.5 + 5.5 * g)) * m;
        this._tailJoint.angle = idleWag + runTail - snapP * 14;

        // 接地阴影随跃起高度自然微缩
        const shScale = Math.max(0.76, 1 - hopY * 0.035);
        this._shadowNode.setScale(shScale, shScale, 1);
    }
}
