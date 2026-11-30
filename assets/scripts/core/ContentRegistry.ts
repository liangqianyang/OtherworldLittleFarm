/**
 * 《异界小农场 2.0》（V3 第一期）：全数据驱动内容包注册中心（ContentRegistry）
 * - 统一托管作物、鱼鲜、兵器、催熟道具、广告配置及未来资料片（食谱/装扮/新大洲/百关配置）的静态条目。
 * - 支持按 packId 热追加注册，新资料片只需放入新 JSON 内容包即可被商店、图鉴、任务自动识别，无需硬编码。
 */

export interface IdentifiableEntry {
    id: string;
}

export interface ContentPackManifest {
    packId: string;
    version: string;
    namespace: string;
    count: number;
}

export class ContentRegistry {
    private static _inst: ContentRegistry | null = null;

    private readonly _namespaces = new Map<string, Map<string, IdentifiableEntry>>();
    private readonly _packs = new Map<string, ContentPackManifest>();

    public static get inst(): ContentRegistry {
        if (!this._inst) this._inst = new ContentRegistry();
        return this._inst;
    }

    /** 注册或热追加一个内容包到指定命名空间（同 ID 后注册覆盖先注册，支持热修补） */
    public registerPack<T extends IdentifiableEntry>(
        packId: string,
        namespace: string,
        items: T[],
        version = '3.0.0'
    ): void {
        let bucket = this._namespaces.get(namespace);
        if (!bucket) {
            bucket = new Map<string, IdentifiableEntry>();
            this._namespaces.set(namespace, bucket);
        }
        for (const item of items) {
            if (!item || !item.id) continue;
            bucket.set(item.id, item);
        }
        this._packs.set(`${packId}:${namespace}`, {
            packId,
            version,
            namespace,
            count: items.length,
        });
    }

    public get<T extends IdentifiableEntry>(namespace: string, id: string): T | undefined {
        return this._namespaces.get(namespace)?.get(id) as T | undefined;
    }

    public getAll<T extends IdentifiableEntry>(namespace: string): T[] {
        const bucket = this._namespaces.get(namespace);
        return bucket ? (Array.from(bucket.values()) as T[]) : [];
    }

    public has(namespace: string, id: string): boolean {
        return this._namespaces.get(namespace)?.has(id) ?? false;
    }

    public count(namespace: string): number {
        return this._namespaces.get(namespace)?.size ?? 0;
    }

    public listNamespaces(): string[] {
        return Array.from(this._namespaces.keys());
    }

    public listPacks(): ContentPackManifest[] {
        return Array.from(this._packs.values());
    }

    public clearNamespace(namespace: string): void {
        this._namespaces.delete(namespace);
    }

    public clearAll(): void {
        this._namespaces.clear();
        this._packs.clear();
    }
}
