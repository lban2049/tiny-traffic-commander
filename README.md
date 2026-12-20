<div align="center">

# 🚦 Cozy Crossings · 小城指挥官

**A cozy 3D miniature diorama traffic-command game built with Three.js, React 19, and TypeScript.**

Manage realistic multi-phase traffic lights, guide crossing pedestrians, dodge vintage streetcars, repair stalled cars, and keep a living storybook island flowing across **100+ handcrafted & procedurally budgeted levels** and **Endless Shift** mode.

<p>
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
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

## ✨ Features

### 🎨 Living 3D Storybook Diorama
- **Sculpted Floating Island**: Procedural heightfield terrain with baked cool-blue HBAO, 10-strata earth cutaway, timber canal piers, stone bridges, cottages with rising chimney smoke, spinning windmills, and coastal lighthouses.
- **Real-Time Wave Canal & Seasonal Themes**: Custom GLSL shallow-water wave PDE shader with bobbing rubber duckies and sailboats across four seasonal palettes (*Sunny Meadow*, *Sakura Spring*, *Autumn Maple*, and *Snowy Harbor*).
- **80-Resident Articulated Crowd**: GPU-instanced (`InstancedMesh`) townsfolk walking, waving, and cheering along plazas and canal promenades alongside interactive crosswalk pedestrians carrying bright yellow safety flags.
- **Expressive Miniature Vehicles**: Beveled composite 3D hatchbacks, taxis, ice-cream bakery vans, buses, flashing ambulances, golden VIP convoys, and a vintage red-and-cream streetcar—with dynamic braking pitch, cornering roll, turn signals, and soft GLSL exhaust puffs.

### 🚦 Deep Yet Intuitive Traffic Command
- **Authentic Intersection Phase Control**: Switch East-West / North-South green phases with realistic yellow clearance intervals (double-tap to cut yellow short at your own risk) plus a dedicated **All-Red Pedestrian Walk Phase** (`Space`).
- **Active Micro-Interactions**: Click healthy cars to blow the **Traffic Whistle** (boosting a car and followers behind it), or click smoking stalled vehicles for instant roadside repair (`+120`).
- **Skill Rewards**: Chain continuous passes for combo multipliers, glide vehicles non-stop across multiple intersections for **Green Wave (`+150`)** bonuses, and complete per-level **Bonus Goals**.

### 🗺️ 100-Level 10-Chapter Campaign + Infinite Expansion
- **8 Progressive Road Topologies**: Scales smoothly from a 1-intersection crossroad (`sunny-cross`) through dual avenues (`twin-avenue`, `grand-plaza`), northern steel rail corridors (`tram-boulevard`), 3-intersection hubs (`tri-hub`), up to full 4-intersection `2×2` metropolitan blocks (`metro-grid`).
- **7 Combinable Gameplay Rules**:
  - **Vintage Tramway (`tram_line`)**: Unstoppable streetcar with 3.2s warning bell and flashing crossing beacons.
  - **Wet/Icy Roads (`wet_roads`)**: Reduced rain/snow braking deceleration and longer yellow commit zones.
  - **School Rush (`school_rush`)**: Coordinated yellow-cap student crossing squads.
  - **Roadside Breakdown (`breakdown_hazard`)**: Stalled smoking cars that block lanes until clicked to repair.
  - **VIP Convoy (`vip_convoy`)**: 3-car golden VIP motorcade—escort intact for `+300` points and `+1` Shield Heart.
  - **Tidal Surge (`tidal_surge`)** & **Express Rush (`express_rush`)**: Directional wave bursts and faster priority traffic.
- **Deterministic Difficulty-Budget Solver**: Hand-curated onboarding across Levels 1–20, algorithmic budget-balanced rule/topology combinations across Levels 21–100+ (with Festival Boss milestones every 5 levels), plus a parallel **Endless Shift** survival mode with shield recovery every 2 waves.

