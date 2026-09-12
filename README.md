# 棋阁 · Chess Pavilion

支持 **中国象棋 / 国际象棋 / 围棋 / 五子棋 / 斗兽棋 / 跳棋** 六种棋类的在线对弈网页（Vue 3 + Vite + Node WebSocket）。

- **本地对战**：同屏轮流走子，支持悔棋
- **AI 对战**：四档难度（**简单 / 普通 / 困难 / 无法战胜**），你执先手，可悔棋
- **联机对战**：创建房间 → 4 位房间码 / 邀请链接发给朋友加入，服务器权威校验走法，断线自动重连
- **规则完整**：将军/将死/困毙、王车易位、吃过路兵、兵升变、三次重复与五十回合和棋；围棋提子/打劫(全局同形)/自杀禁着/双停着数子（中国规则，贴 7.5 目，可标死棋）；五子棋五连判定；斗兽棋鼠克象（岸上）、狮虎跳河（河中鼠可阻挡）、**陷阱弱化**（敌兽入陷阱战力归零可被任意己兽吃，陷阱中的兽主动出击同样无力）、攻穴获胜、全军覆没/无子可动判负、50 步无进展判和；**跳棋支持 2/3/4/6 人**（大厅可选人数，每人一色：红蓝绿黄紫橙），目标为出发营正对面，进营锁营、三次重复判和、无子可动淘汰垫底、率先占满对面营者夺魁后其余玩家继续争名次
- **记谱标准**：国际象棋 SAN（含 +/# 消歧）、象棋中文纵线记谱（炮二平五、馬8退7），其余棋种坐标记谱
- **零外部资源依赖**：国象棋子为 Wikimedia Cburnett 标准 SVG（已内置），其余全部 CSS/SVG 绘制，含合成音效

## AI：多重卷积评估器 + α-β 搜索

所有棋类 AI 共用一套自研框架（`src/games/cnn.js` + `src/games/search.js`），四档难度统一入口：

| 难度 | 说明 |
| --- | --- |
| 简单 | 一步浅算 + 大幅评估噪声，新手陪练 |
| 普通 | 两层搜索 + 适度噪声，会抓明显失误 |
| 困难 | 三层搜索 + 候选剪枝（topK）+ 静态吃子延伸 |
| 无法战胜 | 五层左右迭代加深深算，时间预算内全力以赴，无噪声 |

- **多重卷积评估器（`cnn.js`）**：把棋盘编码为多通道特征平面（兵力分布、推进纵深、中心/枢纽控制等），经两层 3×3 手工卷积核 + ReLU + 全局双池化 + 线性头，输出阵型分，作为评估函数的微调项（子力/棋型/距离等战术项始终主导，避免卷积分淹没主信号）。
- **α-β 负极大搜索（`search.js`）**：迭代加深 + 时间预算 + 根节点排序 + topK 候选剪枝；困难/无法战胜档启用**静态吃子延伸（quiescence）**消除水平线效应；国象评估内置重复局面惩罚（主动规避三次重复判和）。
- **各棋种特色**：五子棋五连窗棋型谱（活四/冲四/活三）+ 候选域收窄；围棋提子/救叫吃/打吃/防自撞气启发式；斗兽棋威胁检测（受攻折损、兽穴紧迫感、陷阱弱化）；跳棋采用**目标营多源 BFS 图距离的确定性贪心推进** + 前瞻防死锁（跳棋无吃子，差值博弈评估会陷入等待均衡，贪心推进才是正确架构），多人局每个 AI 玩家独立贪心推进，真人行动后 AI 依次连锁应手。

> 人数说明：跳棋在大厅可选 **2 / 3 / 4 / 6 人**（本地同屏与 AI 对战均支持，AI 对战为你 + 其余全 AI）；联机房间固定 2 人（服务器为双人座位架构）。

## 本地运行

