/**
 * 《异界小农场 2.0》V1.3 正式版 HUD：国风绘本开屏封面 + 新手 5 步轻引导 + 玉石单键交互 + 收纳式种子袋
 * - 种子不再平铺遮挡地图，收纳为右下角玉石键旁的精巧「种子袋」按钮，轻点展开选择全部拥有种子，选完自动收起。
 */

import { _decorator, Color, Component, EventKeyboard, Graphics, input, Input, KeyCode, Label, Layers, Node, UIOpacity, UITransform, Widget } from 'cc';
import { EventBus } from '../core/EventBus';
import { DataManager } from '../core/DataManager';
import { GameApp } from '../app/GameApp';
import { FarmSystem } from '../gameplay/farm/FarmSystem';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { OverworldRuntime } from '../gameplay/overworld/OverworldRuntime';
import { FishingOverlay } from './FishingOverlay';
import { IndoorOverlay } from './IndoorOverlay';
import { NpcDialogOverlay } from './NpcDialogOverlay';
import { DungeonOverlay } from './DungeonOverlay';
import { DefenseOverlay } from './DefenseOverlay';
import { VoyageOverlay } from './VoyageOverlay';
import { CodexOverlay } from './CodexOverlay';
import { CodexSystem } from '../core/CodexSystem';
import { ArtLoader, OVERWORLD_CORE_RIG_KEYS } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { getAspectFillSize, sizeFullScreenMask } from '../core/ScreenLayout';

const { ccclass } = _decorator;

const OVERWORLD_FIRST_VIEW_KEYS: readonly string[] = [
    'bg_overworld_tile_1_0', 'bg_overworld_tile_1_1',
    'bg_overworld_tile_0_0', 'bg_overworld_tile_0_1',
    'bg_overworld_tile_2_0', 'bg_overworld_tile_2_1',
    'prop_courtyard_paving', 'bldg_cottage', 'bldg_kitchen_shed',
    'bldg_shipping_stall', 'prop_wood_bridge', 'prop_bamboo_fence_h',
    'prop_bamboo_fence_v', 'prop_stone_path_tile', 'farm_soil_dry',
];

const OVERWORLD_CENTER_REQUIRED_KEYS: readonly string[] = [
    'bg_overworld_tile_1_0', 'bg_overworld_tile_1_1',
    'prop_courtyard_paving', 'bldg_cottage', 'bldg_kitchen_shed',
];

@ccclass('OverworldHUD')
export class OverworldHUD extends Component {
    private _calBadge!: Node;
    private _calSealLbl!: Label;
    private _calTitle!: Label;
    private _calWeatherIco!: Node;
    private _calWeatherKey = '';
    private _calGoldLbl!: Label;
    private _calQiLbl!: Label;
    private _calComfortLbl!: Label;
    private _guideNode!: Node;
    private _actionBtn!: Node;
    private _actionOpacity!: UIOpacity;
    private _guideLbl!: Label;
    private _guideHint = '';
    private _actionLbl!: Label;
    private _actionGfx!: Graphics;
    private _toastNode!: Node;
    private _toastLbl!: Label;
    private _seedPouchBtn!: Node;
    private _seedPouchLbl!: Label;
    private _seedDrawer!: Node;
    private _seedDrawerOpen = false;
    private _pouchTab: 'seeds' | 'accel' = 'seeds';
    private _pouchPage = 0;
    private _codexBtn!: Node;
    private _codexDotNode!: Node;
    private _codexDotLbl!: Label;
    private _titleCover!: Node;
    private _titlePlayLbl!: Label;

    private _selectedPlantId = 'spring_greens';
    private _toastTimer = 0;
    private _hasJadeArt = false;
    private _lastOverlayOpen: boolean | null = null;
    private _lastActionLabel = '';
    private _lastActionActive: boolean | null = null;
    private _guideRefreshElapsed = 0.5;
    private _hudBuilt = false;
    private _entering = false;
    private _overworldWarmPromise: Promise<void> | null = null;

    public static get isTitleOpen(): boolean {
        return OverworldRuntime.titleOpen;
    }

    protected start(): void {
        OverworldRuntime.titleOpen = true;
        // 冷启动阶段仅渲染首屏封面（bg_title_cover 在首包 resources 内），绝不触发任何子分包加载
        this._buildTitleCover();

        EventBus.inst.on('dayAdvanced', this._onDayAdvancedHud, this);
        EventBus.inst.on('goldChanged', this._refreshHUD, this);
        EventBus.inst.on('inventoryChanged', this._refreshHUD, this);
        EventBus.inst.on('saveCompleted', this._refreshHUD, this);
        EventBus.inst.on('spiritQiChanged', this._refreshHUD, this);
        EventBus.inst.on('codexUpdated', this._refreshHUD, this);
        EventBus.inst.on('weaponForged', this._refreshHUD, this);
        input.on(Input.EventType.KEY_DOWN, this._onHudKeyDown, this);
        this.schedule(this._pollInit, 0.1);
    }

    private _ensureHudBuilt(): void {
        if (this._hudBuilt) return;
        this._hudBuilt = true;
        this._buildCalendarBadge();
        this._buildGuidePill();
        this._buildSmartActionButton();
        this._buildSeedPouch();
        this._buildCodexButton();
        this._buildToast();
        if (!this.node.getComponent(VoyageOverlay)) this.node.addComponent(VoyageOverlay);
        if (!this.node.getComponent(CodexOverlay)) this.node.addComponent(CodexOverlay);
    }

    private _startOverworldBackgroundPrewarm(): void {
        if (this._overworldWarmPromise) return;
        this._overworldWarmPromise = ArtLoader.preloadKeys(OVERWORLD_FIRST_VIEW_KEYS);
    }

