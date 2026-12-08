/**
 * 《异界小农场 2.0》海外探险重构版：迷雾海图 · 肉鸽行舟寻宝
 * - 与地牢（动作弹幕）与塔防（阵地布局）彻底差异化：零动作操作负担、单手可玩、强决策与撤离博弈（Push Your Luck）。
 * - 阶梯式修船与船只升阶：需地牢通关至 1-5 且备齐金币与玄铁方可修船；支持 3 阶造船（青竹帆舟 → 紫檀福船 → 玄铁楼船），逐步扩大船舱与粮草步数并解锁三片海域。
 * - 5×7 国风古海图迷雾探索：点击相邻海域开船驱散迷雾，触发沉船打捞、海上行商、古灯塔破雾、海神祭坛、暗流漩涡、漂流补给、秘境主岛 7 大非战斗奇遇事件。
 * - 满载返航博弈：随时可主动返航安全带回 100% 战利品；若粮草耗尽或船体归零被迫漂流回港，则随机折损一半货物。
 */

import {
    _decorator,
    Color,
    Component,
    Graphics,
    Label,
    Layers,
    Node,
    Sprite,
    UITransform,
    UIOpacity,
    Vec3,
    tween,
} from 'cc';
import { GameApp } from '../app/GameApp';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { getAspectFillSize, sizeFullScreenMask } from '../core/ScreenLayout';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';

const { ccclass } = _decorator;

type SeaId = 'ember_reef' | 'frost_isle' | 'mist_marsh';

interface SeaRegionDef {
    id: SeaId;
    name: string;
    subtitle: string;
    iconKey: string;
    reqShipLv: number;
    requirePrev?: SeaId;
    goldScale: number;
    rareSeedId: string;
    rareSeedName: string;
    grandItemId: string;
    grandItemName: string;
    grandGold: number;
    grandAura: number;
    landmarkName: string;
}

const SEA_REGIONS: readonly SeaRegionDef[] = [
    {
        id: 'ember_reef',
        name: '赤焰群岛',
        subtitle: '近海暖流 · 沉船矿脉富集',
        iconKey: 'island_ember_reef',
        reqShipLv: 1,
        goldScale: 1.0,
        rareSeedId: 'thunder_potato_seed',
        rareSeedName: '雷火薯种子',
        grandItemId: 'iron_ore',
        grandItemName: '玄铁矿×3',
        grandGold: 120,
        grandAura: 18,
        landmarkName: '赤焰灯礁',
    },
    {
        id: 'frost_isle',
        name: '玄霜海域',
        subtitle: '寒雾浮冰 · 异域瓷器与灵笋',
        iconKey: 'island_frost_isle',
        reqShipLv: 2,
        requirePrev: 'ember_reef',
        goldScale: 1.35,
        rareSeedId: 'cloud_bamboo_shoot_seed',
        rareSeedName: '穿云笋种子',
        grandItemId: 'furn_aquarium_porcelain',
        grandItemName: '青瓷鱼缸×1',
        grandGold: 180,
        grandAura: 28,
        landmarkName: '玄霜冰阁',
    },
    {
        id: 'mist_marsh',
        name: '青瘴秘境',
        subtitle: '归墟迷海 · 远古遗宝与封印碎片',
        iconKey: 'island_mist_marsh',
        reqShipLv: 3,
        requirePrev: 'frost_isle',
        goldScale: 1.75,
        rareSeedId: 'sky_bamboo_seed',
        rareSeedName: '撑天竹种子',
        grandItemId: 'seal_shard',
        grandItemName: '封印碎片×1',
        grandGold: 260,
        grandAura: 40,
        landmarkName: '青瘴古坛',
    },
];

interface ShipTierDef {
    lv: number;
    name: string;
    maxSteps: number;
    maxHull: number;
    maxCargo: number;
    upGold: number;
    upIron: number;
    upVoyages: number;
}

const SHIP_TIERS: readonly ShipTierDef[] = [
    { lv: 1, name: '青竹帆舟', maxSteps: 11, maxHull: 3, maxCargo: 6, upGold: 0, upIron: 0, upVoyages: 0 },
    { lv: 2, name: '紫檀福船', maxSteps: 14, maxHull: 4, maxCargo: 8, upGold: 360, upIron: 10, upVoyages: 2 },
    { lv: 3, name: '玄铁楼船', maxSteps: 17, maxHull: 5, maxCargo: 10, upGold: 620, upIron: 18, upVoyages: 4 },
];

type TileKind = 'harbor' | 'empty' | 'salvage' | 'merchant' | 'beacon' | 'altar' | 'whirlpool' | 'drift' | 'sanctuary';

interface SeaTile {
    col: number;
    row: number;
    kind: TileKind;
    revealed: boolean;
    visited: boolean;
    resolved: boolean;
}

interface CargoItem {
    kind: 'gold' | 'iron' | 'item';
    id?: string;
    name: string;
    qty: number;
}

const COLS = 7;
const ROWS = 5;
const TILE_W = 104;
const TILE_H = 84;
const TILE_GAP_X = 8;
const TILE_GAP_Y = 8;
const DAILY_VOYAGE_LIMIT = 2;

const REPAIR_REQ_STAGE = 5;
const REPAIR_REQ_GOLD = 260;
const REPAIR_REQ_IRON = 8;

@ccclass('VoyageOverlay')
export class VoyageOverlay extends Component {
    private static _inst: VoyageOverlay | null = null;

    private _root!: Node;
    private _repairView!: Node;
    private _harborView!: Node;
    private _sailView!: Node;
    private _eventModal!: Node;

    private _repairInfoLbl!: Label;
    private _harborStatusLbl!: Label;
    private _harborCardsRoot!: Node;
    private _shipUpgradeRoot!: Node;

    private _sailTitleLbl!: Label;
    private _sailStatsLbl!: Label;
    private _sailCargoLbl!: Label;
    private _sailLogLbl!: Label;
    private _gridRoot!: Node;
    private _shipToken!: Node;
    private _tileNodes = new Map<string, Node>();

    private _open = false;
    private _sailing = false;
    private _sea: SeaRegionDef | null = null;
    private _tiles: SeaTile[][] = [];
    private _curCol = 0;
    private _curRow = 2;
    private _steps = 11;
    private _maxSteps = 11;
    private _hull = 3;
    private _maxHull = 3;
    private _maxCargo = 6;
    private _lootBonusMult = 1.0;
    private _cargo: CargoItem[] = [];
    private _landmarkCleared = false;
    private _bringExtraRations = false;
    private _modalActive = false;