```bash
npm install
npm run test:engines   # 规则引擎 + AI 自测（120+ 项断言）
npm run dev            # 前端 http://localhost:5175（联机需另开 npm start）
npm start              # 联机服务器 http://localhost:3001（开发时 /ws 已由 Vite 代理）
```

生产运行（前端 + 联机同一端口）：

```bash
npm run build
npm start              # 打开 http://localhost:3001 即玩
```

## ★ 部署到服务器要改哪里

**只需要改一个文件：[`server/config.mjs`](server/config.mjs)**

```js
export const PORT = Number(process.env.PORT || 3001)
```

- 把 `3001` 改成你想要的端口（也可以不改文件，启动时用环境变量：`PORT=80 node server/index.mjs`）
- 然后在本机执行：

```bash
npm install
npm run build
# 把整个项目上传服务器后执行：
npm start
```

- 防火墙/安全组放行该端口即可访问 `http://服务器IP:端口`。对局数据在内存中，重启服务器即清空。

**如果用 Nginx 反向代理**（可选，想走 80/443 时）：

```nginx
server {
    listen 80;
    server_name your.domain.com;
    location / {
        proxy_pass http://127.0.0.1:3001;          # 与 server/config.mjs 的端口一致
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;     # WebSocket 升级（联机必需）
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

> 说明：`npm run dev` 只是本地开发用（前端 5175 + 服务器 3001 两个进程）；线上部署不需要 Vite，
> `npm start` 会自动托管 `dist/` 静态页面并在同一端口提供 `/ws` 联机通道。

## 贴图说明

- `public/img/chess/` 内是已按规范命名的国象棋子贴图（`white-king.svg`、`black-pawn.svg` …共 12 枚，来源 Wikimedia Cburnett 标准棋子）。想换风格直接同名覆盖即可。
- 若某张贴图缺失，页面会自动回退为 Unicode 棋子字形，不影响运行。
- 象棋/围棋/五子棋的棋盘与棋子、斗兽棋的动物棋子（emoji 字形 + 圆片棋子）、跳棋的星形棋盘均为纯 CSS/SVG 绘制，无贴图依赖。

## 目录结构

```
ChessPlaytion/
├── server/
│   ├── index.mjs          # Express 静态托管 + WebSocket 房间服务器（权威校验走法）
│   └── config.mjs         # ★ 端口等服务器配置（部署改这里）
├── scripts/test-engines.mjs  # 引擎规则 + AI 自测
├── public/img/chess/      # 国象棋子贴图（规范命名，可同名替换）
└── src/
    ├── games/             # ★ 六套纯逻辑规则引擎（前端与服务器共用）
    │   ├── xiangqi/ chess/ go/ gomoku/ jungle/ checkers/
    │   │   └── engine.js  # 各棋种规则引擎（走法生成 / 落子 / 胜负判定）
    │   │   └── ai.js      # 各棋种四档难度 AI
    │   ├── cnn.js         # ★ 多重卷积评估器（两层 3×3 卷积 + 双池化，全棋种共用）
    │   ├── search.js      # ★ α-β 负极大搜索（迭代加深 / topK 剪枝 / 吃子延伸 / 四档难度参数）
    │   ├── ai.js          # AI 汇总与难度定义（简单/普通/困难/无法战胜）
    │   └── registry.js    # 棋种注册表
    ├── net/client.js      # WebSocket 客户端（自动重连）
    ├── state/store.js     # 对局状态（本地/联机统一入口）
    ├── sound.js           # WebAudio 合成音效
    └── components/        # 大厅 / 六种棋盘 / 侧栏 / 对局页
```

## 联机协议（简述）

客户端 ↔ `ws://<host>/ws`，JSON 消息：`create / join / action（走子、停着、标死子、确认数子、认输）/ rematch / leave`；
服务器回 `init / state（完整权威局面）/ opponent-online / toast / error`。刷新页面会携带
`sessionStorage` 中的座位密钥自动归位，关闭页面后座位可被重新入座。
