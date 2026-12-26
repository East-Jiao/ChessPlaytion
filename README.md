# 棋阁

Vue 3 + Vite 前端，Node.js + WebSocket 临时房间。五款棋都能同屏轮流、对战 AI 或邀请好友联机。AI 分简单、普通、困难，玩家执先手，计算优先使用 Web Worker。

| 棋种 | 人数 | 玩法 |
| --- | --- | --- |
| 中国象棋 | 2 | 将帅照面、蹩马腿、塞象眼、炮架、将死和困毙。红先，中文记谱 |
| 国际象棋 | 2 | 易位、吃过路兵、四种升变、将死、逼和、常见子力不足、三次重复和五十回合自动和棋，SAN 记谱 |
| 围棋 | 2 | 9、13、19 路，禁自杀和全局同形，双停后标死子，双方确认或继续下。数活子及地，白贴 7.5 目 |
| 五子棋 | 2 | 15 路自由规则，连续五子或以上获胜，无禁手 |
| 飞行棋 | 2～4 | 同屏、AI 和联机都可以选人数，首个让四架飞机全部到达的队伍获胜 |

这是休闲对弈规则。中国象棋未引入竞赛中的长将长捉裁决。围棋 AI 接受玩家对死子的标注。联机双方自行核对，改动标记需要重新确认。点击右上角「玩法」可看当前棋种说明。

## 本地运行

建议 Node.js 24 和 npm。在项目根目录运行以下命令，浏览器打开 [本机棋阁](http://localhost:3001)。

```sh
npm ci
npm run build
npm start
```

开发时另开终端执行 `npm run dev`，访问 [Vite 开发页](http://localhost:5175)。开发代理默认将 `/ws` 转给本机 3001 端口。两台设备联调时，使用可互访的局域网地址访问同一台主机的 3001 端口。

## B 站 Toy 投稿

先看 [Toy 官方 FAQ 第七节](https://www.bilibili.com/opus/1241171666570051585) 中联机、ZIP 入口和自建服务的说明。Toy 承载静态前端，联机需要另行部署房间服务，并在发布平台确认自建后端及自有 API 权限。

### 同屏与 AI 版

运行 `npm run build:toy`，将 `release/qige-toy.zip` 上传至 [Toy 管理端](https://www.bilibili.com/toy/publish)。包内根目录直接包含 `index.html`。静态资源为相对路径，未配置服务时隐藏在线入口，正常开局不请求 WebSocket。运行 `npm run test:toy` 还会生成 1280 × 720 的 `release/qige-cover.jpg`，供上传封面使用。

### 开启临时联机

1. 在有公网域名的服务器运行 `npm ci --omit=dev` 和 `npm start`，保留 `server/`、`src/games/` 与两个 npm 清单。只提供联机时无需复制 `dist/`。也可以在项目根目录构建下方的容器。
2. 用有效 TLS 证书和支持 WebSocket 升级的反向代理，将 `wss://你的域名/ws` 转给 Node 服务。确认 Toy 账号权限、实际页面来源和网络策略。
3. 在项目根目录新建已忽略的 `.env.toy.local`，写入 `VITE_ROOM_URL=wss://你的域名/ws`，替换为真实地址。所有 VITE 变量都会进入公开前端，不要填写任何私密凭据。
4. 重新执行 `npm run build:toy`，上传 `release/qige-toy-online.zip`。旧的同屏包不会被覆盖。删除该环境变量可恢复同屏包构建。
5. 在实际 Toy 预览页用两台设备测试房间码、刷新恢复、投票重开和音效。如果容器不保留邀请链接参数，可直接在「在线房间」输入四位码。

服务器默认 `PORT=3001`。用 `ROOM_ORIGINS` 指定允许的页面来源，例如 `https://example.org,https://play.example.org`，以真实页面的 Origin 为准。不配置时允许任意来源。公开部署建议限制来源，并在网关设置连接与请求速率限制。

```sh
docker build -t qige-rooms .
docker run --rm -p 127.0.0.1:3001:3001 qige-rooms
```

Nginx 的 HTTPS 站点可添加以下段落。

```nginx
location /ws {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 90s;
}
```

### 房间行为

- 同一房间满员后才可行动。服务端检查座位、回合和版本，执行规则，生成骰点并同步。重开需所有人投票同意，继续走棋会取消投票。
- 本地及 AI 可悔棋，联机不能悔棋。主动返回大厅释放座位，其他玩家可凭码接手。意外断线后座位保留约 10 分钟，同一标签页刷新可恢复。浏览器禁用会话存储时只支持页面内重连。
- 四位房间码仅适合临时好友局。房间保存在单个进程的内存里，所有人离开或超时后清理，重启即失效。多实例部署需要独立的房间路由和共享状态。

## 飞行棋规则

- 每人四机。掷 6 可任选一架出库到起点，或移动场上的一架；掷完 6 再掷，连续第三个 6 作废并换人。没有可移动的飞机时自动过轮。
- 公共环道共 52 格。按各队相对进度计，起点为 0，走到 50 后转入本队跑道 51～56。落在 4～44 的同色格跳 4 格。直达 20 格飞到 32 再跳到 36，落在 16 跳至 20 再飞到 32 即止。
- 每次落地撞回该格所有敌机，跳过的格子不撞。己方可叠机，每次仅移一架。可点棋盘或下方编号按钮。终点必须刚好到达，多余步数折返。多人认输退出竞争，剩一队时直接获胜。

## 回归验证

| 命令 | 覆盖范围 |
| --- | --- |
| `npm test` | 五棋规则和三档 AI、飞行棋 90 局模拟、真实 WebSocket 客户端同步与过期 |
| `npm run test:browser` | 构建普通版，在桌面和手机视口操作五棋、悔棋、数子、选机、AI、联机及刷新 |
| `npm run test:toy` | 构建 ZIP，校验包内文件，使用嵌套路径运行浏览器测试并生成封面 |

浏览器测试使用本机 Chrome，安装 Edge 时可将环境变量 `BROWSER` 设为 `msedge`。截图保存在 `node_modules/.qa/`。这些测试使用本地 HTTP 服务，不验证实际 B 站审核、域名权限或 App 内核。

## 资源与代码

- `src/games/` 下的引擎由前后端共用。每个棋种的 AI 独立实现，统一在 `ai.js` 注册。
- `server/rooms.mjs` 管理临时房间，`src/net/client.js` 负责连接与身份恢复。
- 山景、棋种插画、飞行棋棋盘和标志为本项目绘制的 SVG。音效使用 Web Audio。国际象棋实战棋子沿用仓库内置的 [Cburnett 棋子图](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)。
