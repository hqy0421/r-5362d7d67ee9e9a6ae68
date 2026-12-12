# EmbeddedPreviewLoad · 校样加载工作台

一张本机出版校样桌。从排页开始，在同源 iframe 中实际阅读多份材料，查看浏览器资源成本，将页册与笔记交给接班读者。三折页校样、双版对照和装订复核均为本仓自有材料。

## Windows 本机

需要 Node.js 22 或更高版本，以及本机 Chromium 浏览器。项目无 npm 第三方依赖。浏览器测试会查找 Windows 常见安装位置的 Chrome 或 Edge。自定义安装路径可用 PowerShell 设置 `$env:CHROMIUM_BIN = 'C:\path\to\chrome.exe'`。

```powershell
npm ci --offline
npm run build
npm start
```

用普通浏览器打开 [校样工作台](http://127.0.0.1:4178/)。可用 `$env:EMBEDDED_PREVIEW_PORT = '4180'` 改端口。服务只监听回环地址。

在「排校样」选三折页校样并开始校阅。每张校样都有段落导航、版次和图版。切到双版对照可以并列查看手册正面与展板宽版，使用对齐和笔记入口。「采样记录」显示浏览器资源时序及按页开销。「读取请求账」补充回环服务记录，可检查在途和结束的响应。「交接台」提供页册、续读地址、入册确认和 HTML 校样清单。

「正文后到」「画材限速」「图版缺件」用于本机复核。各情境对自有资源实施受控迟到、分段传输或缺件响应。浏览器测得的用时随机器负载变化。采样里的浏览器传输字节包含资源时序 API 计入的响应开销，服务请求账的已发字节按 HTTP 响应体记录，二者分别适用于浏览器与服务端核对。已保存清单内的校样预览需要原本的本地服务继续运行。

## 本机验证

```powershell
npm test
npm run build
npm run test:browser
```

单元测试覆盖布局、版次和情境、采样账、笔记、交接序列化与本地合成画材。浏览器测试启动临时回环端口和本地 Chrome/Edge，用实际多 iframe 核对可读正文、浏览器采样、服务请求账与交接确认。

`app/plan` 管排页和运行条件，`app/desk` 连通各工作入口，`app/preview` 管 iframe 临时装载与定位，`app/reader` 管内页读面和图版，`app/metrics` 采集和核算浏览器成本，`app/notes` 留存对照笔记，`app/handoff` 构成交接页册和文件，`app/ui` 与 `styles` 提供界面。 `server` 负责本地浏览器入口、合成校样、响应节奏与回环请求账。生产构建输出至 `dist`，含按文件字节和 SHA-256 记录的构建清单。
