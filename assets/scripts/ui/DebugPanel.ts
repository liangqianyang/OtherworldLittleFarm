/**
 * 《异界小农场 2.0》（V3 第一期适配版）：右上角可折叠开发调试面板
 * - 默认收起（可在设置面板开启）；展开后支持跳天、加金币、发种子，以及第一期灵脉四档、5 种催熟道具与 Mock 广告测试。
 */

import { _decorator, Color, Component, Graphics, Label, Layers, Node, UITransform, Widget } from 'cc';
import { DEV } from 'cc/env';
import { DataManager } from '../core/DataManager';
import { GameApp } from '../app/GameApp';
import { SpiritQiSystem } from '../gameplay/farm/SpiritQiSystem';
import { AdService } from '../platform/AdService';
import { CodexOverlay } from './CodexOverlay';
import { DungeonOverlay } from './DungeonOverlay';
import { CodexSystem } from '../core/CodexSystem';

const { ccclass } = _decorator;

@ccclass('DebugPanel')
export class DebugPanel extends Component {
    private static _inst: DebugPanel | null = null;
    private _rootNode: Node | null = null;
    private _barNode: Node | null = null;
    private _expanded = false;

    public static get isDebugVisible(): boolean {
        return !!DebugPanel._inst?._rootNode?.active;
    }

    public static collapse(): void {
        const inst = DebugPanel._inst;
        if (!inst) return;
        inst._expanded = false;
        if (inst._barNode) inst._barNode.active = false;
    }

    public static setDebugVisible(show: boolean): void {
        const inst = DebugPanel._inst;
        if (!inst || !DEV) return;
        if (!inst._rootNode && show) inst._buildUI();
        if (inst._rootNode) inst._rootNode.active = show;
        (globalThis as unknown as { __DEBUG_VISIBLE__?: boolean }).__DEBUG_VISIBLE__ = show;
    }

    protected onLoad(): void {
        DebugPanel._inst = this;
    }

    protected onDestroy(): void {
        if (DebugPanel._inst === this) DebugPanel._inst = null;
    }

    protected start(): void {
        if (!DEV) {
            this.node.active = false;
            return;
        }
        // V1.0 发布态默认隐藏 DBG 按钮，可在「设置」面板内随时一键开启
        this._buildUI();
        if (this._rootNode) this._rootNode.active = false;
    }