    private _onToast: ((msg: string) => void) | null = null;
    private _onDockRepaired: (() => void) | null = null;

    public static get inst(): VoyageOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._open;
    }

    private _built = false;

    protected onLoad(): void {
        VoyageOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._buildUI();
        this._root.active = false;
    }

    protected onDestroy(): void {
        if (VoyageOverlay._inst === this) VoyageOverlay._inst = null;
    }

    private _todayKey(): string {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    private _getVoyagesUsedToday(): number {
        const isl = GameApp.inst?.saveData.islands;
        if (!isl) return 0;
        const today = this._todayKey();
        if (isl.lastVoyageDate !== today) return 0;
        return Math.max(0, isl.voyagesToday ?? 0);
    }

    private _getShipTier(): ShipTierDef {
        const lv = Math.max(1, Math.min(3, GameApp.inst?.saveData.islands.shipLevel ?? 1));
        return SHIP_TIERS[lv - 1];
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _addLabel(parent: Node, text: string, size: number, color: Color, x: number, y: number, w = 0, h = 0): Label {
        const n = this._uiNode('Lbl', parent);
        n.setPosition(x, y, 0);
        if (w > 0 && h > 0) n.addComponent(UITransform).setContentSize(w, h);
        const l = n.addComponent(Label);
        l.string = text;
        l.fontSize = size;
        l.lineHeight = Math.round(size * 1.35);
        l.color = color;
        if (w > 0 && h > 0) l.overflow = Label.Overflow.SHRINK;
        return l;
    }

    private _makePlaqueBtn(parent: Node, text: string, w: number, h: number, x: number, y: number, accent: boolean, onClick: () => void, fontSize = 16): Node {
        const btn = this._uiNode('Btn', parent);
        btn.setPosition(x, y, 0);
        btn.addComponent(UITransform).setContentSize(w, h);
        if (w > 260) {
            // 宽按钮改用等比胡桃木/朱砂圆角木牌绘制，彻底避免贴图横向拉伸变形
            const g = btn.addComponent(Graphics);
            g.fillColor = accent ? new Color(172, 78, 52, 248) : new Color(124, 82, 52, 246);
            g.strokeColor = new Color(238, 206, 146, 240);
            g.lineWidth = 2.6;
            g.roundRect(-w / 2, -h / 2, w, h, 12);
            g.fill();
            g.stroke();
            g.strokeColor = new Color(255, 236, 192, 110);
            g.lineWidth = 1.2;
            g.roundRect(-w / 2 + 5, -h / 2 + 4, w - 10, h - 8, 9);
            g.stroke();
        } else {
            ArtLoader.applySprite(btn, accent ? 'ui_btn_wood_accent' : 'ui_btn_wood_warm', w, h);
        }
        this._addLabel(btn, text, fontSize, new Color(255, 248, 232, 255), 0, 1, w - 24, h - 8);
        btn.on(Node.EventType.TOUCH_END, onClick);
        return btn;
    }

    private _buildUI(): void {
        this._root = this._uiNode('VoyageOverlayRoot', this.node);
        sizeFullScreenMask(this._root);

        // 全屏古海图背景（全面屏按 AspectFill 铺满）
        const bg = this._uiNode('SeaChartBg', this._root);
        const fill = getAspectFillSize(1280, 720);
        sizeFullScreenMask(bg);
        ArtLoader.applySprite(bg, 'bg_sea_chart', fill.width, fill.height);
        bg.on(Node.EventType.TOUCH_START, (e) => { e.propagationStopped = true; });

        this._buildRepairView();
        this._buildHarborView();
        this._buildSailView();

        this._eventModal = this._uiNode('EventModal', this._root);
        sizeFullScreenMask(this._eventModal);
        this._eventModal.active = false;
    }

    private _buildRepairView(): void {
        this._repairView = this._uiNode('RepairView', this._root);
        this._repairView.addComponent(UITransform).setContentSize(720, 480);
        const g = this._repairView.addComponent(Graphics);
        g.fillColor = new Color(246, 238, 220, 246);
        g.strokeColor = new Color(118, 82, 52, 255);
        g.lineWidth = 4;
        g.roundRect(-360, -240, 720, 480, 18);
        g.fill();
        g.stroke();

        this._addLabel(this._repairView, '南岸古船坞 · 修缮远航木舟', 26, new Color(68, 42, 24, 255), 0, 192);
        this._addLabel(this._repairView, '修好古船后开启「迷雾海图 · 肉鸽行舟寻宝」，零打斗轻松出海捞稀缺奇珍！', 14, new Color(108, 76, 48, 255), 0, 152);

        const boatArt = this._uiNode('BoatArt', this._repairView);
        boatArt.setPosition(0, 52, 0);
        ArtLoader.applySprite(boatArt, 'icon_voyage_ship', 152, 152);

        this._repairInfoLbl = this._addLabel(this._repairView, '', 16, new Color(76, 52, 32, 255), 0, -78, 640, 108);

        this._makePlaqueBtn(this._repairView, '⚒ 修缮古船 · 开启远航', 240, 50, -108, -180, true, () => this._doRepairDock(), 16);
        this._makePlaqueBtn(this._repairView, '返回码头', 148, 50, 136, -180, false, () => this.close(), 16);
    }

    private _buildHarborView(): void {
        this._harborView = this._uiNode('HarborView', this._root);
        this._harborView.addComponent(UITransform).setContentSize(1180, 660);

        // 顶部深胡桃木条
        const topBar = this._uiNode('TopBar', this._harborView);
        topBar.setPosition(0, 294, 0);
        const tg = topBar.addComponent(Graphics);
        tg.fillColor = new Color(56, 38, 26, 232);
        tg.strokeColor = new Color(214, 182, 128, 225);
        tg.lineWidth = 2.5;
        tg.roundRect(-560, -34, 1120, 68, 14);
        tg.fill();
        tg.stroke();

        this._addLabel(topBar, '⚓ 南岸海图 · 迷雾行舟寻宝', 24, new Color(255, 244, 218, 255), -340, 10);
        this._harborStatusLbl = this._addLabel(topBar, '', 14, new Color(224, 212, 184, 255), -110, -16, 760, 26);

        this._makePlaqueBtn(topBar, '返回主岛', 132, 44, 476, 0, false, () => this.close(), 15);

        this._harborCardsRoot = this._uiNode('HarborCards', this._harborView);
        this._shipUpgradeRoot = this._uiNode('ShipUpgradeBar', this._harborView);
        this._shipUpgradeRoot.setPosition(0, -256, 0);
    }

    private _buildSailView(): void {
        this._sailView = this._uiNode('SailView', this._root);
        this._sailView.addComponent(UITransform).setContentSize(1280, 720);

        // 顶部状态栏
        const topBar = this._uiNode('SailTopBar', this._sailView);
        topBar.setPosition(0, 312, 0);
        const tg = topBar.addComponent(Graphics);
        tg.fillColor = new Color(46, 34, 24, 236);
        tg.strokeColor = new Color(218, 188, 134, 230);
        tg.lineWidth = 2.5;
        tg.roundRect(-604, -36, 1208, 72, 14);
        tg.fill();
        tg.stroke();

        this._sailTitleLbl = this._addLabel(topBar, '赤焰群岛 · 迷雾航行', 21, new Color(255, 240, 206, 255), -440, 12);
        this._sailStatsLbl = this._addLabel(topBar, '粮草 11/11 · 船体 3/3 · 船舱 0/6', 15, new Color(172, 238, 222, 255), -60, 10, 520, 28);
        this._sailCargoLbl = this._addLabel(topBar, '已捞战利品：暂无', 13, new Color(248, 222, 152, 255), -180, -16, 760, 24);

        this._makePlaqueBtn(topBar, '⚓ 满载返航', 156, 46, 504, 0, true, () => this._finishVoyage(false), 16);

        // 5x7 迷雾海图棋盘容器
        this._gridRoot = this._uiNode('GridRoot', this._sailView);
        this._gridRoot.setPosition(0, 6, 0);

        // 船只棋子（浮在棋盘之上）
        this._shipToken = this._uiNode('ShipToken', this._sailView);
        ArtLoader.applySprite(this._shipToken, 'icon_voyage_ship', 68, 68);

        // 底部航海日志与操作提示栏
        const botBar = this._uiNode('SailBotBar', this._sailView);
        botBar.setPosition(0, -304, 0);
        const bg = botBar.addComponent(Graphics);
        bg.fillColor = new Color(44, 34, 24, 226);
        bg.strokeColor = new Color(206, 178, 128, 210);
        bg.lineWidth = 2;
        bg.roundRect(-580, -30, 1160, 60, 12);
        bg.fill();
        bg.stroke();
        this._sailLogLbl = this._addLabel(botBar, '点击高亮的相邻海域格子开船探索！随时可点击右上角「满载返航」安全带回战利品。', 15, new Color(252, 240, 212, 255), 0, 0, 1120, 44);
    }

    public open(onToast?: (msg: string) => void, onDockRepaired?: () => void): void {
        this._ensureBuilt();
        this._onToast = onToast ?? null;
        this._onDockRepaired = onDockRepaired ?? null;
        this._open = true;
        this._sailing = false;
        this._modalActive = false;
        this._eventModal.active = false;
        this._root.active = true;

        const repaired = !!GameApp.inst?.saveData.islands.dockRepaired;
        this._repairView.active = !repaired;
        this._harborView.active = repaired;
        this._sailView.active = false;
        if (!repaired) this._refreshRepairView();
        else this._refreshHarborView();
    }

    public close(): void {
        this._open = false;
        this._sailing = false;
        this._modalActive = false;
        this._eventModal.active = false;
        this._root.active = false;
    }

    private _refreshRepairView(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const stage = app.saveData.dungeon.highestClearedStage ?? 0;
        const gold = app.saveData.gold;
        const iron = app.saveData.inventory.xuan_iron ?? 0;
        const sOk = stage >= REPAIR_REQ_STAGE ? '✓' : '✗';
        const gOk = gold >= REPAIR_REQ_GOLD ? '✓' : '✗';
        const iOk = iron >= REPAIR_REQ_IRON ? '✓' : '✗';
        this._repairInfoLbl.string =
            `修船前置条件（需同时满足）：\n` +
            `${sOk} 秘境推进至 1-${REPAIR_REQ_STAGE}（当前最高第 ${stage} 关 · 解锁古船龙骨图）\n` +
            `${gOk} 金币 ≥ ${REPAIR_REQ_GOLD}（当前 ${gold}）    ${iOk} 玄铁 ≥ ${REPAIR_REQ_IRON}（当前 ${iron}）`;
    }

    private _doRepairDock(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const stage = app.saveData.dungeon.highestClearedStage ?? 0;
        const iron = app.saveData.inventory.xuan_iron ?? 0;
        if (stage < REPAIR_REQ_STAGE) {
            this._onToast?.(`需先在秘境推进至第 1-${REPAIR_REQ_STAGE} 关，寻得古船龙骨图！`);
            return;
        }
        if (app.saveData.gold < REPAIR_REQ_GOLD || iron < REPAIR_REQ_IRON) {
            this._onToast?.(`材料不足：需要金币 ${REPAIR_REQ_GOLD}、玄铁 ${REPAIR_REQ_IRON}！`);
            return;
        }
        app.saveData.gold -= REPAIR_REQ_GOLD;
        app.addItem('xuan_iron', -REPAIR_REQ_IRON);
        app.saveData.islands.dockRepaired = true;
        app.saveData.islands.shipLevel = 1;
        app.persist('repair_dock');
        AudioManager.inst.playSfx('coin');
        this._onDockRepaired?.();
        this._onToast?.('⛵ 古船修缮完工！已解锁「迷雾海图 · 肉鸽行舟寻宝」！');
        this._repairView.active = false;
        this._harborView.active = true;
        this._refreshHarborView();
    }

    private _clearChildrenSafe(parent: Node): void {
        const kids = parent.children.slice();
        for (const k of kids) {
            k.removeFromParent();
            k.destroy();
        }
    }

    private _refreshHarborView(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._clearChildrenSafe(this._harborCardsRoot);
        this._clearChildrenSafe(this._shipUpgradeRoot);

        const used = this._getVoyagesUsedToday();
        const left = Math.max(0, DAILY_VOYAGE_LIMIT - used);
        const ship = this._getShipTier();
        const cleared = app.saveData.islands.unlockedIslands;

        this._harborStatusLbl.string =
            `当前座驾：Lv.${ship.lv} ${ship.name}（粮草${ship.maxSteps}步 · 船体${ship.maxHull} · 船舱${ship.maxCargo}格） | 今日余航 ${left}/${DAILY_VOYAGE_LIMIT}`;

        // 3 张海域卡片
        SEA_REGIONS.forEach((sea, idx) => {
            const prevOk = !sea.requirePrev || cleared.includes(sea.requirePrev);
            const shipOk = ship.lv >= sea.reqShipLv;
            const unlocked = prevOk && shipOk;
            const isCleared = cleared.includes(sea.id);

            const card = this._uiNode(`SeaCard_${sea.id}`, this._harborCardsRoot);
            card.setPosition((idx - 1) * 356, 36, 0);
            const cg = card.addComponent(Graphics);
            cg.fillColor = unlocked ? new Color(248, 240, 222, 246) : new Color(214, 208, 196, 232);
            cg.strokeColor = isCleared ? new Color(68, 148, 118, 245) : unlocked ? new Color(138, 96, 58, 240) : new Color(142, 136, 128, 200);
            cg.lineWidth = 3;
            cg.roundRect(-162, -184, 324, 368, 16);
            cg.fill();
            cg.stroke();

            const art = this._uiNode('SeaIcon', card);
            art.setPosition(0, 82, 0);
            ArtLoader.applySprite(art, sea.iconKey, 168, 148);

            this._addLabel(card, isCleared ? `${sea.name} ✓已首通` : sea.name, 22, new Color(56, 36, 22, 255), 0, -14);
            this._addLabel(card, sea.subtitle, 13, new Color(112, 76, 46, 255), 0, -44);
            this._addLabel(card, `特产：${sea.rareSeedName} · 终极珍宝：${sea.grandItemName}`, 12, new Color(46, 108, 92, 255), 0, -74, 300, 32);

            if (!unlocked) {
                const reason = !shipOk ? `需升级至 Lv.${sea.reqShipLv} 船只` : '需先首通上一片海域';
                this._addLabel(card, `🔒 ${reason}`, 14, new Color(156, 68, 52, 255), 0, -132);
            } else {
                this._makePlaqueBtn(
                    card,
                    left > 0 ? '⛵ 扬帆启航' : '今日已达上限',
                    200, 46, 0, -134, left > 0,
                    () => this._startVoyage(sea), 16
                );
            }
        });

        // 底部：造船升阶 & 干粮加步条
        const bg = this._shipUpgradeRoot.getComponent(Graphics) ?? this._shipUpgradeRoot.addComponent(Graphics);
        bg.clear();
        bg.fillColor = new Color(54, 38, 26, 232);
        bg.strokeColor = new Color(214, 182, 128, 220);
        bg.lineWidth = 2.2;
        bg.roundRect(-560, -44, 1120, 88, 14);
        bg.fill();
        bg.stroke();

        const shipIcon = this._uiNode('ShipIcon', this._shipUpgradeRoot);
        shipIcon.setPosition(-504, 0, 0);
        ArtLoader.applySprite(shipIcon, 'icon_voyage_ship', 64, 64);

        const nextTier = SHIP_TIERS[ship.lv]; // 0-indexed, so ship.lv points to next tier
        const totalVoy = app.saveData.islands.totalVoyages ?? 0;
        if (nextTier) {
            const info = `下一阶座驾：Lv.${nextTier.lv} ${nextTier.name}（粮草${nextTier.maxSteps}步 · 船体${nextTier.maxHull} · 船舱${nextTier.maxCargo}格）\n` +
                `升级条件：金币 ${app.saveData.gold}/${nextTier.upGold} · 玄铁 ${app.saveData.inventory.xuan_iron ?? 0}/${nextTier.upIron} · 累计出航 ${totalVoy}/${nextTier.upVoyages}次`;
            this._addLabel(this._shipUpgradeRoot, info, 13, new Color(246, 234, 206, 255), -148, 0, 590, 62);
            this._makePlaqueBtn(this._shipUpgradeRoot, `升级 ${nextTier.name}`, 168, 44, 240, 0, true, () => this._upgradeShip(nextTier), 14);
        } else {
            this._addLabel(this._shipUpgradeRoot, `★ 已建成满阶【玄铁楼船】！粮草 ${ship.maxSteps} 步 · 船体 ${ship.maxHull} · 船舱 ${ship.maxCargo} 格，三片秘海畅行无阻！`, 14, new Color(255, 226, 138, 255), -100, 0, 660, 48);
        }

        // 干粮加步开关（花 35 金备足干粮 +3 步）
        const rationLabel = this._bringExtraRations ? '✓ 已备干粮(+3步/35金)' : '备足干粮(+3步/35金)';
        this._makePlaqueBtn(this._shipUpgradeRoot, rationLabel, 198, 44, 444, 0, this._bringExtraRations, () => {
            this._bringExtraRations = !this._bringExtraRations;
            this._refreshHarborView();
        }, 13);
    }

    private _upgradeShip(nextTier: ShipTierDef): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const iron = app.saveData.inventory.xuan_iron ?? 0;
        const voy = app.saveData.islands.totalVoyages ?? 0;
        if (app.saveData.gold < nextTier.upGold || iron < nextTier.upIron || voy < nextTier.upVoyages) {
            this._onToast?.(`条件未满足：需金币 ${nextTier.upGold}、玄铁 ${nextTier.upIron}、累计出航 ${nextTier.upVoyages} 次！`);
            return;
        }
        app.saveData.gold -= nextTier.upGold;
        app.addItem('xuan_iron', -nextTier.upIron);
        app.saveData.islands.shipLevel = nextTier.lv;
        app.persist('upgrade_ship');
        AudioManager.inst.playSfx('coin');
        this._onToast?.(`⛵ 造船升阶成功！座驾已晋升为【${nextTier.name}】！`);
        this._refreshHarborView();
    }

    private _startVoyage(sea: SeaRegionDef): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const used = this._getVoyagesUsedToday();
        if (used >= DAILY_VOYAGE_LIMIT) {
            this._onToast?.(`今日出航次数已用完（${DAILY_VOYAGE_LIMIT}/${DAILY_VOYAGE_LIMIT}），明日自然日刷新！`);
            return;
        }
        let extraSteps = 0;
        if (this._bringExtraRations) {
            if (app.saveData.gold >= 35) {
                app.saveData.gold -= 35;
                extraSteps = 3;
            } else {
                this._onToast?.('金币不足 35，未能购买额外干粮，按标准粮草启航！');
                this._bringExtraRations = false;
            }
        }
        const today = this._todayKey();
        app.saveData.islands.lastVoyageDate = today;
        app.saveData.islands.voyagesToday = used + 1;
        app.saveData.islands.totalVoyages = (app.saveData.islands.totalVoyages ?? 0) + 1;
        app.persist('start_voyage');

        const ship = this._getShipTier();
        this._sea = sea;
        this._sailing = true;
        this._maxSteps = ship.maxSteps + extraSteps;
        this._steps = this._maxSteps;
        this._maxHull = ship.maxHull;
        this._hull = this._maxHull;
        this._maxCargo = ship.maxCargo;
        this._lootBonusMult = 1.0;
        this._cargo = [];
        this._landmarkCleared = false;
        this._curCol = 0;
        this._curRow = 2;

        this._generateSeaGrid();
        this._harborView.active = false;
        this._sailView.active = true;
        this._eventModal.active = false;
        this._modalActive = false;

        this._renderGrid();
        this._moveShipToken(this._curCol, this._curRow, false);
        this._refreshSailHud(`⛵ 已驶入【${sea.name}】！点击相邻高亮海格开始驱雾寻宝，终点【${sea.landmarkName}】藏在右侧深海。`);
    }

    private _generateSeaGrid(): void {
        this._tiles = [];
        for (let r = 0; r < ROWS; r++) {
            const row: SeaTile[] = [];
            for (let c = 0; c < COLS; c++) {
                row.push({ col: c, row: r, kind: 'empty', revealed: false, visited: false, resolved: false });
            }
            this._tiles.push(row);
        }

        // 起点港湾 (0, 2)
        const start = this._tiles[2][0];
        start.kind = 'harbor';
        start.revealed = true;
        start.visited = true;
        start.resolved = true;

        // 终点秘境主岛：随机在最右侧一列 (COLS-1, row 1..3)
        const endRow = 1 + Math.floor(Math.random() * 3);
        this._tiles[endRow][COLS - 1].kind = 'sanctuary';

        // 生成其余事件池（丰富且平衡，绝不空洞）
        const pool: TileKind[] = [
            'salvage', 'salvage', 'salvage', 'salvage', 'salvage', 'salvage',
            'drift', 'drift', 'drift', 'drift',
            'beacon', 'beacon',
            'merchant', 'merchant',
            'altar', 'altar',
            'whirlpool', 'whirlpool', 'whirlpool', 'whirlpool',
        ];
        // 打乱候选坐标
        const coords: [number, number][] = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if ((c === 0 && r === 2) || (c === COLS - 1 && r === endRow)) continue;
                coords.push([c, r]);
            }
        }
        for (let i = coords.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [coords[i], coords[j]] = [coords[j], coords[i]];
        }
        for (let i = 0; i < pool.length && i < coords.length; i++) {
            const [c, r] = coords[i];
            // 起点紧邻格不刷漩涡，保证开局顺畅
            if (pool[i] === 'whirlpool' && Math.abs(c - 0) + Math.abs(r - 2) <= 1) {
                this._tiles[r][c].kind = 'drift';
            } else {
                this._tiles[r][c].kind = pool[i];
            }
        }

        // 初始揭开起点周围 1 格迷雾
        this._revealAround(0, 2, 1);
    }

    private _revealAround(col: number, row: number, radius: number): void {
        for (let r = Math.max(0, row - radius); r <= Math.min(ROWS - 1, row + radius); r++) {
            for (let c = Math.max(0, col - radius); c <= Math.min(COLS - 1, col + radius); c++) {
                this._tiles[r][c].revealed = true;
            }
        }
    }

    private _tilePos(col: number, row: number): [number, number] {
        const totalW = COLS * TILE_W + (COLS - 1) * TILE_GAP_X;
        const totalH = ROWS * TILE_H + (ROWS - 1) * TILE_GAP_Y;
        const x = -totalW / 2 + TILE_W / 2 + col * (TILE_W + TILE_GAP_X);
        const y = totalH / 2 - TILE_H / 2 - row * (TILE_H + TILE_GAP_Y);
        return [x, y];
    }

    private _moveShipToken(col: number, row: number, animate: boolean): void {
        const [tx, ty] = this._tilePos(col, row);
        const gx = this._gridRoot.position.x + tx;
        const gy = this._gridRoot.position.y + ty + 4;
        if (!animate) {
            this._shipToken.setPosition(gx, gy, 0);
        } else {
            tween(this._shipToken).stop();
            tween(this._shipToken).to(0.22, { position: new Vec3(gx, gy, 0) }, { easing: 'sineOut' }).start();
        }
    }

    private _countAdjacentSignals(col: number, row: number): { treasures: number; dangers: number } {
        let treasures = 0;
        let dangers = 0;
        for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nc = col + dc;
            const nr = row + dr;
            if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
            const nt = this._tiles[nr][nc];
            if (nt.resolved) continue;
            if (nt.kind === 'salvage' || nt.kind === 'sanctuary' || nt.kind === 'drift') treasures += 1;
            else if (nt.kind === 'whirlpool') dangers += 1;
        }
        return { treasures, dangers };
    }

    private _tileVisual(tile: SeaTile): { artKey?: string; name: string; fill: Color; stroke: Color } {
        if (!tile.revealed) {
            return {
                artKey: 'fx_mist_cloud',
                name: '迷雾海域',
                fill: new Color(224, 232, 224, 92),
                stroke: new Color(138, 158, 148, 130),
            };
        }
        if (tile.resolved && tile.kind !== 'harbor') {
            return {
                name: '已探安全',
                fill: new Color(238, 242, 228, 74),
                stroke: new Color(134, 162, 146, 145),
            };
        }
        switch (tile.kind) {
            case 'harbor':
                return { name: '南岸港湾', fill: new Color(242, 230, 198, 155), stroke: new Color(162, 118, 68, 215) };
            case 'salvage':
                return { artKey: 'icon_sea_salvage', name: '沉船打捞', fill: new Color(252, 236, 186, 145), stroke: new Color(204, 144, 48, 235) };
            case 'merchant':
                return { artKey: 'icon_sea_merchant', name: '海上行商', fill: new Color(250, 224, 196, 145), stroke: new Color(196, 98, 54, 225) };
            case 'beacon':
                return { artKey: 'icon_sea_beacon', name: '古灯塔', fill: new Color(206, 240, 234, 145), stroke: new Color(56, 152, 146, 225) };
            case 'altar':
                return { artKey: 'icon_sea_altar', name: '海神祭坛', fill: new Color(228, 216, 246, 145), stroke: new Color(132, 92, 186, 225) };
            case 'whirlpool':
                return { artKey: 'icon_sea_whirlpool', name: '暗流漩涡', fill: new Color(236, 196, 192, 135), stroke: new Color(184, 68, 62, 225) };
            case 'drift':
                return { artKey: 'drop_gold', name: '漂流补给', fill: new Color(216, 242, 212, 140), stroke: new Color(72, 148, 86, 220) };
            case 'sanctuary':
                return { artKey: this._sea?.iconKey ?? 'island_ember_reef', name: this._sea?.landmarkName ?? '秘境主岛', fill: new Color(255, 226, 148, 175), stroke: new Color(214, 118, 32, 245) };
            default:
                return { name: '平海顺流', fill: new Color(226, 240, 234, 86), stroke: new Color(122, 162, 154, 140) };
        }
    }

    private _renderGrid(): void {
        this._clearChildrenSafe(this._gridRoot);
        this._tileNodes.clear();

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const tile = this._tiles[r][c];
                const [tx, ty] = this._tilePos(c, r);
                const isAdj = Math.abs(c - this._curCol) + Math.abs(r - this._curRow) === 1;
                const isCur = c === this._curCol && r === this._curRow;

                const tn = this._uiNode(`Tile_${c}_${r}`, this._gridRoot);
                tn.setPosition(tx, ty, 0);
                tn.addComponent(UITransform).setContentSize(TILE_W, TILE_H);
                const vis = this._tileVisual(tile);

                const g = tn.addComponent(Graphics);
                g.fillColor = vis.fill;
                g.strokeColor = isCur ? new Color(242, 198, 72, 255) : isAdj ? new Color(46, 176, 128, 245) : vis.stroke;
                g.lineWidth = isCur ? 3.8 : isAdj ? 2.8 : 1.4;
                g.roundRect(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 10);
                g.fill();
                g.stroke();

                if (!isCur) {
                    if (vis.artKey) {
                        const ico = this._uiNode('TileArt', tn);
                        ico.setPosition(0, tile.revealed ? 8 : 6, 0);
                        const sz = !tile.revealed ? 86 : tile.kind === 'sanctuary' ? 58 : 48;
                        ArtLoader.applySprite(ico, vis.artKey, sz, !tile.revealed ? 54 : sz, () => {
                            if (!tile.revealed) {
                                const sp = ico.getChildByName('ArtSprite')?.getComponent(Sprite);
                                if (sp) sp.color = new Color(238, 244, 238, 195);
                            }
                        });
                    }
                    const textCol = tile.revealed ? new Color(48, 34, 22, 255) : new Color(62, 76, 72, 225);
                    if (tile.revealed && (tile.resolved || tile.kind === 'empty') && tile.kind !== 'harbor') {
                        const sig = this._countAdjacentSignals(c, r);
                        const radar = sig.treasures > 0 && sig.dangers > 0
                            ? `✦宝×${sig.treasures} ⚠涡×${sig.dangers}`
                            : sig.treasures > 0
                                ? `✦附近金光×${sig.treasures}`
                                : sig.dangers > 0
                                    ? `⚠附近暗流×${sig.dangers}`
                                    : '平海无险';
                        const rCol = sig.dangers > 0 ? new Color(168, 56, 44, 255) : sig.treasures > 0 ? new Color(166, 106, 22, 255) : new Color(76, 108, 96, 220);
                        this._addLabel(tn, radar, 11, rCol, 0, 2, TILE_W - 8, 22);
                        this._addLabel(tn, tile.visited ? '已探·免粮' : vis.name, 10, new Color(74, 96, 86, 215), 0, -24, TILE_W - 8, 18);
                    } else {
                        this._addLabel(tn, vis.name, 11, textCol, 0, -27, TILE_W - 8, 20);
                    }
                }

                if (isAdj) {
                    const adjTxt = tile.visited && tile.resolved ? '免粮折返' : '可航行';
                    this._addLabel(tn, adjTxt, 10, new Color(22, 116, 82, 255), 0, 32);
                }

                const cc = c;
                const rr = r;
                tn.on(Node.EventType.TOUCH_END, () => this._onTileClicked(cc, rr));
                this._tileNodes.set(`${c}_${r}`, tn);
            }
        }
    }

    private _onTileClicked(col: number, row: number): void {
        if (!this._sailing || this._modalActive) return;
        const dist = Math.abs(col - this._curCol) + Math.abs(row - this._curRow);
        if (dist !== 1) {
            this._refreshSailHud('提示：每次只能向相邻的上/下/左/右高亮海格航行 1 格！');
            return;
        }
        const tile = this._tiles[row][col];
        const freeBacktrack = tile.visited && tile.resolved;
        if (!freeBacktrack && this._steps <= 0) {
            this._finishVoyage(true);
            return;
        }
        if (!freeBacktrack) {
            this._steps -= 1;
        }
        this._curCol = col;
        this._curRow = row;
        tile.revealed = true;
        tile.visited = true;
        this._revealAround(col, row, 1);

        AudioManager.inst.playSfx('tap');
        this._moveShipToken(col, row, true);
        this._renderGrid();

        if (!tile.resolved && tile.kind !== 'harbor') {
            this._triggerTileEvent(tile);
        } else {
            this._refreshSailHud('顺风平稳航行，未遇险情。继续探索或随时返航！');
            this._checkForcedEnd();
        }
    }

    private _addCargo(item: CargoItem): boolean {
        if (item.kind === 'gold') {
            const exist = this._cargo.find((c) => c.kind === 'gold');
            if (exist) { exist.qty += item.qty; return true; }
        } else if (item.kind === 'iron') {
            const exist = this._cargo.find((c) => c.kind === 'iron');
            if (exist) { exist.qty += item.qty; return true; }
        } else if (item.id) {
            const exist = this._cargo.find((c) => c.kind === 'item' && c.id === item.id);
            if (exist) { exist.qty += item.qty; return true; }
        }
        if (this._cargo.length >= this._maxCargo) {
            this._onToast?.('船舱已满！可先点击「满载返航」带回全部战利品！');
            return false;
        }
        this._cargo.push(item);
        return true;
    }

    private _triggerTileEvent(tile: SeaTile): void {
        const sea = this._sea;
        if (!sea) return;
        const mult = sea.goldScale * this._lootBonusMult;

        if (tile.kind === 'empty') {
            tile.resolved = true;
            this._refreshSailHud('风平浪静，海鸥掠过桅杆。继续探索周围海格吧！');
            this._renderGrid();
            this._checkForcedEnd();
            return;
        }

        if (tile.kind === 'beacon') {
            tile.resolved = true;
            this._revealAround(tile.col, tile.row, 2);
            AudioManager.inst.playSfx('coin');
            this._renderGrid();
            this._refreshSailHud('🗼 点亮古灯塔！周围大范围迷雾消散，暗流与沉船位置一览无余！');
            this._checkForcedEnd();
            return;
        }

        if (tile.kind === 'drift') {
            tile.resolved = true;
            const r = Math.random();
            if (r < 0.45) {
                this._steps = Math.min(this._maxSteps + 3, this._steps + 2);
                this._refreshSailHud('📦 捞起漂流木箱：找到密封干粮与淡水，粮草 +2 步！');
            } else if (r < 0.78) {
                const g = Math.round(45 * mult);
                this._addCargo({ kind: 'gold', name: '海渊金币', qty: g });
                this._refreshSailHud(`📦 捞起古旧漂流瓶：藏着 ${g} 枚古币，已收入船舱！`);
            } else {
                this._hull = Math.min(this._maxHull, this._hull + 1);
                this._refreshSailHud('📦 捞起杉木船板：顺手修补船身，船体耐久 +1！');
            }
            AudioManager.inst.playSfx('coin');
            this._renderGrid();
            this._checkForcedEnd();
            return;
        }

        if (tile.kind === 'salvage') {
            const safeGold = Math.round(55 * mult);
            const deepGold = Math.round(125 * mult);
            this._showChoiceModal(
                '💎 发现沉船残骸',
                '海底横卧着一艘古商船，浅层散落着钱箱，深舱里似乎还有珍贵灵植与玄铁。',
                [
                    {
                        label: `稳妥打捞（+${safeGold}金 + 1玄铁 · 无风险）`,
                        accent: false,
                        onPick: () => {
                            this._addCargo({ kind: 'gold', name: '海渊金币', qty: safeGold });
                            this._addCargo({ kind: 'iron', name: '玄铁', qty: 1 });
                            tile.resolved = true;
                            AudioManager.inst.playSfx('coin');
                            this._refreshSailHud(`💎 稳妥打捞成功：获得 ${safeGold} 金与玄铁×1！`);
                        },
                    },
                    {
                        label: `深潜摸宝（-1船体 · +${deepGold}金 + ${sea.rareSeedName}×2 + 2玄铁）`,
                        accent: true,
                        onPick: () => {
                            this._hull = Math.max(0, this._hull - 1);
                            this._addCargo({ kind: 'gold', name: '海渊金币', qty: deepGold });
                            this._addCargo({ kind: 'iron', name: '玄铁', qty: 2 });
                            this._addCargo({ kind: 'item', id: sea.rareSeedId, name: sea.rareSeedName, qty: 2 });
                            tile.resolved = true;
                            AudioManager.inst.playSfx('coin');
                            this._refreshSailHud(`💎 深潜摸宝大丰收！获得 ${deepGold} 金、玄铁×2 与 ${sea.rareSeedName}×2（船体-1）！`);
                        },
                    },
                ]
            );
            return;
        }

        if (tile.kind === 'merchant') {
            this._showChoiceModal(
                '🏮 偶遇海外行商船',
                '挂着红灯笼的异域商船靠拢过来，船主笑着打开货箱，愿与你以金易物：',
                [
                    {
                        label: `购入特产（40金 换 ${sea.rareSeedName}×2 + 玄铁×2）`,
                        accent: true,
                        onPick: () => {
                            const app = GameApp.inst;
                            if (app && app.saveData.gold >= 40) {
                                app.saveData.gold -= 40;
                                this._addCargo({ kind: 'item', id: sea.rareSeedId, name: sea.rareSeedName, qty: 2 });
                                this._addCargo({ kind: 'iron', name: '玄铁', qty: 2 });
                                tile.resolved = true;
                                AudioManager.inst.playSfx('coin');
                                this._refreshSailHud(`🏮 交易达成：收入 ${sea.rareSeedName}×2 与玄铁×2！`);
                            } else {
                                this._onToast?.('主岛金币不足 40！');
                            }
                        },
                    },
                    {
                        label: '补给休整（免费换取 粮草+3步 或 船体+1）',
                        accent: false,
                        onPick: () => {
                            if (this._hull < this._maxHull) {
                                this._hull += 1;
                                this._refreshSailHud('🏮 热心船工帮你修补了船身，船体耐久 +1！');
                            } else {
                                this._steps += 3;
                                this._refreshSailHud('🏮 船主赠你一袋海盐肉干，粮草 +3 步！');
                            }
                            tile.resolved = true;
                            AudioManager.inst.playSfx('coin');
                        },
                    },
                ]
            );
            return;
        }

        if (tile.kind === 'altar') {
            this._showChoiceModal(
                '⛩ 雾中海神祭坛',
                '一座浮在礁石上的古朴海神石龛散发着微光，可择一祈愿：',
                [
                    {
                        label: '祈求顺风（粮草 +3 步）',
                        accent: false,
                        onPick: () => {
                            this._steps += 3;
                            tile.resolved = true;
                            this._refreshSailHud('⛩ 海风拂帆，航行粮草 +3 步！');
                        },
                    },
                    {
                        label: '祈求庇佑（船体耐久 +1，揭开周围大迷雾）',
                        accent: false,
                        onPick: () => {
                            this._hull = Math.min(this._maxHull, this._hull + 1);
                            this._revealAround(tile.col, tile.row, 2);
                            tile.resolved = true;
                            this._refreshSailHud('⛩ 海神庇佑：船体 +1 且驱散大片海雾！');
                        },
                    },
                    {
                        label: '献祭 30 金（本趟后续打捞收益 +50%）',
                        accent: true,
                        onPick: () => {
                            const app = GameApp.inst;
                            if (app && app.saveData.gold >= 30) {
                                app.saveData.gold -= 30;
                                this._lootBonusMult = Number((this._lootBonusMult + 0.5).toFixed(2));
                                tile.resolved = true;
                                AudioManager.inst.playSfx('coin');
                                this._refreshSailHud('⛩ 海神赐福生效：本趟后续打捞金币收益 +50%！');
                            } else {
                                this._onToast?.('金币不足 30！');
                            }
                        },
                    },
                ]
            );
            return;
        }

        if (tile.kind === 'whirlpool') {
            const gambleGold = Math.round(110 * mult);
            this._showChoiceModal(
                '🌀 遭遇暗流漩涡！',
                '前方海面骤然卷起巨大漩涡，涡眼隐约闪着古宝箱的金光！',
                [
                    {
                        label: '急转绕行（额外耗粮草 1 步，船体安然无恙）',
                        accent: false,
                        onPick: () => {
                            this._steps = Math.max(0, this._steps - 1);
                            tile.resolved = true;
                            this._refreshSailHud('🌀 稳健绕开漩涡，额外消耗 1 步粮草。');
                        },
                    },
                    {
                        label: `顺流硬闯（船体 -1，65% 几率捞出 ${gambleGold} 金 + 2玄铁！）`,
                        accent: true,
                        onPick: () => {
                            this._hull = Math.max(0, this._hull - 1);
                            tile.resolved = true;
                            if (Math.random() < 0.65) {
                                this._addCargo({ kind: 'gold', name: '海渊金币', qty: gambleGold });
                                this._addCargo({ kind: 'iron', name: '玄铁', qty: 2 });
                                AudioManager.inst.playSfx('coin');
                                this._refreshSailHud(`🌀 险中求胜！从涡眼捞出 ${gambleGold} 金与玄铁×2（船体-1）！`);
                            } else {
                                this._refreshSailHud('🌀 船身被暗流撞损（船体-1），未能抓到漂浮宝箱！');
                            }
                        },
                    },
                ]
            );
            return;
        }

        if (tile.kind === 'sanctuary') {
            const grandGold = Math.round(sea.grandGold * this._lootBonusMult);
            this._showChoiceModal(
                `👑 抵达秘境主岛 · ${sea.landmarkName}！`,
                `历尽迷雾终于登上【${sea.landmarkName}】！岛心古匣藏着海量奇珍，收下后即可满载返航或继续搜刮！`,
                [
                    {
                        label: `开启秘境主匣（+${grandGold}金 · ${sea.grandItemName} · ${sea.rareSeedName}×2）`,
                        accent: true,
                        onPick: () => {
                            this._landmarkCleared = true;
                            tile.resolved = true;
                            this._addCargo({ kind: 'gold', name: '海渊金币', qty: grandGold });
                            if (sea.grandItemId === 'iron_ore') {
                                this._addCargo({ kind: 'iron', name: '玄铁', qty: 3 });
                            } else {
                                this._addCargo({ kind: 'item', id: sea.grandItemId, name: sea.grandItemName, qty: 1 });
                            }
                            this._addCargo({ kind: 'item', id: sea.rareSeedId, name: sea.rareSeedName, qty: 2 });
                            AudioManager.inst.playSfx('coin');
                            this._refreshSailHud(`👑 已夺得【${sea.landmarkName}】终极秘宝！强烈建议点击右上角「满载返航」安全入库！`);
                        },
                    },
                ]
            );
        }
    }

    private _showChoiceModal(
        title: string,
        body: string,
        choices: { label: string; accent: boolean; onPick: () => void }[]
    ): void {
        this._modalActive = true;
        this._eventModal.active = true;
        this._clearChildrenSafe(this._eventModal);

        const mask = this._uiNode('Mask', this._eventModal);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(18, 14, 10, 175);
        sizeFullScreenMask(mask, mg);
        mask.on(Node.EventType.TOUCH_START, (e) => { e.propagationStopped = true; });

        const boxH = 220 + choices.length * 64;
        const box = this._uiNode('Card', this._eventModal);
        const bg = box.addComponent(Graphics);
        bg.fillColor = new Color(248, 240, 224, 252);
        bg.strokeColor = new Color(126, 86, 52, 255);
        bg.lineWidth = 4;
        bg.roundRect(-340, -boxH / 2, 680, boxH, 16);
        bg.fill();
        bg.stroke();

        this._addLabel(box, title, 23, new Color(64, 38, 20, 255), 0, boxH / 2 - 42);
        this._addLabel(box, body, 15, new Color(96, 68, 44, 255), 0, boxH / 2 - 98, 610, 56);

        choices.forEach((ch, idx) => {
            const by = boxH / 2 - 164 - idx * 62;
            this._makePlaqueBtn(box, ch.label, 580, 48, 0, by, ch.accent, () => {
                this._modalActive = false;
                this._eventModal.active = false;
                ch.onPick();
                this._renderGrid();
                this._checkForcedEnd();
            }, 15);
        });
    }

    private _checkForcedEnd(): void {
        if (!this._sailing || this._modalActive) return;
        if (this._hull <= 0) {
            this._finishVoyage(true, '船体受损进水，被迫紧急漂流返港！');
        } else if (this._steps <= 0) {
            this._finishVoyage(true, '粮草耗尽，顺洋流漂回南岸港湾！');
        }
    }

    private _refreshSailHud(logText?: string): void {
        const sea = this._sea;
        this._sailTitleLbl.string = `${sea?.name ?? '秘海'} · 迷雾寻宝`;
        this._sailStatsLbl.string =
            `粮草 ${this._steps}/${this._maxSteps} 步   |   船体 ♥ ${this._hull}/${this._maxHull}   |   船舱 ${this._cargo.length}/${this._maxCargo} 格`;
        if (this._cargo.length === 0) {
            this._sailCargoLbl.string = '本趟船舱：空（点击相邻海格开始打捞）';
        } else {
            const summary = this._cargo.map((c) => `${c.name}×${c.qty}`).join(' · ');
            this._sailCargoLbl.string = `本趟船舱：${summary}`;
        }
        if (logText) this._sailLogLbl.string = logText;
    }

    private _finishVoyage(forced: boolean, forcedReason = ''): void {
        if (!this._sailing) return;
        this._sailing = false;
        const app = GameApp.inst;
        const sea = this._sea;

        const keepRatio = forced ? 0.5 : 1.0;
        const lines: string[] = [];

        if (app?.ready) {
            for (const c of this._cargo) {
                const kept = Math.max(forced && c.qty === 1 ? 0 : 1, Math.floor(c.qty * keepRatio));
                if (kept <= 0) continue;
                if (c.kind === 'gold') {
                    app.saveData.gold += kept;
                } else if (c.kind === 'iron') {
                    app.addItem('xuan_iron', kept);
                } else if (c.id) {
                    app.saveData.inventory[c.id] = (app.saveData.inventory[c.id] ?? 0) + kept;
                }
                lines.push(`${c.name}×${kept}`);
            }
            if (this._landmarkCleared && sea) {
                if (!app.saveData.islands.unlockedIslands.includes(sea.id)) {
                    app.saveData.islands.unlockedIslands.push(sea.id);
                }
                SpiritQiSystem.inst.addQi(sea.grandAura, 'voyage_sanctuary');
                lines.push(`灵气+${sea.grandAura}`);
            }
            app.persist('finish_voyage');
        }

        const title = forced ? '🌊 紧急漂流回港（折损一半货物）' : '⛵ 满载凯旋 · 平安返航！';
        const body = (forced ? `${forcedReason}\n` : '成功见好就收，全部战利品已安全运回主岛仓库！\n')
            + (lines.length > 0 ? `实际入库：${lines.join(' · ')}` : '本趟未带回战利品，下次记得及时打捞返航！');

        this._showChoiceModal(title, body, [
            {
                label: '返回南岸海图',
                accent: true,
                onPick: () => {
                    this._sailView.active = false;
                    this._harborView.active = true;
                    this._refreshHarborView();
                },
            },
        ]);
    }
}
