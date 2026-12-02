/**
 * 《异界小农场 2.0》V4：双轨国风音频引擎（真实 AudioClip 优先 + WebAudio 五声保底）
 * - SFX：优先加载 assets/resources/audio/sfx_*.wav（已内置 8 套分层打击/挥剑/翻滚/金币/爆破音效）
 * - BGM：优先加载 assets/resources/audio/bgm_{overworld|dungeon|boss|defense}.mp3；
 *   若对应 MP3 尚未放入目录，自动平滑降级为内置五声音阶合成 BGM，零报错。
 */

import { AudioClip, AudioSource, director, Node, resources } from 'cc';
import { GameApp } from '../app/GameApp';

export type SfxKind =
    | 'tap' | 'plant' | 'harvest' | 'coin' | 'pickup' | 'boom' | 'hit' | 'sword' | 'dodge' | 'shoot'
    | 'm_fire' | 'm_ice' | 'm_thunder' | 'm_poison' | 'm_cleave' | 'm_water' | 'm_beam'
    | 'wpn_heavy' | 'wpn_bow' | 'wpn_cannon' | 'wpn_thunder' | 'wpn_frost' | 'wpn_guqin' | 'wpn_homing'
    | 'wpn_popcorn' | 'wpn_firegun' | 'wpn_gourd' | 'wpn_lotus' | 'wpn_starstaff' | 'ricochet'
    | 'boss_roar' | 'boss_victory' | 'room_clear' | 'player_down'
    | 'boss_warn' | 'wpn_laser' | 'victory';

/** 兼容旧调用别名，统一映射到真实高品质 WAV 资源 */
const SFX_ALIAS_MAP: Partial<Record<SfxKind, SfxKind>> = {
    boss_warn: 'boss_roar',
    wpn_laser: 'wpn_thunder',
    victory: 'boss_victory',
};

/**
 * 等响度听感分层混音增益表（Fletcher-Munson 抗听觉疲劳曲线）：
 * - 高频高频次触发音（按钮/拾取露珠/金币/受击/普攻发射）严格压在 0.42~0.55，温润不刺耳；
 * - 怪物群攻压在 0.52 并延长最小重触发间隔，防止群怪集火叠音炸麦；
 * - 庆典凯旋/首领登场保留饱满仪式感（0.78~0.82）。
 */
const SFX_MIX_GAIN: Partial<Record<SfxKind, number>> = {
    tap: 0.42,
    pickup: 0.46,
    coin: 0.50,
    plant: 0.54,
    harvest: 0.56,
    shoot: 0.48,
    wpn_popcorn: 0.50,
    hit: 0.45,
    ricochet: 0.46,
    dodge: 0.54,
    sword: 0.60,
    wpn_bow: 0.56,
    wpn_homing: 0.58,
    wpn_lotus: 0.60,
    wpn_frost: 0.56,
    wpn_starstaff: 0.56,
    wpn_guqin: 0.64,
    wpn_heavy: 0.66,
    wpn_firegun: 0.64,
    wpn_gourd: 0.62,
    wpn_cannon: 0.66,
    wpn_thunder: 0.62,
    m_fire: 0.52,
    m_ice: 0.50,
    m_thunder: 0.50,
    m_poison: 0.50,
    m_cleave: 0.52,
    m_water: 0.54,
    m_beam: 0.52,
    boom: 0.68,
    boss_roar: 0.78,
    boss_victory: 0.82,
    room_clear: 0.72,
    player_down: 0.76,
};

const SFX_MIN_INTERVAL_MS: Partial<Record<SfxKind, number>> = {
    tap: 45,
    pickup: 50,
    coin: 55,
    hit: 65,
    shoot: 65,
    wpn_bow: 65,
    wpn_popcorn: 65,
    ricochet: 75,
    boom: 95,
    boss_roar: 260,
    boss_victory: 300,
    room_clear: 240,
    player_down: 260,
};
export type BgmTheme = 'overworld' | 'dungeon' | 'defense' | 'boss' | 'boss_alt';

interface BgmPattern {
    tempoMs: number;
    notes: number[];
    bass: number[];
    wave: OscillatorType;
}

