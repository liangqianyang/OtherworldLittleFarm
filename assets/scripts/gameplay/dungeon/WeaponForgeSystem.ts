/**
 * 《异界小农场 2.0》（V3 第二期）：农渔玄铁兵器锻造解锁闭环（WeaponForgeSystem）
 */
import type { WeaponDef } from '../../core/GameTypes';
import type { WeaponId } from './DungeonWeapons';
import { DataManager } from '../../core/DataManager';
import { CodexSystem } from '../../core/CodexSystem';
import { EventBus } from '../../core/EventBus';
import { GameApp } from '../../app/GameApp';

export interface ForgeCheckResult {
    unlocked: boolean;
    canForge: boolean;
    missingText: string;
    recipeText: string;
}

export class WeaponForgeSystem {
    private static _inst: WeaponForgeSystem | null = null;
    public static get inst(): WeaponForgeSystem {
        if (!this._inst) this._inst = new WeaponForgeSystem();
        return this._inst;
    }

    public isUnlocked(weaponId: WeaponId): boolean {
        if (weaponId === 'bamboo_sword') return true;
        const app = GameApp.inst;
        return !!app?.ready && app.saveData.dungeon.unlockedWeapons.includes(weaponId);
    }

    public getItemLabel(itemId: string): string {
        if (itemId === 'iron_ore' || itemId === 'xuan_iron') return '玄铁';
        if (itemId === 'wood') return '木材';
        if (itemId === 'stone') return '青石';
        return DataManager.inst.getPlant(itemId)?.name ?? DataManager.inst.getFish(itemId)?.name ?? itemId;
    }

    public getOwnedCount(itemId: string): number {
        const app = GameApp.inst;
        if (!app?.ready) return 0;
        if (itemId === 'iron_ore' || itemId === 'xuan_iron') {
            return (app.saveData.inventory['iron_ore'] ?? 0) + (app.saveData.inventory['xuan_iron'] ?? 0);
        }
        return app.saveData.inventory[itemId] ?? 0;
    }

    public checkForge(weaponId: WeaponId): ForgeCheckResult {
        const app = GameApp.inst;
        const cfg: WeaponDef | undefined = DataManager.inst.getWeapon(weaponId);
        if (this.isUnlocked(weaponId)) return { unlocked: true, canForge: false, missingText: '', recipeText: '已锻造解锁' };
        if (!app?.ready || !cfg) return { unlocked: false, canForge: false, missingText: '配置未就绪', recipeText: '未知配方' };

        const missing: string[] = [];
        const parts: string[] = [];
        for (const r of cfg.craftRecipe) {
            const have = this.getOwnedCount(r.itemId);
            const lbl = this.getItemLabel(r.itemId);
            parts.push(`${lbl} ${have}/${r.count}`);
            if (have < r.count) missing.push(`${lbl}缺${r.count - have}`);
        }
        const needGold = cfg.craftGold ?? 0;
        if (needGold > 0) {
            parts.push(`${needGold}金`);
            if (app.saveData.gold < needGold) missing.push(`缺${needGold - app.saveData.gold}金`);
        }
        return { unlocked: false, canForge: missing.length === 0, missingText: missing.join(' · '), recipeText: parts.join(' · ') };
    }

    public forgeWeapon(weaponId: WeaponId): { ok: boolean; message: string } {
        const app = GameApp.inst;
        const cfg = DataManager.inst.getWeapon(weaponId);
        if (!app?.ready || !cfg) return { ok: false, message: '锻造炉初始化中' };
        if (this.isUnlocked(weaponId)) return { ok: false, message: `【${cfg.name}】已经锻造解锁` };
        const check = this.checkForge(weaponId);
        if (!check.canForge) return { ok: false, message: `材料不足：${check.missingText}` };

        for (const r of cfg.craftRecipe) {
            if (r.itemId === 'iron_ore' || r.itemId === 'xuan_iron') {
                let remain = r.count;
                const takeOre = Math.min(app.saveData.inventory['iron_ore'] ?? 0, remain);
                if (takeOre > 0) { app.addItem('iron_ore', -takeOre); remain -= takeOre; }
                if (remain > 0) app.addItem('xuan_iron', -remain);
            } else {
                app.addItem(r.itemId, -r.count);
            }
        }
        if (cfg.craftGold && cfg.craftGold > 0) app.addGold(-cfg.craftGold);
        app.saveData.dungeon.unlockedWeapons.push(weaponId);
        CodexSystem.inst.unlock('weapons', weaponId, 1);
        app.persist(`forge_${weaponId}`);
        EventBus.inst.emit('weaponForged', { weaponId, name: cfg.name });
        return { ok: true, message: `锻造成功！已解锁国风神兵【${cfg.name}】！` };
    }
}
