/**
 * 《异界小农场 2.0》V1.2：国风手绘商铺货架与 NPC 对话浮层（告别平铺纯色文字按钮）
 * - 顶部：NPC 手绘立绘头像 + 卷轴对白 + 实时金币显示。
 * - 陆伯商铺：分「灵植种子」「农具与灵宠」双页签，以手绘商品卡片货架展示（带真实手绘缩略图、效果与价格）。
 * - 阿棠商铺：以 2×2 手绘家具卡片货架展示国风摆件（购买后自动进入雅居「装扮背包」）。
 */

import { _decorator, Color, Component, Graphics, Label, Layers, Node, UITransform } from 'cc';
import { DataManager } from '../core/DataManager';
import { GameApp } from '../app/GameApp';
import { FURNITURE_CATALOG } from './IndoorOverlay';
import { ArtLoader } from '../core/ArtLoader';
import { AudioManager } from '../core/AudioManager';
import { sizeFullScreenMask } from '../core/ScreenLayout';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';

const { ccclass } = _decorator;

export type NpcId = 'lubo' | 'jianglao' | 'xuanmo' | 'atang';

interface GiftableDef {
    itemId: string;
    name: string;
    artKey: string;
    favNpcs: NpcId[];
}

const GIFT_CATALOG: readonly GiftableDef[] = [
    { itemId: 'spring_bamboo_shoot', name: '春笋', artKey: 'prop_bamboo_shoot_spring', favNpcs: ['lubo'] },
    { itemId: 'winter_bamboo_shoot', name: '冬笋', artKey: 'crop_winter_bamboo_shoot', favNpcs: ['lubo', 'jianglao', 'xuanmo'] },
    { itemId: 'peach_blossom', name: '桃花瓣', artKey: 'item_peach_blossom', favNpcs: ['atang'] },
    { itemId: 'spirit_peach', name: '水蜜灵桃', artKey: 'item_spirit_peach', favNpcs: ['atang', 'xuanmo'] },
    { itemId: 'immortal_peach', name: '千年蟠桃', artKey: 'item_spirit_peach', favNpcs: ['lubo', 'jianglao', 'xuanmo', 'atang'] },
    { itemId: 'dish_braised_bamboo', name: '油焖春笋', artKey: 'dish_braised_bamboo', favNpcs: ['lubo'] },
    { itemId: 'dish_peach_pastry', name: '蜜桃雪花酥', artKey: 'dish_peach_pastry', favNpcs: ['atang'] },
    { itemId: 'dish_peach_wine', name: '桃花酿', artKey: 'dish_peach_wine', favNpcs: ['jianglao', 'xuanmo'] },
];

interface ShopCardEntry {
    artKey: string;
    artW: number;
    artH: number;
    title: string;
    sub: string;
    priceText: string;
    disabled?: boolean;
    onBuy: () => void;
}

@ccclass('NpcDialogOverlay')
export class NpcDialogOverlay extends Component {
    private static _inst: NpcDialogOverlay | null = null;

    private _panel!: Node;
    private _portraitHolder!: Node;
    private _nameLbl!: Label;
    private _goldLbl!: Label;
    private _dialogLbl!: Label;
    private _tabBar!: Node;
    private _shelfGrid!: Node;

    private _open = false;
    private _currentNpc: NpcId = 'lubo';
    private _luboTab: 'seeds' | 'upgrades' | 'gift' = 'seeds';
    private _atangTab: 'shop' | 'gift' = 'shop';
    private _shelfPage = 0;
    private _onToast: ((msg: string) => void) | null = null;

    public static get inst(): NpcDialogOverlay | null {
        return this._inst;
    }

    public get isOpen(): boolean {
        return this._open;
    }

    private _built = false;

    protected onLoad(): void {
        NpcDialogOverlay._inst = this;
    }

    private _ensureBuilt(): void {
        if (this._built) return;
        this._built = true;
        this._buildUI();
        this._panel.active = false;
    }