    private _newUINode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        return n;
    }

    private _buildUI(): void {
        const root = this._newUINode('DebugRoot', this.node);
        this._rootNode = root;
        const rt = root.addComponent(UITransform);
        rt.setContentSize(84, 44);
        const w = root.addComponent(Widget);
        w.isAlignTop = true;
        w.top = 20;
        w.isAlignRight = true;
        w.right = 24;

        const toggleBtn = this._makeButton('DBG', 76, 38, new Color(31, 111, 104, 225), () => {
            this._expanded = !this._expanded;
            if (this._barNode) this._barNode.active = this._expanded;
        });
        toggleBtn.parent = root;

        this._barNode = this._newUINode('ActionsBar', root);
        this._barNode.setPosition(-290, -52, 0);
        this._barNode.active = this._expanded;

        const row1: { label: string; color: Color; fn: () => void }[] = [
            { label: '+1天', color: new Color(31, 111, 104, 240), fn: () => GameApp.inst?.endDayAndSave() },
            {
                label: '+6天',
                color: new Color(31, 111, 104, 240),
                fn: () => { for (let i = 0; i < 6; i++) GameApp.inst?.endDayAndSave(); },
            },
            {
                label: '+100金',
                color: new Color(181, 118, 36, 240),
                fn: () => { GameApp.inst?.addGold(100); GameApp.inst?.persist('debug_gold'); },
            },
            {
                label: '+全灵植',
                color: new Color(76, 126, 62, 240),
                fn: () => {
                    const app = GameApp.inst;
                    if (!app) return;
                    for (const p of DataManager.inst.getAllPlants()) app.addItem(`${p.id}_seed`, 5);
                    app.persist('debug_seeds');
                },
            },
            {
                label: '印存档',
                color: new Color(68, 82, 98, 240),
                fn: () => {
                    const app = GameApp.inst;
                    if (!app) return;
                    console.log('[DebugPanel] SaveData:', JSON.stringify(app.saveData, null, 2));
                },
            },
            { label: '重置档', color: new Color(185, 62, 48, 240), fn: () => GameApp.inst?.resetSave() },
        ];

        const row2: { label: string; color: Color; fn: () => void }[] = [
            {
                label: '+锻造材',
                color: new Color(156, 98, 42, 240),
                fn: () => {
                    const app = GameApp.inst;
                    if (!app) return;
                    app.addGold(300);
                    app.addItem('iron_ore', 30);
                    for (const p of DataManager.inst.getAllPlants()) { app.addItem(p.id, 4); CodexSystem.inst.unlock('plants', p.id, 1); }
                    for (const fi of DataManager.inst.getAllFish()) { app.addItem(fi.id, 3); CodexSystem.inst.unlock('fish', fi.id, 1); }
                    app.persist('debug_forge_pack');
                    console.log('[DebugPanel] 已发放玄铁×30、全48作物×4、全24鱼×3与300金并点亮图鉴');
                },
            },
            {
                label: '+防线卡',
                color: new Color(42, 126, 108, 240),
                fn: () => {
                    const app = GameApp.inst;
                    if (!app) return;
                    const defPlants = ['cloud_bamboo_shoot', 'iron_wax_gourd', 'sky_bamboo', 'thunder_potato', 'flame_pepper', 'water_lotus', 'thunder_grass', 'spirit_tea'];
                    for (const pid of defPlants) {
                        app.addItem(pid, 4);
                        CodexSystem.inst.unlock('plants', pid, 1);
                    }
                    app.addGold(200);
                    app.persist('debug_def_cards');
                    console.log('[DebugPanel] 已解锁全部 8 种塔防灵植卡并各发 ×4');
                },
            },
            {
                label: 'Boss检阅',
                color: new Color(162, 68, 128, 245),
                fn: () => { DebugPanel.collapse(); DungeonOverlay.inst?.openBossReviewModal(); },
            },
            {
                label: '切节日',
                color: new Color(184, 62, 52, 240),
                fn: () => {
                    const f = DataManager.inst.cycleDebugFestival();
                    console.log('[DebugPanel] 当前激活节日Boss:', f ? `${f.name} (${f.bossName})` : '已关闭调试节日覆盖');
                },
            },
            {
                label: '开图鉴',
                color: new Color(36, 110, 92, 240),
                fn: () => CodexOverlay.inst?.open('plants'),
            },
            {
                label: '灵脉+20',
                color: new Color(38, 122, 96, 240),
                fn: () => {
                    const v = SpiritQiSystem.inst.addQi(20, 'debug');
                    GameApp.inst?.persist('debug_qi_up');
                    console.log(`[DebugPanel] 主岛灵脉 -> ${v} (${SpiritQiSystem.inst.getBuffs(v).label})`);
                },
            },
            {
                label: '灵脉-20',
                color: new Color(142, 86, 52, 240),
                fn: () => {
                    const v = SpiritQiSystem.inst.addQi(-20, 'debug');
                    GameApp.inst?.persist('debug_qi_down');
                    console.log(`[DebugPanel] 主岛灵脉 -> ${v} (${SpiritQiSystem.inst.getBuffs(v).label})`);
                },
            },
            {
                label: '+5催熟',
                color: new Color(86, 116, 54, 240),
                fn: () => {
                    const app = GameApp.inst;
                    if (!app) return;
                    for (const a of DataManager.inst.getAllAccelerators()) {
                        app.addItem(a.id, 3);
                    }
                    app.persist('debug_accelerators');
                    console.log('[DebugPanel] 已发放 5 种催熟道具各 ×3');
                },
            },
            {
                label: '广告急救',
                color: new Color(118, 72, 146, 240),
                fn: () => {
                    void SpiritQiSystem.inst.triggerEmergencyRecovery().then((res) => {
                        console.log('[DebugPanel] 灵脉广告急救结果:', res.message);
                    });
                },
            },
            {
                label: '切Mock态',
                color: new Color(76, 92, 130, 240),
                fn: () => {
                    const next = AdService.inst.cycleMockBehavior();
                    console.log(`[DebugPanel] AdService Mock 模式已切换为: ${next}`);
                },
            },
        ];

        const btnW = 92;
        const gap = 8;
        row1.forEach((act, idx) => {
            const b = this._makeButton(act.label, btnW, 36, act.color, act.fn);
            b.parent = this._barNode!;
            b.setPosition((idx - (row1.length - 1) / 2) * (btnW + gap), 0, 0);
        });
        row2.forEach((act, idx) => {
            const b = this._makeButton(act.label, btnW, 36, act.color, act.fn);
            b.parent = this._barNode!;
            b.setPosition((idx - (row2.length - 1) / 2) * (btnW + gap), -44, 0);
        });
    }

    private _makeButton(text: string, width: number, height: number, bg: Color, onTap: () => void): Node {
        const n = new Node(`Btn_${text}`);
        n.layer = Layers.Enum.UI_2D;
        const ut = n.addComponent(UITransform);
        ut.setContentSize(width, height);

        const g = n.addComponent(Graphics);
        g.fillColor = bg;
        g.roundRect(-width / 2, -height / 2, width, height, 8);
        g.fill();

        const lblNode = this._newUINode('Label', n);
        const lbl = lblNode.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = 16;
        lbl.lineHeight = 20;
        lbl.color = Color.WHITE;

        n.on(Node.EventType.TOUCH_END, onTap);
        return n;
    }
}