const BGM_PATTERNS: Record<BgmTheme, BgmPattern> = {
    overworld: {
        tempoMs: 560,
        notes: [523.25, 659.25, 783.99, 659.25, 587.33, 440.0, 523.25, 0, 587.33, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 0],
        bass: [261.63, 0, 0, 0, 220.0, 0, 0, 0, 196.0, 0, 0, 0, 261.63, 0, 0, 0],
        wave: 'sine',
    },
    dungeon: {
        tempoMs: 360,
        notes: [440.0, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25, 440.0, 392.0, 440.0, 0, 329.63, 392.0, 440.0, 0],
        bass: [110.0, 0, 110.0, 0, 130.81, 0, 146.83, 0, 110.0, 0, 98.0, 0, 110.0, 0, 110.0, 0],
        wave: 'triangle',
    },
    defense: {
        tempoMs: 280,
        notes: [587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 523.25, 587.33, 659.25, 783.99, 880.0, 0, 783.99, 659.25],
        bass: [146.83, 0, 146.83, 0, 130.81, 0, 146.83, 0, 110.0, 0, 130.81, 0, 146.83, 146.83, 196.0, 0],
        wave: 'triangle',
    },
    boss: {
        tempoMs: 230,
        notes: [440.0, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0, 659.25, 0, 783.99, 659.25, 587.33, 523.25, 440.0, 0],
        bass: [110.0, 110.0, 0, 110.0, 130.81, 0, 146.83, 146.83, 110.0, 110.0, 0, 98.0, 110.0, 0, 146.83, 110.0],
        wave: 'sawtooth',
    },
    boss_alt: {
        tempoMs: 215,
        notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 0],
        bass: [130.81, 0, 130.81, 0, 146.83, 0, 164.81, 146.83, 110.0, 0, 130.81, 0, 146.83, 146.83, 196.0, 0],
        wave: 'triangle',
    },
};

export class AudioManager {
    private static _inst: AudioManager | null = null;
    private _ctx: AudioContext | null = null;
    private _bgmTimer: ReturnType<typeof setInterval> | null = null;
    private _bgmTheme: BgmTheme = 'overworld';
    private _bgmStep = 0;

    private _audioNode: Node | null = null;
    private _bgmSource: AudioSource | null = null;
    private _sfxSource: AudioSource | null = null;
    private _sfxCache = new Map<string, AudioClip | null>();
    private _lastSfxAt = new Map<string, number>();
    private _bgmCache = new Map<string, AudioClip | null>();
    private _bgmLoading = new Set<string>();
    private _sfxLoading = new Set<string>();

    public static get inst(): AudioManager {
        if (!this._inst) this._inst = new AudioManager();
        return this._inst;
    }

    public get bgmVolume(): number {
        return GameApp.inst?.saveData?.settings.bgmVolume ?? 0.8;
    }

    public get sfxVolume(): number {
        return GameApp.inst?.saveData?.settings.sfxVolume ?? 0.9;
    }

    public get overworldBgmEnabled(): boolean {
        return GameApp.inst?.saveData?.settings.overworldBgmEnabled ?? true;
    }

    public get bossBgmEnabled(): boolean {
        return GameApp.inst?.saveData?.settings.bossBgmEnabled ?? true;
    }

