# 七夜灯塔 · Seven Nights of Christmas

一棵可以送给朋友的圣诞树。12 月 18 日至 24 日，每晚亲手点亮一圈金色灯带。把照片挂在枝头，再留下一串字母：朋友轻点树身时，枝叶会散成星光，拼出你写的名字。

[打开正式日历](https://seven-nights-snow-beacon.flowingtruffle5.chatgpt.site/tree) · [现在体验七晚](https://seven-nights-snow-beacon.flowingtruffle5.chatgpt.site/)

<img src="docs/particle-morph.webp" alt="手机画面中，雪树的枝叶逐渐散开，在山谷上方聚成金色手写体 Joy，随后回到枝头" width="300">

## 两种打开方式

| 入口 | 点灯方式 |
| --- | --- |
| 正式日历 | 按访客设备的本地日期解锁。到了哪一晚，就能点亮当晚的灯，也能手动补点此前错过的灯。未来的日期保持锁定。 |
| 体验版 | 选择「提前试灯」即可依次走完七晚。试灯进度单独保存，适合提前看平安夜的树顶星和整树灯光。 |

## 把一棵树送给朋友

1. 点「挂上照片」，从手机或电脑选择照片。照片按选择顺序排到 12 月 18 至 24 日，每晚一张。点灯或补点后，对应照片才会出现在枝头；编辑者可以在「挂上照片」里查看排期和更换照片。
2. 点「分享这棵树」，写下祝福或填入粒子字母。字母支持最多 12 个英文字母与空格，可以先预览。
3. 点「生成链接」，再把链接发给朋友。收到链接的人会按自己的点灯进度看到照片，也能读到祝福和字母；之后修改了内容，可以生成新链接。

挂上去的照片默认保存在当前浏览器。生成链接时，网站会把这份内容上传到分享服务，持有链接的人都能打开。想直接发送文件，也可以在分享面板导出含照片的互动 HTML。

## 本地运行

安装 Python 3，在仓库根目录执行（无需安装第三方 Python 包）：

```sh
python preview.py
```

打开 [本地体验版](http://127.0.0.1:18742/) 或 [本地正式日历](http://127.0.0.1:18742/calendar.html)。本地预览中的「生成链接」会使用现有的线上分享服务。

### 配置音乐

七晚使用陈奕迅粤语版《Lonely Christmas》的同一录音。仓库不附带商业录音。默认播放器尝试使用官方 MV，播放取决于视频的嵌入许可和浏览器策略。要在本机稳定试听各晚片段，可指定一份获准使用的 MP3：

```sh
python preview.py --music "path/to/recording.mp3"
```

点灯会同时请求有声播放。浏览器拦截时，按页面上的「开启声音」。前六晚各自循环当晚的片段，每次在段尾淡出并自动回到当晚起点。切换到其他已点亮的日期，音乐也随之切换。平安夜从 1:26.48 起播，给第一句 “Merry Merry Christmas” 留出起音余量，随后一直播到曲终。更换录音版本时，请重新试听和调整 [七晚时间配置](dist/sound.js)。

## 修改与构建

| 文件 | 用途 |
| --- | --- |
| [dist/index.html](dist/index.html)、[dist/style.css](dist/style.css) | 页面结构与响应式布局 |
| [dist/tree.js](dist/tree.js)、[dist/aurora.js](dist/aurora.js) | 粒子树、字母变形与极光 |
| [dist/beacon.js](dist/beacon.js)、[dist/sound.js](dist/sound.js) | 日期、点灯进度与音乐 |
| [dist/photos.js](dist/photos.js)、[dist/share.js](dist/share.js) | 照片挂件、礼物链接与导出 |
| [worker.js](worker.js) | 提供静态页面、保存礼物快照和打开邀请链接 |

修改源文件后，依次运行：

```sh
python build_portable.py
python build_worker.py
```

第一步生成正式日历和单文件网页，第二步生成部署入口 `dist/server/index.js`。自行部署完整分享功能时，Worker 需要名为 `BUCKET` 的 R2 存储绑定。若只需制作内置音乐的本地版本，运行 `python build_portable.py --music "path/to/recording.mp3"`，成品会保存到 Git 忽略的 `.local/内置音乐版/`。

## 第三方素材与代码

粒子运动使用了 [three.js](dist/tree.js) 的两个数学函数，二维码使用 [Kazuhiko Arase 的 QR Code Generator](dist/qr.js)，两处文件均保留 MIT 许可。手写字母采用 Italianno 字体，随仓库附有 [SIL Open Font License 1.1](dist/Italianno-OFL.txt)。
