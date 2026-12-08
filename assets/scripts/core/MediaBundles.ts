import { assetManager, AssetManager, AudioClip } from 'cc';

const pending = new Map<string, Promise<AssetManager.Bundle>>();

export function loadMediaBundle(name: string): Promise<AssetManager.Bundle> {
    const cached = assetManager.getBundle(name);
    if (cached) return Promise.resolve(cached);
    const existing = pending.get(name);
    if (existing) return existing;
    const request = new Promise<AssetManager.Bundle>((resolve, reject) => {
        assetManager.loadBundle(name, (err, bundle) => {
            if (err || !bundle) reject(err ?? new Error(`无法加载资源包 ${name}`));
            else resolve(bundle);
        });
    });
    pending.set(name, request);
    const clear = () => { pending.delete(name); };
    request.then(clear, clear);
    return request;
}

/** 首屏封面、主角和灵狐留在 resources，其余图片按实际用途分包。 */
export function artBundleName(key: string): string | null {
    if (/^(bg_def|def_)/.test(key)) return 'bundle_defense';
    if (/^(bg_dungeon_|dng_|tile_)/.test(key)) return 'bundle_dungeon';
    if (/^(mob_|boss_)/.test(key)) return 'bundle_dungeon_mobs';
    if (/^(rig2_)/.test(key)) return 'bundle_rigs';
    if (/^(rig3w?_|vfx_|fx_)/.test(key)) return 'bundle_rigs_fx';
    if (/^(bg_sea_|bg_island_|island_)/.test(key)) return 'bundle_islands';
    if (/^(bg_indoor_|bg_fish_|furn_|dish_|fish_|rod_|bait_|junk_)/.test(key)) return 'bundle_decor';
    if (key === 'bg_title_cover' || /^(rig_ow_|rig_fox_)/.test(key)) return null;
    return 'bundle_island_art';
}

export function loadAudioClip(key: string, done: (err: Error | null, clip?: AudioClip) => void): void {
    const music: Record<string, string> = {
        bgm_overworld: 'bundle_music', bgm_boss_1: 'bundle_boss1', bgm_boss_2: 'bundle_boss2',
    };
    void loadMediaBundle(music[key] ?? 'bundle_audio').then(
        bundle => bundle.load(key, AudioClip, done), err => done(err)
    );
}
