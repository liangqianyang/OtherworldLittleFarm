/**
 * 《异界小农场 2.0》V7：国风手绘精灵贴图异步加载与缓存器（Cocos 3.8.8 全兼容版）
 * - 支持并发加载去重，防止首帧同一贴图重复请求；
 * - 对 boss_* 与 rig2_* 统一关闭 Sprite.trim，确保双层无缝骨骼像素级对齐、零拉伸错位。
 */

import { ImageAsset, Layers, Node, resources, Sprite, SpriteFrame, UITransform } from 'cc';

export class ArtLoader {
    private static _cache = new Map<string, SpriteFrame>();
    private static _inflight = new Map<string, Promise<SpriteFrame | null>>();

    public static loadSpriteFrame(artKey: string): Promise<SpriteFrame | null> {
        const cached = this._cache.get(artKey);
        if (cached) return Promise.resolve(cached);
        const pending = this._inflight.get(artKey);
        if (pending) return pending;

        const p = new Promise<SpriteFrame | null>((resolve) => {
            resources.load(`art/${artKey}/spriteFrame`, SpriteFrame, (err, sf) => {
                if (!err && sf) {
                    this._cache.set(artKey, sf);
                    this._inflight.delete(artKey);
                    resolve(sf);
                    return;
                }
                resources.load(`art/${artKey}`, ImageAsset, (err2, img) => {
                    this._inflight.delete(artKey);
                    if (err2 || !img) {
                        console.warn(`[ArtLoader] Failed to load art/${artKey}:`, err2 ?? err);
                        resolve(null);
                        return;
                    }
                    const created = SpriteFrame.createWithImage(img);
                    this._cache.set(artKey, created);
                    resolve(created);
                });
            });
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
            if (!spNode) {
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
            if (!spNode) {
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
