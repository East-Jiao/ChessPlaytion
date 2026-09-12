// 多重卷积评估器（Multi-Conv Evaluator）
// 所有棋种 AI 共用的「卷积神经网络式」局面特征提取器：
//   输入特征平面(多通道) → 第一层 3×3 卷积(多核+ReLU) → 第二层 3×3 卷积(多核+ReLU)
//   → 全局最大/平均双池化 → 线性头 → 局面分。
// 卷积核全部为手工设计的模式检测器（本方案不依赖训练权重，规则可解释、可在浏览器实时计算）。
// 纯 ESM、无 DOM 依赖：前端与 Node 测试共用。

/** 构造一个卷积核。spec: { kh, kw, c: number[][]（[输入通道][行]，每行 kw 个权重）, bias } */
export function kernel(kh, kw, channels, bias = 0) {
  return { kh, kw, c: channels, bias }
}

/** 单层卷积：输入 planes（Float32Array[W*H] 数组）→ 输出 outC 张特征图（pad=1, stride=1, ReLU） */
export function convLayer(planes, W, H, kernels, { relu = true } = {}) {
  const outC = kernels.length
  const inC = planes.length
  const outs = new Array(outC)
  for (let o = 0; o < outC; o++) outs[o] = new Float32Array(W * H)
  const kH = 3, kW = 3
  for (let o = 0; o < outC; o++) {
    const k = kernels[o]
    const out = outs[o]
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let acc = k.bias ?? 0 // 核可省略 bias（undefined + 数值 = NaN，必须兜底）
        for (let c = 0; c < inC; c++) {
          const wRow = k.c[c]
          if (!wRow) continue
          const inP = planes[c]
          for (let dy = -1; dy <= 1; dy++) {
            const sy = y + dy
            if (sy < 0 || sy >= H) continue
            const wy = dy + 1
            for (let dx = -1; dx <= 1; dx++) {
              const sx = x + dx
              if (sx < 0 || sx >= W) continue
              const w = wRow[wy * 3 + (dx + 1)]
              if (w) acc += w * inP[sy * W + sx]
            }
          }
        }
        out[y * W + x] = relu && acc < 0 ? 0 : acc
      }
    }
  }
  return outs
}

/** 全局双池化：每通道 [max, mean] → 长度 2*outC 的特征向量 */
export function poolGlobal(planes, W, H) {
  const feats = []
  for (const p of planes) {
    let mx = -Infinity, sum = 0
    for (let i = 0; i < p.length; i++) {
      const v = p[i]
      if (v > mx) mx = v
      sum += v
    }
    feats.push(mx, sum / p.length)
  }
  return feats
}

/** 两层卷积 + 池化 + 线性头。返回标量分（越大对 me 越有利）。
 * layers = [kernelsL1, kernelsL2]，head = 线性权重（长度 = 2 * kernelsL2.length） */
export function cnnScore(inputPlanes, W, H, layers, head) {
  const l1 = convLayer(inputPlanes, W, H, layers[0])
  const l2 = convLayer(l1, W, H, layers[1])
  const feats = poolGlobal(l2, W, H)
  let s = 0
  for (let i = 0; i < head.length; i++) s += head[i] * (feats[i] ?? 0)
  return s
}

/** 把棋盘数组映射成输入平面的小工具：cells[i] → 值；out-of-board 不存在（棋盘为矩形） */
export function planeOf(W, H, fn) {
  const p = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) p[i] = fn(i) || 0
  return p
}
