<div align="center">

# 🚦 小城指挥官 · Cozy Crossings

**一款基于 Three.js、React 19 与 TypeScript 打造的治愈系 3D 微缩景观交通指挥游戏。**

化身童话浮空小岛的交通指挥官——调度真实的多相位红绿灯、礼让举着小黄旗过街的行人、在复古有轨电车进站前清空铁轨、点击抢修抛锚冒烟的小车，挑战 **100+ 关十章大巡回** 与 **无尽值班模式**！

<p>
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/Three.js-0.187-2a3d52?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/License-MIT-22b573?style=flat-square" alt="MIT License" />
</p>

</div>

---

## ✨ 核心特性

### 🎨 生动的 3D 童话微缩世界
- **浮空微缩地形岛**：程序化高度场地形搭配烘焙冷蓝环境光遮蔽（HBAO）、10 层切面土层、木栈道码头、双孔石桥、冒着柔和炊烟的半木结构小屋、旋转风车与海岬灯塔。
- **实时水波运河与四季主题**：自定义 GLSL 浅水波偏微分方程（Wave PDE）着色器，搭配运河中起伏的小黄鸭与帆船，支持**晨曦草甸、樱花春日、枫叶金秋、冬雪港湾**四大季节氛围。
- **80 位居民微缩群像**：采用 `InstancedMesh` 渲染的 80 名多关节小镇居民在河畔与广场漫步欢呼，并搭配会在斑马线前真实等灯、举旗过街的交互行人。
- **富有生命力的微缩载具**：倒角拼装风格的掀背车、出租车、冰淇淋面包车、巴士、双闪救护车、金色皇冠 VIP 车队与复古红奶油有轨电车，具备真实的刹车点头、过弯侧倾、转向灯闪烁与柔和尾气粒子。

### 🚦 拟真且爽快的交通指挥玩法
- **真实路口相位控制**：支持东西 / 南北主干道相位切换，带真实黄灯清空期（连续双击可激进抢切绿灯，风险自担），并配备独立的 **「行人全绿」** 全红专属过街相位（`Space`）。
- **高频微操交互**：点击正常行驶的车辆可吹响 **「交通哨」** 带动后方排车一起提速疏导；点击冒烟抛锚的故障车可一键完成 **现场抢修（`+120` 分）**。
- **进阶正反馈体系**：连续顺畅放行触发连击倍率；车辆不停车连过多个路口触发 **「绿波畅行（`+150` 分 & `+2` 连击）」**；每关还设有专属 **额外挑战目标**。

### 🗺️ 100 关十章巡回 + 无限扩展引擎
- **8 种渐进式微缩路网**：从单十字街口（`sunny-cross`）逐步演化到双主干大道（`twin-avenue`、`grand-plaza`）、北侧有轨电车走廊（`tram-boulevard`）、三枢交汇城（`tri-hub`），直至 4 路口 `2×2` 四象都会广场（`metro-grid`）。
- **7 项可组合玩法规则**：
  - **复古有轨电车（`tram_line`）**：进站前 3.2 秒响铃与红灯闪耀，电车无法刹车，必须提前留空北侧铁轨。
  - **雨雪湿滑路面（`wet_roads`）**：刹车减速度显著降低、黄灯防追尾判定拉长，考验提前预判。
  - **放学潮（`school_rush`）**：戴小黄帽的 3 人学生小队结伴过街，需及时礼让。
  - **车辆故障抛锚（`breakdown_hazard`）**：故障车原地双闪冒烟堵塞车道，点击即可抢修恢复畅通。
  - **金色 VIP 车队（`vip_convoy`）**：3 辆连发金色皇冠车队，完整护送通过奖励 `+300` 分并恢复 `+1` 点安全心。
  - **潮汐高峰（`tidal_surge`）** & **特快车流（`express_rush`）**：定向波次洪峰与更高频的高速出租车 / 救护车。
- **确定性难度预算生成器**：1–20 关手工编排教学与节奏递进；21–100+ 关由确定性 **难度预算求解器（Difficulty Budget Solver）** 动态组合路网、规则与波次导演（每 5 关设有节庆大关）；另设独立 **「无尽值班」** 波次生存模式（每撑过 2 波自动回复 1 颗安全心）。

### 📱 移动端深度适配与程序化音效
- **触屏原生体验**：支持全面屏安全区与 `100dvh` 视口、竖屏全岛完整构图、双指缩放防误触保护、更大触控点击容差，以及面向 3～4 路口关卡的大热区对称 2×2 拇指控制栏。
- **零外部音频依赖**：基于 Web Audio API 实时合成红绿灯滴答、喇叭鸣笛、救护车警笛、电车叮当铃、交通哨与通关旋律。

