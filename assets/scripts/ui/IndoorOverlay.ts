/**
 * 《异界小农场 2.0》第二批升级：2.5D 室内雅居「直接按住拖拽摆放 + 真 4 朝向旋转」与室外灶棚独立烹饪
 * - 直接拖拽：在木屋地板上按住任意摆件直接拖着走，实时显示吸附落点，松手自动落位保存。
 * - 真 4 朝向旋转：核心家具配备真侧面手绘贴图（0 正南 / 1 侧东 / 2 反朝 / 3 侧西），点击「旋转朝向」四向循环。
 * - 独立「装扮背包」弹窗：手绘卡片网格挑选摆件，底部彻底告别平铺按钮。
 */

import { _decorator, Color, Component, EventTouch, Graphics, Label, Layers, Node, UITransform, Vec3 } from 'cc';
import type { IndoorFurnitureSave } from '../core/GameTypes';
import { DataManager } from '../core/DataManager';
import { GameApp } from '../app/GameApp';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { CodexSystem } from '../core/CodexSystem';

const { ccclass } = _decorator;

export interface FurnitureCatalogItem {
    id: string;
    name: string;
    price: number;
    comfort: number;
    color: [number, number, number];
    hasSideArt?: boolean;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
    { id: 'furn_bed_wood', name: '雕花木床', price: 0, comfort: 6, color: [164, 114, 78], hasSideArt: true },
    { id: 'furn_stove_clay', name: '暖炉火盆', price: 0, comfort: 4, color: [132, 124, 118] },
    { id: 'furn_screen_ink', name: '山水屏风', price: 40, comfort: 10, color: [96, 134, 126], hasSideArt: true },
    { id: 'furn_lantern_rabbit', name: '玉兔花灯', price: 35, comfort: 8, color: [232, 178, 86], hasSideArt: true },
    { id: 'furn_aquarium_porcelain', name: '青瓷鱼缸', price: 50, comfort: 12, color: [72, 168, 162] },
    { id: 'furn_tea_table', name: '雅致茶案', price: 45, comfort: 9, color: [152, 116, 82], hasSideArt: true },
    { id: 'furn_corn_lamp', name: '玉米暖光灯(DIY)', price: 65, comfort: 12, color: [236, 186, 68] },
    { id: 'furn_pumpkin_lantern', name: '南瓜雕花门灯(DIY)', price: 75, comfort: 14, color: [224, 132, 48] },
    { id: 'furn_chili_string', name: '红椒喜庆门串(DIY)', price: 60, comfort: 11, color: [204, 58, 46] },
    { id: 'furn_peach_screen', name: '十里桃花屏风(阿棠赠礼)', price: 0, comfort: 18, color: [236, 152, 168] },
    { id: 'furn_christmas_pine', name: '圣诞灵松树(绝品DIY)', price: 180, comfort: 28, color: [48, 136, 86] },
] as const;

const FURN_ART_SIZE: Record<string, [number, number]> = {
    furn_bed_wood: [86, 76],
    furn_bed_wood_side: [92, 70],
    furn_stove_clay: [64, 52],
    furn_screen_ink: [86, 78],
    furn_screen_ink_side: [74, 84],
    furn_peach_screen: [90, 82],
    furn_lantern_rabbit: [56, 68],
    furn_lantern_rabbit_side: [56, 68],
    furn_aquarium_porcelain: [68, 68],
    furn_tea_table: [80, 56],
    furn_tea_table_side: [88, 46],
    furn_corn_lamp: [64, 68],
    furn_pumpkin_lantern: [64, 68],
    furn_chili_string: [54, 72],
    furn_christmas_pine: [76, 84],
};

const DIR_LABELS = ['朝南(正)', '朝东(侧)', '朝北(反)', '朝西(侧)'] as const;

const GRID_COLS = 8;
const GRID_ROWS = 5;
const CELL_W = 82;
const CELL_H = 48;

@ccclass('IndoorOverlay')
export class IndoorOverlay extends Component {
    private static _inst: IndoorOverlay | null = null;

    private _panel!: Node;
    private _roomView!: Node;
    private _kitchenView!: Node;

    private _headerLbl!: Label;
    private _msgLbl!: Label;
    private _bagBtnLbl!: Label;
    private _gridRoot!: Node;
    private _dragHoverGfx!: Graphics;
    private _dragGhost!: Node;
    private _actionBar!: Node;
    private _actionTitleLbl!: Label;
    private _bagModal!: Node;
    private _bagGrid!: Node;

    private _kStockLbl!: Label;
    private _kMsgLbl!: Label;
    private _kRecipeGroup: 'home' | 'eight_cuisines' | 'fish_feast' | 'festival' = 'home';
    private _kRecipeListNode!: Node;

    private _open = false;
    private _placingFurnId: string | null = null;
    private _selectedUid: string | null = null;

    // 直接拖拽状态
    private _dragUid: string | null = null;
    private _dragStartLocal = new Vec3();
    private _isDragging = false;
    private _hoverCell: { gx: number; gy: number } | null = null;

    private _onToast: ((msg: string) => void) | null = null;

