# 异界小农场 2.0 | OtherworldLittleFarmV2

> 国风奇幻水彩绘本风 · **种田经营 × 元气地牢 × PvZ 策略封印防线**（Cocos Creator **3.8.8** · TypeScript · `1280×720` 横屏 · 面向 TapTap / 微信小游戏）

## 核心玩法与当前实装进度（V2.0 / V9）

- **阔境国风主岛与节气种田**（`2880×1620` 拼装水彩大地图）
  - 48 天四季 × 二十四节气生态，30 块分阶开荒耕地，支持长按连片浇水/播种/收获、离线上限生长与双槽安全存档。
  - **三向无缝原画骨骼主角（`OverworldPlayerRigView`）**：基于手绘三视图像素级拆层，正面/侧面/背面平滑阻尼步态与挥臂交互；与地牢 360° 武器瞄准骨骼（`PlayerRigView`）解耦。
  - **伴生灵宠「青云灵狐」（`SpiritFoxRigView`）**：主岛随行润田寻珍献礼、地牢自动吸附战利品、塔防自动跑动拾取天罡灵露。
- **雅居室内装扮、灶棚灵膳与三河段垂钓**
  - 独立室内网格家具摆放与舒心度祝福；室外灶棚烹饪灵膳/鱼汤；上游寒溪、中游荷塘（动态游鱼）、下游入海口 QTE 垂钓。
  - 4 位核心 NPC（陆伯、江老、玄墨、阿棠）对话商店、万物图鉴与南岸码头修缮出海远航。
- **异世界元气地牢**
  - 双拇指战斗 HUD、多章节房间链、近战/远程/雷杖/飞剑匣等多派系国风武器、360° 团身翻滚与便携灵植；全章节小怪、精英统领与 20+ 首领均配备原生 Cocos 2D 骨骼动画。
- **百关六大地形「封印防线」（V9 平衡完全体）**
  - **100 关六大交互地形**：三路灵茵、五路灵脉（✦聚灵+32%）、碧玉水路、夜雾焦岩、玄冰导电径、太虚共鸣星坪（★星阵共鸣），悬停/点格即时显示精确数值提示。
  - **27 种守卫灵植 + 一体融合哨塔**：含 8 大节庆绝品灵植；「撑天竹 / 紫霄竹 × 穿云笋」融合进化为一体手绘 **穿云翠竹哨塔 / 紫霄雷羽哨塔**（双发连矢 + 3 路跨行防空 1.5× 暴击 + 越障透雾 + 链雷弹射）。
  - **48 种防线妖物/统领/妖王全骨骼**：校准全部原画朝向，22 种双腿交替真迈步（`rig3_*`）+ 3 种 360° 旋转车轮/抛石臂（`rig3w_*`）+ 驻足射击状态机。
  - **四维平衡与战术道具**：黄金灵露经济曲线 + 四段式波次暖机 + 3×3 范围青花瓷鲜鱼香饵（每局限 2 次 + 1 次广告救急位）。
- **激励广告、云存档与音频瘦身**
  - TapTap 构建使用真实激励广告 API，按完整观看回调发奖；编辑器预览保留 Mock。Tap 小游戏广告需通过 Dirichlet/TapADN 开通，目前 [ad_config.json](assets/resources/catalogs/ad_config.json) 的 9 个业务点位等待填入后台广告位 ID，未配置时会跳过奖励。
  - TapTap 云存档在启动时比较本地与云端 `savedRealTimeMs`，恢复较新的进度；本地双槽存档持续可用，云端备份合并本地变化并按三分钟间隔上传。
  - 全目录 38 份音频（4 首 BGM + 34 份音效）约 `7.54 MiB`，4 首 BGM 均为 96 kbps MP3。

## 工程目录概览

```text
assets/
├── scenes/launch.scene              # 唯一入口场景（1280×720 横屏 Fit Height）
├── resources/
│   └── catalogs/                    # 9 份静态配表（plants / fish / weapons / defense_stages / ad_config 等）
├── bundles/                        # Cocos Asset Bundles；ArtLoader / MediaBundles 按需加载
│   ├── bundle_defense/              # 防线贴图
│   ├── bundle_dungeon/              # 地牢场景、怪物与 Boss 贴图
│   ├── bundle_rigs/                 # 角色、怪物与特效骨骼贴图
│   ├── bundle_islands/              # 外岛与海图贴图
│   ├── bundle_decor/                # 室内、钓鱼与家具贴图
│   ├── bundle_island_art/           # 主岛环境与通用贴图
│   ├── bundle_audio/                # 音效；另有主岛和 Boss BGM Bundle
└── scripts/
    ├── app/                         # GameApp 启动入口
    ├── core/                        # ArtLoader / MediaBundles / AudioManager / DataManager / RigAnimator / AdService / SaveManager
    ├── gameplay/                    # farm / overworld / dungeon / defense / islands 核心系统
    └── ui/                          # OverworldHUD / DefenseOverlay / DungeonOverlay / FishingOverlay / IndoorOverlay / VoyageOverlay
docs/                                # 开发计划与美术规范文档
extensions/taptap-minigame-tools/    # TapTap 小游戏构建转换插件
```

## 快速运行（Cocos Creator 3.8.8）

1. 打开 **Cocos Dashboard** → 导入本项目目录，引擎版本选择 **Cocos Creator 3.8.8**。
2. 打开场景 `assets/scenes/launch.scene`，点击顶部 **运行预览** 即可体验完整主岛、地牢与百关封印防线。
3. 开发预览模式下右上角提供 `DBG` 调试条（支持跳天、加金币/全灵植、开关防线全卡试用、打印/重置存档）；正式构建发布版自动裁剪隐藏。

## 相关文档

- 开发进度与路线图：[docs/design/otherworld-little-farm-v2-dev-plan.md](docs/design/otherworld-little-farm-v2-dev-plan.md)
- TapTap 小游戏构建与提审清单：[TAPTAP_RELEASE_CHECKLIST.md](TAPTAP_RELEASE_CHECKLIST.md)
- 美术画风提示词参考：[docs/assets/v1-guofeng-art-assets-and-prompts.md](docs/assets/v1-guofeng-art-assets-and-prompts.md)