    public setOverworldBgmEnabled(enabled: boolean): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.settings.overworldBgmEnabled = enabled;
        app.persist('settings_overworld_bgm');
        if (this._bgmTheme === 'overworld') {
            if (!enabled) this.stopBgm();
            else this.playBgm('overworld');
        }
    }

    public setBossBgmEnabled(enabled: boolean): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.settings.bossBgmEnabled = enabled;
        app.persist('settings_boss_bgm');
        if (this._bgmTheme === 'boss' || this._bgmTheme === 'boss_alt') {
            if (!enabled) this.stopBgm();
            else this.playBgm(this._bgmTheme);
        }
    }

    public get defenseBgmEnabled(): boolean {
        return GameApp.inst?.saveData?.settings.defenseBgmEnabled ?? true;
    }

    public setDefenseBgmEnabled(enabled: boolean): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.settings.defenseBgmEnabled = enabled;
        app.persist('settings_defense_bgm');
        if (this._bgmTheme === 'defense') {
            if (!enabled) this.stopBgm();
            else this.playBgm('defense');
        }
    }

    private _ensureAudioSources(): void {
        if (this._audioNode && this._audioNode.isValid && this._bgmSource && this._sfxSource) return;
        const scene = director.getScene();
        if (!scene) return;
        const n = new Node('AudioManagerHost');
        n.parent = scene;
        this._audioNode = n;
        this._bgmSource = n.addComponent(AudioSource);
        this._bgmSource.loop = true;
        this._bgmSource.playOnAwake = false;
        this._sfxSource = n.addComponent(AudioSource);
        this._sfxSource.loop = false;
        this._sfxSource.playOnAwake = false;
    }

    public setBgmVolume(v: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        const clamped = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
        app.saveData.settings.bgmVolume = clamped;
        app.persist('settings_bgm');
        if (this._bgmSource) {
            this._bgmSource.volume = clamped;
        }
        if (clamped <= 0.01) {
            this.stopBgm();
        } else if (!this._bgmTimer && !(this._bgmSource && this._bgmSource.playing)) {
            this.playBgm(this._bgmTheme);
        }
    }

    public setSfxVolume(v: number): void {
        const app = GameApp.inst;
        if (!app?.ready) return;
        app.saveData.settings.sfxVolume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
        app.persist('settings_sfx');
    }

    private _ensureContext(): AudioContext | null {
        try {
            const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
                ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!Ctx) return null;
            if (!this._ctx) this._ctx = new Ctx();
            if (this._ctx.state === 'suspended') void this._ctx.resume();
            return this._ctx;
        } catch {
            return null;
        }
    }

    /** 切换并播放对应场景 BGM：优先加载 resources/audio/bgm_<theme>.mp3，缺失自动降级为五声合成 */
    private _isThemeEnabled(theme: BgmTheme): boolean {
        if (theme === 'dungeon') return false;
        if (theme === 'overworld') return this.overworldBgmEnabled;
        if (theme === 'boss' || theme === 'boss_alt') return this.bossBgmEnabled;
        if (theme === 'defense') return this.defenseBgmEnabled;
        return true;
    }

    public playBgm(theme: BgmTheme): void {
        if (!this._isThemeEnabled(theme)) {
            this._bgmTheme = theme;
            this.stopBgm();
            return;
        }
        const alreadyPlaying = this._bgmTheme === theme && (!!this._bgmTimer || !!(this._bgmSource && this._bgmSource.playing));
        if (alreadyPlaying) return;
        this._bgmTheme = theme;
        this._bgmStep = 0;
        this.stopBgm();

        if (this.bgmVolume <= 0.01) return;
        this._ensureAudioSources();

        const key = theme === 'boss' ? 'bgm_boss_1' : theme === 'boss_alt' ? 'bgm_boss_2' : `bgm_${theme}`;
        if (this._bgmCache.has(key)) {
            const cached = this._bgmCache.get(key);
            if (cached && this._bgmSource) {
                this._bgmSource.stop();
                this._bgmSource.clip = cached;
                this._bgmSource.currentTime = 0;
                this._bgmSource.volume = this.bgmVolume;
                this._bgmSource.loop = true;
                this._bgmSource.play();
                return;
            }
            this._startSynthBgm(theme);
            return;
        }

        if (this._bgmLoading.has(key)) return;
        this._bgmLoading.add(key);
        resources.load(`audio/${key}`, AudioClip, (err, clip) => {
            this._bgmLoading.delete(key);
            if (!err && clip) {
                this._bgmCache.set(key, clip);
                if (this._bgmTheme === theme && this.bgmVolume > 0.01 && this._isThemeEnabled(theme)) {
                    this.stopBgm();
                    this._ensureAudioSources();
                    if (this._bgmSource) {
                        this._bgmSource.stop();
                        this._bgmSource.clip = clip;
                        this._bgmSource.currentTime = 0;
                        this._bgmSource.volume = this.bgmVolume;
                        this._bgmSource.loop = true;
                        this._bgmSource.play();
                    }
                }
            } else {
                this._bgmCache.set(key, null);
                if (this._bgmTheme === theme && this.bgmVolume > 0.01 && this._isThemeEnabled(theme)) {
                    this._startSynthBgm(theme);
                }
            }
        });
    }

    private _startSynthBgm(theme: BgmTheme): void {
        if (this._bgmTimer) return;
        const ctx = this._ensureContext();
        if (!ctx) return;
        const pat = BGM_PATTERNS[theme] ?? BGM_PATTERNS.dungeon;
        this._bgmTimer = setInterval(() => {
            this._tickBgmNote(pat);
        }, pat.tempoMs);
    }

    public stopBgm(): void {
        if (this._bgmTimer) {
            clearInterval(this._bgmTimer);
            this._bgmTimer = null;
        }
        if (this._bgmSource) {
            this._bgmSource.stop();
        }
    }

    private _tickBgmNote(pat: BgmPattern): void {
        const vol = this.bgmVolume;
        if (vol <= 0.01) return;
        const ctx = this._ensureContext();
        if (!ctx || ctx.state !== 'running') return;

        const idx = this._bgmStep % pat.notes.length;
        this._bgmStep += 1;
        const now = ctx.currentTime;

        const leadFreq = pat.notes[idx];
        if (leadFreq > 0) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = pat.wave;
            osc.frequency.setValueAtTime(leadFreq, now);
            const peak = (pat.wave === 'sawtooth' ? 0.028 : 0.046) * vol;
            const dur = (pat.tempoMs / 1000) * 1.35;
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(peak, now + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + dur + 0.03);
        }

        const bassFreq = pat.bass[idx];
        if (bassFreq > 0) {
            const bOsc = ctx.createOscillator();
            const bGain = ctx.createGain();
            bOsc.type = 'sine';
            bOsc.frequency.setValueAtTime(bassFreq, now);
            const bDur = (pat.tempoMs / 1000) * 1.8;
            bGain.gain.setValueAtTime(0.001, now);
            bGain.gain.linearRampToValueAtTime(0.042 * vol, now + 0.03);
            bGain.gain.exponentialRampToValueAtTime(0.0008, now + bDur);
            bOsc.connect(bGain);
            bGain.connect(ctx.destination);
            bOsc.start(now);
            bOsc.stop(now + bDur + 0.03);
        }
    }

    /** 播放高质感分层 WAV 音效（assets/resources/audio/sfx_*.wav），加载失败自动回退 WebAudio */
    public playSfx(rawKind: SfxKind): void {
        const baseVol = this.sfxVolume;
        if (baseVol <= 0.01) return;
        const kind = SFX_ALIAS_MAP[rawKind] ?? rawKind;
        const mixGain = SFX_MIX_GAIN[kind] ?? (kind.startsWith('m_') ? 0.52 : 0.58);
        const vol = Math.min(1, baseVol * mixGain);
        const minInterval = SFX_MIN_INTERVAL_MS[kind] ?? (kind.startsWith('m_') ? 110 : 60);
        const nowMs = Date.now();
        const prevMs = this._lastSfxAt.get(kind) ?? 0;
        if (nowMs - prevMs < minInterval) return;
        this._lastSfxAt.set(kind, nowMs);
        this._ensureAudioSources();

        const key = `sfx_${kind}`;
        if (this._sfxCache.has(key)) {
            const clip = this._sfxCache.get(key);
            if (clip && this._sfxSource) {
                this._sfxSource.playOneShot(clip, vol);
                return;
            }
            this._playSynthSfx(kind, vol);
            return;
        }

        if (this._sfxLoading.has(key)) return;
        this._sfxLoading.add(key);
        resources.load(`audio/${key}`, AudioClip, (err, clip) => {
            this._sfxLoading.delete(key);
            if (!err && clip) {
                this._sfxCache.set(key, clip);
                this._ensureAudioSources();
                this._sfxSource?.playOneShot(clip, vol);
            } else {
                this._sfxCache.set(key, null);
                this._playSynthSfx(kind, vol);
            }
        });
    }

    private _playSynthSfx(kind: SfxKind, vol: number): void {
        const ctx = this._ensureContext();
        if (!ctx) return;
        try {
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const freqMap: Partial<Record<SfxKind, [number, number, number]>> = {
                tap: [523, 587, 0.07],
                plant: [440, 659, 0.11],
                harvest: [587, 880, 0.15],
                coin: [659, 880, 0.14],
                pickup: [587, 784, 0.12],
                boom: [160, 72, 0.22],
                hit: [330, 220, 0.08],
                sword: [640, 260, 0.10],
                dodge: [420, 210, 0.09],
                shoot: [760, 320, 0.08],
                m_fire: [520, 260, 0.14],
                m_ice: [1280, 720, 0.14],
                m_thunder: [1120, 360, 0.15],
                m_poison: [360, 680, 0.14],
                m_cleave: [720, 240, 0.13],
                m_water: [640, 340, 0.15],
                m_beam: [980, 480, 0.16],
                wpn_heavy: [320, 110, 0.14],
                wpn_bow: [880, 340, 0.09],
                wpn_cannon: [280, 88, 0.14],
                wpn_thunder: [1280, 420, 0.14],
                wpn_frost: [1320, 880, 0.12],
                wpn_guqin: [659, 784, 0.18],
                wpn_homing: [880, 1318, 0.14],
                wpn_popcorn: [784, 1174, 0.10],
                wpn_firegun: [740, 340, 0.12],
                wpn_gourd: [520, 960, 0.14],
                wpn_lotus: [660, 1046, 0.12],
                wpn_starstaff: [880, 1174, 0.16],
                ricochet: [784, 988, 0.08],
                boss_roar: [260, 130, 0.45],
                boss_victory: [587, 1174, 0.55],
                room_clear: [587, 880, 0.32],
                player_down: [392, 220, 0.42],
            };
            const [f0, f1, dur] = freqMap[kind] ?? [440, 320, 0.08];
            osc.type = kind === 'boom' ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f0, now);
            osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
            gain.gain.setValueAtTime(0.14 * vol, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + dur + 0.02);
        } catch {
            // 宿主不支持 WebAudio 时静默跳过
        }
    }
}