    protected onDestroy(): void {
        if (NpcDialogOverlay._inst === this) NpcDialogOverlay._inst = null;
    }

    private _uiNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _buildUI(): void {
        this._panel = this._uiNode('NpcPanel', this.node);

        const mask = this._panel.addComponent(Graphics);
        mask.fillColor = new Color(18, 28, 26, 165);
        sizeFullScreenMask(this._panel, mask);

        const card = this._uiNode('ScrollDialog', this._panel);
        card.addComponent(UITransform).setContentSize(820, 520);
        const g = card.addComponent(Graphics);
        g.fillColor = new Color(248, 240, 222, 255);
        g.strokeColor = new Color(132, 92, 58, 255);
        g.lineWidth = 4;
        g.roundRect(-410, -260, 820, 520, 18);
        g.fill();
        g.stroke();

        // 顶部 NPC 头像与对白区底衬
        g.fillColor = new Color(236, 224, 198, 255);
        g.roundRect(-382, 108, 764, 126, 12);
        g.fill();

        // 头像圆框
        g.fillColor = new Color(250, 245, 232, 255);
        g.strokeColor = new Color(156, 114, 74, 240);
        g.lineWidth = 2.5;
        g.circle(-316, 171, 48);
        g.fill();
        g.stroke();

        this._portraitHolder = this._uiNode('Portrait', card);
        this._portraitHolder.setPosition(-316, 168, 0);

        const nNode = this._uiNode('NpcName', card);
        nNode.setPosition(-150, 206, 0);
        this._nameLbl = nNode.addComponent(Label);
        this._nameLbl.fontSize = 22;
        this._nameLbl.color = new Color(148, 46, 28, 255);

        const gNode = this._uiNode('GoldLbl', card);
        gNode.setPosition(286, 206, 0);
        this._goldLbl = gNode.addComponent(Label);
        this._goldLbl.fontSize = 16;
        this._goldLbl.color = new Color(146, 92, 34, 255);

        const dNode = this._uiNode('Dialog', card);
        dNode.setPosition(56, 152, 0);
        dNode.addComponent(UITransform).setContentSize(590, 74);
        this._dialogLbl = dNode.addComponent(Label);
        this._dialogLbl.fontSize = 15;
        this._dialogLbl.lineHeight = 22;
        this._dialogLbl.overflow = Label.Overflow.SHRINK;
        this._dialogLbl.color = new Color(46, 54, 48, 255);

        // 页签栏
        this._tabBar = this._uiNode('TabBar', card);
        this._tabBar.setPosition(-215, 72, 0);

        // 商品手绘货架网格
        this._shelfGrid = this._uiNode('ShelfGrid', card);
        this._shelfGrid.setPosition(0, -68, 0);

        const closeBtn = this._makeBtn('告辞离开', 132, 40, new Color(128, 102, 78, 245), () => this.close());
        closeBtn.parent = card;
        closeBtn.setPosition(0, -222, 0);
    }

    private _makeBtn(text: string, w: number, h: number, color: Color, onTap: () => void): Node {
        const n = new Node(`Btn_${text.slice(0, 6)}`);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = color;
        g.roundRect(-w / 2, -h / 2, w, h, 9);
        g.fill();
        const l = this._uiNode('Lbl', n).addComponent(Label);
        l.string = text;
        l.fontSize = 14;
        l.lineHeight = 18;
        l.color = Color.WHITE;
        n.on(Node.EventType.TOUCH_END, onTap);
        return n;
    }

