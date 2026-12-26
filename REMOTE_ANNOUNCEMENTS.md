# GameNative 远程公告功能部署说明

此分支增加了客户端公告弹窗和 Cloudflare Worker 管理后台。**默认不会弹窗**，必须先部署后台并配置客户端地址。

## 1. 部署公告后台（Cloudflare）

1. 在 Cloudflare 创建一个 Worker，名称例如 `gamenative-announcements`。
2. 将 `cloudflare-worker/worker.js` 全部内容粘贴到 Worker 编辑器并部署。
3. 在 Worker 的 Settings → Bindings 中添加 KV Namespace 绑定，变量名必须是 `ANNOUNCEMENT`。
4. 在 Worker Settings → Variables and Secrets 中添加 Secret，名称 `ADMIN_PASSWORD`，值设置为足够长且独立的管理密码。
5. 重新部署 Worker。

部署后：
- 管理页面：`https://你的Worker域名/`
- 客户端读取接口：`https://你的Worker域名/api/announcement`

管理页面密码只保存在当前浏览器页面，不写入仓库。不要把管理密码提交到 Git。

## 2. 配置客户端接口地址

打开 `app/src/main/java/app/gamenative/ui/component/RemoteAnnouncement.kt`，把 `ENDPOINT` 中的
`https://REPLACE-WITH-YOUR-WORKER.workers.dev/api/announcement`
替换成你实际部署的读取接口 URL，再编译 APK。

## 3. 公告字段

- `enabled`: 总开关
- `id`: 公告唯一 ID；要让同一用户重新看到新公告，必须更换 ID
- `title` / `body`: 标题和正文
- `buttonText` / `buttonUrl`: 可选按钮及 HTTPS 跳转链接
- `minVersionCode` / `maxVersionCode`: 允许显示的版本代码范围；客户端当前版本代码必须落在这个范围内。
 
当前源码的 `versionCode` 为 **30**。如只希望当前这个版本显示，可将最低和最高版本代码都设为 30；如希望多个版本显示，可设置一个区间。

关闭公告时客户端不显示；用户关闭后会等待本地保存完成，并记住该公告 ID，不会重复弹出。发布一条新公告时请更换 ID，否则已经关闭过该 ID 的用户不会再次看到。后台开关的变化会在客户端下次启动并读取公告时生效。

网络请求仅在 IO 线程执行，连接或读取超时为 2.5 秒；超时或异常会忽略公告，不影响应用启动。

## 4. 构建说明

本次提交只包含源码和后台部署文件，尚未执行 Android Gradle 构建，也没有生成 APK。请在完整项目环境中构建并测试后再发布。
