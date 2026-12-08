# 《异界小农场 2.0》TapTap / 微信小游戏构建与提审自检清单

> 最后更新：2026-12-04（同步实物资源 Bundle、广告点位和构建核验结果）

## 1. 工程与当前资产实测（Cocos Creator 3.8.8）
- **分辨率与方向**：`1280×720` 横屏（`fitHeight: true, fitWidth: false`），`build-templates/wechatgame/game.json` 已锁定 `"deviceOrientation": "landscape"`。
- **0 WASM 骨骼架构**：主角、青云灵狐、地牢及防线全 48 种怪物均采用纯 Cocos UI_2D 原生 Sprite 父子关节骨骼（`RigAnimator.ts` + `Rig3Metadata.ts`），无 Spine/DragonBones WASM 依赖，100% 兼容小游戏运行时。
- **当前原始资源体积统计**：
  - `assets/bundles/` 与首屏 `assets/resources/art/`：共 **960 张** PNG/JPG，约 **`13.17 MiB`**；
  - `assets/bundles/`：共 **38 份**音频（4 首 MP3 + 34 份 WAV），约 **`7.54 MiB`**；
  - 已将非首屏图片与音频移入具名 Cocos Asset Bundles，并由 `ArtLoader` / `MediaBundles` 按需加载。Creator 3.8.8 的本次构建产物约 **`26.32 MiB`**，但 `game.json` 尚未生成 `subpackages` 清单；Asset Bundle 目录本身不代表小游戏首包已拆分。提审前仍须在构建配置中把选定 Bundle 输出为小游戏分包，并在开发者工具核验主包体积。
- **商业化与存档模式**：**纯激励广告（零强制插屏、零内购）**，共 9 个游戏内激励点位（见 `assets/resources/catalogs/ad_config.json`）；Tap 小游戏广告按 TapTap 文档走 Dirichlet/TapADN。游戏进度继续落在本地双槽，并通过 Tap 云存档跨设备备份。设置页保留「导出本地存档码」与「添加到桌面 (TapTap)」入口。

## 2. 提审前必做的 3 项工程切换
1. **分包与纹理压缩（最关键）**：
   - 在 Cocos Creator **项目设置 → 压缩纹理** 中为小游戏平台配置 **WebP（质量 78~82%）** 或 **PNG 量化压缩**，预计可将 `13.17 MiB` 美术原图压缩，实际大小以目标平台构建结果为准；
   - 将非首屏必需的高体量 Bundle（地牢、防线、骨骼贴图、音频）配置为小游戏分包或远程资源包；当前构建配置尚未生成 `game.json.subpackages`，必须先完成这一步。不要仅凭 `assets/bundles/` 目录判定主包已拆分。最终构建必须在 `game.json` 生成 `subpackages` 清单，并在开发者工具实测 `main` 首包 **≤ 4 MB**、总包 **≤ 30 MB**。
2. **TapADN 激励广告位配置**：
   - Tap 小游戏需先在 TapTap 开发者中心开通并配置 Dirichlet/TapADN 广告变现，再把后台激励广告位 ID 填入 `assets/resources/catalogs/ad_config.json` 中对应点位的 `adUnitId`。TapTap 运行时已使用真实广告 API；ID 留空时会安全跳过且不发奖，编辑器预览仍使用 Mock。
   - 对应的 9 个业务点位：
     - `ad_dungeon_revive`（地牢原地复活）
     - `ad_defense_revive`（防线护印续战）
     - `ad_defense_bait`（防线鲜鱼香饵补给 / 本局+1救急位）
     - `ad_farm_accelerate`（农田紧急催熟）
     - `ad_qi_emergency`（灵脉枯竭急救）
     - `ad_battle_double`（战后收益翻倍）
     - `ad_merchant_refresh`（云游商人刷新 / 防线试用借卡）
     - `ad_altar_reroll`（地牢祭坛重选）
     - `ad_shop_heal`（地牢商铺回血）
3. **关闭开发调试模式**：
   - 确认构建时未勾选 `Debug`，确保 `DEV` 裁剪生效、右上角不显示 `DBG` 调试条。

## 3. Cocos Creator 3.8.8 构建步骤
1. 打开 **项目 → 构建发布**，选择 **微信小游戏 / TapTap 小游戏** 目标平台（工程已内置 `extensions/taptap-minigame-tools/`）。
2. 确认初始场景为 `assets/scenes/launch.scene`，勾选 **MD5 Cache** 与已配置的 **压缩纹理预设**。
3. 点击 **构建**，使用 TapTap 小游戏开发者工具导入构建目录进行真机预览与首包/分包体积核验。

## 4. 发布前真机冒烟检查
- [ ] **包体红线核验**：首包 ≤ 4 MB、整包 ≤ 30 MB、冷启动 < 5 秒，无 404 资源加载警告。
- [ ] **开屏封面与纯净界面**：冷启动正常展示国风封面；进入主岛后不出现 `DBG` 调试条，安全区无刘海遮挡。
- [ ] **主岛与骨骼表现**：主角上/下/左/右四向三视图无缝骨骼行走自然，青云灵狐随行与 Y-Sort 遮挡正常，灵狐献宝弹窗名称正确无 `undefined`。
- [ ] **百关防线核心体验**：第 1 关及第 11~13 关首波暖机节奏合理；撑天竹×穿云笋融合变身【穿云翠竹哨塔】且 3 路防空连射正常；鱼饵单局限 2 次 + 广告+1 救急与 3×3 控场特效清晰；凯旋与失守弹窗按钮正常无报错。
- [ ] **地牢与出海闭环**：双拇指战斗、翻滚、武器切换、Boss 骨骼与掉落灵狐吸宝正常；码头修复后出海远航正常。
- [ ] **激励广告真机联调**：9 个点位真实广告拉起、中途关闭不发奖、完整观看正确发奖且每日/单局次数限制生效。
- [ ] **本地与云存档**：切后台 (`onHide`) 本地双槽存档落盘；测试同一账号新设备可恢复较新的云档、本地较新时不会被覆盖、离线时游戏继续保存；「设置 → 导出本地存档码」可用。
- [ ] **音频合规**：首次点击后解锁音频，静音与音量调节生效。
