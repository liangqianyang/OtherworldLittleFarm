import { _decorator, Color, Component, EventKeyboard, EventTouch, Graphics, input, Input, KeyCode, Label, Layers, Node, Sprite, UIOpacity, UITransform } from 'cc';
import { GameApp } from '../app/GameApp';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { getAspectFillSize, sizeFullScreenMask } from '../core/ScreenLayout';
import { CodexSystem } from '../core/CodexSystem';
import { DataManager } from '../core/DataManager';
import { FishDef, FishingSaveState, RiverSegmentId } from '../core/GameTypes';
import { FarmSystem } from '../gameplay/farm/FarmSystem';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';

const { ccclass } = _decorator;

type MainIslandRiver = Exclude<RiverSegmentId, 'secret_deep_pool'>;

const SEGMENT_NAMES: Record<MainIslandRiver, string> = {
    upstream_brook: '上游寒溪 · 竹林清泉',
    midstream_lotus: '中游荷塘 · 翠盖荷风',
    downstream_estuary: '下游河口 · 苇荡潮汐',
};

const SEGMENT_BG: Record<MainIslandRiver, string> = {
    upstream_brook: 'bg_fish_brook',
    midstream_lotus: 'bg_fish_pond',
    downstream_estuary: 'bg_fish_estuary',
};

export interface FishingRodDef {
    tier: 1 | 2 | 3 | 4;
    name: string;
    artKey: string;
    barBonus: number;
    reelSpeedBonus: number;
    rareBonus: number;
    costGold: number;
    costIron: number;
    costCropId?: string;
    costCropCount?: number;
    desc: string;
}

export const FISHING_RODS: readonly FishingRodDef[] = [
    { tier: 1, name: '青竹初竿', artKey: 'rod_bamboo', barBonus: 0, reelSpeedBonus: 1.0, rareBonus: 0, costGold: 0, costIron: 0, desc: '初始竹竿 · 轻便入门' },
    { tier: 2, name: '桐木韧竿', artKey: 'rod_paulownia', barBonus: 0.05, reelSpeedBonus: 1.08, rareBonus: 0.08, costGold: 80, costIron: 3, costCropId: 'sky_bamboo', costCropCount: 2, desc: '绿条+12% · 拉线更稳' },
    { tier: 3, name: '玄铁灵竿', artKey: 'rod_iron', barBonus: 0.09, reelSpeedBonus: 1.15, rareBonus: 0.16, costGold: 200, costIron: 8, costCropId: 'purple_thunder_bamboo', costCropCount: 2, desc: '绿条+22% · 稀有鱼大增' },
    { tier: 4, name: '太虚玉竿', artKey: 'rod_jade', barBonus: 0.14, reelSpeedBonus: 1.24, rareBonus: 0.28, costGold: 450, costIron: 15, costCropId: 'taixu_star_orchid', costCropCount: 1, desc: '绿条+32% · 稳溜鱼王' },
];

type BaitId = 'none' | 'bait_grain' | 'bait_meat' | 'bait_lotus';

const CARNIVORE_FISH_IDS = new Set<string>([
    'thunder_eel', 'frost_char', 'tide_grouper', 'storm_bass',
    'yangtze_saury', 'wujiang_snakehead', 'peach_mandarin_fish', 'golden_shell_turtle',
]);

const HERBIVORE_FISH_IDS = new Set<string>([
    'lotus_crucian', 'crimson_koi', 'moon_carp', 'dongting_wuchang',
    'bighead_carp', 'taihu_whitefish', 'snow_naked_carp',
]);

// 三大水域专属鱼群划分 + 推荐鱼饵（不同河段鱼种与适配鱼饵泾渭分明！）
const SEGMENT_FISH_IDS: Record<MainIslandRiver, readonly string[]> = {
    upstream_brook: ['jade_minnow', 'silver_trout', 'mountain_stone_loach', 'frost_char', 'thunder_eel', 'peach_mandarin_fish', 'snow_naked_carp'],
    midstream_lotus: ['amber_loach', 'lotus_crucian', 'crimson_koi', 'dongting_wuchang', 'spicy_crayfish', 'moon_carp', 'yangcheng_crab', 'bighead_carp'],
    downstream_estuary: ['silver_whitebait', 'tide_grouper', 'moon_jelly', 'taihu_whitefish', 'storm_bass', 'yangtze_saury', 'wujiang_snakehead', 'golden_shell_turtle', 'dragon_leap_koi'],
};

const SEGMENT_BEST_BAIT: Record<MainIslandRiver, { bait: BaitId; label: string }> = {
    upstream_brook: { bait: 'bait_meat', label: '上游寒溪多冷泉/肉食溪鱼 · 推荐【腥香荤饵】' },
    midstream_lotus: { bait: 'bait_grain', label: '中游荷塘多草食/锦鲤灵鱼 · 推荐【灵谷素饵】' },
    downstream_estuary: { bait: 'bait_lotus', label: '下游河口多深水大鱼/鱼王 · 推荐【荷塘秘饵 / 腥香荤饵】' },
};

// 按三张实景底图严格标定的纯水面游鱼区与落漂区（彻底杜绝鱼影游到石头或岸边上！）
const WATER_ZONES: Record<MainIslandRiver, { minX: number; maxX: number; minY: number; maxY: number; heroX: number; heroY: number }> = {
    upstream_brook: { minX: 70, maxX: 430, minY: -240, maxY: -112, heroX: -224, heroY: -22 },
    midstream_lotus: { minX: 50, maxX: 410, minY: -225, maxY: -48, heroX: -246, heroY: -18 },
    downstream_estuary: { minX: 60, maxX: 470, minY: -240, maxY: -42, heroX: -124, heroY: -14 },
};
type FishingPhase = 'idle' | 'charging' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'leaping' | 'celebrate';

interface CatchOutcome {
    kind: 'fish' | 'junk' | 'seed' | 'iron' | 'gold';
    title: string;
    artKey: string;
    detail: string;
    fish?: FishDef;
    cm?: number;
    isNewRecord?: boolean;
    junkId?: string;
    rewardCount?: number;
}

const JUNK_POOL: { id: string; name: string; artKey: string; joke: string; sellGold: number }[] = [
    { id: 'junk_straw_shoe', name: '湿漉破草鞋', artKey: 'junk_straw_shoe', joke: '谁把草鞋丢进溪里了……可一键沤成草木灰肥！', sellGold: 4 },
    { id: 'junk_wet_branch', name: '浸水青苔枯枝', artKey: 'junk_wet_branch', joke: '挂上一截湿漉漉的老树枝，正好拿去沤肥！', sellGold: 3 },
    { id: 'junk_broken_pot', name: '河底碎青陶片', artKey: 'junk_broken_pot', joke: '捞起半片长满青苔的古陶片，卖给杂货铺换几枚铜钱。', sellGold: 6 },
];

const TRACK_W = 460;
const TRACK_H = 34;

export function ensureFishingState(): FishingSaveState {
    const app = GameApp.inst;
    const today = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    if (!app?.ready) {
        return { rodTier: 1, masteryLv: 1, masteryExp: 0, dailyCastsLeft: 15, lastCastDate: today, selectedBait: 'none', bestCmByFish: {}, riverGoldSpot: null };
    }
    if (!app.saveData.fishing) {
        app.saveData.fishing = {
            rodTier: 1,
            masteryLv: 1,
            masteryExp: 0,
            dailyCastsLeft: 15,
            lastCastDate: today,
            selectedBait: 'none',
            bestCmByFish: {},
            riverGoldSpot: null,
        };
    }
    const st = app.saveData.fishing;
    if (st.lastCastDate !== today) {
        st.lastCastDate = today;
        st.dailyCastsLeft = Math.max(st.dailyCastsLeft ?? 0, 15);
    }
    if (!st.bestCmByFish) st.bestCmByFish = {};
    return st;
}

export function grantBattleFishingBonus(): void {
    const app = GameApp.inst;
    if (!app?.ready) return;
    const st = ensureFishingState();
    st.dailyCastsLeft = Math.min(20, (st.dailyCastsLeft ?? 0) + 3);
    if (Math.random() < 0.45) {
        st.riverGoldSpot = Math.random() < 0.5 ? 'upstream_brook' : 'downstream_estuary';
    }
}

@ccclass('FishingOverlay')
export class FishingOverlay extends Component {
    private static _inst: FishingOverlay | null = null;

    private _panel!: Node;
    private _bgNode!: Node;
    private _heroNode!: Node;
    private _rodPivot!: Node;
    private _rodSpriteHost!: Node;
    private _gripArmNode!: Node;
    private _targetTailPivot!: Node;
    private _struggleSplashTimer = 0;
    private _shakeTimer = 0;
    private _lineGfx!: Graphics;
    private _rippleGfx!: Graphics;
    private _bobberNode!: Node;
    private _splashNode!: Node;
    private _biteMarkNode!: Node;
    private _shadowLayer!: Node;
    private _targetShadow!: Node;
    private _leapNode!: Node;

    // 统一暖胡桃木 UI 控件
    private _titleLbl!: Label;
    private _statusLbl!: Label;
    private _hintLbl!: Label;
    private _mainBtn!: Node;
    private _mainBtnLbl!: Label;
    private _baitLbl!: Label;
    private _castPowerWrap!: Node;
    private _castPowerGfx!: Graphics;
    private _reelWrap!: Node;
    private _waterGfx!: Graphics;
    private _progGfx!: Graphics;
    private _swimFishNode!: Node;

    // 渔获结算卡 & 鱼竿升级弹层
    private _catchCard!: Node;
    private _catchIco!: Node;
    private _catchTitleLbl!: Label;
    private _catchDescLbl!: Label;
    private _catchExtraBtn!: Node;
    private _catchExtraLbl!: Label;
    private _catchOkBtn!: Node;
    private _rodModal!: Node;
    private _rodModalList!: Node;
    private _rodModalMsgLbl!: Label;
    private _baitModal!: Node;
    private _baitModalList!: Node;
    private _baitModalTipLbl!: Label;

    private _active = false;
    private _segment: MainIslandRiver = 'upstream_brook';
    private _phase: FishingPhase = 'idle';
    private _animTime = 0;

    // 抛竿与候漂状态
    private _chargePower = 0.5;
    private _chargeDir = 1;
    private _castTimer = 0;
    private _bobberX = 180;
    private _bobberY = -50;
    private _bobberStartX = -210;
    private _bobberStartY = 65;
    private _bobberTargetX = 180;
    private _bobberTargetY = -50;
    private _waitTimer = 0;
    private _nibbleCount = 0;
    private _biteTimer = 0;
    private _splashTimer = 0;

