import { Graphics, Node, sys, UITransform, view } from 'cc';

export const DESIGN_W = 1280;
export const DESIGN_H = 720;

export interface ViewportMetrics {
    width: number;
    height: number;
    halfW: number;
    halfH: number;
    /** 超出 1280 设计宽度的单侧延伸量（全面屏两侧额外可见宽度） */
    extraHalfW: number;
}

/** 读取当前实际可视逻辑尺寸（fitHeight 模式下全面屏宽度会大于 1280） */
export function getViewportMetrics(): ViewportMetrics {
    const vis = view.getVisibleSize();
    const width = Math.max(DESIGN_W, Math.ceil(vis?.width || DESIGN_W));
    const height = Math.max(DESIGN_H, Math.ceil(vis?.height || DESIGN_H));
    return {
        width,
        height,
        halfW: width * 0.5,
        halfH: height * 0.5,
        extraHalfW: Math.max(0, (width - DESIGN_W) * 0.5),
    };
}

/** 获取能稳妥覆盖任意全面屏/超宽屏的遮罩尺寸（含安全余量，支持旋屏/resize） */
export function getOverlayCoverSize(): { width: number; height: number } {
    const vp = getViewportMetrics();
    return {
        width: Math.max(vp.width + 160, 2400),
        height: Math.max(vp.height + 160, 1200),
    };
}

/** 获取按 AspectFill 铺满当前可视区域的 1280×720 背景尺寸（不变形、无黑边/穿帮） */
export function getAspectFillSize(baseW = DESIGN_W, baseH = DESIGN_H): { width: number; height: number } {
    const vp = getViewportMetrics();
    const scale = Math.max(vp.width / baseW, vp.height / baseH);
    return {
        width: Math.ceil(baseW * scale) + 4,
        height: Math.ceil(baseH * scale) + 4,
    };
}

/** 是否为移动端 / 触控小游戏环境（用于隐藏 PC 键位文案、启用移动端性能优化） */
export function isTouchPlatform(): boolean {
    const g = globalThis as unknown as { tap?: unknown; wx?: unknown };
    return !!(sys.isMobile || g.tap || g.wx);
}

/** 将全屏遮罩节点扩宽至覆盖全面屏并重绘底色矩形 */
export function sizeFullScreenMask(node: Node, gfx?: Graphics): { width: number; height: number } {
    const cover = getOverlayCoverSize();
    const ut = node.getComponent(UITransform) ?? node.addComponent(UITransform);
    ut.setContentSize(cover.width, cover.height);
    if (gfx) {
        gfx.rect(-cover.width * 0.5, -cover.height * 0.5, cover.width, cover.height);
        gfx.fill();
    }
    return cover;
}
