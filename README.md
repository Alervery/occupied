<div align="center">

<img src="./assets/banner.svg" alt="Occupied! 里面有人！" width="100%" />

<br />

# 🚽 Occupied! · 里面有人！

**当你的卫生间没有门、只有一层薄薄的布帘……**  
*专为「布帘厕所防闯入」打造的赛博短视频外放模拟器 & 电子音姬离线 PWA*

[![Live PWA](https://img.shields.io/badge/LIVE_PWA-手机免安装直开-ff3b30?style=for-the-badge)](https://alervery.github.io/occupied/)
[![Zero Dependencies](https://img.shields.io/badge/ZERO_DEPS-纯原生_Web_Audio-ffb020?style=for-the-badge&labelColor=1a1d21)](#技术栈与架构)
[![Offline Ready](https://img.shields.io/badge/OFFLINE-Service_Worker_离线可用-2ed48a?style=for-the-badge&labelColor=1a1d21)](#-怎么往手机里装)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-38bdf8?style=for-the-badge&labelColor=1a1d21)](./LICENSE)

<br />

### 👉 [点击立即打开手机端 Live App（https://alervery.github.io/occupied/）](https://alervery.github.io/occupied/)

*打开浏览器 → 点右上角「添加到主屏幕」→ 1 秒拥有你的防社死随身工具*

</div>

---

## 💡 为什么连夜写了这个 App？

事情是这样的：住青旅 / 老房合租，最窒息的不是条件简陋，而是**卫生间根本没有门锁，只挂了一层薄薄的布帘子**。

每次坐进去，外面的世界与社死之间只隔着一块布：

| 方案 | 帘子外面的人听到什么？ | 对方的内心 OS | 防闯入成功率 |
| :--- | :--- | :--- | :---: |
| 🤫 **老老实实静音** | 一片死寂，偶尔一点尴尬动静 | *“里面没人吧？我掀开看看”* | 💀 **10%** |
| 🚿 **传统电子音姬** | 持续哗啦啦的水流声 | *“谁水龙头忘关了？/ 只是在洗手吧”* | ⚠️ **45%** |
| 📱 **自己真刷抖音** | 刷到静态图文突然没声 10 秒 | *“咦怎么没动静了？是不是走了”* | 😅 **70%** |
| 🚨 **Occupied! 里面有人** | **连续不冷场的热闹人声 + 随机 BGM 切歌 + 脚步逼近一键咳嗽敲门** | ***“里面稳坐着个大活人在狂刷手机，撤退！”*** | 🛡️ **99.9%** |

**用中国人的生活直觉打败尴尬**：只要厕所里持续传出「刷短视频 / 播客外放」的人声和换视频切歌节奏，外面的人连帘子边缘都不会碰一下。

---

## 📱 实机界面一览

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="./assets/preview-standby.png" alt="VACANT 待机状态" width="270" />
      <br />
      <sub><b>VACANT 待机态</b>：航站洗手间指示牌美学 · 哑光黑铝质感</sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/preview-active.png" alt="OCCUPIED 占位外放中" width="270" />
      <br />
      <sub><b>OCCUPIED 占坑中</b>：背光警示红灯 + 实时频谱 + 音姬叠 Buff</sub>
    </td>
  </tr>
</table>
</div>

---

## ⚡ 核心整活功能

- **📱 赛博狂刷短视频模式（默认）**
  - 内置 16+ 条影视解说 / 探店 Vlog / 财经吐槽 / AI 工具 / 萌宠日常脚本，通过浏览器中文语音朗读，并配合 **Web Audio 实时合成 4 套不同风格 BGM 铺底 + 划屏音效**。
  - 每隔 3～21 秒自动“划走换下一条”（慢 / 正常 / 狂刷三档可调），你自己可以全程安安静静发呆或看文字，零冷场。
- **⚡ 脚步声急救三连击（全场景秒响）**
  - 听到门外有脚步声逼近、甚至有人刚伸手摸帘子？不用慌张清嗓子破音，大拇指点一下：
    - `🗣️ 里面有人！` — 自动压低背景音，大声喊出“里面有人 / 有人哈稍等一下”，喊完无缝续播；
    - `😮‍💨 咳咳！` — 物理合成双声道真人清嗓声，自然礼貌又不尴尬；
    - `✊ 咚咚敲门` — 实木闷响二连敲，物理级劝退外头的手。
- **🚿 电子音姬独立叠加 Buff**
  - 刷短视频同时打开 **「叠加电子音姬」** 开关，底层混入双频带通滤波的连续自然流水声——既防闯入，又顺便遮羞。
- **📂 导入本地狠活音频**
  - 嫌合成语音不够真实？直接从手机相册/文件导入几条真·搞笑短视频、相声或播客切片 MP3/M4A，即选即混播，100% 离线跑在本地。
- **🔒 航站指示牌交互 + 屏幕常亮 + 撤退按钮**
  - 启用 `Wake Lock API` 锁住屏幕常亮防断音；支持 5 / 10 / 15 / 30 分钟自动停；底部常驻 **「■ 一键静音撤退」**，起身提裤子瞬间归零。

---

## 📲 怎么往手机里装？

### 方式一：直接用线上 PWA（最简单）
1. 手机浏览器打开 [**https://alervery.github.io/occupied/**](https://alervery.github.io/occupied/)
2. iOS Safari 点底部分享 → **添加到主屏幕**；Android Chrome / Edge 点右上角菜单 → **安装应用 / 添加到主屏幕**。
3. 首次打开后 `Service Worker` 会自动缓存全部资源，以后进厕所**没信号也能离线秒开**。

### 方式二：电脑本地 / 局域网一键起飞
```powershell
git clone https://github.com/Alervery/occupied.git
cd occupied
powershell -ExecutionPolicy Bypass -File .\start.ps1
```
终端会自动打出你本机的 **局域网 Wi-Fi 地址**（例如 `http://192.168.x.x:8099`），手机连同一 Wi-Fi 打开即用。

---

## 🛠️ 技术栈与架构

零打包器、零 `node_modules`、零后端请求、纯静态离线运行：

```text
occupied/
├── index.html              # 航站指示牌 + 智能马桶盖风格触控面板
├── styles.css              # 暗色哑光工业质感 + 背光红脉冲动效
├── manifest.webmanifest    # PWA 桌面安装配置
├── sw.js                   # Cache-First 离线缓存 Service Worker
├── start.ps1               # Windows 局域网一键启动脚本
└── js/
    ├── scripts-data.js     # 短视频 / 播客 / 应急喊话词库
    ├── synth.js            # Web Audio API 引擎（音姬水流、多和弦BGM、敲门/咳嗽/划屏音效）
    ├── engine.js           # 播放编排、TTS 语音、自动划屏、Wake Lock 防息屏
    └── app.js              # Canvas 实时频谱渲染 & 偏好持久化
```

---

## 🤝 欢迎整活 & PR

如果你也有住青旅、老破小或办公室隔间的心酸经历，欢迎提 Issue 或 PR 贡献更多灵魂短视频词库！  
觉得救了你一次社死的，点个 **Star ⭐** 支持一下～

<div align="center">
<sub>MIT License © 2027 Alervery · Made with pure Web Audio & survival instinct</sub>
</div>
