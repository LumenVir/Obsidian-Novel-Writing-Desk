# Destiny Writing Desk 0.3.1

桌面版 Obsidian 独立创作窗口。日常工作区保留一个水晶图标入口，无默认快捷键。

## 安装

推荐在 [BRAT](https://github.com/TfTHacker/obsidian42-brat) 的 Add beta plugin 中添加 `https://github.com/LumenVir/Obsidian-Novel-Writing-Desk`，选择最新版本并启用。可在 BRAT 设置中开启自动更新。

手动安装可从 [Releases](https://github.com/LumenVir/Obsidian-Novel-Writing-Desk/releases) 下载 `Destiny-Writing-Desk-版本号.zip`，解压到笔记库的 `.obsidian/plugins/`，再刷新第三方插件列表并启用。升级时保留本地 `data.json`。回退时先关闭自动更新，再用旧版压缩包覆盖三个插件文件。

### 从源码安装

1. 下载插件，或从仓库取出 `main.js`、`styles.css` 和 `manifest.json`，无需构建。
2. 将这三个文件放入库内的 `.obsidian/plugins/destiny-writing-desk/`。
3. 在 Obsidian 的「设置 → 第三方插件」刷新列表，启用 Destiny Writing Desk。

## 发布新版本

更新 `manifest.json` 的版本号，在 `versions.json` 中追加版本号和最低 Obsidian 版本的映射。将修改提交并推送至 main 后，在该提交上创建同名标签并推送，例如 `git tag 0.3.2` 和 `git push origin 0.3.2`。标签不加 v 前缀。GitHub Actions 校验版本和脚本语法后自动发布三个独立文件和 ZIP，并生成发行说明。发布失败时可在 Actions 中重跑失败的任务。

## 使用

1. 点击主窗口左侧的水晶图标，或在命令面板搜索「打开小说创作工作台」。重复点击聚焦已开的创作窗口。首次默认正文居中，左侧为设定、灵感，右侧为角色、地区。标签和分屏都可拖动。
2. 在创作窗口中点当前笔记标题栏的文件加号，或在编辑区右键「新建或切换创作笔记」。按类型建普通 Markdown 笔记，也能搜索已有文件。只有创作窗口内当前项目的选中笔记使用紫色底。
3. 选中文字后右键「从选区创建或关联笔记」。先选类型和笔记，再确认链接预览。只打开会保留原文，建好的笔记也保留。
4. 右键「将当前面板移到独立窗口」或「在新窗口再打开当前笔记」可以拆出或多开。副窗口和原窗口编辑同一文件。普通 Obsidian 浮窗不会自动归入工作台。
5. 点系统红色关闭按钮关闭一个窗口。若已拆出多个窗口，推荐右键「保存并关闭全部创作窗口」，下次从水晶图标入口一起恢复。布局改变后自动记录，亦可执行「保存当前创作布局」。快照只保留创作窗口，不包含日常布局或文件正文。

## 目录与升级

默认使用「小说工作台/正文」保存章节。要沿用已有的小说目录，可在首次启用前于插件目录中新建 `data.json`，例如 `{"projectFolder":"我的小说"}`。配置后正文直接放在项目目录中。首次打开优先使用正在编辑的项目章节，否则选最近修改的直属章节。世界设定、角色、地区、灵感、物种和物品用同名子目录。

升级只替换 main.js、manifest.json、styles.css，保留 data.json，重新启用。0.2.x 的用户首次打开时，插件根据旧面板 ID 和项目路径迁出旧版新增的创作面板，保留原有标签和其他笔记。文件不移动。若关闭期间在别处改名导致已保存的路径失效，相应位置可能为空，可重新选择笔记。

## 验证

使用 [Obsidian 官方 API](https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts) 的 openPopoutLeaf、createLeafBySplit、openFile 和 getLayout。没有调用全局 changeLayout。窗口识别使用原生布局中的 ID 和窗口树。恢复比例依赖可选的内部 setDimension 方法，未来不兼容时使用原生默认比例。

在 macOS 以独立配置测试，先退出上次的自动化测试实例。测试脚本生成临时空库并给插件副本附加一次性测试，勿在真实库加载 smoke.js。正式发行包不含测试脚本和模拟笔记。

```sh
node --check main.js
bash test-vault.sh --project
/Applications/Obsidian.app/Contents/MacOS/Obsidian --user-data-dir="$PWD/.sandbox/test-profile"
```

结果见脚本打印路径下的 report.json。--project 开启旧版面板迁移、章节改名和项目目录测试。
