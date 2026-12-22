# 角色精灵图转换（tools/sprites）

`convert_sheet.py` 把外部工具交付的「平底色、无 alpha、行 × 列走路帧」角色图，转换成引擎可直接加载的透明精灵表 + JSON 元数据。只依赖 Python 3 + Pillow + numpy，可重复运行，所有数值都是参数。

## 1:1 网格交付（当前 Qsir 使用的格式）

美术工具现在直接交付 1:1 逻辑像素、真 alpha、固定单元格的图（Qsir：`64×76` 单元格，9 列 = 第 0 列站立帧 + 8 帧两步走路，4 行 = 下/左/右/上）。一键重跑：

```bash
tools/sprites/build_qsir.sh            # 报告写到系统临时目录 sprite-reports/qsir
tools/sprites/build_qsir.sh /some/dir  # 报告写到指定目录
```

它调用 `convert_sheet.py --cell 64x76 --idle-col 0`：不抠图、不缩放、不减色、不改肤色，只做测量（半透明像素、色数、单像素游程占比、每帧身高/头顶/头中心/头宽/脚宽、是否碰到单元格边、k 与 k+4 帧剪影对比、实测步幅与脚滑倍数）和一项可选修正：`--fix-baseline row` 把脚底没落在行基线上的帧整像素下移/上移（目前左向第 1–4 帧离地 1 像素）。输出 `public/sprites/qsir.png/json`，元数据里记录源文件 sha1。

### 抠图残留（去白边，`--defringe on`，build_qsir.sh 默认开启）

美术工具的抠图会在人物轮廓上留下**完全不透明**的浅色残留（旧底色那一族：`#efefeb`、`#bcb4a4`、`#e2dbc5`），只查 alpha 是查不出来的；走路时这些像素每帧位置不同，看起来就是一闪一闪的白边。脚本按「颜色 + 上下文」识别：

- 候选：不透明、亮度 > `--fringe-light`（0.6）、饱和度 < `--fringe-sat`（0.25）的像素；
- 保留为美术：碰到皮肤（眼白、手边的花边袖口）、碰到剑身的冷灰钢色（刀光，鞋底除外）、在同一行多数帧的同一位置（±1 像素）都出现（扣子、领口两端、袖子开衩）、属于上半身较大的浅色块（领口花边、袖子开衩）；
- 判为残留：(a) 完全贴在轮廓上的小浅色碎点（≤ `--fringe-max-component` 像素）；(b) 下半身（`--fringe-lower-zone`，腿、靴子、披风下摆、两腿之间的缝）里不碰皮肤的浅色像素；(c) 身体内部孤立的单个浅色像素；(d) 头发轮廓上的浅色像素；
- 处理：突出在轮廓外（相邻不透明像素 ≤ 2）的改为透明，否则改成相邻最暗的非残留颜色（描边/阴影），避免在描边上开缺口。完全透明的像素一律清成 RGB 0。

报告里有 `lightFringePerFrame`（每帧改了几个像素）、`defringeChanged`（清除/重着色数量）和 `defringe-before-marked-after-x8.png`（原图 / 品红标记 / 处理后）；JSON 元数据的 `qa` 字段记录源图残留数与处理后剩余数，`tests/spriteSheet.test.ts` 会独立解码 PNG 检查「轮廓上孤立的浅色像素」数量，超过阈值就失败。

### 交付要求补充（给出图工具）

- 轮廓上和轮廓内都不能有底色那一族的颜色：抠图边缘必须是角色自己的描边色，两腿之间、手臂与身体之间、披风摆动的空隙必须是透明而不是浅灰白；
- 完全透明的像素不得带颜色（RGB 全 0）；
- 我们的检测方法：亮度 > 0.6 且饱和度 < 0.25 的不透明像素，落在轮廓上、且不与其他浅色像素或皮肤相邻的，计为残留；一张合格的图应当是 0（领口、袖口等有意画的白色除外）。

## 用法（旧格式：平底色、无 alpha、AI 放大像素图）