    // 溜鱼与起鱼状态
    private _pendingOutcome: CatchOutcome | null = null;
    private _barPos = 0.35;
    private _barWidth = 0.28;
    private _barVel = 0;
    private _holding = false;
    private _fishPos = 0.5;
    private _fishTarget = 0.6;
    private _fishTimer = 0.8;
    private _fishSpeed = 0.42;
    private _fishDiff = 1;
    private _progress = 0.32;
    private _perfectStreak = true;
    private _leapTimer = 0;

    private _ripples: { x: number; y: number; r: number; maxR: number; life: number; maxLife: number }[] = [];
    private _ambientShadows: { node: Node; bodyNode: Node; tailPivot: Node; x: number; y: number; tx: number; ty: number; heading: number; curSpeed: number; targetSpeed: number; stateTimer: number; wigglePhase: number; resting: boolean }[] = [];
    private _craftBaitBtnLbl!: Label;
    private _onToast: ((msg: string) => void) | null = null;

    public static get inst(): FishingOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._active;
    }

    private _built = false;

    protected onLoad(): void {
        FishingOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._buildUI();
        this._panel.active = false;
        input.on(Input.EventType.KEY_DOWN, this._onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this._onKeyUp, this);
    }

    protected onDestroy(): void {
        if (this._built) {
            input.off(Input.EventType.KEY_DOWN, this._onKeyDown, this);
            input.off(Input.EventType.KEY_UP, this._onKeyUp, this);
        }
        if (FishingOverlay._inst === this) FishingOverlay._inst = null;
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

    private _makeWoodBtn(text: string, w: number, h: number, accent: boolean, onTap: () => void, fontSize = 14): Node {
        const n = new Node(`FishBtn_${text.slice(0, 6)}`);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w, h);
        ArtLoader.applySprite(n, accent ? 'ui_btn_wood_accent' : 'ui_btn_wood_warm', w, h);
        const l = this._uiNode('Lbl', n).addComponent(Label);
        l.string = text;
        l.fontSize = fontSize;
        l.color = new Color(255, 246, 224, 255);
        n.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; }, this);
        n.on(Node.EventType.TOUCH_END, (e: EventTouch) => { e.propagationStopped = true; onTap(); }, this);
        return n;
    }

    private _resolveFishArtKey(f: FishDef | null): string {
        if (!f) return 'fish_jade_minnow';
        const map: Record<string, string> = {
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
        };
        return map[f.id] ?? `fish_${f.id}`;
    }

    private _buildUI(): void {
        this._panel = this._uiNode('FishingRoot', this.node);
        const mask = this._panel.addComponent(Graphics);
        mask.fillColor = new Color(18, 34, 38, 255);
        sizeFullScreenMask(this._panel, mask);
        // 手游全屏单指触控：点击或按住屏幕任意水域即可蓄力抛竿、咬钩提竿与按住溜鱼（PC 仍兼容空格键）
        this._panel.on(Node.EventType.TOUCH_START, () => this._onActionDown(), this);
        this._panel.on(Node.EventType.TOUCH_END, () => this._onActionUp(), this);
        this._panel.on(Node.EventType.TOUCH_CANCEL, () => this._onActionUp(), this);

        // 1. 全屏临水实景背景（按三水域切换，全面屏 AspectFill 铺满）
        this._bgNode = this._uiNode('ScenicBg', this._panel);
        const fill = getAspectFillSize(1280, 720);
        ArtLoader.applySprite(this._bgNode, 'bg_fish_brook', fill.width, fill.height);

        // 2. 水面涟漪与水下鱼影层
        this._rippleGfx = this._uiNode('RippleGfx', this._panel).addComponent(Graphics);
        this._shadowLayer = this._uiNode('ShadowLayer', this._panel);

        // 目标上钩双节摆尾大鱼影（挣扎时剧烈甩尾翻腾）
        this._targetShadow = this._uiNode('TargetFishShadow', this._panel);
        const tBody = this._uiNode('TBody', this._targetShadow);
        tBody.setPosition(10, 0, 0);
        ArtLoader.applySprite(tBody, 'fish_top_crucian_body', 46, 36, () => {
            const sp = tBody.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = new Color(16, 48, 56, 185);
        });
        this._targetTailPivot = this._uiNode('TTailPivot', this._targetShadow);
        this._targetTailPivot.setPosition(-10, 0, 0);
        const tTail = this._uiNode('TTail', this._targetTailPivot);
        tTail.setPosition(-13, 0, 0);
        ArtLoader.applySprite(tTail, 'fish_top_crucian_tail', 30, 36, () => {
            const sp = tTail.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) sp.color = new Color(16, 48, 56, 180);
        });
        this._targetShadow.active = false;

        // 3. 岸边主角模块骨骼持竿立绘（使用无静态垂臂的分层骨骼，彻底杜绝双臂重影，手掌精准握住鱼竿手柄！）
        this._heroNode = this._uiNode('BankHero', this._panel);
        this._heroNode.setPosition(-224, -22, 0);
        const hw = 92;
        const hh = 120;
        for (const partKey of ['rig_ow_s_pack', 'rig_ow_s_leg_back', 'rig_ow_s_leg_front', 'rig_ow_s_torso', 'rig_ow_s_head']) {
            const pn = this._uiNode(`Hero_${partKey}`, this._heroNode);
            ArtLoader.applySprite(pn, partKey, hw, hh);
        }

        // 鱼竿夹在躯干与前臂之间，手柄正好落入前伸手掌心
        this._rodPivot = this._uiNode('RodPivot', this._heroNode);
        this._rodPivot.setPosition(16, -8, 0);
        this._rodSpriteHost = this._uiNode('RodArt', this._rodPivot);
        this._rodSpriteHost.setPosition(36, 36, 0);
        ArtLoader.applySprite(this._rodSpriteHost, 'rod_bamboo', 124, 124);

        // 唯一前臂（以肩关节为枢轴前伸 +56°，手掌严丝合缝握住竿柄并随挥竿联动）
        this._gripArmNode = this._uiNode('GripArm', this._heroNode);
        this._gripArmNode.setPosition(2, 4, 0);
        const gripSpr = this._uiNode('GripArmSpr', this._gripArmNode);
        gripSpr.setPosition(-2, -4, 0);
        ArtLoader.applySprite(gripSpr, 'rig_ow_s_arm_front', hw, hh);
        this._gripArmNode.angle = 56;

        // 4. 动态鱼线 + 国风漆木浮漂 + 水墨水花 + 「！」提竿提示 + 跃水鱼节点
        this._lineGfx = this._uiNode('FishLineGfx', this._panel).addComponent(Graphics);

        this._bobberNode = this._uiNode('Bobber', this._panel);
        ArtLoader.applySprite(this._bobberNode, 'fish_bobber', 42, 42);
        this._bobberNode.active = false;

        this._splashNode = this._uiNode('SplashFx', this._panel);
        ArtLoader.applySprite(this._splashNode, 'fish_splash', 110, 110);
        this._splashNode.active = false;

        this._biteMarkNode = this._uiNode('BiteMark', this._panel);
        ArtLoader.applySprite(this._biteMarkNode, 'ui_btn_wood_accent', 110, 42);
        const bmLbl = this._uiNode('Lbl', this._biteMarkNode).addComponent(Label);
        bmLbl.string = '！快提竿';
        bmLbl.fontSize = 16;
        bmLbl.color = new Color(255, 244, 198, 255);
        this._biteMarkNode.active = false;

        this._leapNode = this._uiNode('LeapFish', this._panel);
        this._leapNode.active = false;

        // 5. 顶部干净舒展的深胡桃木细金线信息横幅（绝不拉伸变形！）
        const topPlaque = this._uiNode('TopPlaque', this._panel);
        topPlaque.setPosition(-404, 316, 0);
        const tpg = topPlaque.addComponent(Graphics);
        tpg.fillColor = new Color(56, 38, 25, 224);
        tpg.strokeColor = new Color(228, 194, 128, 220);
        tpg.lineWidth = 1.8;
        tpg.roundRect(-208, -28, 416, 56, 12);
        tpg.fill();
        tpg.stroke();

        this._titleLbl = this._uiNode('Title', topPlaque).addComponent(Label);
        this._titleLbl.node.setPosition(0, 10, 0);
        this._titleLbl.fontSize = 16;
        this._titleLbl.color = new Color(255, 246, 224, 255);

        this._statusLbl = this._uiNode('Status', topPlaque).addComponent(Label);
        this._statusLbl.node.setPosition(0, -12, 0);
        this._statusLbl.fontSize = 12;
        this._statusLbl.color = new Color(246, 224, 172, 245);

        // 右上角：清晰「鱼饵匣」入口 + 鱼竿升级 + 收竿离岸
        const baitBtn = this._makeWoodBtn('鱼饵匣：素钩', 176, 46, false, () => this._openBaitModal(), 13);
        baitBtn.parent = this._panel;
        baitBtn.setPosition(210, 316, 0);
        this._baitLbl = baitBtn.getChildByName('Lbl')!.getComponent(Label)!;

        const rodBtn = this._makeWoodBtn('鱼竿升级', 116, 46, true, () => this._openRodModal(), 14);
        rodBtn.parent = this._panel;
        rodBtn.setPosition(368, 316, 0);

        const exitBtn = this._makeWoodBtn('收竿离岸', 116, 46, true, () => this.close(), 14);
        exitBtn.parent = this._panel;
        exitBtn.setPosition(494, 316, 0);

        // 顶部居中舒展轻提示条（扁平胡桃木细金线风格，零拉伸变形）
        const hintPlaque = this._uiNode('HintPlaque', this._panel);
        hintPlaque.setPosition(0, 262, 0);
        const hpg = hintPlaque.addComponent(Graphics);
        hpg.fillColor = new Color(52, 35, 24, 212);
        hpg.strokeColor = new Color(224, 190, 126, 200);
        hpg.lineWidth = 1.5;
        hpg.roundRect(-276, -18, 552, 36, 10);
        hpg.fill();
        hpg.stroke();
        this._hintLbl = this._uiNode('HintLbl', hintPlaque).addComponent(Label);
        this._hintLbl.node.addComponent(UITransform).setContentSize(526, 26);
        this._hintLbl.overflow = Label.Overflow.SHRINK;
        this._hintLbl.fontSize = 14;
        this._hintLbl.color = new Color(255, 246, 218, 255);

        // 6. 抛竿蓄力条（蓄力阶段浮现于主角右侧）
        this._castPowerWrap = this._uiNode('CastPowerWrap', this._panel);
        this._castPowerWrap.setPosition(-235, -30, 0);
        this._castPowerGfx = this._castPowerWrap.addComponent(Graphics);
        this._castPowerWrap.active = false;

        // 7. 溜鱼竹节进度条（仅在 reeling 阶段浮现于底部）
        this._reelWrap = this._uiNode('ReelWrap', this._panel);
        this._reelWrap.setPosition(40, -238, 0);
        ArtLoader.applySlicedSprite(this._reelWrap, 'ui_btn_wood_warm', TRACK_W + 46, 86);
        this._waterGfx = this._uiNode('WaterGfx', this._reelWrap).addComponent(Graphics);
        this._waterGfx.node.setPosition(0, 8, 0);
        this._swimFishNode = this._uiNode('SwimFish', this._reelWrap);
        this._swimFishNode.setPosition(0, 8, 0);
        this._progGfx = this._uiNode('ProgGfx', this._reelWrap).addComponent(Graphics);
        this._progGfx.node.setPosition(0, -22, 0);
        this._reelWrap.active = false;

        // 8. 底部核心大交互按钮（长按蓄力 / 咬钩提竿 / 长按溜鱼，同时支持空格键）
        this._mainBtn = this._uiNode('MainFishBtn', this._panel);
        this._mainBtn.setPosition(40, -310, 0);
        this._mainBtn.addComponent(UITransform).setContentSize(250, 56);
        ArtLoader.applySprite(this._mainBtn, 'ui_btn_wood_accent', 250, 56);
        this._mainBtnLbl = this._uiNode('Lbl', this._mainBtn).addComponent(Label);
        this._mainBtnLbl.string = '按住屏幕抛竿蓄力';
        this._mainBtnLbl.fontSize = 16;
        this._mainBtnLbl.color = new Color(255, 248, 226, 255);
        this._mainBtn.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; this._onActionDown(); }, this);
        this._mainBtn.on(Node.EventType.TOUCH_END, (e: EventTouch) => { e.propagationStopped = true; this._onActionUp(); }, this);
        this._mainBtn.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => { e.propagationStopped = true; this._onActionUp(); }, this);

        // 9. 渔获展示宣纸牌
        this._buildCatchCard();
        // 10. 4 阶鱼竿升级弹层 & 4 档鱼饵匣弹层
        this._buildRodModal();
        this._buildBaitModal();
    }

    private _buildCatchCard(): void {
        this._catchCard = this._uiNode('CatchCard', this._panel);
        this._catchCard.setPosition(40, 10, 0);
        this._catchCard.addComponent(UITransform).setContentSize(440, 320);
        this._catchCard.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; }, this);
        ArtLoader.applySlicedSprite(this._catchCard, 'ui_panel_paper', 440, 320);

        this._catchIco = this._uiNode('CatchIco', this._catchCard);
        this._catchIco.setPosition(0, 62, 0);

        this._catchTitleLbl = this._uiNode('CatchTitle', this._catchCard).addComponent(Label);
        this._catchTitleLbl.node.setPosition(0, -14, 0);
        this._catchTitleLbl.fontSize = 20;
        this._catchTitleLbl.color = new Color(56, 34, 20, 255);

        const descN = this._uiNode('CatchDesc', this._catchCard);
        descN.setPosition(0, -56, 0);
        descN.addComponent(UITransform).setContentSize(380, 54);
        this._catchDescLbl = descN.addComponent(Label);
        this._catchDescLbl.overflow = Label.Overflow.SHRINK;
        this._catchDescLbl.fontSize = 13;
        this._catchDescLbl.lineHeight = 19;
        this._catchDescLbl.color = new Color(96, 62, 38, 255);

        this._catchExtraBtn = this._makeWoodBtn('放生入荷塘', 150, 44, false, () => this._onCatchExtraAction(), 14);
        this._catchExtraBtn.parent = this._catchCard;
        this._catchExtraBtn.setPosition(-92, -118, 0);
        this._catchExtraLbl = this._catchExtraBtn.getChildByName('Lbl')!.getComponent(Label)!;

        this._catchOkBtn = this._makeWoodBtn('收入囊中', 156, 44, true, () => this._dismissCatchCard(), 14);
        this._catchOkBtn.parent = this._catchCard;
        this._catchOkBtn.setPosition(0, -118, 0);

        this._catchCard.active = false;
    }

    private _buildRodModal(): void {
        this._rodModal = this._uiNode('RodUpgradeModal', this._panel);
        this._rodModal.setPosition(0, 0, 0);
        const mask = this._rodModal.addComponent(Graphics);
        mask.fillColor = new Color(16, 14, 12, 165);
        sizeFullScreenMask(this._rodModal, mask);
        this._rodModal.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; }, this);

        const box = this._uiNode('RodBox', this._rodModal);
        ArtLoader.applySlicedSprite(box, 'ui_panel_paper', 760, 496);

        const title = this._uiNode('Title', box).addComponent(Label);
        title.node.setPosition(-180, 206, 0);
        title.string = '四阶灵竿工坊 · 垂钓成长';
        title.fontSize = 21;
        title.color = new Color(54, 34, 20, 255);

        const closeBtn = this._makeWoodBtn('返回岸边', 112, 42, true, () => { this._rodModal.active = false; }, 14);
        closeBtn.parent = box;
        closeBtn.setPosition(296, 206, 0);

        this._rodModalList = this._uiNode('RodList', box);
        this._rodModalList.setPosition(0, -2, 0);

        const msgNode = this._uiNode('RodMsg', box);
        msgNode.setPosition(0, -206, 0);
        msgNode.addComponent(UITransform).setContentSize(690, 28);
        this._rodModalMsgLbl = msgNode.addComponent(Label);
        this._rodModalMsgLbl.overflow = Label.Overflow.SHRINK;
        this._rodModalMsgLbl.fontSize = 15;
        this._rodModalMsgLbl.color = new Color(96, 66, 42, 245);
        this._rodModalMsgLbl.string = '按阶顺序打造鱼竿可增大溜鱼绿条与稀有鱼概率';
        this._rodModal.active = false;
    }

    private _buildBaitModal(): void {
        this._baitModal = this._uiNode('BaitSelectModal', this._panel);
        this._baitModal.setPosition(0, 0, 0);
        const mask = this._baitModal.addComponent(Graphics);
        mask.fillColor = new Color(16, 14, 12, 165);
        sizeFullScreenMask(this._baitModal, mask);
        this._baitModal.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; }, this);

        const box = this._uiNode('BaitBox', this._baitModal);
        ArtLoader.applySlicedSprite(box, 'ui_panel_paper', 780, 480);

        const title = this._uiNode('Title', box).addComponent(Label);
        title.node.setPosition(-210, 202, 0);
        title.string = '垂钓鱼饵匣 · 选饵与制饵';
        title.fontSize = 21;
        title.color = new Color(54, 34, 20, 255);

        const tipNode = this._uiNode('SegTip', box);
        tipNode.setPosition(-60, 168, 0);
        tipNode.addComponent(UITransform).setContentSize(540, 24);
        this._baitModalTipLbl = tipNode.addComponent(Label);
        this._baitModalTipLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this._baitModalTipLbl.overflow = Label.Overflow.SHRINK;
        this._baitModalTipLbl.fontSize = 13;
        this._baitModalTipLbl.color = new Color(44, 118, 82, 255);

        const closeBtn = this._makeWoodBtn('返回岸边', 112, 42, true, () => { this._baitModal.active = false; }, 14);
        closeBtn.parent = box;
        closeBtn.setPosition(306, 198, 0);

        this._baitModalList = this._uiNode('BaitList', box);
        this._baitModalList.setPosition(0, -24, 0);
        this._baitModal.active = false;
    }

    private _openBaitModal(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const st = ensureFishingState();
        const segRec = SEGMENT_BEST_BAIT[this._segment];
        this._baitModalTipLbl.color = new Color(44, 118, 82, 255);
        this._baitModalTipLbl.string = `✦ ${segRec.label}`;
        this._destroyChildrenSafe(this._baitModalList);

        const baits: { id: BaitId; name: string; art: string; desc: string; craftHint?: string; craftFn?: () => void }[] = [
            {
                id: 'none',
                name: '无饵素钩',
                art: 'fish_bobber',
                desc: '免费垂钓 · 仅咬 1~2 级小鱼，杂物率 35%',
            },
            {
                id: 'bait_grain',
                name: '灵谷素饵',
                art: 'bait_grain_ball',
                desc: '草食鱼最爱（荷塘锦鲤/莲鲫/武昌鱼），杂物 12%',
                craftHint: '稻/玉米×1 → 搓3份',
                craftFn: () => {
                    const src = (app.saveData.inventory['golden_rice'] ?? 0) >= 1 ? 'golden_rice'
                        : (app.saveData.inventory['golden_corn'] ?? 0) >= 1 ? 'golden_corn' : null;
                    if (!src) {
                        AudioManager.inst.playSfx('tap');
                        this._baitModalTipLbl.color = new Color(188, 56, 42, 255);
                        this._baitModalTipLbl.string = '材料不足：需金穗灵稻×1 或 黄金玉米×1 才能搓制灵谷素饵';
                        this._hintLbl.string = '需金穗灵稻×1 或 黄金玉米×1 搓制灵谷素饵';
                        return;
                    }
                    app.addItem(src, -1);
                    app.addItem('bait_grain', 3);
                    st.selectedBait = 'bait_grain';
                    app.persist('craft_grain_bait');
                    AudioManager.inst.playSfx('coin');
                    this._openBaitModal();
                    this._refreshTopHud();
                },
            },
            {
                id: 'bait_meat',
                name: '腥香荤饵',
                art: 'bait_meat_lure',
                desc: '肉食鱼最爱（寒溪雷鳗/雪鳟/河口石斑/黑鱼），杂物 10%',
                craftHint: '1级小鱼×1 → 切3份',
                craftFn: () => {
                    const smallFish = ['jade_minnow', 'amber_loach', 'silver_whitebait'].find((id) => (app.saveData.inventory[id] ?? 0) >= 1);
                    if (!smallFish) {
                        AudioManager.inst.playSfx('tap');
                        this._baitModalTipLbl.color = new Color(188, 56, 42, 255);
                        this._baitModalTipLbl.string = '材料不足：需 1 级小鱼×1（青玉溪鱼/泥鳅/银鱼）才能切制腥香荤饵';
                        this._hintLbl.string = '需 1 级小鱼×1（青玉溪鱼/泥鳅/银鱼）切制腥香荤饵';
                        return;
                    }
                    app.addItem(smallFish, -1);
                    app.addItem('bait_meat', 3);
                    st.selectedBait = 'bait_meat';
                    app.persist('craft_meat_bait');
                    AudioManager.inst.playSfx('coin');
                    this._openBaitModal();
                    this._refreshTopHud();
                },
            },
            {
                id: 'bait_lotus',
                name: '荷塘秘制诱饵',
                art: 'bait_lotus_jar',
                desc: '全水域珍鱼通吃 · 唯一可引 5 级鱼王，杂物仅 5%',
                craftHint: '灶棚用荷塘鱼烹制',
            },
        ];

        baits.forEach((b, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const qty = b.id === 'none' ? 999 : (app.saveData.inventory[b.id] ?? 0);
            const isEquipped = st.selectedBait === b.id;
            const isRec = segRec.bait === b.id || (this._segment === 'downstream_estuary' && b.id === 'bait_meat');

            const card = this._uiNode(`BaitCard_${b.id}`, this._baitModalList);
            card.setPosition(col === 0 ? -182 : 182, row === 0 ? 86 : -86, 0);
            ArtLoader.applySlicedSprite(card, 'ui_card_paper', 348, 156);

            if (isEquipped) {
                const hl = this._uiNode('EqBorder', card).addComponent(Graphics);
                hl.strokeColor = new Color(46, 158, 112, 255);
                hl.lineWidth = 3;
                hl.roundRect(-172, -76, 344, 152, 10);
                hl.stroke();
            }

            const ico = this._uiNode('Ico', card);
            ico.setPosition(-116, 6, 0);
            ArtLoader.applySprite(ico, b.art, 76, 76);

            const nm = this._uiNode('Nm', card).addComponent(Label);
            nm.node.setPosition(36, 48, 0);
            nm.node.addComponent(UITransform).setContentSize(218, 22);
            nm.horizontalAlign = Label.HorizontalAlign.LEFT;
            nm.overflow = Label.Overflow.SHRINK;
            nm.string = `${b.name}${b.id === 'none' ? '' : ` (余${qty})`}${isRec ? ' ★推荐' : ''}`;
            nm.fontSize = 15;
            nm.color = new Color(52, 32, 20, 255);

            const desc = this._uiNode('Desc', card).addComponent(Label);
            desc.node.setPosition(36, 12, 0);
            desc.node.addComponent(UITransform).setContentSize(218, 36);
            desc.horizontalAlign = Label.HorizontalAlign.LEFT;
            desc.overflow = Label.Overflow.SHRINK;
            desc.string = b.desc;
            desc.fontSize = 11;
            desc.lineHeight = 15;
            desc.color = new Color(92, 60, 38, 245);

            const eqBtn = this._makeWoodBtn(isEquipped ? '✓ 已挂钩' : '挂钩使用', 102, 34, isEquipped, () => {
                if (b.id !== 'none' && qty <= 0) {
                    this._hintLbl.string = `库存不足：请先制取【${b.name}】再挂钩`;
                    return;
                }
                st.selectedBait = b.id;
                app.persist('select_bait');
                AudioManager.inst.playSfx('coin');
                this._refreshTopHud();
                this._openBaitModal();
            }, 12);
            eqBtn.parent = card;
            eqBtn.setPosition(-18, -42, 0);

            if (b.craftFn) {
                const cBtn = this._makeWoodBtn('快捷制3份', 102, 34, false, b.craftFn, 12);
                cBtn.parent = card;
                cBtn.setPosition(98, -42, 0);
            } else if (b.craftHint) {
                const ch = this._uiNode('CHint', card).addComponent(Label);
                ch.node.setPosition(98, -42, 0);
                ch.fontSize = 11;
                ch.color = new Color(128, 78, 46, 235);
                ch.string = b.craftHint;
            }
        });

        this._baitModal.active = true;
    }

    private _openRodModal(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const st = ensureFishingState();
        this._destroyChildrenSafe(this._rodModalList);

        FISHING_RODS.forEach((rod, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const card = this._uiNode(`RodCard_${rod.tier}`, this._rodModalList);
            card.setPosition(col === 0 ? -176 : 176, row === 0 ? 84 : -84, 0);
            ArtLoader.applySlicedSprite(card, 'ui_card_paper', 336, 152);

            const ico = this._uiNode('RodIco', card);
            ico.setPosition(-106, 0, 0);
            ArtLoader.applySprite(ico, rod.artKey, 100, 100);

            const nm = this._uiNode('Nm', card).addComponent(Label);
            nm.node.setPosition(44, 44, 0);
            nm.string = `${rod.tier}阶 · ${rod.name}`;
            nm.fontSize = 16;
            nm.color = new Color(50, 32, 20, 255);

            const desc = this._uiNode('Desc', card).addComponent(Label);
            desc.node.setPosition(44, 18, 0);
            desc.string = rod.desc;
            desc.fontSize = 12;
            desc.color = new Color(46, 118, 82, 255);

            const owned = st.rodTier >= rod.tier;
            if (owned) {
                const tag = this._uiNode('Owned', card).addComponent(Label);
                tag.node.setPosition(44, -26, 0);
                tag.string = st.rodTier === rod.tier ? '✦ 当前已装备' : '✓ 已进阶越过';
                tag.fontSize = 13;
                tag.color = new Color(148, 96, 46, 255);
            } else {
                const cropName = rod.costCropId ? (DataManager.inst.getPlant(rod.costCropId)?.name ?? rod.costCropId) : '';
                const haveCrop = rod.costCropId ? (app.saveData.inventory[rod.costCropId] ?? 0) : 0;
                const haveIron = app.saveData.inventory['xuan_iron'] ?? 0;
                const costLbl = this._uiNode('Cost', card).addComponent(Label);
                costLbl.node.setPosition(44, -8, 0);
                costLbl.fontSize = 11;
                costLbl.color = new Color(118, 72, 42, 255);
                costLbl.string = `${rod.costGold}金 · 玄铁${haveIron}/${rod.costIron}${cropName ? ` · ${cropName}${haveCrop}/${rod.costCropCount}` : ''}`;

                const btn = this._makeWoodBtn(st.rodTier === rod.tier - 1 ? '打造升级' : '需先造前阶', 124, 34, st.rodTier === rod.tier - 1, () => {
                    this._tryUpgradeRod(rod);
                }, 12);
                btn.parent = card;
                btn.setPosition(44, -42, 0);
            }
        });

        this._rodModal.active = true;
    }

    private _showRodModalFeedback(msg: string, isError: boolean): void {
        if (this._rodModalMsgLbl) {
            this._rodModalMsgLbl.color = isError ? new Color(188, 52, 38, 255) : new Color(36, 128, 82, 255);
            this._rodModalMsgLbl.string = msg;
        }
        this._hintLbl.string = msg;
    }

    private _tryUpgradeRod(rod: FishingRodDef): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const st = ensureFishingState();
        if (st.rodTier !== rod.tier - 1) {
            AudioManager.inst.playSfx('tap');
            this._showRodModalFeedback(`需按顺序先打造 ${rod.tier - 1} 阶鱼竿，再解锁本阶`, true);
            return;
        }
        if (app.saveData.gold < rod.costGold) {
            AudioManager.inst.playSfx('tap');
            this._showRodModalFeedback(`金币不足：需要 ${rod.costGold} 金币（当前 ${app.saveData.gold}）`, true);
            return;
        }
        if ((app.saveData.inventory['xuan_iron'] ?? 0) < rod.costIron) {
            AudioManager.inst.playSfx('tap');
            const have = app.saveData.inventory['xuan_iron'] ?? 0;
            this._showRodModalFeedback(`玄铁不足：需要 玄铁×${rod.costIron}（当前 ${have}，地牢探索可获）`, true);
            return;
        }
        if (rod.costCropId && rod.costCropCount && (app.saveData.inventory[rod.costCropId] ?? 0) < rod.costCropCount) {
            AudioManager.inst.playSfx('tap');
            const cn = DataManager.inst.getPlant(rod.costCropId)?.name ?? rod.costCropId;
            const have = app.saveData.inventory[rod.costCropId] ?? 0;
            this._showRodModalFeedback(`灵植不足：需要 ${cn}×${rod.costCropCount}（当前 ${have}，主岛农田种植收获）`, true);
            return;
        }
        app.addGold(-rod.costGold);
        app.addItem('xuan_iron', -rod.costIron);
        if (rod.costCropId && rod.costCropCount) app.addItem(rod.costCropId, -rod.costCropCount);
        st.rodTier = rod.tier;
        app.persist(`upgrade_rod_${rod.tier}`);
        AudioManager.inst.playSfx('coin');
        this._refreshRodVisual();
        this._refreshTopHud();
        this._openRodModal();
        this._showRodModalFeedback(`✦ 打造成功！已换上 ${rod.tier} 阶【${rod.name}】！`, false);
    }

    private _refreshRodVisual(): void {
        const st = ensureFishingState();
        const rod = FISHING_RODS.find((r) => r.tier === st.rodTier) ?? FISHING_RODS[0];
        this._destroyChildrenSafe(this._rodSpriteHost);
        ArtLoader.applySprite(this._rodSpriteHost, rod.artKey, 124, 124);
    }

    private _cycleBait(): void {
        const st = ensureFishingState();
        const order: BaitId[] = ['none', 'bait_grain', 'bait_meat', 'bait_lotus'];
        st.selectedBait = order[(order.indexOf(st.selectedBait) + 1) % order.length];
        GameApp.inst?.persist('fish_bait_switch');
        const tipMap: Record<BaitId, string> = {
            none: '已切换【无饵素钩】：免费垂钓，但仅咬 1 级小鱼且杂物率高',
            bait_grain: '已切换【灵谷香饵(素)】：专攻锦鲤/莲鲫/武昌鱼等草食灵鱼！',
            bait_meat: '已切换【腥香鲜饵(荤)】：以小钓大，专攻雷鳗/黑鱼/石斑/灵鲈等肉食珍鱼！',
            bait_lotus: '已切换【荷塘秘饵(全能)】：全鱼通吃，可跨节气引出 5 级传说鱼王！',
        };
        this._hintLbl.string = tipMap[st.selectedBait];
        this._refreshTopHud();
    }

    private _quickCraftBait(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const st = ensureFishingState();
        if (st.selectedBait === 'bait_meat') {
            // 用 1 级普通小鱼（青玉溪鱼/琥珀泥鳅/河口银鱼）切制腥香鲜饵×3
            const smallFish = ['jade_minnow', 'amber_loach', 'silver_whitebait'].find((id) => (app.saveData.inventory[id] ?? 0) >= 1);
            if (smallFish) {
                const fn = DataManager.inst.getFish(smallFish)?.name ?? '小鱼';
                app.addItem(smallFish, -1);
                app.addItem('bait_meat', 3);
                app.persist('craft_meat_bait');
                AudioManager.inst.playSfx('coin');
                this._hintLbl.string = `✦ 以小钓大！用【${fn}】×1 切出【腥香鲜饵】×3，肉食珍鱼最爱！`;
                this._refreshTopHud();
            } else {
                this._hintLbl.string = '切制【腥香鲜饵】需要 1 级小鱼×1（青玉溪鱼 / 琥珀泥鳅 / 河口银鱼）';
            }
            return;
        }
        const riceHave = app.saveData.inventory['golden_rice'] ?? 0;
        const cornHave = app.saveData.inventory['golden_corn'] ?? 0;
        if (riceHave >= 1) {
            app.addItem('golden_rice', -1);
            app.addItem('bait_grain', 3);
            st.selectedBait = 'bait_grain';
            app.persist('craft_grain_bait');
            AudioManager.inst.playSfx('coin');
            this._hintLbl.string = '✦ 用金穗灵稻×1 搓出【灵谷香饵】×3，并已自动挂钩！';
            this._refreshTopHud();
        } else if (cornHave >= 1) {
            app.addItem('golden_corn', -1);
            app.addItem('bait_grain', 3);
            st.selectedBait = 'bait_grain';
            app.persist('craft_grain_bait');
            AudioManager.inst.playSfx('coin');
            this._hintLbl.string = '✦ 用黄金玉米×1 搓出【灵谷香饵】×3，并已自动挂钩！';
            this._refreshTopHud();
        } else {
            this._hintLbl.string = '搓制【灵谷香饵】需要 金穗灵稻×1 或 黄金玉米×1（切到【腥香鲜饵】可用小鱼切荤饵）';
        }
    }

    private _refreshTopHud(): void {
        const app = GameApp.inst;
        const st = ensureFishingState();
        const rod = FISHING_RODS.find((r) => r.tier === st.rodTier) ?? FISHING_RODS[0];
        const nextExp = st.masteryLv * 35;
        this._titleLbl.string = `${SEGMENT_NAMES[this._segment]} · ${rod.name}`;
        this._statusLbl.string = `今日余竿 ${st.dailyCastsLeft}/15  |  熟练 Lv.${st.masteryLv} (${st.masteryExp}/${nextExp})`;

        const grainN = app?.saveData.inventory['bait_grain'] ?? 0;
        const meatN = app?.saveData.inventory['bait_meat'] ?? 0;
        const lotusN = app?.saveData.inventory['bait_lotus'] ?? 0;
        if (st.selectedBait === 'bait_grain') {
            this._baitLbl.string = `鱼饵匣：灵谷(${grainN})`;
        } else if (st.selectedBait === 'bait_meat') {
            this._baitLbl.string = `鱼饵匣：腥香(${meatN})`;
        } else if (st.selectedBait === 'bait_lotus') {
            this._baitLbl.string = `鱼饵匣：秘饵(${lotusN})`;
        } else {
            this._baitLbl.string = '鱼饵匣：素钩';
        }
    }

    private _spawnAmbientShadows(): void {
        this._destroyChildrenSafe(this._shadowLayer);
        this._ambientShadows = [];
        const wz = WATER_ZONES[this._segment];
        for (let i = 0; i < 3; i++) {
            const fn = this._uiNode(`AmbFish_${i}`, this._shadowLayer);
            const scale = 0.72 + i * 0.14;
            const totalW = Math.round(52 * scale);
            const totalH = Math.round(29 * scale);
            const bodyW = Math.round(totalW * 0.64);
            const tailW = Math.round(totalW * 0.42);
            const tint = new Color(18, 62, 68, 128);

            // 与主岛荷塘完全一致的双节 S 形摆尾鱼影
            const bodyNode = this._uiNode('Body', fn);
            const bodyArt = this._uiNode('BodyArt', bodyNode);
            bodyArt.setPosition(totalW * 0.14, 0, 0);
            ArtLoader.applySprite(bodyArt, 'fish_top_crucian_body', bodyW, totalH, () => {
                const sp = bodyArt.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            });
            const tailPivot = this._uiNode('TailPivot', bodyNode);
            tailPivot.setPosition(-totalW * 0.14, 0, 0);
            const tailArt = this._uiNode('TailArt', tailPivot);
            tailArt.setPosition(-tailW * 0.44, 0, 0);
            ArtLoader.applySprite(tailArt, 'fish_top_crucian_tail', tailW, totalH, () => {
                const sp = tailArt.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp) sp.color = tint;
            });

            const x = wz.minX + 40 + i * ((wz.maxX - wz.minX - 80) / 2.2);
            const y = wz.minY + 24 + (i % 2) * ((wz.maxY - wz.minY) * 0.45);
            const initAngle = i * 2.1;
            fn.setPosition(x, y, 0);
            bodyNode.angle = initAngle * (180 / Math.PI);
            this._ambientShadows.push({
                node: fn,
                bodyNode,
                tailPivot,
                x,
                y,
                tx: x + Math.cos(initAngle) * 60,
                ty: y + Math.sin(initAngle) * 30,
                heading: initAngle,
                curSpeed: 18,
                targetSpeed: 22,
                stateTimer: 1.5 + i * 0.8,
                wigglePhase: i * 2.0,
                resting: false,
            });
        }
    }

    private _spawnRipple(x: number, y: number, maxR = 46): void {
        if (this._ripples.length > 14) this._ripples.shift();
        this._ripples.push({ x, y, r: 6, maxR, life: 0.9, maxLife: 0.9 });
    }

    private _triggerSplash(x: number, y: number, scale = 1.0): void {
        this._splashNode.setPosition(x, y + 18, 0);
        this._splashNode.setScale(scale, scale, 1);
        this._splashNode.active = true;
        this._splashTimer = 0.34;
    }

    private _onKeyDown(e: EventKeyboard): void {
        if (!this._active || this._rodModal.active || this._baitModal.active) return;
        if (e.keyCode === KeyCode.SPACE) this._onActionDown();
        else if (e.keyCode === KeyCode.ESCAPE) this.close();
    }

    private _onKeyUp(e: EventKeyboard): void {
        if (!this._active) return;
        if (e.keyCode === KeyCode.SPACE) this._onActionUp();
    }

    private _onActionDown(): void {
        if (this._catchCard.active || this._rodModal.active || this._baitModal.active) return;
        const st = ensureFishingState();

        if (this._phase === 'idle') {
            if (st.dailyCastsLeft <= 0) {
                this._hintLbl.string = '今日垂钓精力已耗尽！通关 1 层地牢或 1 关塔防可立刻回复 +3 竿';
                return;
            }
            this._phase = 'charging';
            this._chargePower = 0.2;
            this._chargeDir = 1;
            this._castPowerWrap.active = true;
            this._hintLbl.string = '蓄力中……松手抛竿！抛入深水区更容易遇上稀有鱼与奇遇';
            this._mainBtnLbl.string = '松手抛竿！';
            return;
        }
        if (this._phase === 'waiting') {
            // 过早提竿惊跑鱼影
            this._phase = 'idle';
            this._bobberNode.active = false;
            this._targetShadow.active = false;
            this._hintLbl.string = '提竿太早啦！等浮漂猛沉并出现「！快提竿」再拉线';
            this._mainBtnLbl.string = '按住抛竿蓄力 (空格)';
            AudioManager.inst.playSfx('tap');
            return;
        }
        if (this._phase === 'bite') {
            this._beginReeling();
            return;
        }
        if (this._phase === 'reeling') {
            this._holding = true;
        }
    }

    private _onActionUp(): void {
        if (this._phase === 'charging') {
            this._launchCast();
            return;
        }
        if (this._phase === 'reeling') {
            this._holding = false;
        }
    }

    private _launchCast(): void {
        const app = GameApp.inst;
        const st = ensureFishingState();
        // 扣减每日余竿 & 消耗挂饵（若选了饵但余量为0则回退素钩）
        st.dailyCastsLeft = Math.max(0, st.dailyCastsLeft - 1);
        let usedBait: BaitId = st.selectedBait;
        if (usedBait !== 'none' && app?.ready) {
            if ((app.saveData.inventory[usedBait] ?? 0) > 0) {
                app.addItem(usedBait, -1);
            } else {
                usedBait = 'none';
                st.selectedBait = 'none';
            }
        }
        app?.persist('fish_cast');
        this._refreshTopHud();

        this._castPowerWrap.active = false;
        this._phase = 'casting';
        this._castTimer = 0.42;
        const wz = WATER_ZONES[this._segment];
        this._bobberStartX = wz.heroX + 95;
        this._bobberStartY = wz.heroY + 62;
        // 蓄力决定落水远近，严格落入纯水面区内绝不砸在石头上
        this._bobberTargetX = wz.minX + 24 + this._chargePower * (wz.maxX - wz.minX - 48);
        this._bobberTargetY = wz.minY + 26 + Math.random() * Math.max(20, (wz.maxY - wz.minY - 46));
        this._bobberX = this._bobberStartX;
        this._bobberY = this._bobberStartY;
        this._bobberNode.active = true;
        this._pendingOutcome = this._rollOutcome(usedBait, this._chargePower);

        AudioManager.inst.playSfx('tap');
        this._hintLbl.string = this._chargePower > 0.72 ? '✦ 漂亮远投！浮漂落入深水区……' : '浮漂入水，静候鱼影靠近试探……';
        this._mainBtnLbl.string = '静候咬钩…';
    }

    private _rollOutcome(bait: BaitId, power: number): CatchOutcome {
        const app = GameApp.inst;
        const st = ensureFishingState();
        const rod = FISHING_RODS.find((r) => r.tier === st.rodTier) ?? FISHING_RODS[0];
        const isGoldSpot = st.riverGoldSpot === this._segment;

        // 1. 杂物率（无饵 35% -> 素饵 12% -> 荤饵 10% -> 荷塘秘饵 5%，随熟练度递减）
        const baseJunk = bait === 'bait_lotus' ? 0.05 : bait === 'bait_meat' ? 0.10 : bait === 'bait_grain' ? 0.12 : 0.35;
        const junkRate = Math.max(0.02, baseJunk - (st.masteryLv - 1) * 0.015 - (isGoldSpot ? 0.10 : 0));
        // 2. 河底奇遇率（种子囊/沉水玄铁/钱袋）
        const treasureRate = 0.11 + (power > 0.7 ? 0.04 : 0) + (bait === 'bait_lotus' ? 0.05 : 0);

        const roll = Math.random();
        if (roll < junkRate) {
            const j = JUNK_POOL[Math.floor(Math.random() * JUNK_POOL.length)];
            return { kind: 'junk', title: j.name, artKey: j.artKey, detail: j.joke, junkId: j.id, rewardCount: j.sellGold };
        }
        if (roll < junkRate + treasureRate) {
            const tRoll = Math.random();
            if (tRoll < 0.45) {
                const plants = DataManager.inst.getAllPlants();
                const picked = plants[Math.floor(Math.random() * plants.length)];
                return {
                    kind: 'seed',
                    title: `漂流种子囊 · ${picked?.name ?? '灵植'}种子`,
                    artKey: 'ui_icon_seed_pouch',
                    detail: `从上游漂来的防水油纸囊，里面藏着【${picked?.name ?? '灵植'}种子】×1！`,
                    junkId: picked ? `${picked.id}_seed` : 'spring_greens_seed',
                    rewardCount: 1,
                };
            }
            if (tRoll < 0.78) {
                const cnt = power > 0.72 ? 2 : 1;
                return {
                    kind: 'iron',
                    title: `沉水玄铁块 ×${cnt}`,
                    artKey: 'drop_iron',
                    detail: `钓钩意外挂起河床深处的玄铁矿块（玄铁 +${cnt}），可用于锻造与木作！`,
                    rewardCount: cnt,
                };
            }
            const g = 25 + Math.floor(Math.random() * 36);
            return {
                kind: 'gold',
                title: `古旧湿钱袋 (+${g} 金币)`,
                artKey: 'ui_icon_coin',
                detail: `捞起一只沉水多年的油布钱袋，倒出 ${g} 枚铜钱！`,
                rewardCount: g,
            };
        }

        // 3. 灵鱼池（Lv.4 + 荷塘秘饵 或 金光大鱼影 可跨节气诱捕稀有节气鱼）
        const segAllow = new Set<string>(SEGMENT_FISH_IDS[this._segment]);
        const allFish = DataManager.inst.getAllFish();
        let pool = allFish.filter((f) => segAllow.has(f.id));
        if (pool.length === 0) pool = allFish;

        const rareWeight = rod.rareBonus + (bait === 'bait_lotus' ? 0.28 : bait === 'bait_grain' ? 0.12 : 0) + (power > 0.7 ? 0.10 : 0) + (isGoldSpot ? 0.35 : 0);
        if ((st.masteryLv >= 4 && bait === 'bait_lotus') || isGoldSpot) {
            // 跨节气稀有池加入候选
            const allRare = DataManager.inst.getAllFish().filter((f) => (f.difficulty ?? 1) >= 3);
            if (allRare.length > 0 && Math.random() < 0.45 + rareWeight * 0.5) {
                pool = allRare;
            }
        }
        // 按鱼饵食性偏好 + 难度加权抽取（无饵仅咬 1~2 级基础鱼；素饵偏草食、荤饵偏肉食、秘饵全通且可引 5 级鱼王！）
        const weighted: FishDef[] = [];
        for (const f of pool) {
            const diff = f.difficulty ?? 1;
            if (bait === 'none' && diff >= 3) continue;
            if (diff >= 5 && bait !== 'bait_lotus' && !isGoldSpot) continue;
            let dietMult = 1.0;
            if (bait === 'bait_grain') {
                dietMult = HERBIVORE_FISH_IDS.has(f.id) ? 2.6 : CARNIVORE_FISH_IDS.has(f.id) ? 0.15 : 1.0;
            } else if (bait === 'bait_meat') {
                dietMult = CARNIVORE_FISH_IDS.has(f.id) ? 2.8 : HERBIVORE_FISH_IDS.has(f.id) ? 0.2 : 1.0;
            } else if (bait === 'bait_lotus') {
                dietMult = diff >= 3 ? 2.2 : 1.0;
            }
            const baseW = diff >= 4 ? Math.max(1, Math.round(2 + rareWeight * 12)) : diff === 3 ? Math.round(4 + rareWeight * 8) : 6;
            const w = Math.max(1, Math.round(baseW * dietMult));
            for (let k = 0; k < w; k++) weighted.push(f);
        }
        const picked = weighted[Math.floor(Math.random() * weighted.length)] ?? pool[0];
        const baseCm = 18 + (picked.difficulty ?? 1) * 14;
        const cm = Math.round(baseCm * (0.82 + Math.random() * 0.45 + st.masteryLv * 0.015));
        const prevBest = st.bestCmByFish?.[picked.id] ?? 0;

        if (isGoldSpot && app?.ready) {
            st.riverGoldSpot = null;
            app.persist('consume_gold_spot');
        }
        return {
            kind: 'fish',
            title: picked.name,
            artKey: this._resolveFishArtKey(picked),
            detail: `体长 ${cm} cm${cm > prevBest ? ' · ★刷新纪录！' : ''} · 售价 ${picked.sellPrice} 金（可去灶棚做防线食盒）`,
            fish: picked,
            cm,
            isNewRecord: cm > prevBest,
        };
    }

    private _beginReeling(): void {
        this._biteMarkNode.active = false;
        this._triggerSplash(this._bobberX, this._bobberY, 1.2);
        this._spawnRipple(this._bobberX, this._bobberY, 68);
        AudioManager.inst.playSfx('harvest');

        const app = GameApp.inst;
        const st = ensureFishingState();
        const rod = FISHING_RODS.find((r) => r.tier === st.rodTier) ?? FISHING_RODS[0];

        // 杂物/奇遇不需要高难溜鱼，短促轻拉即可出水
        this._fishDiff = this._pendingOutcome?.kind === 'fish' ? (this._pendingOutcome.fish?.difficulty ?? 1) : 1;
        const comfortBonus = Math.min(0.10, (app?.saveData.indoor.comfortScore ?? 0) * 0.0012);
        const masteryBonus = Math.min(0.09, (st.masteryLv - 1) * 0.01);
        this._barWidth = Math.min(0.38, 0.22 + rod.barBonus * 0.7 + comfortBonus * 0.6 + masteryBonus * 0.6);
        this._barPos = 0.35;
        this._barVel = 0;
        this._fishPos = 0.50;
        this._fishTarget = 0.58;
        this._fishTimer = 0.75;
        this._fishSpeed = 0.26 + this._fishDiff * 0.12;
        this._progress = 0.28;
        this._perfectStreak = true;
        this._struggleSplashTimer = 0.22;
        this._shakeTimer = 0.18;
        this._holding = true;

        this._destroyChildrenSafe(this._swimFishNode);
        const iconKey = this._pendingOutcome?.kind === 'fish' ? this._pendingOutcome.artKey : 'fish_jade_minnow';
        ArtLoader.applySprite(this._swimFishNode, iconKey, 52, 30);

        this._phase = 'reeling';
        this._reelWrap.active = true;
        const diffText = this._fishDiff >= 4 ? '大鱼剧烈挣扎中！' : '刺鱼成功！';
        this._hintLbl.string = `${diffText}按住屏幕任意处向右拉线，松手向左回落，稳稳套住游鱼！`;
        this._mainBtnLbl.string = '按住屏幕拉线 · 松手回落';
    }

    private _finishCatchSuccess(): void {
        this._reelWrap.active = false;
        this._holding = false;
        this._bobberNode.active = false;
        this._targetShadow.active = false;
        this._triggerSplash(this._bobberX, this._bobberY, 1.35);
        this._spawnRipple(this._bobberX, this._bobberY, 78);

        // 跃水起鱼演出
        this._destroyChildrenSafe(this._leapNode);
        if (this._pendingOutcome) {
            ArtLoader.applySprite(this._leapNode, this._pendingOutcome.artKey, 84, 84);
        }
        this._leapNode.setPosition(this._bobberX, this._bobberY, 0);
        this._leapNode.active = true;
        this._phase = 'leaping';
        this._leapTimer = 0.55;
        AudioManager.inst.playSfx('coin');
    }

    private _settleAndShowCatchCard(): void {
        this._leapNode.active = false;
        const app = GameApp.inst;
        const out = this._pendingOutcome;
        if (!app?.ready || !out) {
            this._phase = 'idle';
            return;
        }
        const st = ensureFishingState();
        let expGain = 8;

        if (out.kind === 'fish' && out.fish) {
            app.addItem(out.fish.id, 1);
            CodexSystem.inst.unlock('fish', out.fish.id, 1);
            if (out.cm && out.isNewRecord) {
                st.bestCmByFish![out.fish.id] = out.cm;
            }
            expGain = 10 + (out.fish.difficulty ?? 1) * 6 + (this._perfectStreak ? 6 : 0);
        } else if (out.kind === 'seed' && out.junkId) {
            app.addItem(out.junkId, out.rewardCount ?? 1);
            expGain = 12;
        } else if (out.kind === 'iron') {
            app.addItem('xuan_iron', out.rewardCount ?? 1);
            expGain = 12;
        } else if (out.kind === 'gold') {
            app.addGold(out.rewardCount ?? 30);
            expGain = 10;
        } else if (out.kind === 'junk') {
            app.addGold(out.rewardCount ?? 4);
            expGain = 5;
        }

        // 熟练度升级（Lv.1 ~ Lv.10）
        let lvUpMsg = '';
        if (st.masteryLv < 10) {
            st.masteryExp += expGain;
            while (st.masteryLv < 10 && st.masteryExp >= st.masteryLv * 35) {
                st.masteryExp -= st.masteryLv * 35;
                st.masteryLv += 1;
                lvUpMsg = ` · ★垂钓熟练度升至 Lv.${st.masteryLv}！`;
            }
        }
        SpiritQiSystem.inst.addQi(3, 'fishing_catch');
        app.persist('fishing_settle');
        this._refreshTopHud();

        // 展示渔获宣纸卡
        this._destroyChildrenSafe(this._catchIco);
        ArtLoader.applySprite(this._catchIco, out.artKey, 108, 108);
        this._catchTitleLbl.string = out.title;
        this._catchDescLbl.string = `${out.detail}\n熟练度 +${expGain}${this._perfectStreak && out.kind === 'fish' ? '（完美收线！）' : ''}${lvUpMsg}`;

        if (out.kind === 'fish' && this._segment === 'midstream_lotus') {
            this._catchExtraBtn.active = true;
            this._catchExtraLbl.string = '放生入荷塘';
            this._catchExtraBtn.setPosition(-92, -118, 0);
            this._catchOkBtn.setPosition(92, -118, 0);
        } else if (out.kind === 'junk') {
            this._catchExtraBtn.active = true;
            this._catchExtraLbl.string = '沤成草木灰肥';
            this._catchExtraBtn.setPosition(-92, -118, 0);
            this._catchOkBtn.setPosition(92, -118, 0);
        } else {
            this._catchExtraBtn.active = false;
            this._catchOkBtn.setPosition(0, -118, 0);
        }

        this._catchCard.active = true;
        this._phase = 'celebrate';
        this._hintLbl.string = `起钩成功！获得【${out.title}】`;
    }

    private _onCatchExtraAction(): void {
        const app = GameApp.inst;
        const out = this._pendingOutcome;
        if (!app?.ready || !out) return;
        if (out.kind === 'fish' && out.fish && this._segment === 'midstream_lotus') {
            const res = FarmSystem.inst.addFishToPond(out.fish.id);
            this._hintLbl.string = res.message;
            this._onToast?.(res.message);
            this._dismissCatchCard();
        } else if (out.kind === 'junk') {
            app.addItem('accel_wood_ash', 1);
            app.persist('junk_compost');
            AudioManager.inst.playSfx('coin');
            this._hintLbl.string = '✦ 废物利用！已将河底杂物沤成农田【草木灰肥】×1！';
            this._dismissCatchCard();
        }
    }

    private _dismissCatchCard(): void {
        this._catchCard.active = false;
        this._pendingOutcome = null;
        this._phase = 'idle';
        this._mainBtnLbl.string = '按住屏幕抛竿蓄力';
        this._hintLbl.string = '按住屏幕任意处抛竿蓄力，松手抛入深水区！';
    }

    protected update(dt: number): void {
        if (!this._active) return;
        this._animTime += dt;

        // 1. 荷塘同款双节 S 形摆尾水面鱼影巡游（严格锁在纯水面区内，绝不上岸/上石）
        const wz = WATER_ZONES[this._segment];
        for (const a of this._ambientShadows) {
            a.stateTimer -= dt;
            const distT = Math.hypot(a.tx - a.x, a.ty - a.y);
            if (a.stateTimer <= 0 || distT < 24) {
                if (!a.resting && Math.random() < 0.28) {
                    a.resting = true;
                    a.targetSpeed = 6 + Math.random() * 4;
                    a.stateTimer = 1.0 + Math.random() * 1.2;
                } else {
                    a.resting = false;
                    a.tx = wz.minX + 26 + Math.random() * Math.max(20, wz.maxX - wz.minX - 52);
                    a.ty = wz.minY + 18 + Math.random() * Math.max(16, wz.maxY - wz.minY - 36);
                    a.targetSpeed = 16 + Math.random() * 16;
                    a.stateTimer = 2.2 + Math.random() * 2.0;
                }
            }
            const desired = Math.atan2(a.ty - a.y, a.tx - a.x);
            let hDiff = desired - a.heading;
            while (hDiff > Math.PI) hDiff -= Math.PI * 2;
            while (hDiff < -Math.PI) hDiff += Math.PI * 2;
            const maxTurn = (a.resting ? 0.9 : 1.7) * dt;
            a.heading += Math.max(-maxTurn, Math.min(maxTurn, hDiff));
            a.curSpeed += (a.targetSpeed - a.curSpeed) * Math.min(1, dt * 2.4);
            a.x = Math.max(wz.minX + 14, Math.min(wz.maxX - 14, a.x + Math.cos(a.heading) * a.curSpeed * dt));
            a.y = Math.max(wz.minY + 12, Math.min(wz.maxY - 12, a.y + Math.sin(a.heading) * a.curSpeed * dt));
            a.node.setPosition(a.x, a.y, 0);

            const spRatio = Math.min(1, a.curSpeed / 32);
            a.wigglePhase += dt * (2.6 + spRatio * 6.4);
            a.bodyNode.angle = a.heading * (180 / Math.PI) + Math.sin(a.wigglePhase - 0.7) * (2.0 + spRatio * 3.2);
            a.tailPivot.angle = Math.sin(a.wigglePhase) * (10 + spRatio * 18);
        }

        // 2. 更新水面扩散涟漪与水花倒计时
        this._rippleGfx.clear();
        for (let i = this._ripples.length - 1; i >= 0; i--) {
            const rp = this._ripples[i];
            rp.life -= dt;
            if (rp.life <= 0) { this._ripples.splice(i, 1); continue; }
            const p = 1 - rp.life / rp.maxLife;
            const r = rp.r + (rp.maxR - rp.r) * p;
            this._rippleGfx.strokeColor = new Color(235, 252, 248, Math.round(165 * (1 - p)));
            this._rippleGfx.lineWidth = 2.0 * (1 - p * 0.5);
            this._rippleGfx.ellipse(rp.x, rp.y, r, r * 0.44);
            this._rippleGfx.stroke();
        }
        if (this._splashTimer > 0) {
            this._splashTimer -= dt;
            const sc = 0.85 + (1 - this._splashTimer / 0.34) * 0.45;
            this._splashNode.setScale(sc, sc, 1);
            if (this._splashTimer <= 0) this._splashNode.active = false;
        }

        // 3. 鱼竿实时自然握持与弯曲演出（默认前伸指向水面，蓄力向后微扬）
        let rodAngle = -18 + Math.sin(this._animTime * 1.8) * 1.8;
        if (this._phase === 'charging') {
            this._chargePower += this._chargeDir * dt * 1.15;
            if (this._chargePower >= 1) { this._chargePower = 1; this._chargeDir = -1; }
            if (this._chargePower <= 0.15) { this._chargePower = 0.15; this._chargeDir = 1; }
            rodAngle = 2 + this._chargePower * 24;
            this._drawCastPowerBar();
        } else if (this._phase === 'casting') {
            this._castTimer -= dt;
            const p = 1 - Math.max(0, this._castTimer) / 0.42;
            rodAngle = 36 - p * 54;
            this._bobberX = this._bobberStartX + (this._bobberTargetX - this._bobberStartX) * p;
            this._bobberY = this._bobberStartY + (this._bobberTargetY - this._bobberStartY) * p + Math.sin(p * Math.PI) * 145;
            this._bobberNode.setPosition(this._bobberX, this._bobberY, 0);
            if (this._castTimer <= 0) {
                this._phase = 'waiting';
                this._waitTimer = 1.6 + Math.random() * 1.8;
                this._nibbleCount = 1 + (Math.random() < 0.55 ? 1 : 0);
                this._triggerSplash(this._bobberX, this._bobberY, 0.95);
                this._spawnRipple(this._bobberX, this._bobberY, 54);
                // 水下目标鱼影从远处向浮漂游来
                const isBig = (this._pendingOutcome?.fish?.difficulty ?? 1) >= 4;
                this._targetShadow.setScale(isBig ? 1.35 : 0.95, isBig ? 1.35 : 0.95, 1);
                this._targetShadow.setPosition(this._bobberX + 120, this._bobberY - 26, 0);
                this._targetShadow.active = true;
            }
        } else if (this._phase === 'waiting') {
            rodAngle = -14 + Math.sin(this._animTime * 2.4) * 1.5;
            this._bobberNode.setPosition(this._bobberX, this._bobberY + Math.sin(this._animTime * 4.2) * 3, 0);
            // 目标鱼影缓缓游向浮漂
            const tx = this._targetShadow.position.x + (this._bobberX + 26 - this._targetShadow.position.x) * Math.min(1, dt * 1.6);
            const ty = this._targetShadow.position.y + (this._bobberY - 6 - this._targetShadow.position.y) * Math.min(1, dt * 1.6);
            this._targetShadow.setPosition(tx, ty, 0);

            this._waitTimer -= dt;
            if (this._waitTimer <= 0) {
                if (this._nibbleCount > 0) {
                    this._nibbleCount -= 1;
                    this._waitTimer = 0.85 + Math.random() * 0.9;
                    this._bobberNode.setPosition(this._bobberX, this._bobberY - 8, 0);
                    this._spawnRipple(this._bobberX, this._bobberY, 34);
                    AudioManager.inst.playSfx('tap');
                    const curBait = ensureFishingState().selectedBait;
                    if (curBait === 'bait_grain' && Math.random() < 0.35) {
                        this._hintLbl.string = '水下凶猛大鱼闻了闻素饵游开了……换【腥香荤饵】更易钓大鱼！';
                    } else if (curBait === 'bait_meat' && Math.random() < 0.35) {
                        this._hintLbl.string = '草食灵鱼对荤饵不太感冒，换【灵谷素饵】可钓锦鲤莲鲫！';
                    } else {
                        this._hintLbl.string = '浮漂轻点……有鱼影在试探，沉住气等它咬牢！';
                    }
                } else {
                    // 正式咬钩！浮漂猛沉 + 炸水 + 弹出「！快提竿」
                    const st = ensureFishingState();
                    this._phase = 'bite';
                    this._biteTimer = 1.25 + (st.masteryLv - 1) * 0.05;
                    this._triggerSplash(this._bobberX, this._bobberY, 1.15);
                    this._spawnRipple(this._bobberX, this._bobberY, 64);
                    this._shakeTimer = 0.20;
                    this._spawnRipple(this._bobberX, this._bobberY, 44);
                    this._spawnRipple(this._bobberX, this._bobberY, 82);
                    this._biteMarkNode.setPosition(this._bobberX, this._bobberY + 58, 0);
                    this._biteMarkNode.active = true;
                    this._mainBtnLbl.string = '！立刻点击屏幕提竿';
                    this._hintLbl.string = '！！大鱼咬钩沉漂了，立刻点击屏幕任意处提竿刺鱼！';
                    AudioManager.inst.playSfx('coin');
                }
            }
        } else if (this._phase === 'bite') {
            rodAngle = -22 + Math.sin(this._animTime * 28) * 3.5;
            this._bobberNode.setPosition(this._bobberX, this._bobberY - 12 + Math.sin(this._animTime * 24) * 3, 0);
            this._biteTimer -= dt;
            if (this._biteTimer <= 0) {
                this._biteMarkNode.active = false;
                this._bobberNode.active = false;
                this._targetShadow.active = false;
                this._phase = 'idle';
                this._mainBtnLbl.string = '按住抛竿蓄力 (空格)';
                this._hintLbl.string = '慢了一步，鱼儿吐钩游走了……再抛一竿试试！';
            }
        } else if (this._phase === 'reeling') {
            rodAngle = (this._holding ? 18 : -6) + Math.sin(this._animTime * 18) * 4.5;
            this._stepReeling(dt);
        } else if (this._phase === 'leaping') {
            rodAngle = 24;
            this._leapTimer -= dt;
            const p = 1 - Math.max(0, this._leapTimer) / 0.55;
            const lx = this._bobberX + (-160 - this._bobberX) * p;
            const ly = this._bobberY + (40 - this._bobberY) * p + Math.sin(p * Math.PI) * 180;
            this._leapNode.setPosition(lx, ly, 0);
            this._leapNode.angle = p * 360;
            if (this._leapTimer <= 0) {
                this._settleAndShowCatchCard();
            }
        }

        this._rodPivot.angle = rodAngle;
        if (this._gripArmNode) {
            this._gripArmNode.angle = 56 + (rodAngle + 18) * 0.50;
        }
        // 溜鱼发力时主角微微后仰拉竿，增强人鱼拔河临场感
        const targetLean = this._phase === 'reeling' ? (this._holding ? 7.5 : 1.5) : this._phase === 'charging' ? 5.0 : 0;
        this._heroNode.angle += (targetLean - this._heroNode.angle) * Math.min(1, dt * 10);
        if (this._shakeTimer > 0) {
            this._shakeTimer = Math.max(0, this._shakeTimer - dt);
            const mag = (this._shakeTimer / 0.20) * 5.0;
            this._bgNode.setPosition((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2, 0);
        } else if (this._bgNode.position.x !== 0 || this._bgNode.position.y !== 0) {
            this._bgNode.setPosition(0, 0, 0);
        }
        this._drawFishingLine(rodAngle);
    }

    private _stepReeling(dt: number): void {
        const st = ensureFishingState();
        const rod = FISHING_RODS.find((r) => r.tier === st.rodTier) ?? FISHING_RODS[0];

        // 1. 手游优化阻尼控鱼物理：跟手不打滑，换向即时响应
        const targetVel = this._holding ? 0.68 : -0.58;
        this._barVel += (targetVel - this._barVel) * Math.min(1, dt * 8.5);
        this._barPos += this._barVel * dt;
        const maxBar = 1 - this._barWidth;
        if (this._barPos < 0) { this._barPos = 0; this._barVel = 0; }
        else if (this._barPos > maxBar) { this._barPos = maxBar; this._barVel = 0; }

        // 2. 按难度分性格的鱼 AI（1~3级温和好控，4~5级有冲刺张力）
        this._fishTimer -= dt;
        if (this._fishTimer <= 0) {
            const burstProb = this._fishDiff >= 4 ? 0.65 : this._fishDiff >= 3 ? 0.42 : 0.22;
            const burst = Math.random() < burstProb;
            this._fishTarget = 0.06 + Math.random() * 0.88;
            this._fishTimer = burst ? (0.40 + Math.random() * 0.30) : (0.80 + Math.random() * 0.75);
            if (burst) {
                this._shakeTimer = 0.10;
            }
        }
        const fDiff = this._fishTarget - this._fishPos;
        const step = Math.sign(fDiff) * Math.min(Math.abs(fDiff), this._fishSpeed * dt);
        this._fishPos = Math.max(0.05, Math.min(0.95, this._fishPos + step));
        this._swimFishNode.setPosition(-TRACK_W / 2 + this._fishPos * TRACK_W, 8 + Math.sin(this._animTime * 9) * 2.5, 0);
        this._swimFishNode.setScale(step < -0.001 ? -1 : 1, 1, 1);

        // 水面目标鱼影高速甩尾翻腾 + 定时炸水花与扩散波纹，张力拉满！
        const struggleX = this._bobberX + (this._fishPos - 0.5) * 125;
        const struggleY = this._bobberY + Math.sin(this._animTime * 15) * 11;
        this._bobberNode.setPosition(struggleX, struggleY, 0);
        this._targetShadow.setPosition(struggleX + 14, struggleY - 8, 0);
        this._targetShadow.angle = Math.sin(this._animTime * 14) * 18;
        if (this._targetTailPivot) {
            this._targetTailPivot.angle = Math.sin(this._animTime * 28) * 34;
        }
        this._struggleSplashTimer -= dt;
        if (this._struggleSplashTimer <= 0) {
            this._struggleSplashTimer = 0.36;
            this._triggerSplash(struggleX, struggleY, 0.88);
            this._spawnRipple(struggleX, struggleY, 56);
        }

        const inZone = this._fishPos >= this._barPos - 0.025 && this._fishPos <= this._barPos + this._barWidth + 0.025;
        if (inZone) {
            this._progress = Math.min(1, this._progress + dt * 0.31 * rod.reelSpeedBonus);
        } else {
            this._perfectStreak = false;
            this._progress = Math.max(0, this._progress - dt * (0.13 + this._fishDiff * 0.022));
        }

        this._renderReelTrack(inZone);

        if (this._progress >= 1) {
            this._finishCatchSuccess();
        } else if (this._progress <= 0) {
            this._reelWrap.active = false;
            this._bobberNode.active = false;
            this._targetShadow.active = false;
            this._holding = false;
            this._phase = 'idle';
            this._mainBtnLbl.string = '按住抛竿蓄力 (空格)';
            this._hintLbl.string = '哎呀，鱼儿挣断线游跑了！提升鱼竿或熟练度再挑战～';
            AudioManager.inst.playSfx('tap');
        }
    }

    private _drawCastPowerBar(): void {
        const g = this._castPowerGfx;
        g.clear();
        const w = 22;
        const h = 136;
        g.fillColor = new Color(46, 32, 22, 225);
        g.strokeColor = new Color(242, 214, 152, 240);
        g.lineWidth = 2;
        g.roundRect(-w / 2, -h / 2, w, h, 8);
        g.fill();
        g.stroke();
        const fillH = Math.max(8, (h - 6) * this._chargePower);
        g.fillColor = this._chargePower > 0.72 ? new Color(242, 186, 68, 255) : new Color(92, 198, 138, 255);
        g.roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, fillH, 5);
        g.fill();
    }

    private _drawFishingLine(rodAngleDeg: number): void {
        this._lineGfx.clear();
        if (!this._bobberNode.active) return;
        const rad = ((45 + rodAngleDeg) * Math.PI) / 180;
        const tipX = this._heroNode.position.x + 16 + Math.cos(rad) * 100;
        const tipY = this._heroNode.position.y - 8 + Math.sin(rad) * 100;
        const bx = this._bobberNode.position.x;
        const by = this._bobberNode.position.y + 12;
        const taut = this._phase === 'reeling' || this._phase === 'bite';
        this._lineGfx.strokeColor = taut ? new Color(255, 246, 206, 240) : new Color(245, 248, 242, 210);
        this._lineGfx.lineWidth = taut ? 2.2 : 1.6;
        const vib = taut ? Math.sin(this._animTime * 42) * 3.5 : 0;
        this._lineGfx.moveTo(tipX, tipY);
        this._lineGfx.quadraticCurveTo((tipX + bx) * 0.5, (taut ? (tipY + by) * 0.5 + vib : Math.min(tipY, by) - 34), bx, by);
        this._lineGfx.stroke();
    }

    private _renderReelTrack(inZone: boolean): void {
        const wg = this._waterGfx;
        wg.clear();
        wg.fillColor = new Color(42, 108, 114, 235);
        wg.strokeColor = new Color(236, 208, 148, 220);
        wg.lineWidth = 2;
        wg.roundRect(-TRACK_W / 2, -TRACK_H / 2, TRACK_W, TRACK_H, 10);
        wg.fill();
        wg.stroke();

        const bx = -TRACK_W / 2 + this._barPos * TRACK_W;
        const bw = this._barWidth * TRACK_W;
        wg.fillColor = inZone ? new Color(116, 228, 152, 215) : new Color(82, 174, 126, 175);
        wg.strokeColor = new Color(248, 252, 226, 240);
        wg.lineWidth = 2;
        wg.roundRect(bx, -TRACK_H / 2 + 2, bw, TRACK_H - 4, 8);
        wg.fill();
        wg.stroke();

        const pg = this._progGfx;
        pg.clear();
        pg.fillColor = new Color(56, 42, 32, 225);
        pg.roundRect(-TRACK_W / 2, -6, TRACK_W, 12, 6);
        pg.fill();
        const fw = Math.max(8, TRACK_W * this._progress);
        pg.fillColor = this._progress > 0.72 ? new Color(246, 198, 72, 255) : new Color(92, 208, 142, 255);
        pg.roundRect(-TRACK_W / 2, -6, fw, 12, 6);
        pg.fill();
    }

    public open(segment: RiverSegmentId, onToast?: (msg: string) => void): void {
        if (segment === 'secret_deep_pool') return; // 暗河不使用主岛的三张实景钓场。
        this._ensureBuilt();
        this._segment = segment;
        this._onToast = onToast ?? null;
        this._active = true;
        this._phase = 'idle';
        this._holding = false;
        this._pendingOutcome = null;
        this._ripples = [];
        this._panel.active = true;
        this._catchCard.active = false;
        this._rodModal.active = false;
        this._baitModal.active = false;
        this._reelWrap.active = false;
        this._castPowerWrap.active = false;
        this._bobberNode.active = false;
        this._splashNode.active = false;
        this._biteMarkNode.active = false;
        this._targetShadow.active = false;
        this._leapNode.active = false;

        const wzOpen = WATER_ZONES[segment];
        this._heroNode.setPosition(wzOpen.heroX, wzOpen.heroY, 0);
        this._castPowerWrap.setPosition(wzOpen.heroX - 66, wzOpen.heroY + 12, 0);
        this._destroyChildrenSafe(this._bgNode);
        const fill = getAspectFillSize(1280, 720);
        ArtLoader.applySprite(this._bgNode, SEGMENT_BG[segment], fill.width, fill.height);
        this._refreshRodVisual();
        this._refreshTopHud();
        this._spawnAmbientShadows();

        const st = ensureFishingState();
        const goldHint = st.riverGoldSpot === segment ? '✦ 感应到水下金光大鱼影！本竿稀有鱼概率大幅提升！' : '按住屏幕任意处抛竿蓄力，松手抛入水中静候鱼影咬钩！';
        this._hintLbl.string = goldHint;
        this._mainBtnLbl.string = '按住屏幕抛竿蓄力';
    }

    public close(): void {
        this._active = false;
        this._holding = false;
        this._panel.active = false;
    }
}