### 📱 Mobile-First Touch & Web Audio Polish
- **Responsive Mobile UX**: Notch-safe `100dvh` layout, automatic portrait camera framing, anti-pinch-tap guard, generous touch hit tolerances, and symmetrical 2-column thumb docks for 3–4 intersection levels.
- **Zero-Asset Procedural Audio**: Web Audio API synthesizer for signal clicks, car horns, ambulance sirens, tram bells, traffic whistles, repair chimes, and victory fanfares.

---

## 🎮 Controls

| Action | Desktop (Keyboard / Mouse) | Mobile / Touch |
| :--- | :--- | :--- |
| Switch Intersection Phase | Click intersection or press `1`–`4` | Tap intersection or bottom signal pad |
| All-Red Pedestrian Walk Phase | Press `Space` or click **Walk** button | Tap **行人全绿** button |
| Traffic Whistle Boost / Repair Car | Click any moving or stalled vehicle | Tap any moving or stalled vehicle |
| Orbit & Zoom Camera | Drag to orbit · Scroll to zoom | One-finger drag · Two-finger pinch |
| Reset Camera / Restart / Mute / Pause | `C` / `R` / `M` / `P` (`Esc`) | Top-right icons & Pause menu |

> **URL Deep-Links**: Append `?autostart=1`, `?level=51`, or `?autostart=1&mode=endless` to jump directly into any campaign level or Endless Shift mode.

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) `>= 20`
- `npm` (or `bun`)

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/cozy-crossings.git
cd cozy-crossings

# 2. Install dependencies
npm install

# 3. Start the Vite dev server (http://localhost:3000)
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the development server on port `3000` |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npx tsx --test src/game/simulation.test.ts` | Run deterministic headless simulation unit tests |

---

## 🏗️ Architecture & Project Structure

The codebase strictly separates **pure headless game simulation** from **Three.js rendering** and **React UI**, making every gameplay rule fast to test deterministically with Node's built-in test runner (`node:test`).

```text
cozy-crossings/
├── index.html                   # Entry HTML, fonts, and mobile safe-area viewport config
├── package.json                 # Dependencies and scripts
├── vite.config.ts               # Vite + React + Tailwind v4 configuration
└── src/
    ├── App.tsx                  # Root shell, keyboard routing, persistence & deep-links
    ├── main.tsx                 # React entry point
    ├── index.css                # Tailwind v4 styles, typography & safe-area utilities
    ├── components/
    │   ├── TitleScreen.tsx      # 100-level chapter stepper & Endless Shift entry
    │   ├── GameHud.tsx          # Telemetry plaque, wave banner & responsive signal dock
    │   └── StatusModal.tsx      # Pause, Victory, Defeat & Endless summary modal
    └── game/
        ├── types.ts             # Core domain types for levels, vehicles, rules & HUD
        ├── levelGenerator.ts    # 10-chapter campaign, 8 road layouts & Difficulty Budget Solver
        ├── simulation.ts        # Headless traffic physics, phases, tram, waves & scoring
        ├── simulation.test.ts   # Deterministic unit tests (node:test)
        ├── TrafficScene.ts      # Three.js orthographic scene, lighting, raycasting & loop
        ├── meshes.ts            # Composite 3D vehicles, tram, L-arm signals & diorama builder
        ├── terrainWater.ts      # Heightfield island, baked HBAO & GLSL wave-PDE water
        ├── dioramaProps.ts      # Procedural textures, cottages, lighthouses & landmarks
        ├── crowdSystem.ts       # 80-resident InstancedMesh crowd & soft GLSL particles
        ├── audio.ts             # Procedural Web Audio API sound effects
        └── storage.ts           # localStorage persistence for campaign & endless records
```

---

## 🤝 Contributing

Contributions, bug reports, and new road layout or rule ideas are welcome!

1. Fork the repository and create your feature branch (`git checkout -b feat/amazing-rule`).
2. Ensure all simulation tests and type checks pass:
   ```bash
   npx tsx --test src/game/simulation.test.ts
   npm run lint
   npm run build
   ```
3. Commit your changes and open a Pull Request.

---

## 📄 License

Distributed under the [MIT License](https://opensource.org/licenses/MIT).
