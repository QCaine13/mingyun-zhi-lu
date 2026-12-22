# qimingxing-ports MCP 服务器

给 AI agent 用的港口地图编辑入口。它安全地读写 `src/content/ports/<id>.json`，和设计器 UI 编辑的是同一批文件：批量操作是原子的，每一步都会校验，写入用 rev 做冲突检测。每次修改后，服务器都会返回文本地图、分析结果和示意图，agent 不用再调一次就能看到改动结果。

## 注册

仓库根目录的 `.mcp.json` 已经注册了这个服务器，Claude Code 在**新会话**里会自动加载：

```json
{ "mcpServers": { "qimingxing-ports": { "command": "node", "args": ["tools/port-mcp/server.ts"] } } }
```

- 手动启动：`npm run mcp:ports`（stdio 协议；日志输出到 stderr）
- 环境变量：`QIMINGXING_PORTS_DIR` 指定港口目录，默认 `src/content/ports`；`QIMINGXING_PROPS_DIR` 指定道具定义目录，默认 `src/content/props`；`QIMINGXING_NPCS_DIR` 指定 NPC 原型目录，默认 `src/content/npcs`；`QIMINGXING_DEV_URL` 指定 dev server 地址，默认 `http://127.0.0.1:5173`
- 服务器不依赖 cwd，路径都按文件自身的位置解析

## CLI（无需注册，当前会话可直接用）

```sh
node tools/port-mcp/cli.ts list                                   # 工具列表及说明
node tools/port-mcp/cli.ts get_port '{"id":"sample-dock"}'
node tools/port-mcp/cli.ts apply_ops '{"id":"x","ops":[{"op":"paint","rect":{"x":0,"z":20,"w":60,"d":5},"ground":"water","level":0}]}'
node tools/port-mcp/cli.ts preview_port '{"id":"sample-dock","overlay":"hidden-yaw0"}' --out /tmp/dock.png
node tools/port-mcp/cli.ts apply_ops '{"id":"x","skipInvalid":true}' --ops-file ops.json   # ops.json：[...] 或 {"ops":[...]}
node tools/port-mcp/cli.ts render_map --args-file args.json
```

CLI 和服务器共用同一张工具表（`tools.ts`）。文本块打印到 stdout，图片存到 `--out` 指定的路径（不指定就存到临时文件，并打印路径）。工具返回错误时退出码为 1。

## 工具

