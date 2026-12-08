/**
 * 《异界小农场 2.0》V7：国风手绘精灵贴图异步加载与缓存器（Cocos 3.8.8 全兼容版）
 * - 支持并发加载去重，防止首帧同一贴图重复请求；
 * - 对 boss_* 与 rig2_* 统一关闭 Sprite.trim，确保双层无缝骨骼像素级对齐、零拉伸错位。
 */

import { ImageAsset, Layers, Node, resources, Sprite, SpriteFrame, UITransform } from 'cc';
import { artBundleName, loadMediaBundle } from './MediaBundles';

/** 主岛主角三向无缝骨骼（21 张）+ 伴生青云灵狐（7 张）核心首帧预热清单 */
export const OVERWORLD_CORE_RIG_KEYS: readonly string[] = [
    'rig_ow_f_hat', 'rig_ow_f_leg_l', 'rig_ow_f_leg_r', 'rig_ow_f_arm_l', 'rig_ow_f_arm_r', 'rig_ow_f_torso', 'rig_ow_f_head',
    'rig_ow_s_pack', 'rig_ow_s_arm_back', 'rig_ow_s_leg_back', 'rig_ow_s_leg_front', 'rig_ow_s_torso', 'rig_ow_s_head', 'rig_ow_s_arm_front',
    'rig_ow_b_leg_l', 'rig_ow_b_leg_r', 'rig_ow_b_arm_l', 'rig_ow_b_arm_r', 'rig_ow_b_torso', 'rig_ow_b_head', 'rig_ow_b_hat',
    'rig_fox_tail', 'rig_fox_leg_bf', 'rig_fox_leg_ff', 'rig_fox_torso', 'rig_fox_leg_bn', 'rig_fox_leg_fn', 'rig_fox_head',
];

export class ArtLoader {
    private static _cache = new Map<string, SpriteFrame>();
    private static _inflight = new Map<string, Promise<SpriteFrame | null>>();

    /** 高优先级批量预热贴图缓存（供启动页/主岛首帧优先抢占并发通道，消除角色进场残缺感） */
    public static preloadKeys(artKeys: readonly string[]): Promise<void> {
        return Promise.all(artKeys.map((k) => this.loadSpriteFrame(k))).then(() => undefined);
    }

    public static loadSpriteFrame(artKey: string): Promise<SpriteFrame | null> {
        const cached = this._cache.get(artKey);
        if (cached) return Promise.resolve(cached);
        const pending = this._inflight.get(artKey);
        if (pending) return pending;

        const name = artBundleName(artKey);
        const source = name ? loadMediaBundle(name) : Promise.resolve(resources);
        const path = name ? artKey : `art/${artKey}`;
        const p = source.then(bundle => new Promise<SpriteFrame | null>(resolve => {
            bundle.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
                if (!err && sf) return resolve(sf);
                bundle.load(path, ImageAsset, (fallbackErr, image) => {
                    if (fallbackErr || !image) {
                        console.warn(`[ArtLoader] ${path}`, fallbackErr ?? err);
                        resolve(null);
                    } else resolve(SpriteFrame.createWithImage(image));
                });
            });
        })).catch(err => {
            console.warn(`[ArtLoader] ${name}`, err);
            return null;
        }).then(sf => {
            this._inflight.delete(artKey);
            if (sf) this._cache.set(artKey, sf);
            return sf;
        });
        this._inflight.set(artKey, p);
        return p;
    }

    /** 为目标节点挂上手绘 Sprite 子节点；成功后回调通知隐藏占位 Graphics */
    public static applySprite(
        host: Node,
        artKey: string,
        width: number,
        height: number,
        onLoaded?: () => void
    ): void {
        void this.loadSpriteFrame(artKey).then((sf) => {
            if (!sf || !host.isValid) return;
            let spNode = host.getChildByName('ArtSprite');
            if (!spNode || !spNode.isValid) {
                spNode = new Node('ArtSprite');
                spNode.layer = Layers.Enum.UI_2D;
                spNode.parent = host;
                spNode.setSiblingIndex(0);
            }
            const ut = spNode.getComponent(UITransform) ?? spNode.addComponent(UITransform);
            ut.setContentSize(width, height);
            const sp = spNode.getComponent(Sprite) ?? spNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.trim = !(
                artKey.startsWith('rig2_') ||
                artKey.startsWith('rig3_') ||
                artKey.startsWith('rig3w_') ||
                artKey.startsWith('rig_ow_') ||
                artKey.startsWith('rig_fox_') ||
                artKey.startsWith('char_player_') ||
                artKey.startsWith('char_walk_') ||
                artKey.startsWith('boss_') ||
                artKey.startsWith('fx_amb_') ||
                artKey.startsWith('def_unit_')
            );
            sp.spriteFrame = sf;
            onLoaded?.();
        });
    }

    /** V12：九宫格无变形 UI 贴图加载（自动开启 Sprite.Type.SLICED，按钮与弹窗任意拉宽绝不变形） */
    public static applySlicedSprite(
        host: Node,
        artKey: string,
        width: number,
        height: number,
        onLoaded?: () => void
    ): void {
        void this.loadSpriteFrame(artKey).then((sf) => {
            if (!sf || !host.isValid) return;
            let spNode = host.getChildByName('ArtSprite');
            if (!spNode || !spNode.isValid) {
                spNode = new Node('ArtSprite');
                spNode.layer = Layers.Enum.UI_2D;
                spNode.parent = host;
                spNode.setSiblingIndex(0);
            }
            const ut = spNode.getComponent(UITransform) ?? spNode.addComponent(UITransform);
            ut.setContentSize(width, height);
            const sp = spNode.getComponent(Sprite) ?? spNode.addComponent(Sprite);
            sp.type = Sprite.Type.SLICED;
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.trim = false;
            sp.spriteFrame = sf;
            onLoaded?.();
        });
    }
}
