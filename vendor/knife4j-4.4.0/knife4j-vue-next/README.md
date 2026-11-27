# Knife4j Vue Next

`4.4.0-stream.2` 的当前前端源码，使用 Vue 3、Vite、TypeScript、Ant Design Vue 和 MarkdownIt。

## 页面结构

- 顶部栏：项目名、业务分组、概览、认证与全局 Header。
- 左侧：可搜索、可动画展开的接口目录。
- 右侧：选中接口后直接进入请求参数与响应结果双栏工作台。
- “接口文档”抽屉：参数、响应定义和 Models。
- “代码”弹窗：curl 和 fetch，敏感 Header 脱敏。
- 请求示例与响应示例：默认 Markdown 预览，可切换源码。

## 开发

推荐 Node 22.12.0。

```powershell
npm ci
npm run dev
```

默认代理 `/v3` 和 `/api` 到 `http://localhost:8080`。可覆盖目标：

```powershell
$env:VITE_PROXY_TARGET = "http://localhost:18080"
npm run dev
```

## 检查

```powershell
npm run typecheck
npm run test
npm run build
```

浏览器 E2E 需要 Chrome 或 Edge：

```powershell
npm run test:e2e -- http://localhost:8080
```

## 发布到 UI JAR

```powershell
npm run build:webjar
```

脚本会把 `dist/index.html` 发布为：

```text
../../knife4j/knife4j-openapi3-ui/src/main/resources/doc.html
```

并把 `dist/webjars` 同步到同一 UI 模块的 `webjars` 目录。发布脚本会校验目标路径，拒绝写入不匹配的目录。
