# 小e的生日糖果宇宙

一个适合手机浏览的生日祝福网页。点击燃烧的蜡烛，糖果轻轻散开，照片在星空中展开。

直接打开 `index.html` 即可使用，无需安装依赖或构建。`app.js` 控制蛋糕与许愿动画，`style.css` 控制手机布局；照片和祝福直接嵌入 `index.html`。

字体使用 Baloo 2 和 ZCOOL KuaiLe 的子集，授权文件见 `font-licenses/`。

揭晓后可以滑动屏幕旋转整个糖果空间，右上角可暂停漂浮。音乐使用原生 HTML 音频循环播放；Chrome 拦截有声自动播放时，会显示轻触提示，并在首次普通点击、触碰或滑动后启动。音轨位于 `assets/birthday.wav`。

运行交互检查：`node tests/interaction.cjs`。