| 工具 | 作用 |
| --- | --- |
| `get_design_guide` | 设计指南：坐标系、高度与通行规则、楼梯、建筑、道具、路灯、推荐流程（同服务器 instructions） |
| `list_registries` | 所有枚举（地面、风格、建筑类型、特征、墙/屋顶/瓦、道具、树、NPC 配色、遮阳篷、方向、楼梯、边界）和数值上限 |
| `list_ports` | 港口列表（id、名称、尺寸、风格、rev） |
| `get_port` | 读取港口：物件地图和分析（默认），可选 levels/json，可指定 region |
| `render_map` | 单层文本地图：ground / levels / objects |
| `create_port` | 新建港口（id 已存在时失败） |
| `duplicate_port` | 复制港口到新 id |
| `list_prop_defs` | 道具定义库（`src/content/props/<id>.json`）：名称、类别、摆法、构建方式、特征、参数、地域、预算 |
| `get_prop_def` | 读一个道具定义（文件文本 + rev + 登记表里的样子） |
| `create_prop_def` | 新建道具定义：完整定义、骨架或从模板复制（id 已存在时失败；dryRun） |
| `apply_prop_def_ops` | 原子批量修改道具定义（updatePropDef / addPart / updatePart / removePart / setAnimation / setStyleOverride；expectRev、dryRun） |
| `check_prop` | 道具验收（= `npm run prop:check -- <id>`）：结构、地域、图集、用到它的港口，以及由部件构建几何后的检查 2–5（贴图密度、占地、预算、动作）；在线的 7–9 不自动判定 |
| `preview_prop` | 道具定义的示意图（俯视占地 + 四面立面，带尺寸），离线 |
| `animate_prop` | 道具在游戏里的动作联系表（需要 dev server 和打开的游戏页）：单独摆在临时舞台港口上连拍 |
| `list_npc_defs` / `get_npc_def` | NPC 原型库（`src/content/npcs/<id>.json`：名称、种类、速度、停顿、默认日程、可搬物品、身高范围）与单个原型（文本 + rev + 用到它的港口） |
| `delete_prop_def` / `delete_npc_def` | 删除定义：文件移到所在目录的 `.trash/`（可恢复，不进 git），代码核心与仍被港口使用的定义拒绝删除（列出港口）；`expectRev`、`dryRun` |
| `create_npc_def` / `apply_npc_def_ops` | 新建原型（完整定义、模板复制或骨架）与原子修改（updateNpcDef / setRoutine；expectRev；dryRun 列出人群会变的港口） |
| `apply_ops` | 原子批量编辑（paint 支持 rect/line/cells，另有 fill、erase、resize，以及建筑、道具、楼梯、NPC、出生点、元数据的增删改）；支持 `expectRev`、`dryRun`、`skipInvalid`（跳过失败的 op 并列出原因，仍是一次原子写入） |
| `replace_port` | 用整份 JSON 替换港口（先校验，再按项目格式重新排版） |
| `validate_port` | 硬错误、带 key 的警告（可达性、门、密度、镜头遮挡）、真实移动可达性、最密的 5 个 16×16 窗口和统计 |
| `density_headroom` | 某个矩形（或整张图的 16 格粗网格）在 16×16 窗口 40% 上限之前还能加多少占地格 |
| `check_port` | 验收检查，等同 `npm run port:check -- <id>`；通过才算完成 |
| `simulate_npcs` | 人物验收，等同 `npm run npc:check -- <id>`：离线模拟固定 NPC 与人群生成器（默认 4 个时段依次 × 种子 1、2 × 每段 90 秒，与命令行相同；`acceptance: true` = 验收标准：种子 1–6 × 每段 90 秒；也可用 `seeds` / `seconds` / `period` 调整），返回结论、各时段人数表、最拥挤的格子、耗时和人流热力图 PNG；不写文件 |
| `preview_port` | 俯视示意图 PNG，纯 Node 渲染，不需要 dev server；`overlay: "hidden-yaw0"` 标出默认镜头看不到的地面，`"coverage"` 标出过密街区，`"headroom"` 标出还能加建的余量 |
| `screenshot_port` | 游戏真实 3D 截图（需要 `npm run dev`，并在浏览器里打开游戏页面）；`hero` 画出主角作比例参照，`cutaway` 控制遮挡剔除，`simTime` 固定模拟时钟（同一时刻同一画面），`frames` / `frameStep` 连拍成动作联系表 |

港口没有删除工具（内容定义可以删到 `.trash/`）。检查的细节默认是中文；`check_prop` / `simulate_npcs` 加 `lang: "en"`、命令行加 `--en` 输出英文，JSON 报告两种都有。坐标约定：x 向东，z 向南，z=0 是北边；1 格 = 1 世界单位。

## 密度与镜头规则

`analyzeLayout`（src/port/analyze.ts）中的 `DENSITY_TARGETS` 规定了以下目标：建筑覆盖率不超过 25%，最密的 16×16 窗口不超过 40%；默认镜头（yaw 0）下被遮挡的可达地面不超过 25%；功能建筑的门不能被遮挡，门前至少留 4 格空地，所在通道至少 4 格宽；出生点必须可见。镜头俯角为 38°，高出地面 h 的物体会遮住它北侧约 1.28·h 格。`get_design_guide` 中有完整说明。

## 验收命令