```bash
python3 tools/sprites/convert_sheet.py <旧格式整图.png> \
  --name qsir --out-dir public/sprites --report-dir /tmp/qsir-report --default-variant hi \
  --variant hi:64:48:0.5:dominant:8 --variant native:32:24:0.45:dominant:8 \
  --recolor "hue=10-35,sat=0.15-0.5,val=0.7-1:#8a4f3c,#c98e6b,#e4b490" \
  --walk "right=0-3:1" --idle "down=1,left=1,right=1,up=0"
```

输出：`<name>-hi.png/.json`、`<name>-native.png/.json`，以及 `--default-variant` 指定的 `<name>.png/.json`（`public/sprites/qsir-v1.*` 就是这样从旧图生成的，可用 `?hero=qsir-v1` 对比）；报告目录里有 ×6 放大的棋盘格接触表（`contact-*.png`）、每个朝向的走路 GIF（`walk-<变体>-<朝向>.gif`）、源图诊断图（`source-diagnostics.png`：抠图、检测框、锚点、基线）和全部测量数据 `report.json`。

## 流程

1. **去底**：从图像边缘泛洪填充背景色（`--bg auto` 取边框中位色，容差 `--bg-tol`），封闭的背景色小洞（腿间、臂弯）只有接近纯背景色且面积 ≥ `--pocket-min` 才挖空。结果是硬 alpha，没有半透明边。
2. **按内容找人**：先按行投影分出行带，再在行带内按列投影分出每个人物（不信任名义网格）。
3. **测量**：包围盒、脚底、头部水平质心（`--head-frac`）、站姿宽度、伪像素间距（边缘能量的频谱峰）。
4. **网格对齐**（`--snap auto`）：按伪像素格中心重采样；只有残差确实下降时才启用（Qsir 源图没有通过，见报告）。
5. **调色板 + 主色投票缩小**：先用中位切分建调色板（`--palette-weight sqrt` 让少量但重要的颜色——剑刃、领口、眼睛——也能分到色位），再把每个输出像素取面积加权的主色；`detail` 参数按亮度对比加权，让 1–2 像素的眼睛、睫毛线、描边在缩小后仍能留下一个深色像素。轮廓最外 1 像素（`--fringe`，抗锯齿杂边）不参与取色。
6. **规范化**：每行一个缩放（各朝向中位身高一致），每行一条脚底基线，水平以头部为锚点居中（不以包围盒/披风居中，避免走路左右抖）。
7. **可选重新配色**（`--recolor`）：按 HSV 范围选中调色板中的一段色阶（如肤色），按亮度重新铺到目标色阶上，用于让精灵的肤色与场景美术的色板处于同一明度范围。
8. **元数据**：`frameWidth/frameHeight/columns/rows/directions/walk/idle/fps/stride/texelsPerUnit/baseline/anchorX`（引擎侧见 `src/spriteSheet.ts`）。`walk`、`idle`、`fps`、`stride` 都可以按朝向分别给出。

## 走路节奏

`fps` 由 `--steps-per-second`（默认 2 步/秒）和每个朝向的「列表里画了几步」算出。`--walk` 可以按朝向指定使用哪些帧以及它们包含几步，例如 `right=0-3:1` 表示右向只用前 4 帧、这 4 帧是一步。`--stride auto` 会写入按实测步幅驱动的 `stride`（脚不打滑，但在游戏 3.4 单位/秒的速度下会变成每秒约 6 步，太快）；默认 `none`，按时间播放。

## 交付规范（给出图工具）

见 look-test 报告中的「交付要求」一节；核心：透明底或纯平底、严格的整数像素网格、每行同一人物比例与同一基线、每个朝向一个完整双步循环、单独的站立帧、肤色中间调不高于场景色板、眼睛至少 2×2 逻辑像素且与肤色有足够明度差。

## 人物/动物精灵图验收（`npm run sprites:check`）

`npm run sprites:check` 检查 `public/sprites/npc/` 里的全部精灵图（逐张一行中文结论），并把合格的写进打包索引 `src/game/npcSheets.json`；`npm run verify` 里的 `sprites:check:ci` 只检查索引里已有的图，文件夹里新出现的、坏的或没写完的图只提示一行、不会让 verify 失败。开发服务器（`npm run dev`）会立刻显示文件夹里所有合格的新图，正式构建只用索引里的图。