    public static get inst(): IndoorOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._open;
    }

    protected onLoad(): void {
        IndoorOverlay._inst = this;
        this._buildUI();
        this._panel.active = false;
    }

    protected onDestroy(): void {
        if (IndoorOverlay._inst === this) IndoorOverlay._inst = null;
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _getRot(item: IndoorFurnitureSave): 0 | 1 | 2 | 3 {
        if (item.rot !== undefined) return item.rot;
        return item.flipX ? 2 : 0;
    }

    private _resolveArtAndScale(furnId: string, rot: 0 | 1 | 2 | 3): { key: string; w: number; h: number; scaleX: number } {
        const def = FURNITURE_CATALOG.find((c) => c.id === furnId);
        const useSide = !!def?.hasSideArt && (rot === 1 || rot === 3);
        const key = useSide ? `${furnId}_side` : furnId;
        const [w, h] = FURN_ART_SIZE[key] ?? [72, 66];
        const scaleX = rot === 2 || rot === 3 ? -1 : 1;
        return { key, w, h, scaleX };
    }

    private _buildUI(): void {
        this._panel = this._uiNode('IndoorPanel', this.node);
        this._panel.addComponent(UITransform).setContentSize(1280, 720);

        const bg = this._panel.addComponent(Graphics);
        bg.fillColor = new Color(34, 28, 24, 228);
        bg.rect(-640, -360, 1280, 720);
        bg.fill();

        this._buildRoomView();
        this._buildKitchenView();
    }

    private _buildRoomView(): void {
        this._roomView = this._uiNode('RoomFrame', this._panel);
        this._roomView.addComponent(UITransform).setContentSize(900, 640);
        const rg = this._roomView.addComponent(Graphics);
        rg.fillColor = new Color(242, 232, 210, 255);
        rg.strokeColor = new Color(118, 82, 52, 255);
        rg.lineWidth = 4;
        rg.roundRect(-450, -320, 900, 640, 18);
        rg.fill();
        rg.stroke();

        const roomBg = this._uiNode('RoomBg', this._roomView);
        roomBg.setPosition(0, -14, 0);
        ArtLoader.applySprite(roomBg, 'bg_indoor_room', 836, 468);

        const hNode = this._uiNode('Header', this._roomView);
        hNode.setPosition(-212, 282, 0);
        this._headerLbl = hNode.addComponent(Label);
        this._headerLbl.fontSize = 21;
        this._headerLbl.color = new Color(46, 36, 28, 255);

        const mNode = this._uiNode('Msg', this._roomView);
        mNode.setPosition(-186, 250, 0);
        this._msgLbl = mNode.addComponent(Label);
        this._msgLbl.fontSize = 14;
        this._msgLbl.color = new Color(120, 76, 44, 255);

        const bagBtn = this._makeBtn('装扮背包', 124, 40, new Color(186, 118, 48, 250), () => this._openBagModal());
        bagBtn.parent = this._roomView;
        bagBtn.setPosition(126, 272, 0);
        this._bagBtnLbl = bagBtn.getChildByName('Lbl')!.getComponent(Label)!;

        const sleepBtn = this._makeBtn('休息过夜', 110, 40, new Color(36, 126, 116, 250), () => this._sleep());
        sleepBtn.parent = this._roomView;
        sleepBtn.setPosition(254, 272, 0);

        const exitBtn = this._makeBtn('出门回院', 106, 40, new Color(148, 88, 62, 245), () => this.close());
        exitBtn.parent = this._roomView;
        exitBtn.setPosition(372, 272, 0);

        // 8×5 地板交互层（统一承接拖拽与点击，手势丝滑不丢事件）
        this._gridRoot = this._uiNode('GridRoot', this._roomView);
        this._gridRoot.setPosition(0, -100, 0);
        const gridUt = this._gridRoot.addComponent(UITransform);
        gridUt.setContentSize(GRID_COLS * CELL_W, GRID_ROWS * CELL_H);

        this._dragHoverGfx = this._uiNode('DragHoverGfx', this._roomView).addComponent(Graphics);
        this._dragHoverGfx.node.setPosition(0, -100, 0);

        this._dragGhost = this._uiNode('DragGhost', this._roomView);
        this._dragGhost.active = false;

        this._gridRoot.on(Node.EventType.TOUCH_START, this._onFloorTouchStart, this);
        this._gridRoot.on(Node.EventType.TOUCH_MOVE, this._onFloorTouchMove, this);
        this._gridRoot.on(Node.EventType.TOUCH_END, this._onFloorTouchEnd, this);
        this._gridRoot.on(Node.EventType.TOUCH_CANCEL, this._onFloorTouchEnd, this);

        // 选中家具底部浮条（旋转4向 / 收进背包 / 取消 — 移动直接拖拽即可！）
        this._actionBar = this._uiNode('FurnActionBar', this._roomView);
        this._actionBar.setPosition(0, -278, 0);
        const abg = this._actionBar.addComponent(Graphics);
        abg.fillColor = new Color(46, 36, 28, 238);
        abg.strokeColor = new Color(216, 182, 112, 240);
        abg.lineWidth = 2;
        abg.roundRect(-385, -26, 770, 52, 14);
        abg.fill();
        abg.stroke();

        this._actionTitleLbl = this._uiNode('ActTitle', this._actionBar).addComponent(Label);
        this._actionTitleLbl.node.setPosition(-278, 0, 0);
        this._actionTitleLbl.fontSize = 14;
        this._actionTitleLbl.color = new Color(252, 240, 212, 255);

        const rotLeftBtn = this._makeBtn('左转 -30°', 92, 36, new Color(184, 122, 48, 250), () => this._stepAngle(30));
        rotLeftBtn.parent = this._actionBar;
        rotLeftBtn.setPosition(-122, 0, 0);

        const rotRightBtn = this._makeBtn('右转 +30°', 92, 36, new Color(184, 122, 48, 250), () => this._stepAngle(-30));
        rotRightBtn.parent = this._actionBar;
        rotRightBtn.setPosition(-20, 0, 0);

        const viewBtn = this._makeBtn('换正/侧面', 96, 36, new Color(76, 122, 134, 250), () => this._rotateSelected());
        viewBtn.parent = this._actionBar;
        viewBtn.setPosition(84, 0, 0);

        const storeBtn = this._makeBtn('收进背包', 90, 36, new Color(168, 76, 58, 250), () => this._storeSelected());
        storeBtn.parent = this._actionBar;
        storeBtn.setPosition(188, 0, 0);

        const cancelBtn = this._makeBtn('完成', 64, 36, new Color(36, 126, 116, 245), () => this._clearSelection());
        cancelBtn.parent = this._actionBar;
        cancelBtn.setPosition(276, 0, 0);
        this._actionBar.active = false;

        this._buildBagModal();
    }

    private _touchToCell(e: EventTouch): { gx: number; gy: number; localX: number; localY: number } | null {
        const loc = e.getUILocation();
        const ut = this._gridRoot.getComponent(UITransform);
        if (!ut) return null;
        const local = ut.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
        const startX = -((GRID_COLS - 1) * CELL_W) / 2;
        const startY = ((GRID_ROWS - 1) * CELL_H) / 2;
        const gx = Math.round((local.x - startX) / CELL_W);
        const gy = Math.round((startY - local.y) / CELL_H);
        if (gx < 0 || gx >= GRID_COLS || gy < 0 || gy >= GRID_ROWS) return null;
        return { gx, gy, localX: local.x, localY: local.y };
    }

    private _onFloorTouchStart(e: EventTouch): void {
        const app = GameApp.inst;
        if (!app?.ready || this._bagModal.active) return;
        const hit = this._touchToCell(e);
        if (!hit) return;

        const existing = app.saveData.indoor.furniture.find((f) => f.gx === hit.gx && f.gy === hit.gy);
        this._dragStartLocal.set(hit.localX, hit.localY, 0);
        this._isDragging = false;
        this._hoverCell = { gx: hit.gx, gy: hit.gy };

        if (existing) {
            this._dragUid = existing.uid;
        } else {
            this._dragUid = null;
        }
    }

    private _onFloorTouchMove(e: EventTouch): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._dragUid) return;
        const loc = e.getUILocation();
        const ut = this._gridRoot.getComponent(UITransform);
        if (!ut) return;
        const local = ut.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));

        if (!this._isDragging && Math.hypot(local.x - this._dragStartLocal.x, local.y - this._dragStartLocal.y) > 8) {
            this._isDragging = true;
            this._placingFurnId = null;
            this._selectedUid = this._dragUid;
            const item = app.saveData.indoor.furniture.find((f) => f.uid === this._dragUid);
            if (item) {
                const { key, w, h, scaleX } = this._resolveArtAndScale(item.furnitureId, this._getRot(item));
                this._dragGhost.removeAllChildren();
                this._dragGhost.active = true;
                this._dragGhost.setScale(scaleX * 1.06, 1.06, 1);
                this._dragGhost.angle = item.angleDeg ?? 0;
                ArtLoader.applySprite(this._dragGhost, key, w, h);
                this._dragGhost.setSiblingIndex(this._roomView.children.length - 1);
            }
        }

        if (this._isDragging) {
            this._dragGhost.setPosition(local.x, local.y - 82, 0);
            const hit = this._touchToCell(e);
            this._hoverCell = hit ? { gx: hit.gx, gy: hit.gy } : null;
            this._drawDragHover();
        }
    }

    private _drawDragHover(): void {
        const g = this._dragHoverGfx;
        g.clear();
        const app = GameApp.inst;
        if (!this._isDragging || !this._hoverCell || !app?.ready) return;

        const { gx, gy } = this._hoverCell;
        const occupied = app.saveData.indoor.furniture.some((f) => f.gx === gx && f.gy === gy && f.uid !== this._dragUid);
        const startX = -((GRID_COLS - 1) * CELL_W) / 2;
        const startY = ((GRID_ROWS - 1) * CELL_H) / 2;
        const cx = startX + gx * CELL_W;
        const cy = startY - gy * CELL_H;

        g.fillColor = occupied ? new Color(224, 82, 62, 110) : new Color(92, 232, 198, 120);
        g.strokeColor = occupied ? new Color(240, 96, 76, 235) : new Color(246, 224, 152, 240);
        g.lineWidth = 2.4;
        g.roundRect(cx - (CELL_W - 8) / 2, cy - (CELL_H - 6) / 2, CELL_W - 8, CELL_H - 6, 7);
        g.fill();
        g.stroke();
    }

    private _onFloorTouchEnd(e: EventTouch): void {
        const app = GameApp.inst;
        if (!app?.ready || this._bagModal.active) return;

        if (this._isDragging && this._dragUid) {
            const dragItem = app.saveData.indoor.furniture.find((f) => f.uid === this._dragUid);
            const targetCell = this._hoverCell;
            this._isDragging = false;
            this._dragGhost.active = false;
            this._dragHoverGfx.clear();

            if (dragItem && targetCell) {
                const occupied = app.saveData.indoor.furniture.some(
                    (f) => f.gx === targetCell.gx && f.gy === targetCell.gy && f.uid !== dragItem.uid
                );
                if (!occupied && (dragItem.gx !== targetCell.gx || dragItem.gy !== targetCell.gy)) {
                    dragItem.gx = targetCell.gx;
                    dragItem.gy = targetCell.gy;
                    app.persist('indoor_drag_move');
                    AudioManager.inst.playSfx('harvest');
                    const def = FURNITURE_CATALOG.find((c) => c.id === dragItem.furnitureId);
                    this._msgLbl.string = `已将「${def?.name ?? '摆件'}」拖拽摆放至新位置`;
                }
            }
            this._dragUid = null;
            this._hoverCell = null;
            this._refreshRoomView();
            return;
        }

        // 未发生拖拽 → 当作普通点击处理
        this._dragUid = null;
        this._dragGhost.active = false;
        this._dragHoverGfx.clear();
        const hit = this._touchToCell(e);
        if (hit) this._onCellTap(hit.gx, hit.gy);
    }

    private _buildBagModal(): void {
        this._bagModal = this._uiNode('DecorBagModal', this._roomView);
        this._bagModal.addComponent(UITransform).setContentSize(900, 640);

        const mask = this._bagModal.addComponent(Graphics);
        mask.fillColor = new Color(24, 20, 16, 155);
        mask.roundRect(-450, -320, 900, 640, 18);
        mask.fill();

        const card = this._uiNode('BagCard', this._bagModal);
        card.addComponent(UITransform).setContentSize(640, 440);
        const cg = card.addComponent(Graphics);
        cg.fillColor = new Color(248, 240, 222, 255);
        cg.strokeColor = new Color(132, 92, 58, 255);
        cg.lineWidth = 3.5;
        cg.roundRect(-320, -220, 640, 440, 16);
        cg.fill();
        cg.stroke();

        const title = this._uiNode('BagTitle', card).addComponent(Label);
        title.node.setPosition(-120, 182, 0);
        title.string = '装扮背包 · 点选摆件放入雅居';
        title.fontSize = 20;
        title.color = new Color(46, 36, 28, 255);

        const closeBag = this._makeBtn('关闭背包', 110, 36, new Color(138, 92, 62, 245), () => {
            this._bagModal.active = false;
        });
        closeBag.parent = card;
        closeBag.setPosition(236, 182, 0);

        this._bagGrid = this._uiNode('BagGrid', card);
        this._bagGrid.setPosition(0, -14, 0);

        this._bagModal.active = false;
    }

    private _openBagModal(): void {
        this._selectedUid = null;
        this._actionBar.active = false;
        this._rebuildBagGrid();
        this._bagModal.active = true;
        this._bagModal.setSiblingIndex(this._roomView.children.length - 1);
    }

    private _rebuildBagGrid(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._bagGrid.removeAllChildren();

        const owned = FURNITURE_CATALOG.filter((f) => (app.saveData.inventory[f.id] ?? 0) > 0);
        if (owned.length === 0) {
            const tip = this._uiNode('EmptyTip', this._bagGrid).addComponent(Label);
            tip.string = '背包里暂时没有闲置摆件\n可去南岸码头找阿棠选购国风家具，或点击房间里的摆件收进背包';
            tip.fontSize = 16;
            tip.lineHeight = 24;
            tip.color = new Color(118, 92, 68, 255);
            return;
        }

        const cols = 3;
        const cardW = 180;
        const cardH = 148;
        const gapX = 18;
        const gapY = 18;

        owned.forEach((f, idx) => {
            const count = app.saveData.inventory[f.id] ?? 0;
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const cx = (col - 1) * (cardW + gapX);
            const cy = 78 - row * (cardH + gapY);

            const itemCard = this._uiNode(`BagItem_${f.id}`, this._bagGrid);
            itemCard.addComponent(UITransform).setContentSize(cardW, cardH);
            itemCard.setPosition(cx, cy, 0);

            const g = itemCard.addComponent(Graphics);
            g.fillColor = new Color(240, 229, 206, 255);
            g.strokeColor = new Color(156, 118, 82, 235);
            g.lineWidth = 2;
            g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 12);
            g.fill();
            g.stroke();

            const icon = this._uiNode('Icon', itemCard);
            icon.setPosition(0, 18, 0);
            const [fw, fh] = FURN_ART_SIZE[f.id] ?? [72, 66];
            ArtLoader.applySprite(icon, f.id, fw * 0.92, fh * 0.92);

            const nameLbl = this._uiNode('Name', itemCard).addComponent(Label);
            nameLbl.node.setPosition(0, -34, 0);
            nameLbl.string = `${f.name} ×${count}`;
            nameLbl.fontSize = 14;
            nameLbl.color = new Color(42, 34, 26, 255);

            const subLbl = this._uiNode('Sub', itemCard).addComponent(Label);
            subLbl.node.setPosition(0, -54, 0);
            subLbl.string = `舒心 +${f.comfort} · 点击摆放`;
            subLbl.fontSize = 12;
            subLbl.color = new Color(46, 118, 102, 240);

            itemCard.on(Node.EventType.TOUCH_END, () => {
                AudioManager.inst.playSfx('tap');
                this._placingFurnId = f.id;
                this._selectedUid = null;
                this._bagModal.active = false;
                this._msgLbl.string = `摆放模式：点选木地板高亮空位放置「${f.name}」，摆完后可直接按住拖拽移动`;
                this._refreshRoomView();
            });
        });
    }

    private _buildKitchenView(): void {
        this._kitchenView = this._uiNode('KitchenFrame', this._panel);
        this._kitchenView.addComponent(UITransform).setContentSize(640, 560);

        const g = this._kitchenView.addComponent(Graphics);
        g.fillColor = new Color(248, 239, 220, 255);
        g.strokeColor = new Color(156, 98, 56, 255);
        g.lineWidth = 4;
        g.roundRect(-320, -280, 640, 560, 18);
        g.fill();
        g.stroke();
        ArtLoader.applySlicedSprite(this._kitchenView, 'ui_panel_paper', 656, 576, () => { g.clear(); });

        g.fillColor = new Color(196, 102, 54, 42);
        g.roundRect(-296, 178, 592, 82, 12);
        g.fill();

        const title = this._uiNode('KTitle', this._kitchenView).addComponent(Label);
        title.node.setPosition(-96, 232, 0);
        title.string = '室外灶棚 · 暖火灵膳';
        title.fontSize = 24;
        title.color = new Color(56, 36, 24, 255);

        const stockNode = this._uiNode('KStock', this._kitchenView);
        stockNode.setPosition(-70, 196, 0);
        this._kStockLbl = stockNode.addComponent(Label);
        this._kStockLbl.fontSize = 15;
        this._kStockLbl.color = new Color(128, 72, 38, 255);

        const closeBtn = this._makeBtn('离开灶棚', 118, 44, new Color(148, 88, 62, 245), () => this.close());
        closeBtn.parent = this._kitchenView;
        closeBtn.setPosition(224, 218, 0);

        const msgNode = this._uiNode('KMsg', this._kitchenView);
        msgNode.setPosition(0, -258, 0);
        this._kMsgLbl = msgNode.addComponent(Label);
        this._kMsgLbl.fontSize = 14;
        this._kMsgLbl.color = new Color(36, 98, 76, 255);

        const recipes: { name: string; desc: string; art: string; fn: () => void }[] = [
            { name: '清炒青露菜', desc: '青露菜×1 → 农田灵气 +6', art: 'dish_spring_greens', fn: () => this._cookPlant('spring_greens', '清炒青露菜', 6) },
            { name: '寒溪鲜鱼汤', desc: '寒溪鱼×1 → 地牢移速与翻滚灵膳', art: 'dish_crucian_tofu', fn: () => this._cookSegmentFish('upstream_brook', 'dish_brook_soup', '寒溪鲜鱼汤') },
            { name: '荷塘秘制诱饵', desc: '荷塘鱼×1 → 封印防线诱敌鱼饵', art: 'fish_lotus_crucian', fn: () => this._cookSegmentFish('midstream_lotus', 'bait_lotus', '荷塘秘制诱饵') },
            { name: '油焖春笋', desc: '春笋×1 → 灵脉+10 · 陆伯最爱赠礼', art: 'dish_braised_bamboo', fn: () => this._cookRecipe32('dish_braised_bamboo') },
            { name: '蜜桃雪花酥', desc: '水蜜灵桃×1 → 灵脉+12 · 阿棠最爱', art: 'dish_peach_pastry', fn: () => this._cookRecipe32('dish_peach_pastry') },
            { name: '桃花酿', desc: '桃花瓣×2 → 灵脉+12 · 玄墨/江老最爱', art: 'dish_peach_wine', fn: () => this._cookRecipe32('dish_peach_wine') },
        ];

        recipes.forEach((r, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const btn = this._makeBtn('', 284, 52, new Color(62, 126, 102, 245), r.fn);
            btn.parent = this._kitchenView;
            btn.setPosition(col === 0 ? -148 : 148, 140 - row * 58, 0);
            const ico = this._uiNode('DishIco', btn);
            ico.setPosition(-116, 0, 0);
            ArtLoader.applySprite(ico, r.art, 40, 40);
            const lbl = btn.getChildByName('Lbl')?.getComponent(Label);
            if (lbl) {
                lbl.node.setPosition(22, 0, 0);
                lbl.node.getComponent(UITransform)?.setContentSize(218, 44);
                lbl.overflow = Label.Overflow.SHRINK;
                lbl.string = `${r.name}\n${r.desc}`;
                lbl.fontSize = 12;
                lbl.lineHeight = 16;
            }
        });
    }

    private _makeBtn(text: string, w: number, h: number, color: Color, onTap: () => void): Node {
        const n = new Node(`Btn_${text.slice(0, 6)}`);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = color;
        g.roundRect(-w / 2, -h / 2, w, h, 10);
        g.fill();
        const l = this._uiNode('Lbl', n).addComponent(Label);
        l.string = text;
        l.fontSize = 14;
        l.lineHeight = 19;
        l.color = Color.WHITE;
        n.on(Node.EventType.TOUCH_END, onTap);
        return n;
    }

    public open(onToast?: (msg: string) => void, focusMode: 'room' | 'kitchen' = 'room'): void {
        this._onToast = onToast ?? null;
        this._open = true;
        this._panel.active = true;
        this._panel.setSiblingIndex(this.node.children.length - 1);
        this._placingFurnId = null;
        this._selectedUid = null;
        this._dragUid = null;
        this._isDragging = false;
        this._dragGhost.active = false;
        this._dragHoverGfx.clear();
        this._bagModal.active = false;
        this._actionBar.active = false;

        this._roomView.active = focusMode === 'room';
        this._kitchenView.active = focusMode === 'kitchen';

        if (focusMode === 'kitchen') {
            this._kMsgLbl.string = '炉火正旺，点选上方食谱即可开火下厨';
            this._refreshKitchenStock();
        } else {
            this._msgLbl.string = '按住任意摆件可直接拖拽移动；轻点摆件可 360° 多角度旋转、切换正侧面或收进背包';
            this._refreshRoomView();
        }
    }

    public close(): void {
        this._open = false;
        this._panel.active = false;
        this._bagModal.active = false;
        this._dragGhost.active = false;
        this._dragHoverGfx.clear();
    }

    private _clearSelection(): void {
        this._selectedUid = null;
        this._placingFurnId = null;
        this._actionBar.active = false;
        this._msgLbl.string = '按住任意摆件可直接拖拽移动；轻点摆件可 360° 多角度旋转、切换正侧面或收进背包';
        this._refreshRoomView();
    }

    private _stepAngle(deltaDeg: number): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._selectedUid) return;
        const item = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
        if (!item) return;
        const next = (((item.angleDeg ?? 0) + deltaDeg) % 360 + 360) % 360;
        item.angleDeg = next;
        app.persist('indoor_angle');
        AudioManager.inst.playSfx('tap');
        const def = FURNITURE_CATALOG.find((c) => c.id === item.furnitureId);
        this._msgLbl.string = `已将「${def?.name ?? '摆件'}」旋转至 ${next}°（支持 360° 多角度微调）`;
        this._refreshRoomView();
    }

    private _rotateSelected(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._selectedUid) return;
        const item = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
        if (!item) return;
        const nextRot = ((this._getRot(item) + 1) % 4) as 0 | 1 | 2 | 3;
        item.rot = nextRot;
        item.flipX = nextRot === 2 || nextRot === 3;
        app.persist('indoor_rotate');
        AudioManager.inst.playSfx('tap');
        const def = FURNITURE_CATALOG.find((c) => c.id === item.furnitureId);
        this._msgLbl.string = `已将「${def?.name ?? '摆件'}」旋转至：${DIR_LABELS[nextRot]}`;
        this._refreshRoomView();
    }

    private _storeSelected(): void {
        const app = GameApp.inst;
        if (!app?.ready || !this._selectedUid) return;
        const idx = app.saveData.indoor.furniture.findIndex((f) => f.uid === this._selectedUid);
        if (idx < 0) return;
        const item = app.saveData.indoor.furniture[idx];
        app.saveData.indoor.furniture.splice(idx, 1);
        app.addItem(item.furnitureId, 1);
        app.persist('indoor_remove');
        AudioManager.inst.playSfx('tap');
        const def = FURNITURE_CATALOG.find((c) => c.id === item.furnitureId);
        this._selectedUid = null;
        this._actionBar.active = false;
        this._msgLbl.string = `已将「${def?.name ?? '摆件'}」收进装扮背包`;
        this._refreshRoomView();
    }

    private _refreshKitchenStock(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const greens = app.saveData.inventory['spring_greens'] ?? 0;
        const bamboo = app.saveData.inventory['spring_bamboo_shoot'] ?? 0;
        const peach = app.saveData.inventory['spirit_peach'] ?? 0;
        const blossom = app.saveData.inventory['peach_blossom'] ?? 0;
        let fishTotal = 0;
        for (const key of Object.keys(app.saveData.inventory)) {
            const cnt = app.saveData.inventory[key] ?? 0;
            if (cnt > 0 && DataManager.inst.getFish(key)) fishTotal += cnt;
        }
        const qiVal = SpiritQiSystem.inst.getValue();
        this._kStockLbl.string = `库存：青露菜×${greens} · 鲜鱼×${fishTotal} · 春笋×${bamboo} · 灵桃×${peach} · 桃花×${blossom} · 灵脉${qiVal}`;
    }

    private _refreshRoomView(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        let comfort = 0;
        for (const f of app.saveData.indoor.furniture) {
            const def = FURNITURE_CATALOG.find((c) => c.id === f.furnitureId);
            if (def) comfort += def.comfort;
        }
        app.saveData.indoor.comfortScore = comfort;
        const blessing = comfort >= 25 ? '已激活晨起祝福' : '舒心25激活祝福';
        this._headerLbl.string = `主角雅居 · 舒心度 ${comfort}（${blessing}）`;

        let totalBag = 0;
        for (const f of FURNITURE_CATALOG) totalBag += app.saveData.inventory[f.id] ?? 0;
        this._bagBtnLbl.string = totalBag > 0 ? `装扮背包(${totalBag})` : '装扮背包';

        if (this._selectedUid) {
            const sel = app.saveData.indoor.furniture.find((f) => f.uid === this._selectedUid);
            if (sel) {
                const def = FURNITURE_CATALOG.find((c) => c.id === sel.furnitureId);
                this._actionTitleLbl.string = `${def?.name ?? '摆件'} ${sel.angleDeg ?? 0}°`;
                this._actionBar.active = true;
            } else {
                this._selectedUid = null;
                this._actionBar.active = false;
            }
        } else {
            this._actionBar.active = false;
        }

        this._rebuildGrid();
    }

    private _rebuildGrid(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._gridRoot.removeAllChildren();

        const startX = -((GRID_COLS - 1) * CELL_W) / 2;
        const startY = ((GRID_ROWS - 1) * CELL_H) / 2;
        const showDropGuides = !!this._placingFurnId;

        for (let gy = 0; gy < GRID_ROWS; gy++) {
            for (let gx = 0; gx < GRID_COLS; gx++) {
                const cell = this._uiNode(`Cell_${gx}_${gy}`, this._gridRoot);
                cell.setPosition(startX + gx * CELL_W, startY - gy * CELL_H, 0);

                const placed = app.saveData.indoor.furniture.find((f) => f.gx === gx && f.gy === gy);
                const def = placed ? FURNITURE_CATALOG.find((c) => c.id === placed.furnitureId) : null;
                const isSelected = !!placed && placed.uid === this._selectedUid;

                const g = cell.addComponent(Graphics);
                if (showDropGuides && !def) {
                    g.fillColor = new Color(255, 248, 224, 62);
                    g.strokeColor = new Color(246, 224, 162, 145);
                    g.lineWidth = 1.5;
                    g.roundRect(-(CELL_W - 10) / 2, -(CELL_H - 8) / 2, CELL_W - 10, CELL_H - 8, 6);
                    g.fill();
                    g.stroke();
                }

                if (def && placed) {
                    if (isSelected) {
                        g.strokeColor = new Color(92, 232, 212, 240);
                        g.fillColor = new Color(92, 232, 212, 55);
                        g.lineWidth = 2.6;
                        g.ellipse(0, -10, 38, 15);
                        g.fill();
                        g.stroke();
                    }
                    g.fillColor = new Color(56, 32, 14, 78);
                    g.ellipse(0, -10, 32, 11);
                    g.fill();

                    const { key, w, h, scaleX } = this._resolveArtAndScale(def.id, this._getRot(placed));
                    const artHolder = this._uiNode('FurnArt', cell);
                    artHolder.setPosition(0, 18, 0);
                    artHolder.setScale(scaleX, 1, 1);
                    artHolder.angle = placed.angleDeg ?? 0;
                    ArtLoader.applySprite(artHolder, key, w, h);
                }
            }
        }
    }

    private _onCellTap(gx: number, gy: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const existing = app.saveData.indoor.furniture.find((f) => f.gx === gx && f.gy === gy);

        if (existing) {
            this._placingFurnId = null;
            this._selectedUid = existing.uid === this._selectedUid ? null : existing.uid;
            AudioManager.inst.playSfx('tap');
            const def = FURNITURE_CATALOG.find((c) => c.id === existing.furnitureId);
            this._msgLbl.string = this._selectedUid
                ? `已选中「${def?.name ?? '摆件'}」：可直接按住拖拽换位，或在下方 4 朝向旋转/收起`
                : '已取消选中';
            this._refreshRoomView();
            return;
        }

        if (this._placingFurnId) {
            if ((app.saveData.inventory[this._placingFurnId] ?? 0) <= 0) {
                this._placingFurnId = null;
                this._msgLbl.string = '该摆件已摆完，可点右上角「装扮背包」继续挑选';
                this._refreshRoomView();
                return;
            }
            const uid = `f_${Date.now()}_${gx}_${gy}`;
            app.addItem(this._placingFurnId, -1);
            app.saveData.indoor.furniture.push({
                uid,
                furnitureId: this._placingFurnId,
                gx,
                gy,
                rot: 0,
            });
            app.persist('indoor_place');
            AudioManager.inst.playSfx('harvest');

            const left = app.saveData.inventory[this._placingFurnId] ?? 0;
            const placedDef = FURNITURE_CATALOG.find((c) => c.id === this._placingFurnId);
            if (left <= 0) {
                this._placingFurnId = null;
                this._selectedUid = uid;
                this._msgLbl.string = `「${placedDef?.name ?? '摆件'}」摆放完成！可按住拖拽或在下方 4 朝向旋转`;
            } else {
                this._msgLbl.string = `摆放成功！背包还剩 ${left} 件「${placedDef?.name ?? ''}」，可继续点击空位摆放`;
            }
            this._refreshRoomView();
            return;
        }

        if (this._selectedUid) {
            this._clearSelection();
        }
    }

    private _cookPlant(plantId: string, dishName: string, auraGain: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        if ((app.saveData.inventory[plantId] ?? 0) <= 0) {
            this._kMsgLbl.string = '食材不足：需要先收获「青露菜」×1';
            return;
        }
        app.addItem(plantId, -1);
        SpiritQiSystem.inst.addQi(auraGain, 'cook_plant');
        app.persist('cook_plant');
        this._kMsgLbl.string = `烹成【${dishName}】并享用，农田灵气 +${auraGain}！`;
        this._refreshKitchenStock();
    }

    private _cookSegmentFish(segment: 'upstream_brook' | 'midstream_lotus' | 'downstream_estuary', outItemId: string, dishName: string): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const pool = DataManager.inst.queryFishPool(segment, 'spring', 'sunny', 'lichun');
        let matchedFishId: string | null = null;
        for (const key of Object.keys(app.saveData.inventory)) {
            if ((app.saveData.inventory[key] ?? 0) <= 0) continue;
            const f = DataManager.inst.getFish(key);
            if (f && f.riverSegments.includes(segment)) {
                matchedFishId = f.id;
                break;
            }
        }
        if (!matchedFishId) {
            this._kMsgLbl.string = `食材不足：请先去对应水域钓起一条鲜鱼（如 ${pool[0]?.name ?? '河鱼'}）`;
            return;
        }
        app.addItem(matchedFishId, -1);
        app.addItem(outItemId, 1);
        app.persist('cook_fish');
        this._kMsgLbl.string = `烹制成功！获得【${dishName}】×1，已存入背包备用`;
        this._refreshKitchenStock();
    }

    private _sleep(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.endDayAndSave();
        const comfort = app.saveData.indoor.comfortScore;
        const msg = comfort >= 25 ? '一夜安眠！晨起舒心祝福已生效（钓鱼绿色浮标加宽）' : '一夜安眠，新的一天开始了！';
        this._onToast?.(msg);
        this.close();
    }

    private _buildGrandBanquet32Bar(): void {
        // V13：32 道中华全席分类烹制快捷栏（零重叠排版 + 每道菜品独立手绘图标！）
        const bar = this._uiNode('GrandBanquet32', this._kitchenView);
        bar.setPosition(0, -170, 0);
        const groups: { id: 'home' | 'eight_cuisines' | 'fish_feast' | 'festival'; label: string }[] = [
            { id: 'home', label: '家常8道' },
            { id: 'eight_cuisines', label: '八大菜系8道' },
            { id: 'fish_feast', label: '江河鱼鲜8道' },
            { id: 'festival', label: '节气佳节8道' },
        ];
        groups.forEach((g, idx) => {
            const btn = this._makeBtn(g.label, 134, 32, new Color(56, 126, 98, 245), () => {
                this._kRecipeGroup = g.id;
                this._refreshGrandBanquetList();
            });
            btn.parent = bar;
            btn.setPosition(-213 + idx * 142, 74, 0);
        });
        this._kRecipeListNode = this._uiNode('BanquetList', bar);
        this._refreshGrandBanquetList();
    }

    private _refreshGrandBanquetList(): void {
        if (!this._kRecipeListNode) return;
        this._kRecipeListNode.removeAllChildren();
        const recipes = DataManager.inst.getAllRecipes().filter((r) => r.group === this._kRecipeGroup);
        recipes.slice(0, 8).forEach((r, idx) => {
            const col = idx % 4;
            const row = Math.floor(idx / 4);
            const b = this._makeBtn('', 144, 44, new Color(192, 110, 52, 244), () => {
                this._cookRecipe32(r.id);
            });
            b.parent = this._kRecipeListNode;
            b.setPosition(-225 + col * 150, 24 - row * 50, 0);
            const ico = this._uiNode('DishIco', b);
            ico.setPosition(-48, 0, 0);
            ArtLoader.applySprite(ico, r.id, 34, 34);
            const lbl = b.getChildByName('Lbl')?.getComponent(Label);
            if (lbl) {
                lbl.node.setPosition(18, 0, 0);
                lbl.string = r.name;
                lbl.fontSize = 12;
                lbl.overflow = Label.Overflow.SHRINK;
                lbl.node.getComponent(UITransform)?.setContentSize(96, 36);
            }
        });
    }

    private _cookRecipe32(recipeId: string): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const r = DataManager.inst.getAllRecipes().find((x) => x.id === recipeId);
        if (!r) return;
        const GROVE_ITEM_NAMES: Record<string, string> = {
            spring_bamboo_shoot: '春笋',
            winter_bamboo_shoot: '冬笋',
            bamboo_leaf: '清露竹叶',
            peach_blossom: '桃花瓣',
            spirit_peach: '水蜜灵桃',
            immortal_peach: '千年蟠桃',
        };
        for (const ing of r.ingredients) {
            if ((app.saveData.inventory[ing.itemId] ?? 0) < ing.count) {
                const name = GROVE_ITEM_NAMES[ing.itemId] ?? DataManager.inst.getPlant(ing.itemId)?.name ?? DataManager.inst.getFish(ing.itemId)?.name ?? ing.itemId;
                this._kMsgLbl.string = `食材不足：烹制【${r.name}】需要 ${name}×${ing.count}`;
                return;
            }
        }
        for (const ing of r.ingredients) app.addItem(ing.itemId, -ing.count);
        app.addItem(r.id, 1);
        SpiritQiSystem.inst.addQi(r.qiGain, `cook_${r.id}`);
        CodexSystem.inst.unlock('recipes', r.id, 1);
        app.persist(`cook_${r.id}`);
        this._kMsgLbl.string = `✦ 烹成中华全席【${r.name}】！${r.buffDesc}（已点亮食谱志）`;
        this._refreshKitchenStock();
    }

}