```sh
npm run port:check -- lisbon [--shots /tmp/lisbon-shots] [--dev-url http://127.0.0.1:5173] [--offline] [--allow key,key] [--report file.json]
npm run port:check:all   # 所有港口，只跑离线检查
npm run npc:check -- lisbon [--acceptance] [--seeds 1,2] [--seconds 90] [--heatmap f.png] [--report f.json] [--file port.json] [--lod]
npm run npc:check:all    # 所有港口的人物检查（2 个种子 × 4 个时段 × 30 秒，10 个港口约 3 秒）
npm run prop:check -- --all   # 所有道具定义（含几何检查 2–5）
npm run verify           # typecheck + test + sprites:check:ci + port:check:all + prop:check --all + npc:check:all + world:check + voyage:check + build
```

只有以下各项都通过，退出码才为 0：
- 文件能通过校验；
- 格式化往返逐字节一致；
- 没有分析警告，或者只有 `tools/port-check/allow.json` 中注明了原因的 key；
- 真实移动可达性没有问题。门、NPC、楼梯不可达属于硬错误，不能放行。

**完成标准**：`check_port` 通过，并且人物验收 `simulate_npcs {id, acceptance: true}`（= `npm run npc:check -- <id> --acceptance`：种子 1–6 × 每个时段 90 秒）通过。

人物检查（`npc:check` / `simulate_npcs`，实现在 `tools/npc-check/`，模拟核心在 `src/npc/`）只在以下情况全部满足时通过：NPC 寻路图与真实移动一致；日程里的每个目标、区域、巡逻点都能用真实移动到达；各时段人数不超预算（全港 150、每区 40、一个默认镜头视野 18×19 格内 40）；模拟中没有人停滞超过 5 秒、没有人站进建筑/阻挡道具/水里、功能建筑门格没有被占用超过 2 秒、出生点附近不扎堆。镜头视野的数值来自 `src/port/camera.ts`。

有 dev server 且打开了游戏页面时，还会做游戏内可见度抽样（yaw 0 时，主角露出不到一半的位置不超过 20%，关闭剔除）。`--shots` 会保存一套标准截图。连不上 dev server 时，在线检查显示为 SKIP，不算通过；加上 `--require-live` 后，SKIP 也会让命令失败。

## 港口格式 v3（人物与命名区域）

规格见 `docs/6-design/README.md` 的 G5 和两份提案。`formatPort` 写出 3，读取时兼容 1、2、3。现有港口已用 `npm run ports:migrate-v3` 迁移，只改了版本号，并给 NPC 补了 `npc-1`、`npc-2`… 编号。

- **已启用**
  - `zones`：命名区域，由矩形合并而成，可打标签；
  - NPC `id`、`archetype`、`routine`，其中日程动词可用 idle / wander / goto / patrol / carry / absent；
  - `population`：人群生成器，按时段设人数；
  - 道具 `id`、`rot` / `attach` / `span`，以及 rect / wall / span / roof 摆法（P2，已启用；挂点也可以挂在城墙 / 城门 / 城塔道具上）。
- **已写进规格、但校验时报错**（报错信息会写明哪一期开放；开关集中在 `src/port/layout.ts` 的 `V3_ENABLED`）
  - NPC 小数坐标（N1）；
  - `spots` 活动点（N4）；
  - 日程动词 work / talk / sit / lightLanterns（N4）。
- **新的操作**
  - `addZone` / `updateZone` / `removeZone`；
  - `addPopulation` / `updatePopulation` / `removePopulation`；
  - `addSpot` / `updateSpot` / `removeSpot`；
  - `updateNpc` / `removeNpc` / `updateProp` / `removeProp` 可以按 `{id}` 指定对象。
- **相关查看与检查**
  - `render_map` 新增 `layer: "zones"`，`preview_port` 新增 `overlay: "zones"`；
  - 分析会对两种情况发出警告：区域内没有可到达的格子（`zone-unreachable`），人数超出预算（`population-budget`）；
  - 校验拒绝把固定 NPC 放在功能建筑的门格上（也不能放在楼梯格上）；
  - `get_design_guide` 的 PEOPLE 一节说明怎样给港口配人：区域、人群生成器、带日程的固定 NPC、预算、各原型的默认日程，以及用 `simulate_npcs` 和 `preview_port overlay: "zones"` 验证。
