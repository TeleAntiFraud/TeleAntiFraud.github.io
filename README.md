# TeleAntiFraud · 沉浸版

[中文首页](https://teleantifraud.github.io/zh/) · [English site](https://teleantifraud.github.io/) · [反诈资料库](https://teleantifraud.github.io/zh/library.html)

这是 TeleAntiFraud 社区官网的沉浸版，包含通信地球、反诈历程、研究图谱、论文成果、社区成员与反诈资料库。中英文页面共用数据和静态资源。

## 本地预览

在仓库根目录运行以下命令，然后打开 [中文首页](http://127.0.0.1:8000/zh/)。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

## 维护

- 英文页面在根目录，中文页面在 `zh/`。站内链接使用相对路径以适配 GitHub Pages 项目站。
- 在 `assets/js/data.js` 维护社区成果、成员和合作单位，在 `assets/js/history-data.js` 维护反诈历程。
- 在 `assets/data/library.json` 维护预印本索引。采集脚本和审核流程见[更新说明](scripts/README.md)。
- GitHub Pages 从本仓库 `main` 分支的根目录发布。后续开发和发布统一在本仓库进行。

反诈历程整理自成都无糖信息技术有限公司情报中心《网络犯罪态势与打击治理年鉴》，部分时间和表述经核对调整。原图见 [1950–2010](assets/img/yearbook-1950-2010.jpg) 和 [2011–2025](assets/img/yearbook-2011-2025.jpg)。

地球夜景来自 [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/)。论文、头像和机构标识归各自权利人所有。