    private _enterOverworld(resetSave: boolean): void {
        if (this._entering) return;
        this._entering = true;
        this._startOverworldBackgroundPrewarm();
        OverworldRuntime.controller?.ensureWorldBuilt();
        this._ensureHudBuilt();
        if (resetSave) {
            GameApp.inst?.resetSave();
            OverworldRuntime.controller?.refreshWorldObjects();
        }
        if (this._titlePlayLbl) this._titlePlayLbl.string = '正在进入小岛...';
        const finishEnter = () => {
            if (!this.isValid || !this._titleCover?.isValid) return;
            OverworldRuntime.titleOpen = false;
            this._titleCover.active = false;
            this._refreshHUD();
            AudioManager.inst.playBgm('overworld');
            const rawReport = FarmSystem.inst.consumeMorningReport();
            const morningReport = resetSave ? null : rawReport;
            if (morningReport) {
                this.showToast(morningReport, 4.8);
            } else {
                this.showToast(
                    resetSave
                        ? '已开启全新开局（6 块新手田），祝你田园之旅愉快！'
                        : '欢迎来到异界小农场！左上角可查看当前新手指引'
                );
            }
            this._entering = false;
        };
        // 等待中央地形瓦片与院落建筑贴图就绪（最长等 2500ms 兜底），彻底消除进图首秒绿底黑影闪屏
        const readyCore = ArtLoader.preloadKeys(OVERWORLD_CENTER_REQUIRED_KEYS);
        const cap = new Promise<void>((resolve) => setTimeout(resolve, 2500));
        void Promise.race([readyCore, cap]).then(finishEnter);
    }

    protected onDestroy(): void {
        OverworldRuntime.titleOpen = false;
        this.unschedule(this._pollInit);
        input.off(Input.EventType.KEY_DOWN, this._onHudKeyDown, this);
        EventBus.inst.offTarget(this);
    }

    private _pollInit(): void {
        if (GameApp.inst?.ready) {
            this._refreshHUD();
            this._refreshTitleButton();
            this.unschedule(this._pollInit);
        }
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _buildTitleCover(): void {
        this._titleCover = this._uiNode('TitleCover', this.node);
        this._titleCover.setSiblingIndex(this.node.children.length - 1);

        const bg = this._titleCover.addComponent(Graphics);
        bg.fillColor = new Color(236, 232, 214, 255);
        sizeFullScreenMask(this._titleCover, bg);
        const fill = getAspectFillSize(1280, 720);
        ArtLoader.applySprite(this._titleCover, 'bg_title_cover', fill.width, fill.height, () => {
            // 封面图完成渲染后立即后台预热主角与主岛首屏地形瓦片，点进游戏即可零闪屏完整呈现
            void ArtLoader.preloadKeys(OVERWORLD_CORE_RIG_KEYS);
            if (this.isValid && OverworldRuntime.titleOpen) {
                this._startOverworldBackgroundPrewarm();
            }
        });

        const plaque = this._uiNode('TitlePlaque', this._titleCover);
        plaque.setPosition(0, 215, 0);
        const pg = plaque.addComponent(Graphics);
        pg.fillColor = new Color(248, 241, 224, 235);
        pg.strokeColor = new Color(136, 94, 58, 255);
        pg.lineWidth = 3.5;
        pg.roundRect(-248, -62, 496, 124, 18);
        pg.fill();
        pg.stroke();

        const titleLbl = this._uiNode('MainTitle', plaque).addComponent(Label);
        titleLbl.node.setPosition(0, 16, 0);
        titleLbl.string = '异界小农场';
        titleLbl.fontSize = 44;
        titleLbl.lineHeight = 52;
        titleLbl.color = new Color(34, 52, 44, 255);

        const subLbl = this._uiNode('SubTitle', plaque).addComponent(Label);
        subLbl.node.setPosition(0, -32, 0);
        subLbl.string = '田园耕种 · 幽篁探秘 · 灵植守印';
        subLbl.fontSize = 16;
        subLbl.color = new Color(118, 82, 50, 245);

        const playBtn = this._uiNode('PlayBtn', this._titleCover);
        playBtn.addComponent(UITransform).setContentSize(236, 58);
        playBtn.setPosition(0, 72, 0);
        const bgPlay = playBtn.addComponent(Graphics);
        bgPlay.fillColor = new Color(36, 126, 116, 248);
        bgPlay.strokeColor = new Color(224, 192, 118, 255);
        bgPlay.lineWidth = 3;
        bgPlay.roundRect(-118, -29, 236, 58, 29);
        bgPlay.fill();
        bgPlay.stroke();

        this._titlePlayLbl = this._uiNode('Lbl', playBtn).addComponent(Label);
        this._titlePlayLbl.string = '踏入小岛';
        this._titlePlayLbl.fontSize = 22;
        this._titlePlayLbl.color = Color.WHITE;
        playBtn.on(Node.EventType.TOUCH_END, () => {
            AudioManager.inst.playSfx('harvest');
            this._enterOverworld(false);
        });

        const resetBtn = this._uiNode('NewSaveBtn', this._titleCover);
        resetBtn.addComponent(UITransform).setContentSize(164, 42);
        resetBtn.setPosition(0, 8, 0);
        const bgReset = resetBtn.addComponent(Graphics);
        bgReset.fillColor = new Color(128, 92, 62, 225);
        bgReset.strokeColor = new Color(236, 222, 194, 220);
        bgReset.lineWidth = 2;
        bgReset.roundRect(-82, -21, 164, 42, 21);
        bgReset.fill();
        bgReset.stroke();

        const rLbl = this._uiNode('Lbl', resetBtn).addComponent(Label);
        rLbl.string = '新开一日存档';
        rLbl.fontSize = 15;
        rLbl.color = new Color(252, 246, 234, 255);
        resetBtn.on(Node.EventType.TOUCH_END, () => {
            AudioManager.inst.playSfx('tap');
            this._enterOverworld(true);
        });

        const verLbl = this._uiNode('Ver', this._titleCover).addComponent(Label);
        verLbl.node.setPosition(0, -332, 0);
        verLbl.string = 'V1.3 阔境完整版 · 纯单机无内购 · 数据本地安全保存';
        verLbl.fontSize = 13;
        verLbl.color = new Color(46, 62, 54, 225);
    }

    private _refreshTitleButton(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._titlePlayLbl) return;
        const d = app.time.getDate();
        if (d.dayIndex > 1 || app.saveData.farm.auraScore > 0 || app.saveData.codex.fish.length > 0) {
            this._titlePlayLbl.string = `继续游玩（第${d.dayIndex}天）`;
        } else {
            this._titlePlayLbl.string = '踏入小岛';
        }
    }

