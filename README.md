# 山河驰迹 · 长途版

一路看雪山、江湾、沙脊和秋林。选一辆车，完整跑一圈，或在喜欢的弯道停下来拍照。

[在线驾驶](https://wangyanfeng52.github.io/shanhe-drive/)　·　[下载离线游戏与源码](https://github.com/wangyanfeng52/shanhe-drive/releases/latest)　·　[操作说明](开始前请读.txt)

![赛里木湖，赤霄 R，选路实景](preview.jpg)

## 第一次上路

在新版 Chrome 或 Edge 中打开在线版，或解压发布包，双击 `山河驰迹·长途版.html`。运行需要 WebGL 2。游戏使用 Three.js，所有运行资源内嵌在一个网页，离线版不必连接服务器。进度和成绩由浏览器保存在本机。

选「自由驾驶」，按 **V** 开启观景巡航，按 **C** 切到驾驶座。按油门、刹车、方向或手刹就能接管。驾驶座在高清和超清的宽屏自由驾驶中提供实时后视镜。触屏可以用方向和踏板按钮，暂停菜单也可开启巡航。

| 路线 | 单圈 | 累计爬升 | 桥梁 | 隧道 |
| --- | ---: | ---: | ---: | ---: |
| 赛里木湖 | 22.86 km | 268 m | 3 | 2 |
| 漓江画廊 | 21.64 km | 200 m | 4 | 2 |
| 鸣沙山 | 26.78 km | 261 m | 3 | 3 |
| 皖南秋色 | 24.52 km | 354 m | 3 | 6 |

里程按游戏中的三维道路中心线计算。每条环线可从八个路段出发。自由驾驶可选关闭、舒缓、日常、繁忙四档车流。计时挑战需要依次通过七组黄旗，分别保存开启辅助或手动转向时的个人成绩。

![驾驶座视角，方向盘和仪表随驾驶动作变化](cockpit.jpg)

| 操作 | 键盘 |
| --- | --- |
| 加速、制动、转向 | W、S、A、D 或方向键，停稳后继续按 S 倒车 |
| 手刹、回到车道 | 空格、R |
| 视角、巡航、路线 | C、V、N |
| 选路时打开车库、换车 | G、Q 和 E |
| 拍照、声音、暂停 | P、M、Esc |

车库有中置超跑赤霄 R、长途轿跑澜影 S、豪华越野昆仑 LX、行政轿车云章 L 和运动双门雪隼 GT。每辆车可选八种车漆，动力、转向和抓地表现各有差别。

## 制作与复现

发布包带有编译好的离线网页、源代码、运行素材和测试脚本。需要从源码构建时，在解压后的根目录使用 Node.js 20 和 npm 运行以下命令。首次安装依赖需要联网。

```sh
npm ci
npm run build
node qa/roads.mjs
node qa/physics.mjs --stress
node qa/cruise-sim.mjs
```

安装 Chrome 后，可以运行 `npm test`、`node qa/race.mjs` 和 `node qa/cruise.mjs`。这些测试从本地文件启动，使用浏览器自动化验证操作、计时与巡航。安装 Edge 后也可给 `npm test` 设置环境变量 `CHANNEL=msedge`。画面速度取决于浏览器、设备及画质档。

- `src/` 包含三维地形、公路、物理、驾驶座、交通和声音代码。物理计算以 120 Hz 固定时间步长推进。
- `models/` 和 `assets/` 已含构建所需的 GLB 和 WebP。常规构建无需 Blender。
- `blender/` 下的脚本在 Blender 5.2.2 中运行过。在项目的工作副本中执行 `blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P blender/sport.py` 可重建双门跑车模型。其余三个脚本为 `luxury.py`、`scenery.py` 和 `botany.py`。脚本会写入对应的模型、工程或纹理，请先保存手工改动。林木渲染完成后可用 `node qa/botany-bake.mjs` 更新远林图集。
- `qa/` 包含路线、驾驶和浏览器检查，以及从游戏场景生成竖屏视频的脚本。用 `node qa/reel.mjs proof` 可预览十二个镜头。最终编码需要支持 WebCodecs 中 H.264 与 AAC 的浏览器。

四条环线取材于中国风景，地形与道路为艺术设计。车辆和驾驶情节为虚构。驾驶座内饰、双手与仪表为动态绘制，车外由三维场景实时渲染。山脉远景与部分地表纹理由 AI 辅助创作。引擎声和视频配乐由程序合成。Three.js 许可见 [THREE-LICENSE.txt](THREE-LICENSE.txt)。