---

## 🎮 操作说明

| 操作 | 桌面端（键鼠） | 移动端（触屏） |
| :--- | :--- | :--- |
| 切换路口红绿灯相位 | 点击路口或按数字键 `1`–`4` | 点击路口或底部信号按钮 |
| 开启行人全绿（全红礼让） | 按 `Space` 或点击 **行人全绿** | 点击底部 **行人全绿** 按钮 |
| 交通哨整排提速 / 抢修故障车 | 点击道路上的车辆 | 点击道路上的车辆 |
| 旋转与缩放镜头 | 鼠标左键拖动旋转 · 滚轮缩放 | 单指拖动旋转 · 双指捏合缩放 |
| 重置视角 / 重开 / 静音 / 暂停 | `C` / `R` / `M` / `P`（`Esc`） | 右上角按钮与暂停菜单 |

> **URL 直达参数**：在地址后附加 `?autostart=1`、`?level=51` 或 `?autostart=1&mode=endless`，可直接跳转体验任意关卡或无尽值班模式。

---

## 🚀 快速开始

### 环境要求
- [Node.js](https://nodejs.org/) `>= 20`
- `npm`（或 `bun`）

### 安装与本地运行

```bash
# 1. 克隆仓库
git clone https://github.com/<your-username>/cozy-crossings.git
cd cozy-crossings

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器（默认端口 http://localhost:3000）
npm run dev
```

### 常用命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 在 `3000` 端口启动 Vite 开发服务器 |
| `npm run build` | 打包构建生产版本至 `dist/` 目录 |
| `npm run preview` | 本地预览生产构建产物 |
| `npm run lint` | 运行严格 TypeScript 类型检查（`tsc --noEmit`） |
| `npx tsx --test src/game/simulation.test.ts` | 运行确定性无头仿真核心单元测试 |

---

## 🏗️ 架构设计与目录结构

项目将 **纯逻辑交通仿真引擎**、**Three.js 3D 渲染层** 与 **React 交互界面** 彻底解耦，所有核心规则均可通过 Node 原生测试框架（`node:test`）进行毫秒级确定性验证。

```text
cozy-crossings/
├── index.html                   # 入口 HTML、字体加载与移动端安全区视口配置
├── package.json                 # 依赖声明与项目脚本
├── vite.config.ts               # Vite + React + Tailwind v4 构建配置
└── src/
    ├── App.tsx                  # 应用主壳、键盘事件路由、本地存档与 URL 直达
    ├── main.tsx                 # React 挂载入口
    ├── index.css                # Tailwind v4 样式、字体与安全区工具类
    ├── components/
    │   ├── TitleScreen.tsx      # 100 关十章选择器与无尽值班入口
    │   ├── GameHud.tsx          # 局内状态牌、波次横幅与响应式信号控制栏
    │   └── StatusModal.tsx      # 暂停、通关、失败与无尽值班结算弹窗
    └── game/
        ├── types.ts             # 关卡、车辆、规则与 HUD 核心类型定义
        ├── levelGenerator.ts    # 十章巡回、8 种路网拓扑与难度预算求解器
        ├── simulation.ts        # 无头交通物理、相位、电车、波次与计分引擎
        ├── simulation.test.ts   # 确定性核心仿真单元测试（node:test）
        ├── TrafficScene.ts      # Three.js 正交微缩场景、光照、射线交互与渲染循环
        ├── meshes.ts            # 拼装 3D 车辆、复古电车、悬臂信号灯与微缩场景构建
        ├── terrainWater.ts      # 高度场浮空岛、烘焙 HBAO 与 GLSL 水波运河
        ├── dioramaProps.ts      # 程序化纹理、欧式小屋、灯塔与地标建筑
        ├── crowdSystem.ts       # 80 人 InstancedMesh 居民群像与柔和 GLSL 粒子
        ├── audio.ts             # Web Audio API 程序化音效合成器
        └── storage.ts           # localStorage 关卡进度与无尽纪录持久化
```

---

## 🤝 参与贡献

欢迎提交 Issue 反馈问题，或通过 Pull Request 贡献新的路网拓扑、季节主题与趣味规则！

1. Fork 本仓库并创建你的功能分支（`git checkout -b feat/new-rule`）。
2. 提交前请确保核心测试、类型检查与构建全部通过：
   ```bash
   npx tsx --test src/game/simulation.test.ts
   npm run lint
   npm run build
   ```
3. 提交更改并发起 Pull Request。

---

## 📄 开源协议

本项目基于 [MIT License](https://opensource.org/licenses/MIT) 开源。
