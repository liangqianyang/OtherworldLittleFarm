/**
 * 《异界小农场 2.0》（V12 宣纸青竹清新绘本风）：常驻「万物图鉴」六大分册统一弹窗（CodexOverlay）
 */
import { _decorator, Color, Component, Graphics, Label, Layers, Node, Sprite, UITransform } from 'cc';
import type { CodexCategoryId } from '../core/GameTypes';
import { CodexSystem, CodexDisplayItem, CODEX_MILESTONES } from '../core/CodexSystem';
import { AudioManager } from '../core/AudioManager';
import { sizeFullScreenMask } from '../core/ScreenLayout';
import { ArtLoader } from '../core/ArtLoader';

const { ccclass } = _decorator;
type FilterMode = 'all' | 'unlocked' | 'locked';

const CATEGORY_TABS: { id: CodexCategoryId; label: string }[] = [
    { id: 'plants', label: '灵植志' },
    { id: 'fish', label: '鱼鲜志' },
    { id: 'weapons', label: '神兵录' },
    { id: 'recipes', label: '食谱志' },
    { id: 'bosses', label: '妖魔榜' },
    { id: 'decor', label: '雅居志' },
    { id: 'tools', label: '农宝志' },
];

@ccclass('CodexOverlay')
export class CodexOverlay extends Component {
    private static _inst: CodexOverlay | null = null;
    private _root!: Node;
    private _contentLayer!: Node;
    private _isOpen = false;
    private _activeTab: CodexCategoryId = 'plants';
    private _filter: FilterMode = 'all';
    private _page = 0;
    private _onToast?: (msg: string) => void;

    public static get inst(): CodexOverlay | null { return this._inst; }
    public get isOpen(): boolean { return this._isOpen; }

    private _built = false;

    protected onLoad(): void {
        CodexOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._buildBase();
    }

    protected onDestroy(): void {
        if (CodexOverlay._inst === this) CodexOverlay._inst = null;
    }

    public open(initialTab: CodexCategoryId = 'plants', onToast?: (msg: string) => void): void {
        this._ensureBuilt();
        this._activeTab = initialTab;
        this._filter = 'all';
        this._page = 0;
        this._onToast = onToast;
        this._isOpen = true;
        this._root.active = true;
        this._root.setSiblingIndex(this.node.children.length - 1);
        this._render();
    }