    private _buildCalendarBadge(): void {
        const box = this._uiNode('CalendarBadge', this.node);
        this._calBadge = box;
        const ut = box.addComponent(UITransform);
        ut.setContentSize(324, 84);
        const w = box.addComponent(Widget);
        w.isAlignTop = true;
        w.top = 18;
        w.isAlignLeft = true;
        w.left = 22;

        const g = box.addComponent(Graphics);
        g.fillColor = new Color(248, 240, 222, 244);
        g.strokeColor = new Color(136, 96, 60, 250);
        g.lineWidth = 2.6;
        g.roundRect(-162, -42, 324, 84, 13);
        g.fill();
        g.stroke();

        // 朱红四季篆印
        g.fillColor = new Color(192, 68, 46, 255);
        g.circle(-128, 0, 22);
        g.fill();
        g.strokeColor = new Color(246, 226, 178, 220);
        g.lineWidth = 1.4;
        g.circle(-128, 0, 19);
        g.stroke();

        this._calSealLbl = this._uiNode('SealChar', box).addComponent(Label);
        this._calSealLbl.node.setPosition(-128, 0, 0);
        this._calSealLbl.string = '春';
        this._calSealLbl.fontSize = 20;
        this._calSealLbl.isBold = true;
        this._calSealLbl.color = new Color(252, 245, 232, 255);

        const tNode = this._uiNode('CalTitle', box);
        tNode.setPosition(10, 17, 0);
        this._calTitle = tNode.addComponent(Label);
        this._calTitle.fontSize = 18;
        this._calTitle.lineHeight = 22;
        this._calTitle.isBold = true;
        this._calTitle.color = new Color(34, 46, 40, 255);
        this._calTitle.string = '立春 · 第1天 · 晴';

        this._calWeatherIco = this._uiNode('WeatherIco', box);
        this._calWeatherIco.setPosition(136, 17, 0);
        this._calWeatherKey = '';

        // B-2：下排三枚独立胶囊微徽章改用真实手绘 PNG 微标（彻底告别灰石头 Emoji！）
        const makePill = (px: number, pw: number, bg: Color, textColor: Color, artKey: string): Label => {
            g.fillColor = bg;
            g.roundRect(px - pw / 2, -30, pw, 22, 8);
            g.fill();
            const ico = this._uiNode('PillIco', box);
            ico.setPosition(px - pw / 2 + 13, -19, 0);
            ArtLoader.applySprite(ico, artKey, 16, 16);
            const n = this._uiNode('PillLbl', box);
            n.setPosition(px + 9, -19, 0);
            const l = n.addComponent(Label);
            l.fontSize = 12;
            l.lineHeight = 16;
            l.isBold = true;
            l.color = textColor;
            return l;
        };
        this._calGoldLbl = makePill(-48, 86, new Color(238, 222, 184, 240), new Color(138, 78, 24, 255), 'ui_icon_coin');
        this._calQiLbl = makePill(43, 86, new Color(214, 236, 224, 240), new Color(28, 102, 82, 255), 'ui_icon_qi');
        this._calComfortLbl = makePill(124, 66, new Color(234, 224, 206, 240), new Color(96, 68, 44, 255), 'ui_icon_comfort');
        this._calGoldLbl.string = '50';
        this._calQiLbl.string = '灵脉100';
        this._calComfortLbl.string = '10';
    }

    private _buildGuidePill(): void {
        this._guideNode = this._uiNode('GuidePill', this.node);
        const ut = this._guideNode.addComponent(UITransform);
        ut.setContentSize(316, 38);
        const w = this._guideNode.addComponent(Widget);
        w.isAlignTop = true;
        w.top = 114;
        w.isAlignLeft = true;
        w.left = 24;

        const g = this._guideNode.addComponent(Graphics);
        g.fillColor = new Color(34, 62, 56, 220);
        g.strokeColor = new Color(216, 184, 114, 235);
        g.lineWidth = 1.8;
        g.roundRect(-158, -19, 316, 38, 10);
        g.fill();
        g.stroke();

        this._guideLbl = this._uiNode('GuideLbl', this._guideNode).addComponent(Label);
        this._guideLbl.fontSize = 13;
        this._guideLbl.lineHeight = 18;
        this._guideLbl.color = new Color(252, 244, 224, 255);

        this._guideNode.on(Node.EventType.TOUCH_END, () => {
            if (this._guideHint) this.showToast(this._guideHint);
        });
    }

    private _refreshGuidePill(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._guideNode) return;
        const save = app.saveData;
        const def = save.defense;
        const day = app.time.dayIndex;
        if (def.sealBroken) {
            this._guideNode.active = true;
            this._guideLbl.string = '⚠ 封印破损(收成-20%) · 快去北侧石碑重铸封印！';
            this._guideHint = '封印已破损，主岛出货暂减 20%；走近焦土可挥锄净化，前往北侧古封印打赢「重铸封印」即可恢复！';
            return;
        }
        if ((def.sealPressure ?? 0) >= 100) {
            this._guideNode.active = true;
            this._guideLbl.string = '🔥 封印告急(100%) · 妖潮叩关，请先收菜再赴石碑镇压！';
            this._guideHint = '封印灵压已蓄满！可先收获成熟灵植，再前往北侧古封印石碑迎战「破封夜袭」，守住获 2 天丰收灵雨！';
            return;
        }
        if ((def.sealPressure ?? 0) >= 75) {
            this._guideNode.active = true;
            this._guideLbl.string = `⚠ 镇印灵压 ${def.sealPressure}% · 明日恐有破封夜袭`;
            this._guideHint = '封印石碑隐现裂纹，建议提前备好克制灵植或防线灵膳，准备迎接破封夜袭！';
            return;
        }
        if ((def.harvestBlessingUntilDay ?? 0) >= day) {
            this._guideNode.active = true;
            this._guideLbl.string = `🌧 丰收灵雨祝福中（作物加速 · 售价+25%）`;
            this._guideHint = '成功守住封印获得的「丰收灵雨」祝福生效中，全岛出货售价 +25% 且作物成长加快！';
            return;
        }

        const hasPlanted = save.farm.plots.some((p) => !!p.plantId) || save.codex.plants.length > 0;
        const hasFished = save.codex.fish.length > 0;
        const hasCleared = save.farm.clearedObstacleIds.length > 0;
        const hasCookedOrBoosted =
            (save.inventory['dish_brook_soup'] ?? 0) > 0 ||
            (save.inventory['bait_lotus'] ?? 0) > 0 ||
            (save.inventory['dish_estuary_soup'] ?? 0) > 0 ||
            save.farm.auraScore >= 6;
        const hasExploredNorth = save.dungeon.deepestLayer > 0 || save.defense.awakened;