    public open(npcId: NpcId, onToast?: (msg: string) => void): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        this._ensureBuilt();
        this._currentNpc = npcId;
        this._shelfPage = 0;
        this._onToast = onToast ?? null;
        this._open = true;
        this._panel.active = true;
        this._panel.setSiblingIndex(this.node.children.length - 1);
        this._renderContent();
    }

    public close(): void {
        this._open = false;
        this._panel.active = false;
    }

    private _renderContent(): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        this._tabBar.removeAllChildren();
        this._shelfGrid.removeAllChildren();
        this._portraitHolder.removeAllChildren();
        this._goldLbl.string = `金币 ${app.saveData.gold}`;

        const npcArtMap: Record<NpcId, string> = {
            lubo: 'npc_lubo',
            jianglao: 'npc_jianglao',
            xuanmo: 'npc_xuanmo',
            atang: 'npc_atang',
        };
        ArtLoader.applySprite(this._portraitHolder, npcArtMap[this._currentNpc], 46, 92);

        const d = app.time.getDate();
        const favor = Number(app.saveData.npcFlags[`favor_${this._currentNpc}`] ?? 0);

        // B-9：在页签栏右侧渲染「红心手绘微标 + 三档好感度权益进度条（30 / 80 / 150）」，让玩家一目了然好感作用！
        const PERK_DESC: Record<NpcId, [string, string, string]> = {
            lubo: ['30 种子9折', '80 稀有种', '150 晨赠草木灰'],
            atang: ['30 摆件85折', '80 远航+20%', '150 桃花屏风'],
            jianglao: ['30 绿区+15%', '80 荷塘6尾', '150 稀鱼UP'],
            xuanmo: ['30 护盾+1', '80 灵露+50', '150 论剑攻+15%'],
        };
        const perks = PERK_DESC[this._currentNpc];
        const favorBar = this._uiNode('FavorPerkBar', this._tabBar);
        favorBar.setPosition(388, 0, 0);
        const fbg = favorBar.addComponent(Graphics);
        fbg.fillColor = new Color(240, 229, 204, 240);
        fbg.strokeColor = new Color(188, 128, 92, 220);
        fbg.lineWidth = 1.4;
        fbg.roundRect(-190, -17, 380, 34, 9);
        fbg.fill();
        fbg.stroke();
        const hIco = this._uiNode('HeartIco', favorBar);
        hIco.setPosition(-172, 0, 0);
        ArtLoader.applySprite(hIco, 'ui_icon_heart', 18, 18);
        const perkTxt = perks
            .map((p, idx) => {
                const req = idx === 0 ? 30 : idx === 1 ? 80 : 150;
                return favor >= req ? `✓${p}` : p;
            })
            .join(' · ');
        const fl = this._uiNode('FavorLbl', favorBar).addComponent(Label);
        fl.node.setPosition(12, 0, 0);
        fl.string = `${favor}/150｜${perkTxt}`;
        fl.fontSize = 12;
        fl.lineHeight = 18;
        fl.isBold = true;
        fl.color = new Color(136, 56, 44, 255);

        if (this._currentNpc === 'lubo') {
            this._nameLbl.string = `老花匠 · 陆伯`;
            this._dialogLbl.string = `「眼下正是${d.solarTerm.name}，顺应节气下种才能事半功倍。要是去西北竹海挖到了鲜嫩春笋或做了油焖春笋，老汉我可最爱这口啦！」`;

            const t1 = this._makeBtn(
                '灵植种子',
                104,
                34,
                this._luboTab === 'seeds' ? new Color(36, 126, 116, 250) : new Color(152, 132, 108, 220),
                () => { this._luboTab = 'seeds'; this._shelfPage = 0; this._renderContent(); }
            );
            t1.parent = this._tabBar;
            t1.setPosition(-116, 0, 0);

            const t2 = this._makeBtn(
                '农具与灵宠',
                110,
                34,
                this._luboTab === 'upgrades' ? new Color(36, 126, 116, 250) : new Color(152, 132, 108, 220),
                () => { this._luboTab = 'upgrades'; this._shelfPage = 0; this._renderContent(); }
            );
            t2.parent = this._tabBar;
            t2.setPosition(-4, 0, 0);

            const t3 = this._makeBtn(
                '赠礼结缘',
                98,
                34,
                this._luboTab === 'gift' ? new Color(188, 86, 74, 250) : new Color(152, 132, 108, 220),
                () => { this._luboTab = 'gift'; this._shelfPage = 0; this._renderContent(); }
            );
            t3.parent = this._tabBar;
            t3.setPosition(104, 0, 0);

            if (this._luboTab === 'gift') {
                this._renderGiftShelf('lubo');
                return;
            }
            if (this._luboTab === 'seeds') {
                const seedMeta: { id: string; art: string; w: number; h: number }[] = [
                    { id: 'spring_greens', art: 'crop_spring_greens', w: 68, h: 62 },
                    { id: 'thunder_potato', art: 'plant_thunder_potato', w: 68, h: 64 },
                    { id: 'cloud_bamboo_shoot', art: 'def_cloud_shoot', w: 46, h: 72 },
                    { id: 'sky_bamboo', art: 'def_sky_bamboo', w: 58, h: 70 },
                ];
                // B-9：陆伯好感 ≥80 解锁专属稀有种子货架！
                if (favor >= 80) {
                    seedMeta.push(
                        { id: 'winter_bamboo_shoot', art: 'crop_winter_bamboo_shoot', w: 54, h: 68 },
                        { id: 'purple_thunder_bamboo', art: 'crop_purple_thunder_bamboo', w: 54, h: 68 },
                        { id: 'spirit_tea', art: 'def_rain_tea', w: 62, h: 64 }
                    );
                }
                const discount = favor >= 30 ? 0.9 : 1.0;
                const items: ShopCardEntry[] = [];
                for (const m of seedMeta) {
                    const def = DataManager.inst.getPlant(m.id);
                    if (!def) continue;
                    const price = Math.max(1, Math.round(def.seedCost * discount));
                    items.push({
                        artKey: m.art,
                        artW: m.w,
                        artH: m.h,
                        title: `${def.name}种子`,
                        sub: def.category === 'daily' ? `日常灵蔬 · ${def.growDays}天熟` : '农战两用 · 进本守家',
                        priceText: discount < 1 ? `${price} 金币 (9折)` : `${price} 金币`,
                        onBuy: () => {
                            if (app.saveData.gold < price) {
                                this._onToast?.('金币不够啦，先去出货亭卖些菜吧');
                                return;
                            }
                            app.addGold(-price);
                            app.addItem(`${def.id}_seed`, 1);
                            app.persist('npc_buy_seed');
                            AudioManager.inst.playSfx('coin');
                            this._onToast?.(`购入 ${def.name}种子 ×1`);
                            this._renderContent();
                        },
                    });
                }
                this._renderShelfCards(items);
            } else {
                const curLv = app.saveData.farm.toolLevel ?? 1;
                const hasCollar = !!app.saveData.farm.petCollarUpgraded;
                const items: ShopCardEntry[] = [
                    {
                        artKey: 'def_lotus_pad',
                        artW: 72,
                        artH: 56,
                        title: curLv === 1 ? '灵泉农具 · 3格范围' : curLv === 2 ? '宗师农具 · 9格范围' : '灵泉农具 · 已满级',
                        sub: curLv === 1 ? '一次浇水/收获邻近 3 块田' : '一次 3×3 全范围轻松打理',
                        priceText: curLv === 1 ? '80金 + 10木' : curLv === 2 ? '160金 + 15石' : '已拥有',
                        disabled: curLv >= 3,
                        onBuy: () => {
                            if (curLv >= 3) return;
                            if (curLv === 1) {
                                if (app.saveData.gold < 80 || (app.saveData.inventory['wood'] ?? 0) < 10) {
                                    this._onToast?.('材料不足：需要 80 金币 + 10 木材');
                                    return;
                                }
                                app.addGold(-80);
                                app.addItem('wood', -10);
                                app.saveData.farm.toolLevel = 2;
                                app.persist('upgrade_tool_2');
                                AudioManager.inst.playSfx('harvest');
                                this._onToast?.('农具升级成功！一次联动邻近 3 块田！');
                            } else {
                                if (app.saveData.gold < 160 || (app.saveData.inventory['stone'] ?? 0) < 15) {
                                    this._onToast?.('材料不足：需要 160 金币 + 15 青石');
                                    return;
                                }
                                app.addGold(-160);
                                app.addItem('stone', -15);
                                app.saveData.farm.toolLevel = 3;
                                app.persist('upgrade_tool_3');
                                AudioManager.inst.playSfx('harvest');
                                this._onToast?.('宗师灵泉农具完成！一键 3×3 全范围打理！');
                            }
                            this._renderContent();
                        },
                    },
                    {
                        artKey: 'pet_spirit_fox',
                        artW: 68,
                        artH: 70,
                        title: hasCollar ? '灵狐金铃项圈 · 已佩' : '灵狐金铃项圈（升级）',
                        sub: '解锁晨起自动浇12田 · 拾取疾跑+45% · 寻宝提速',
                        priceText: hasCollar ? '已佩戴满级' : '60 金币',
                        disabled: hasCollar,
                        onBuy: () => {
                            if (hasCollar) return;
                            if (app.saveData.gold < 60) {
                                this._onToast?.('金币不足（需要 60 金币）');
                                return;
                            }
                            app.addGold(-60);
                            app.saveData.farm.petAdopted = true;
                            app.saveData.farm.petCollarUpgraded = true;
                            app.persist('upgrade_pet_collar');
                            AudioManager.inst.playSfx('harvest');
                            this._onToast?.('升级成功！青云灵狐佩戴金铃项圈，已解锁每日晨起自动浇水（最多 12 块田）！');
                            this._renderContent();
                        },
                    },
                ];
                this._renderShelfCards(items);
            }
            return;
        }

        if (this._currentNpc === 'atang') {
            this._nameLbl.string = `货郎船匠 · 阿棠`;
            this._dialogLbl.string = '「这些都是我跑船收来的国风好摆件！听说西南十里桃坞的花开了，要是能尝到水蜜灵桃或蜜桃雪花酥，好感满 150 我把珍藏【十里桃花屏风】送你！」';

            const a1 = this._makeBtn(
                '雅居摆件',
                110,
                34,
                this._atangTab === 'shop' ? new Color(36, 126, 116, 250) : new Color(152, 132, 108, 220),
                () => { this._atangTab = 'shop'; this._shelfPage = 0; this._renderContent(); }
            );
            a1.parent = this._tabBar;
            a1.setPosition(-96, 0, 0);

            const a2 = this._makeBtn(
                '赠礼结缘',
                104,
                34,
                this._atangTab === 'gift' ? new Color(188, 86, 74, 250) : new Color(152, 132, 108, 220),
                () => { this._atangTab = 'gift'; this._shelfPage = 0; this._renderContent(); }
            );
            a2.parent = this._tabBar;
            a2.setPosition(24, 0, 0);

            if (this._atangTab === 'gift') {
                this._renderGiftShelf('atang');
                return;
            }
            const discount = favor >= 30 ? 0.85 : 1.0;
            const furnItems: ShopCardEntry[] = FURNITURE_CATALOG.filter((f) => f.price > 0).map((f) => {
                const price = Math.max(1, Math.round(f.price * discount));
                return {
                    artKey: f.id,
                    artW: 72,
                    artH: 64,
                    title: f.name,
                    sub: `居室舒心度 +${f.comfort}`,
                    priceText: discount < 1 ? `${price} 金币 (85折)` : `${price} 金币`,
                    onBuy: () => {
                        if (app.saveData.gold < price) {
                            this._onToast?.('金币不足，先去出货亭卖菜或出海带宝回来吧');
                            return;
                        }
                        app.addGold(-price);
                        app.addItem(f.id, 1);
                        app.persist('npc_buy_furn');
                        AudioManager.inst.playSfx('coin');
                        this._onToast?.(`购入【${f.name}】！已存入主角雅居「装扮背包」`);
                        this._renderContent();
                    },
                };
            });
            this._renderShelfCards(furnItems);
            return;
        }

        if (this._currentNpc === 'jianglao') {
            this._nameLbl.string = `垂钓翁 · 江老`;
            this._dialogLbl.string = '「荷塘锦鲤悠游，垂钓之余若能小酌一杯桃花酿，或炖碗鲜嫩冬笋，当真是神仙日子！有山珍佳酿不妨赠予老夫一尝。」';
            this._renderGiftShelf('jianglao');
            return;
        }

        this._nameLbl.string = `守印人 · 玄墨`;
        this._dialogLbl.string = `「左坛秘境石门通往幽篁古墟，右坛玄青镇魔古碑修复度 ${app.saveData.defense.sealRepairPct}%。清修之余若得一壶桃花酿或千年蟠桃，吾亦甚喜。」`;
        this._renderGiftShelf('xuanmo');
    }

    /** V10 赠礼结缘货架：赠送西岸竹笋、灵桃、桃花瓣或灶棚新菜提升 NPC 好感度与主岛灵脉 */
    private _renderGiftShelf(npcId: NpcId): void {
        const app = GameApp.inst;
        if (!app?.ready) return;

        const owned = GIFT_CATALOG.filter((g) => (app.saveData.inventory[g.itemId] ?? 0) > 0);
        if (owned.length === 0) {
            const tip = this._uiNode('EmptyGiftTip', this._shelfGrid).addComponent(Label);
            tip.string = '背包里暂无可赠予的山珍或笋桃灵膳\n过木桥去西北【幽篁竹海】挖竹笋、西南【十里桃坞】摘桃采花，或在室外灶棚烹制吧！';
            tip.fontSize = 15;
            tip.lineHeight = 24;
            tip.color = new Color(112, 86, 62, 240);
            return;
        }

        const cards: ShopCardEntry[] = owned.map((g) => {
            const cnt = app.saveData.inventory[g.itemId] ?? 0;
            const isFav = g.favNpcs.includes(npcId);
            const gain = isFav ? 18 : 8;
            return {
                artKey: g.artKey,
                artW: 66,
                artH: 66,
                title: `${g.name} ×${cnt}`,
                sub: isFav ? `★ 心头好 · 好感 +${gain}` : `山珍心意 · 好感 +${gain}`,
                priceText: '赠予结缘',
                onBuy: () => {
                    if ((app.saveData.inventory[g.itemId] ?? 0) <= 0) return;
                    app.addItem(g.itemId, -1);
                    const key = `favor_${npcId}`;
                    const nextFavor = Number(app.saveData.npcFlags[key] ?? 0) + gain;
                    app.saveData.npcFlags[key] = nextFavor;
                    SpiritQiSystem.inst.addQi(isFav ? 6 : 3, 'npc_gift');
                    if (isFav) app.addGold(15);
                    let milestoneMsg = '';
                    if (npcId === 'atang' && nextFavor >= 150 && !app.saveData.npcFlags['reward_atang_150']) {
                        app.saveData.npcFlags['reward_atang_150'] = true;
                        app.addItem('furn_peach_screen', 1);
                        milestoneMsg = ' ✦ 阿棠满好感赠予限定家具【十里桃花屏风】！';
                    }
                    app.persist(`npc_gift_${npcId}`);
                    AudioManager.inst.playSfx('harvest');
                    this._onToast?.(
                        (isFav
                            ? `赠出心头好【${g.name}】！好感 +${gain}（当前 ${nextFavor}），回赠 15 金币 · 灵脉 +6`
                            : `赠出【${g.name}】！好感 +${gain}（当前 ${nextFavor}）· 灵脉 +3`) + milestoneMsg
                    );
                    this._renderContent();
                },
            };
        });
        this._renderShelfCards(cards);
    }

    private _renderShelfCards(entries: ShopCardEntry[]): void {
        // B-1：统一 4 卡翻页货架，彻底防止 8 件家具/多礼溢出 820px 弹窗边界
        const pageSize = 4;
        const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
        this._shelfPage = Math.max(0, Math.min(totalPages - 1, this._shelfPage));
        const pageItems = entries.slice(this._shelfPage * pageSize, (this._shelfPage + 1) * pageSize);

        const count = pageItems.length;
        const cardW = count <= 2 ? 286 : 176;
        const cardH = totalPages > 1 ? 196 : 212;
        const gap = count <= 2 ? 26 : 14;
        const baseY = totalPages > 1 ? 10 : 0;

        pageItems.forEach((item, idx) => {
            const box = this._uiNode(`Shelf_${idx}`, this._shelfGrid);
            box.addComponent(UITransform).setContentSize(cardW, cardH);
            box.setPosition((idx - (count - 1) / 2) * (cardW + gap), baseY, 0);

            const g = box.addComponent(Graphics);
            g.fillColor = new Color(252, 246, 232, 255);
            g.strokeColor = new Color(168, 128, 86, 235);
            g.lineWidth = 2;
            g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 12);
            g.fill();
            g.stroke();

            // 商品手绘图标展示框
            g.fillColor = new Color(238, 229, 208, 220);
            g.roundRect(-cardW / 2 + 12, 4, cardW - 24, 84, 9);
            g.fill();

            const icon = this._uiNode('Icon', box);
            icon.setPosition(0, 46, 0);
            ArtLoader.applySprite(icon, item.artKey, item.artW, item.artH);

            const tLbl = this._uiNode('Title', box).addComponent(Label);
            tLbl.node.setPosition(0, -14, 0);
            tLbl.string = item.title;
            tLbl.fontSize = 14;
            tLbl.lineHeight = 18;
            tLbl.isBold = true;
            tLbl.color = new Color(36, 46, 42, 255);

            const sLbl = this._uiNode('Sub', box).addComponent(Label);
            sLbl.node.setPosition(0, -36, 0);
            sLbl.string = item.sub;
            sLbl.fontSize = 11;
            sLbl.color = new Color(108, 84, 58, 235);

            const buyBtn = this._makeBtn(
                item.priceText,
                cardW - 28,
                32,
                item.disabled ? new Color(138, 140, 134, 220) : new Color(36, 126, 116, 250),
                item.onBuy
            );
            buyBtn.parent = box;
            buyBtn.setPosition(0, -cardH / 2 + 24, 0);
        });

        if (totalPages > 1) {
            const prevBtn = this._makeBtn(
                '◀ 上一页',
                98,
                28,
                this._shelfPage > 0 ? new Color(72, 118, 98, 240) : new Color(156, 146, 132, 180),
                () => {
                    if (this._shelfPage <= 0) return;
                    AudioManager.inst.playSfx('tap');
                    this._shelfPage -= 1;
                    this._renderContent();
                }
            );
            prevBtn.parent = this._shelfGrid;
            prevBtn.setPosition(-126, -112, 0);

            const pageLbl = this._uiNode('PageLbl', this._shelfGrid).addComponent(Label);
            pageLbl.node.setPosition(0, -112, 0);
            pageLbl.string = `第 ${this._shelfPage + 1} / ${totalPages} 页`;
            pageLbl.fontSize = 13;
            pageLbl.color = new Color(96, 72, 48, 255);

            const nextBtn = this._makeBtn(
                '下一页 ▶',
                98,
                28,
                this._shelfPage < totalPages - 1 ? new Color(72, 118, 98, 240) : new Color(156, 146, 132, 180),
                () => {
                    if (this._shelfPage >= totalPages - 1) return;
                    AudioManager.inst.playSfx('tap');
                    this._shelfPage += 1;
                    this._renderContent();
                }
            );
            nextBtn.parent = this._shelfGrid;
            nextBtn.setPosition(126, -112, 0);
        }
    }
}