    public close(): void {
        this._isOpen = false;
        this._root.active = false;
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
        x: number,
        y: number,
        maxWidth?: number,
        maxHeight?: number,
        leftAlign = false
    ): Label {
        const n = this._uiNode('Lbl', parent);
        n.setPosition(x, y, 0);
        const lbl = n.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = fontSize;
        lbl.lineHeight = Math.round(fontSize * 1.32);
        lbl.color = color;
        if (leftAlign) lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        if (maxWidth) {
            lbl.overflow = maxHeight ? Label.Overflow.CLAMP : Label.Overflow.SHRINK;
            lbl.enableWrapText = !!maxHeight;
            n.getComponent(UITransform)?.setContentSize(maxWidth, maxHeight ?? Math.round(fontSize * 1.7));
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
        fontSize = 14,
        selected = false
    ): Node {
        const n = this._uiNode(name, parent);
        n.setPosition(x, y + (selected ? 2 : 0), 0);
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = fill;
        g.strokeColor = stroke;
        g.lineWidth = selected ? 3 : 2;
        g.roundRect(-w / 2, -h / 2, w, h, 9);
        g.fill();
        g.stroke();

        const isTabOrFilter = name.startsWith('Tab_') || name.startsWith('Filter_');
        const isWarm = fill.r > 165 && (!isTabOrFilter || selected);
        const isActiveGreen = !isWarm && ((isTabOrFilter && selected) || (!isTabOrFilter && fill.g > fill.r + 16));
        const slicedKey = isWarm ? 'ui_btn_apricot' : isActiveGreen ? 'ui_btn_bamboo' : 'ui_btn_sage';
        ArtLoader.applySlicedSprite(n, slicedKey, w, h, () => {
            g.clear();
            const sp = n.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp) {
                if (isTabOrFilter && !selected) sp.color = new Color(196, 206, 200, 210);
                else if (isActiveGreen) sp.color = new Color(118, 204, 158, 255);
                else if (isWarm) sp.color = new Color(246, 178, 122, 255);
                else sp.color = new Color(214, 224, 218, 235);
            }
            if (selected) {
                const hi = this._uiNode('SelBorder', n);
                const hg = hi.addComponent(Graphics);
                hg.strokeColor = new Color(218, 146, 36, 255);
                hg.lineWidth = 2.8;
                hg.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 9);
                hg.stroke();
            }
        });
        const txtCol = isWarm
            ? new Color(72, 26, 10, 255)
            : isActiveGreen
                ? new Color(16, 56, 38, 255)
                : new Color(76, 92, 86, 240);
        this._addLabel(n, text, fontSize, txtCol, 0, 0);
        n.on(Node.EventType.TOUCH_START, () => { n.setScale(0.95, 0.95, 1); });
        n.on(Node.EventType.TOUCH_CANCEL, () => { n.setScale(1, 1, 1); });
        n.on(Node.EventType.TOUCH_END, () => { n.setScale(1, 1, 1); AudioManager.inst.playSfx('tap'); onTap(); });
        return n;
    }

    private _buildBase(): void {
        this._root = this._uiNode('CodexOverlayRoot', this.node);
        sizeFullScreenMask(this._root);
        const mask = this._uiNode('Mask', this._root);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(18, 30, 26, 185);
        sizeFullScreenMask(mask, mg);
        mask.on(Node.EventType.TOUCH_START, () => {});

        // V12 清新宣纸青竹卷轴底框（零变形、柔和舒眼）
        const frame = this._uiNode('PanelFrame', this._root);
        const fg = frame.addComponent(Graphics);
        fg.fillColor = new Color(247, 242, 229, 254);
        fg.strokeColor = new Color(82, 134, 112, 255);
        fg.lineWidth = 4;
        fg.roundRect(-560, -320, 1120, 640, 18);
        fg.fill();
        fg.stroke();
        fg.strokeColor = new Color(196, 178, 138, 175);
        fg.lineWidth = 1.5;
        fg.roundRect(-548, -308, 1096, 616, 14);
        fg.stroke();
        ArtLoader.applySlicedSprite(frame, 'ui_panel_paper', 1136, 654, () => { fg.clear(); });

        this._contentLayer = this._uiNode('ContentLayer', this._root);
        this._root.active = false;
    }

    private _render(): void {
        this._contentLayer.removeAllChildren();
        const prog = CodexSystem.inst.getOverallProgress();
        this._addLabel(this._contentLayer, `万物图鉴 · 总收集度 ${prog.unlocked}/${prog.total} (${prog.percent}%)`, 23, new Color(32, 74, 58, 255), -230, 282);

        const claimable = CodexSystem.inst.getClaimableRedDotCount();
        if (claimable > 0) {
            this._makeButton(this._contentLayer, 'ClaimAllBtn', 110, 282, 168, 38, `✦ 一键全领 (${claimable})`,
                new Color(42, 134, 96, 252), new Color(252, 232, 148, 255),
                () => { const res = CodexSystem.inst.claimAllRewards(); this._onToast?.(res.message); this._render(); }, 14);
        }
        const nextM = CODEX_MILESTONES.find((m) => prog.percent >= m.percent);
        this._makeButton(this._contentLayer, 'MilestoneBtn', 306, 282, 200, 38, nextM ? '领取收集里程碑赏' : '里程碑(下档15%)',
            new Color(198, 118, 52, 250), new Color(246, 218, 152, 255),
            () => { const res = CodexSystem.inst.claimNextMilestone(); this._onToast?.(res.message); this._render(); }, 14);
        this._makeButton(this._contentLayer, 'CloseBtn', 492, 282, 86, 38, '关闭',
            new Color(168, 76, 62, 245), new Color(240, 198, 176, 255), () => this.close(), 14);

        CATEGORY_TABS.forEach((tab, idx) => {
            const list = CodexSystem.inst.getCategoryItems(tab.id);
            const uCnt = list.filter((i) => i.state === 'unlocked').length;
            const active = this._activeTab === tab.id;
            this._makeButton(this._contentLayer, `Tab_${tab.id}`, -456 + idx * 152, 228, 144, 38, `${tab.label} ${uCnt}/${list.length}`,
                active ? new Color(54, 136, 104, 252) : new Color(132, 148, 138, 235),
                active ? new Color(238, 212, 138, 255) : new Color(188, 194, 180, 220),
                () => { this._activeTab = tab.id; this._page = 0; this._render(); }, 13, active);
        });

        const filters: { id: FilterMode; label: string }[] = [
            { id: 'all', label: '全部' }, { id: 'unlocked', label: '已解锁' }, { id: 'locked', label: '未解锁剪影' },
        ];
        filters.forEach((f, idx) => {
            const active = this._filter === f.id;
            this._makeButton(this._contentLayer, `Filter_${f.id}`, -442 + idx * 124, 182, 114, 30, f.label,
                active ? new Color(204, 116, 56, 250) : new Color(152, 148, 134, 225),
                active ? new Color(248, 226, 162, 255) : new Color(196, 190, 174, 210),
                () => { this._filter = f.id; this._page = 0; this._render(); }, 13, active);
        });

        let items = CodexSystem.inst.getCategoryItems(this._activeTab);
        if (this._filter === 'unlocked') items = items.filter((i) => i.state === 'unlocked');
        else if (this._filter === 'locked') items = items.filter((i) => i.state !== 'unlocked');

        const pageSize = 6;
        const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
        this._page = Math.max(0, Math.min(totalPages - 1, this._page));
        const slice = items.slice(this._page * pageSize, (this._page + 1) * pageSize);

        if (slice.length === 0) {
            this._addLabel(this._contentLayer, '当前筛选下暂无条目', 18, new Color(102, 108, 98, 255), 0, 0);
        } else {
            slice.forEach((item, idx) => {
                const col = idx % 3;
                const row = Math.floor(idx / 3);
                this._renderCard(item, (col - 1) * 360, 52 - row * 210, 342, 192);
            });
        }

        this._makeButton(this._contentLayer, 'PrevPage', -140, -282, 116, 36, '◀ 上一页',
            new Color(66, 126, 102, 245), new Color(208, 222, 198, 235),
            () => { if (this._page > 0) { this._page -= 1; this._render(); } }, 14);
        this._addLabel(this._contentLayer, `第 ${this._page + 1} / ${totalPages} 页（共 ${items.length} 条）`, 15, new Color(48, 76, 64, 255), 0, -282);
        this._makeButton(this._contentLayer, 'NextPage', 140, -282, 116, 36, '下一页 ▶',
            new Color(66, 126, 102, 245), new Color(208, 222, 198, 235),
            () => { if (this._page < totalPages - 1) { this._page += 1; this._render(); } }, 14);
    }

    private _renderCard(item: CodexDisplayItem, cx: number, cy: number, w: number, h: number): void {
        const unlocked = item.state === 'unlocked';
        const card = this._uiNode(`Card_${item.id}`, this._contentLayer);
        card.setPosition(cx, cy, 0);
        card.addComponent(UITransform).setContentSize(w, h);
        const g = card.addComponent(Graphics);
        // 清新素雅宣纸卡片，文字高对比零重影！
        g.fillColor = unlocked ? new Color(255, 252, 242, 255) : new Color(224, 228, 220, 245);
        g.strokeColor = unlocked ? new Color(92, 152, 122, 245) : new Color(164, 174, 166, 225);
        g.lineWidth = unlocked ? 2.4 : 1.6;
        g.roundRect(-w / 2, -h / 2, w, h, 12);
        g.fill();
        g.stroke();
        ArtLoader.applySlicedSprite(card, 'ui_card_paper', w, h, () => {
            g.clear();
            const sp = card.getChildByName('ArtSprite')?.getComponent(Sprite);
            if (sp && !unlocked) sp.color = new Color(214, 220, 214, 245);
        });

        // 左侧固定 64x64 图标槽（与右侧文字彻底隔离，零遮挡！）
        const hasIcon = !!item.artKey;
        if (hasIcon) {
            g.fillColor = unlocked ? new Color(238, 244, 234, 255) : new Color(202, 210, 204, 255);
            g.strokeColor = new Color(172, 196, 180, 220);
            g.lineWidth = 1.4;
            g.roundRect(-w / 2 + 12, 8, 66, 66, 10);
            g.fill();
            g.stroke();

            const ico = this._uiNode('ItemArt', card);
            ico.setPosition(-w / 2 + 45, 41, 0);
            const iw = item.category === 'weapons' ? 58 : 56;
            const ih = item.category === 'weapons' ? 42 : 56;
            ArtLoader.applySprite(ico, item.artKey!, iw, ih, () => {
                const sp = ico.getChildByName('ArtSprite')?.getComponent(Sprite);
                if (sp && !unlocked) sp.color = new Color(48, 56, 54, 170);
            });
        }

        const headerX = hasIcon ? 36 : 0;
        const headerW = hasIcon ? (w - 98) : (w - 24);
        this._addLabel(card, `${unlocked ? '✦ ' : '❖ [剪影] '}${item.name}`, 16, unlocked ? new Color(26, 68, 52, 255) : new Color(88, 98, 94, 245), headerX, 62, headerW, undefined, hasIcon);
        this._addLabel(card, `${item.tierLabel}${unlocked ? ` · 累计 ${item.count}` : ' · 未解锁'}`, 12, unlocked ? new Color(168, 92, 34, 255) : new Color(118, 126, 120, 235), headerX, 34, headerW, undefined, hasIcon);
        this._addLabel(card, unlocked ? item.detail : `获取线索：${item.clue}`, 12, unlocked ? new Color(54, 68, 62, 255) : new Color(102, 112, 106, 235), 0, -18, w - 26, 44, true);

        if (unlocked && !item.claimedReward) {
            this._makeButton(card, `Claim_${item.id}`, 0, -68, 196, 32, `首解领赏 +${item.rewardGold}金 +${item.rewardQi}灵`,
                new Color(204, 108, 48, 250), new Color(250, 224, 152, 255),
                () => { const res = CodexSystem.inst.claimEntryReward(item.category, item.id); this._onToast?.(res.message); this._render(); }, 12);
        } else {
            this._addLabel(card, unlocked ? '✓ 首解奖励已领' : '解锁后可领首解金灵赏', 12, unlocked ? new Color(48, 132, 94, 245) : new Color(128, 138, 132, 225), 0, -68);
        }
    }
}