        if (!hasPlanted) {
            this._guideNode.active = true;
            this._guideLbl.string = '指引 1/5：去东侧农田播下青露菜并浇水';
            this._guideHint = '从小院东门沿石板路进入东侧农田，点右下角种子袋可换种，按玉石键播种浇水';
        } else if (!hasFished) {
            this._guideNode.active = true;
            this._guideLbl.string = '指引 2/5：去东北灵泉荷塘或河边钓 1 条鱼';
            this._guideHint = '东田北侧有灵泉荷塘（江老旁），走近水边木桩即可垂钓';
        } else if (!hasCookedOrBoosted) {
            this._guideNode.active = true;
            this._guideLbl.string = '指引 3/5：去小院室外灶棚做 1 道灵膳/鱼汤';
            this._guideHint = '回到主角农舍右侧的室外灶棚，点击即可用鲜鱼或蔬菜开火下厨';
        } else if (!hasCleared) {
            this._guideNode.active = true;
            this._guideLbl.string = '指引 4/5：清理东田杂草或过桥去西岸开荒';
            this._guideHint = '清理东田杂草，或过西侧木拱桥前往西岸南北空地开荒解锁新农田';
        } else if (!hasExploredNorth) {
            this._guideNode.active = true;
            this._guideLbl.string = '指引 5/5：北上古石圣域探索古墟或守印';
            this._guideHint = '从小院北门登石阶可进入幽篁六十关地牢或开启 5×9 封印夜袭';
        } else {
            this._guideNode.active = false;
        }
    }

    private _buildSmartActionButton(): void {
        const btn = this._uiNode('SmartActionBtn', this.node);
        this._actionBtn = btn;
        this._actionOpacity = btn.addComponent(UIOpacity);
        this._actionOpacity.opacity = 135;
        const ut = btn.addComponent(UITransform);
        ut.setContentSize(116, 116);
        const w = btn.addComponent(Widget);
        w.isAlignRight = true;
        w.right = 40;
        w.isAlignBottom = true;
        w.bottom = 38;

        this._actionGfx = btn.addComponent(Graphics);
        this._drawActionCircle(false);
        ArtLoader.applySprite(btn, 'ui_btn_jade', 124, 124, () => { this._hasJadeArt = true; this._actionGfx.clear(); });

        const lNode = this._uiNode('ActionLbl', btn);
        this._actionLbl = lNode.addComponent(Label);
        this._actionLbl.fontSize = 18;
        this._actionLbl.lineHeight = 23;
        this._actionLbl.isBold = true;
        this._actionLbl.color = Color.WHITE;
        this._actionLbl.string = '✦';

        btn.on(Node.EventType.TOUCH_END, () => this._onPrimaryActionTap());
    }

    private _drawActionCircle(active: boolean): void {
        if (this._hasJadeArt) return;
        const g = this._actionGfx;
        g.clear();
        g.fillColor = active ? new Color(36, 126, 116, 245) : new Color(116, 136, 130, 180);
        g.strokeColor = active ? new Color(216, 182, 108, 255) : new Color(180, 188, 184, 200);
        g.lineWidth = 4;
        g.circle(0, 0, 56);
        g.fill();
        g.stroke();
    }

    /** B-7：国风「农耕百宝箱」入口按钮（束口种子袋微标） + 固定尺寸双页签翻页弹窗（种子 2×3 + 5 种催熟灵宝） */
    private _buildSeedPouch(): void {
        const btn = this._uiNode('SeedPouchBtn', this.node);
        this._seedPouchBtn = btn;
        btn.addComponent(UITransform).setContentSize(148, 48);
        const w = btn.addComponent(Widget);
        w.isAlignRight = true;
        w.right = 172;
        w.isAlignBottom = true;
        w.bottom = 50;

        const g = btn.addComponent(Graphics);
        g.fillColor = new Color(248, 240, 222, 246);
        g.strokeColor = new Color(136, 94, 58, 250);
        g.lineWidth = 2.4;
        g.roundRect(-74, -24, 148, 48, 12);
        g.fill();
        g.stroke();

        const ico = this._uiNode('PouchIco', btn);
        ico.setPosition(-50, 0, 0);
        ArtLoader.applySprite(ico, 'ui_icon_seed_pouch', 30, 30);

        this._seedPouchLbl = this._uiNode('Lbl', btn).addComponent(Label);
        this._seedPouchLbl.node.setPosition(16, 0, 0);
        this._seedPouchLbl.node.getComponent(UITransform)?.setContentSize(102, 24);
        this._seedPouchLbl.overflow = Label.Overflow.SHRINK;
        this._seedPouchLbl.fontSize = 13;
        this._seedPouchLbl.lineHeight = 18;
        this._seedPouchLbl.isBold = true;
        this._seedPouchLbl.color = new Color(40, 52, 46, 255);
        this._seedPouchLbl.string = '农耕匣 ▲';

        btn.on(Node.EventType.TOUCH_END, () => {
            AudioManager.inst.playSfx('tap');
            this._seedDrawerOpen = !this._seedDrawerOpen;
            this._pouchPage = 0;
            this._refreshSeedPouch();
        });

        this._seedDrawer = this._uiNode('SeedDrawer', this.node);
        const dw = this._seedDrawer.addComponent(Widget);
        dw.isAlignRight = true;
        dw.right = 172;
        dw.isAlignBottom = true;
        dw.bottom = 108;
        this._seedDrawer.active = false;
    }


    private _onHudKeyDown(e: EventKeyboard): void {
        if (e.keyCode !== KeyCode.KEY_B || OverworldRuntime.titleOpen) return;
        if (CodexOverlay.inst?.isOpen) { CodexOverlay.inst.close(); return; }
        const otherOpen = !!DungeonOverlay.inst?.isOpen || !!DefenseOverlay.inst?.isOpen || !!VoyageOverlay.inst?.isOpen || !!FishingOverlay.inst?.isOpen || !!IndoorOverlay.inst?.isOpen;
        if (!otherOpen) CodexOverlay.inst?.open('plants', (m) => this.showToast(m));
    }

    private _buildCodexButton(): void {
        const btn = this._uiNode('CodexBtn', this.node);
        this._codexBtn = btn;
        btn.addComponent(UITransform).setContentSize(104, 42);
        const w = btn.addComponent(Widget);
        w.isAlignTop = true; w.top = 20; w.isAlignRight = true; w.right = 74;
        const g = btn.addComponent(Graphics);
        g.fillColor = new Color(30, 96, 80, 238);
        g.strokeColor = new Color(242, 212, 134, 245);
        g.lineWidth = 2.2;
        g.roundRect(-52, -21, 104, 42, 11);
        g.fill(); g.stroke();
        const codexIco = this._uiNode('CodexIco', btn);
        codexIco.setPosition(-28, 0, 0);
        ArtLoader.applySprite(codexIco, 'ui_icon_codex', 22, 22);
        const lbl = this._uiNode('Lbl', btn).addComponent(Label);
        lbl.node.setPosition(12, 0, 0);
        lbl.string = '图鉴'; lbl.fontSize = 16; lbl.lineHeight = 20; lbl.isBold = true; lbl.color = new Color(252, 246, 228, 255);
        const dot = this._uiNode('RedDot', btn);
        this._codexDotNode = dot; dot.setPosition(44, 15, 0);
        const dg = dot.addComponent(Graphics);
        dg.fillColor = new Color(238, 178, 72, 255); dg.circle(0, 0, 6); dg.fill();
        dg.strokeColor = new Color(255, 248, 224, 240); dg.lineWidth = 1.5; dg.circle(0, 0, 6); dg.stroke();
        this._codexDotLbl = this._uiNode('DotLbl', dot).addComponent(Label);
        this._codexDotLbl.string = '';
        dot.active = false;
        btn.on(Node.EventType.TOUCH_END, () => { AudioManager.inst.playSfx('tap'); CodexOverlay.inst?.open('plants', (m) => this.showToast(m)); });
    }

    private _refreshCodexBadge(): void {
        if (!this._codexDotNode) return;
        const cnt = CodexSystem.inst.getClaimableRedDotCount();
        this._codexDotNode.active = cnt > 0;
        if (this._codexDotLbl) this._codexDotLbl.string = '';
    }

    private _buildToast(): void {
        this._toastNode = this._uiNode('Toast', this.node);
        this._toastNode.setPosition(0, -250, 0);
        const g = this._toastNode.addComponent(Graphics);
        g.fillColor = new Color(30, 44, 40, 236);
        g.strokeColor = new Color(210, 178, 110, 225);
        g.lineWidth = 2;
        g.roundRect(-340, -24, 680, 48, 24);
        g.fill();
        g.stroke();

        const lNode = this._uiNode('ToastLbl', this._toastNode);
        lNode.addComponent(UITransform).setContentSize(640, 32);
        this._toastLbl = lNode.addComponent(Label);
        this._toastLbl.overflow = Label.Overflow.SHRINK;
        this._toastLbl.fontSize = 17;
        this._toastLbl.lineHeight = 22;
        this._toastLbl.color = new Color(248, 242, 228, 255);
        this._toastNode.active = false;
    }

    public showToast(msg: string, durationSec = 2.6): void {
        if (!this._hudBuilt) this._ensureHudBuilt();
        this._toastLbl.string = msg;
        this._toastNode.active = true;
        this._toastNode.setSiblingIndex(this.node.children.length - 1);
        this._toastTimer = durationSec;
    }

    private _onDayAdvancedHud(): void {
        this._refreshHUD();
        if (OverworldRuntime.titleOpen) return;
        const report = FarmSystem.inst.consumeMorningReport();
        if (report) this.showToast(report, 4.8);
    }

    private _refreshHUD(): void {
        if (!this._hudBuilt) return;
        const app = GameApp.inst;
        if (!app?.ready) return;
        const d = app.time.getDate();
        const seasonChar = d.season === 'spring' ? '春' : d.season === 'summer' ? '夏' : d.season === 'autumn' ? '秋' : '冬';
        if (this._calSealLbl) this._calSealLbl.string = seasonChar;
        const weatherCn = app.time.weather === 'rainy' ? '雨' : app.time.weather === 'snowy' ? '雪' : '晴';
        this._calTitle.string = `${d.solarTerm.name} · 第${d.dayIndex}天 · ${weatherCn}`;
        const wKey = app.time.weather === 'rainy' ? 'ui_icon_weather_rain' : app.time.weather === 'snowy' ? 'ui_icon_weather_snow' : 'ui_icon_weather_sun';
        if (this._calWeatherIco && this._calWeatherKey !== wKey) {
            this._calWeatherKey = wKey;
            this._calWeatherIco.removeAllChildren();
            ArtLoader.applySprite(this._calWeatherIco, wKey, 22, 22);
        }
        const qiVal = SpiritQiSystem.inst.getValue();
        if (this._calGoldLbl) this._calGoldLbl.string = String(app.saveData.gold);
        if (this._calQiLbl) this._calQiLbl.string = `灵脉${qiVal}`;
        if (this._calComfortLbl) this._calComfortLbl.string = String(app.saveData.indoor.comfortScore);
        this._refreshSeedPouch();
        this._refreshGuidePill();
        this._refreshCodexBadge();
    }

    private _getSeedThumbKey(plantId: string): string {
        const SPECIAL: Record<string, string> = {
            thunder_potato: 'plant_thunder_potato',
            cloud_bamboo_shoot: 'def_cloud_shoot',
            spirit_tea: 'def_rain_tea',
            sky_bamboo: 'def_sky_bamboo',
            flame_pepper: 'def_flame_vine',
            water_lotus: 'def_lotus_pad',
            iron_wax_gourd: 'def_iron_melon',
        };
        return SPECIAL[plantId] ?? `crop_${plantId}`;
    }

    private _refreshSeedPouch(): void {
        const app = GameApp.inst;
        const rawSeeds = FarmSystem.inst.getAvailableSeeds();
        // 当季适种自动置顶排序
        const seeds = [...rawSeeds].sort((a, b) => {
            const aOk = app?.ready && app.time.canPlantToday(a.plant, false) ? 1 : 0;
            const bOk = app?.ready && app.time.canPlantToday(b.plant, false) ? 1 : 0;
            return bOk - aOk;
        });

        if (seeds.length === 0) {
            this._seedPouchLbl.string = '农耕匣';
        } else {
            if (!seeds.some((s) => s.plant.id === this._selectedPlantId)) {
                this._selectedPlantId = seeds[0].plant.id;
            }
            const cur = seeds.find((s) => s.plant.id === this._selectedPlantId) ?? seeds[0];
            this._seedPouchLbl.string = `${cur.plant.name}×${cur.count} ${this._seedDrawerOpen ? '▼' : '▲'}`;
        }

        this._seedDrawer.removeAllChildren();
        this._seedDrawer.active = this._seedDrawerOpen;
        if (!this._seedDrawerOpen) return;

        // 固定尺寸 488×352 国风宣纸农耕百宝箱（即使拥有 48 种种子也绝不溢出屏幕！）
        const panelW = 488;
        const panelH = 352;
        const ut = this._seedDrawer.getComponent(UITransform) ?? this._seedDrawer.addComponent(UITransform);
        ut.setContentSize(panelW, panelH);

        const bg = this._seedDrawer.getComponent(Graphics) ?? this._seedDrawer.addComponent(Graphics);
        bg.clear();
        bg.fillColor = new Color(248, 241, 224, 252);
        bg.strokeColor = new Color(132, 92, 58, 255);
        bg.lineWidth = 2.8;
        bg.roundRect(-panelW / 2, -panelH / 2, panelW, panelH, 14);
        bg.fill();
        bg.stroke();

        // 顶部双页签栏：「灵植种子」 / 「催熟灵宝」 + 关闭钮
        const makeTab = (title: string, active: boolean, tx: number, tw: number, onTap: () => void) => {
            const tn = this._uiNode(`Tab_${title}`, this._seedDrawer);
            tn.addComponent(UITransform).setContentSize(tw, 32);
            tn.setPosition(tx, panelH / 2 - 26, 0);
            const tg = tn.addComponent(Graphics);
            tg.fillColor = active ? new Color(34, 118, 102, 248) : new Color(224, 212, 188, 235);
            tg.strokeColor = active ? new Color(224, 192, 114, 250) : new Color(162, 134, 98, 200);
            tg.lineWidth = 1.6;
            tg.roundRect(-tw / 2, -16, tw, 32, 9);
            tg.fill();
            tg.stroke();
            const tl = this._uiNode('Lbl', tn).addComponent(Label);
            tl.string = title;
            tl.fontSize = 14;
            tl.isBold = active;
            tl.color = active ? new Color(252, 246, 228, 255) : new Color(82, 62, 42, 240);
            tn.on(Node.EventType.TOUCH_END, () => { AudioManager.inst.playSfx('tap'); onTap(); });
        };

        const accelTotal = DataManager.inst.getAllAccelerators().reduce((sum, a) => sum + (app?.saveData.inventory[a.id] ?? 0), 0);
        makeTab(`灵植种子 (${seeds.length})`, this._pouchTab === 'seeds', -138, 152, () => {
            this._pouchTab = 'seeds';
            this._pouchPage = 0;
            this._refreshSeedPouch();
        });
        makeTab(`催熟灵宝 (${accelTotal})`, this._pouchTab === 'accel', 24, 152, () => {
            this._pouchTab = 'accel';
            this._pouchPage = 0;
            this._refreshSeedPouch();
        });
        makeTab('收起', false, 188, 68, () => {
            this._seedDrawerOpen = false;
            this._refreshSeedPouch();
        });

        if (this._pouchTab === 'seeds') {
            if (seeds.length === 0) {
                const tip = this._uiNode('EmptyLbl', this._seedDrawer).addComponent(Label);
                tip.string = '种子袋空空如也\n去找东田口的陆伯购入当季灵植种子吧！';
                tip.fontSize = 15;
                tip.lineHeight = 24;
                tip.color = new Color(118, 88, 58, 235);
                return;
            }
            const pageSize = 6;
            const totalPages = Math.max(1, Math.ceil(seeds.length / pageSize));
            this._pouchPage = Math.max(0, Math.min(totalPages - 1, this._pouchPage));
            const pageItems = seeds.slice(this._pouchPage * pageSize, (this._pouchPage + 1) * pageSize);

            const cardW = 222;
            const cardH = 74;
            const gapX = 14;
            const gapY = 10;
            pageItems.forEach((entry, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = (col === 0 ? -1 : 1) * (cardW / 2 + gapX / 2);
                const cy = 86 - row * (cardH + gapY);

                const card = this._uiNode(`SeedCard_${entry.plant.id}`, this._seedDrawer);
                card.addComponent(UITransform).setContentSize(cardW, cardH);
                card.setPosition(cx, cy, 0);

                const selected = entry.plant.id === this._selectedPlantId;
                const inSeason = !app?.ready || app.time.canPlantToday(entry.plant, false);
                const cg = card.addComponent(Graphics);
                cg.fillColor = selected ? new Color(36, 124, 108, 245) : inSeason ? new Color(240, 230, 208, 242) : new Color(224, 218, 206, 220);
                cg.strokeColor = selected ? new Color(238, 202, 112, 255) : new Color(168, 138, 102, 210);
                cg.lineWidth = selected ? 2.4 : 1.5;
                cg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
                cg.fill();
                cg.stroke();

                const icoBg = this._uiNode('IcoBg', card);
                icoBg.setPosition(-74, 0, 0);
                const ig = icoBg.addComponent(Graphics);
                ig.fillColor = new Color(252, 248, 238, 225);
                ig.roundRect(-25, -25, 50, 50, 8);
                ig.fill();
                ArtLoader.applySprite(icoBg, this._getSeedThumbKey(entry.plant.id), 40, 40);

                const nameLbl = this._uiNode('Name', card).addComponent(Label);
                nameLbl.node.setPosition(26, 14, 0);
                nameLbl.string = `${selected ? '✓ ' : ''}${entry.plant.name} ×${entry.count}`;
                nameLbl.fontSize = 14;
                nameLbl.lineHeight = 18;
                nameLbl.isBold = true;
                nameLbl.color = selected ? Color.WHITE : new Color(38, 48, 42, 255);

                const subLbl = this._uiNode('Sub', card).addComponent(Label);
                subLbl.node.setPosition(26, -13, 0);
                subLbl.string = `${entry.plant.growDays}天熟 · ${inSeason ? '当季适种' : '反季需催生符'}`;
                subLbl.fontSize = 11;
                subLbl.color = selected
                    ? new Color(236, 246, 224, 245)
                    : inSeason
                        ? new Color(36, 122, 86, 240)
                        : new Color(148, 92, 68, 235);

                card.on(Node.EventType.TOUCH_END, () => {
                    AudioManager.inst.playSfx('tap');
                    this._selectedPlantId = entry.plant.id;
                    this._seedDrawerOpen = false;
                    this._refreshSeedPouch();
                    this.showToast(`当前种子切换为：${entry.plant.name}`);
                });
            });

            if (totalPages > 1) {
                const mkPg = (txt: string, px: number, enabled: boolean, fn: () => void) => {
                    const b = this._uiNode(`Pg_${txt}`, this._seedDrawer);
                    b.addComponent(UITransform).setContentSize(88, 28);
                    b.setPosition(px, -panelH / 2 + 24, 0);
                    const g2 = b.addComponent(Graphics);
                    g2.fillColor = enabled ? new Color(62, 118, 98, 242) : new Color(176, 166, 148, 190);
                    g2.roundRect(-44, -14, 88, 28, 8);
                    g2.fill();
                    const l2 = this._uiNode('Lbl', b).addComponent(Label);
                    l2.string = txt;
                    l2.fontSize = 12;
                    l2.color = Color.WHITE;
                    b.on(Node.EventType.TOUCH_END, () => { if (enabled) { AudioManager.inst.playSfx('tap'); fn(); } });
                };
                mkPg('◀ 上一页', -110, this._pouchPage > 0, () => { this._pouchPage -= 1; this._refreshSeedPouch(); });
                const pl = this._uiNode('PgInfo', this._seedDrawer).addComponent(Label);
                pl.node.setPosition(0, -panelH / 2 + 24, 0);
                pl.string = `第 ${this._pouchPage + 1}/${totalPages} 页`;
                pl.fontSize = 12;
                pl.color = new Color(98, 74, 50, 255);
                mkPg('下一页 ▶', 110, this._pouchPage < totalPages - 1, () => { this._pouchPage += 1; this._refreshSeedPouch(); });
            }
            return;
        }

        // 页签 2：5 种催熟灵宝一键施用入口（彻底盘活背包里的草木灰/甘露壶/灵泉水/催生符/时光沙漏！）
        const accels = DataManager.inst.getAllAccelerators();
        const cardW = 222;
        const cardH = 78;
        const gapX = 14;
        const gapY = 10;
        accels.slice(0, 6).forEach((acc, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = (col === 0 ? -1 : 1) * (cardW / 2 + gapX / 2);
            const cy = 86 - row * (cardH + gapY);
            const stock = app?.saveData.inventory[acc.id] ?? 0;

            const card = this._uiNode(`AccelCard_${acc.id}`, this._seedDrawer);
            card.addComponent(UITransform).setContentSize(cardW, cardH);
            card.setPosition(cx, cy, 0);

            const cg = card.addComponent(Graphics);
            cg.fillColor = stock > 0 ? new Color(242, 234, 212, 248) : new Color(224, 218, 206, 200);
            cg.strokeColor = stock > 0 ? new Color(176, 132, 74, 240) : new Color(164, 154, 138, 175);
            cg.lineWidth = 1.6;
            cg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
            cg.fill();
            cg.stroke();

            const ico = this._uiNode('AccIco', card);
            ico.setPosition(-76, 0, 0);
            ArtLoader.applySprite(ico, acc.id, 46, 46);

            const nl = this._uiNode('Name', card).addComponent(Label);
            nl.node.setPosition(10, 18, 0);
            nl.string = `${acc.name} ×${stock}`;
            nl.fontSize = 13;
            nl.isBold = true;
            nl.color = stock > 0 ? new Color(42, 52, 46, 255) : new Color(122, 118, 110, 220);

            const dl = this._uiNode('Desc', card).addComponent(Label);
            dl.node.setPosition(10, -2, 0);
            const scopeCn = acc.scope === 'all' ? '全岛瞬熟' : acc.scope === 'area3x3' ? '九宫格+1天' : acc.instant ? '单株瞬熟' : `单株+${acc.addDays}天`;
            dl.string = scopeCn;
            dl.fontSize = 11;
            dl.color = new Color(112, 82, 50, 235);

            const useBtn = this._uiNode('UseBtn', card);
            useBtn.addComponent(UITransform).setContentSize(86, 24);
            useBtn.setPosition(10, -24, 0);
            const ug = useBtn.addComponent(Graphics);
            ug.fillColor = stock > 0 ? new Color(40, 128, 104, 245) : new Color(156, 152, 144, 190);
            ug.roundRect(-43, -12, 86, 24, 7);
            ug.fill();
            const ul = this._uiNode('Lbl', useBtn).addComponent(Label);
            ul.string = stock > 0 ? '立即施用' : '暂无库存';
            ul.fontSize = 11;
            ul.color = Color.WHITE;

            useBtn.on(Node.EventType.TOUCH_END, () => {
                if (stock <= 0) {
                    this.showToast(`背包暂无【${acc.name}】，可在陆伯杂货铺购入或地牢/图鉴获取`);
                    return;
                }
                const ctrl = OverworldRuntime.controller;
                const nearest = ctrl?.nearestTarget;
                let targetPlotId: number | null = null;
                if (nearest?.kind === 'plot' && nearest.plotId !== undefined) {
                    const p = FarmSystem.inst.getPlot(nearest.plotId);
                    if (p?.plantId && !FarmSystem.inst.isMature(p)) targetPlotId = p.plotId;
                }
                if (targetPlotId === null && app?.ready) {
                    const growing = app.saveData.farm.plots.find((p) => !!p.plantId && !FarmSystem.inst.isMature(p));
                    if (growing) targetPlotId = growing.plotId;
                }
                if (targetPlotId === null) {
                    this.showToast('当前农田里没有成长中的灵植，先播下种子吧！');
                    return;
                }
                const areaIds = acc.scope === 'area3x3' ? (ctrl?.getNearbyPlotIds(targetPlotId, 9) ?? [targetPlotId]) : undefined;
                const res = FarmSystem.inst.useAccelerator(targetPlotId, acc.id, areaIds);
                AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
                if (res.ok) ctrl?.playActionSwing();
                this.showToast(res.message);
                ctrl?.refreshWorldObjects();
                this._refreshHUD();
            });
        });
    }

    private _onPrimaryActionTap(): void {
        if (OverworldRuntime.titleOpen) return;
        if (this._seedDrawerOpen) {
            this._seedDrawerOpen = false;
            this._refreshSeedPouch();
        }
        const ctrl = OverworldRuntime.controller;
        const target = ctrl?.nearestTarget;
        if (!target) {
            this.showToast('WASD 或左屏摇杆走近农田、室外灶棚、灵泉荷塘、NPC 或屋舍');
            return;
        }

        if (target.kind === 'plot' && target.plotId !== undefined) {
            const plot = FarmSystem.inst.getPlot(target.plotId);
            if (!plot) return;
            const toolLv = GameApp.inst?.saveData.farm.toolLevel ?? 1;
            const rangeCount = toolLv >= 3 ? 9 : toolLv === 2 ? 3 : 1;
            if (plot.corrupted) {
                const res = FarmSystem.inst.purifyCorruptedPlot(plot.plotId);
                this.showToast(res.message);
                AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
                if (res.ok) ctrl.playActionSwing();
                ctrl.refreshWorldObjects();
                this._refreshGuidePill();
                return;
            }
            const res = !plot.plantId
                ? FarmSystem.inst.plantSeed(plot.plotId, this._selectedPlantId)
                : FarmSystem.inst.isMature(plot)
                ? (rangeCount > 1 ? FarmSystem.inst.harvestPlotsRange(ctrl.getNearbyPlotIds(plot.plotId, rangeCount)) : FarmSystem.inst.harvestPlot(plot.plotId))
                : (rangeCount > 1 ? FarmSystem.inst.waterPlotsRange(ctrl.getNearbyPlotIds(plot.plotId, rangeCount)) : FarmSystem.inst.waterPlot(plot.plotId));
            this.showToast(res.message);
            AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
            ctrl.refreshWorldObjects();
            this._refreshGuidePill();
            return;
        }

        if (target.kind === 'obstacle' && target.obstacleTier && target.rewardItem && target.rewardCount) {
            const res = FarmSystem.inst.clearObstacle(target.id, target.obstacleTier, target.rewardItem, target.rewardCount);
            this.showToast(res.message);
            AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
            ctrl.refreshWorldObjects();
            this._refreshGuidePill();
            return;
        }

        if (target.kind === 'cottage') {
            IndoorOverlay.inst?.open((m) => this.showToast(m), 'room');
            return;
        }

        if (target.kind === 'kitchen') {
            AudioManager.inst.playSfx('tap');
            IndoorOverlay.inst?.open((m) => this.showToast(m), 'kitchen');
            return;
        }

        if (target.kind === 'fishing' && target.riverSegment) {
            FishingOverlay.inst?.open(target.riverSegment, (m) => this.showToast(m));
            return;
        }

        if (target.kind === 'npc' && target.npcId) {
            NpcDialogOverlay.inst?.open(target.npcId, (m) => this.showToast(m));
            return;
        }

        if (target.kind === 'shipping') {
            const res = FarmSystem.inst.sellAllHarvest();
            AudioManager.inst.playSfx(res.ok ? 'coin' : 'tap');
            this.showToast(res.message);
            return;
        }

        if (target.kind === 'seal') {
            const def = GameApp.inst?.saveData.defense;
            const needRaid = !!(def?.sealBroken || (def?.sealPressure ?? 0) >= 100);
            DefenseOverlay.inst?.open((m) => {
                this.showToast(m);
                ctrl.refreshWorldObjects();
                this._refreshGuidePill();
            }, needRaid ? 'seal_raid' : 'stage');
            return;
        }

        if (target.kind === 'portal') {
            DungeonOverlay.inst?.open((m) => this.showToast(m));
            return;
        }

        if (target.kind === 'grove_bamboo' && target.groveNodeId) {
            const res = FarmSystem.inst.forageGroveNode(target.groveNodeId, 'bamboo_shoot');
            this.showToast(res.message);
            AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
            if (res.ok) ctrl.playActionSwing();
            ctrl.refreshWorldObjects();
            this._refreshHUD();
            return;
        }

        if (target.kind === 'grove_peach' && target.groveNodeId) {
            const res = FarmSystem.inst.forageGroveNode(target.groveNodeId, 'peach_tree');
            this.showToast(res.message);
            AudioManager.inst.playSfx(res.ok ? 'harvest' : 'tap');
            if (res.ok) {
                ctrl.playActionSwing();
                ctrl.triggerPeachTreeShake(target.groveNodeId);
            }
            ctrl.refreshWorldObjects();
            this._refreshHUD();
            return;
        }

        if (target.kind === 'dock') {
            VoyageOverlay.inst?.open(
                (m) => this.showToast(m),
                () => ctrl.refreshWorldObjects()
            );
        }
    }

    protected update(dt: number): void {
        if (!this._hudBuilt) return;
        if (this._toastTimer > 0) {
            this._toastTimer -= dt;
            if (this._toastTimer <= 0) this._toastNode.active = false;
        }

        const overlayOpen =
            OverworldRuntime.titleOpen ||
            !!DungeonOverlay.inst?.isOpen ||
            !!DefenseOverlay.inst?.isOpen ||
            !!VoyageOverlay.inst?.isOpen ||
            !!FishingOverlay.inst?.isOpen ||
            !!IndoorOverlay.inst?.isOpen ||
            !!CodexOverlay.inst?.isOpen;
        const ctrl = OverworldRuntime.controller;
        const showSeedPouch = !overlayOpen && (!!ctrl?.isPlayerNearFarm() || this._seedDrawerOpen);
        if (this._calBadge && this._calBadge.active !== !overlayOpen) this._calBadge.active = !overlayOpen;
        if (this._actionBtn && this._actionBtn.active !== !overlayOpen) this._actionBtn.active = !overlayOpen;
        if (this._seedPouchBtn && this._seedPouchBtn.active !== showSeedPouch) this._seedPouchBtn.active = showSeedPouch;
        if (this._codexBtn && this._codexBtn.active !== !overlayOpen) this._codexBtn.active = !overlayOpen;
        if ((!showSeedPouch || overlayOpen) && this._seedDrawerOpen) {
            this._seedDrawerOpen = false;
            this._seedDrawer.active = false;
        }
        const overlayChanged = this._lastOverlayOpen !== overlayOpen;
        this._lastOverlayOpen = overlayOpen;
        if (this._guideNode && overlayOpen) {
            if (this._guideNode.active) this._guideNode.active = false;
        } else if (this._guideNode && !overlayOpen) {
            this._guideRefreshElapsed += dt;
            if (overlayChanged || this._guideRefreshElapsed >= 0.5) {
                this._guideRefreshElapsed = 0;
                this._refreshGuidePill();
            }
        }

        if (overlayOpen) return;

        const target = ctrl?.nearestTarget;
        const nextActive = !!target;
        const nextLabel = target ? target.label : '✦';
        if (nextLabel !== this._lastActionLabel) {
            this._lastActionLabel = nextLabel;
            this._actionLbl.string = nextLabel;
        }
        if (nextActive !== this._lastActionActive) {
            this._lastActionActive = nextActive;
            this._drawActionCircle(nextActive);
            this._actionBtn.setScale(nextActive ? 1 : 0.82, nextActive ? 1 : 0.82, 1);
            if (this._actionOpacity) this._actionOpacity.opacity = nextActive ? 255 : 128;
        }
    }
}
