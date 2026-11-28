# Knife4j Stream Debugger

[English](#english) | [简体中文](#chinese)

<a id="english"></a>

[![SSE](https://img.shields.io/badge/SSE-Server--Sent_Events-176b5b?style=flat-square)](#supported-streams)
[![Flux](https://img.shields.io/badge/Project_Reactor-Flux-6db33f?style=flat-square)](#supported-streams)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.x-85ea2d?style=flat-square)](#compatibility)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?style=flat-square)](#technology)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue?style=flat-square)](LICENSE)
[![Build](https://github.com/18156581728/knife4j-stream-debugger/actions/workflows/ci.yml/badge.svg)](https://github.com/18156581728/knife4j-stream-debugger/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/18156581728/knife4j-stream-debugger?style=flat-square)](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.3)

**A real-time SSE, Flux and NDJSON API debugging workspace for Knife4j, Swagger / OpenAPI 3, Spring Boot and Spring MVC.**

Knife4j Stream Debugger turns the API documentation page into a split-pane debugging console. You can inspect normal JSON responses and watch `text/event-stream`, Project Reactor `Flux`, NDJSON, JSON Sequence and text streams arrive event by event, without waiting for the connection to close.

> 为 Knife4j 增加实时 SSE、Flux、NDJSON 调试能力的 Vue 3 工作台。选中接口即可调试，流式事件增量展示，并支持停止、超时、异常保留和有界缓存。

![Knife4j Stream Debugger](assets/readme/hero.svg)

## Why this project

Swagger-style API tools are good at describing request and response schemas, but a stream cannot be understood by looking only at its final blob. LLM responses, log tailing, task progress, notifications and server push APIs all need a debugger that reveals the first event, inter-event timing, HTTP status, headers, cancellation and partial failure.

This project keeps the familiar Knife4j + OpenAPI workflow and adds:

- **Real-time rendering** through `fetch + ReadableStream`, so the first event is visible immediately.
- **SSE, Flux, NDJSON, JSON Sequence and text stream** support.
- **Explicit stream detection** from OpenAPI media types, response headers, `x-knife4j-stream`, or a manual switch.
- **Cancellation and timeout controls**, including first-chunk and idle timeout handling.
- **Resilient parsing** for split network chunks, CRLF/LF, multiline `data:`, UTF-8 Chinese text, comments and malformed JSON.
- **Bounded buffering** for high-frequency streams, with a visible truncation state.
- **A Vue 3 split-pane workspace** with searchable API tree, Markdown examples, event/content/raw/headers views, copy and export.
- **Readable, configurable typography** with standard, comfortable and large font scales.
- **Per-operation request drafts** kept in local storage, with one-click loading of the latest OpenAPI examples.
- **Drop-in packaging** as a Knife4j OpenAPI 3 Jakarta starter for Spring MVC applications.

## Screenshots

The debugger shows request parameters on the left and the live stream on the right.

![Streaming API responses in Knife4j Stream Debugger](assets/readme/streaming.png)

Selecting an API opens its debug workspace directly. Authentication headers, request bodies, Markdown examples and generated code remain part of the same interface.

![Knife4j split-pane API debugging workspace](assets/readme/workspace.png)

## Supported streams

| Format | Typical media type | Incremental view | Structured events |
| --- | --- | --- | --- |
| Server-Sent Events / SSE | `text/event-stream` | Yes | Yes |
| Project Reactor Flux | `text/event-stream`, NDJSON, explicit marker | Yes | Yes |
| NDJSON / JSON Lines | `application/x-ndjson`, `application/ndjson`, `application/stream+json` | Yes | One record per line |
| JSON Sequence | `application/json-seq` | Yes | Record-separated |
| Generic text stream | `text/plain` or manual mode | Yes | Raw lines |

Normal `application/json` responses are intentionally not auto-detected as streams. Use explicit `x-knife4j-stream: true` when an endpoint returns multiple frames with a JSON content type.

## Quick start

### Prerequisites

| Tool | Version |
| --- | --- |
| JDK | 21 for source build; 17+ to consume the starter |
| Maven | 3.9.x (wrapper included) |
| Node.js | 22.12.0 recommended |
| npm | 10.x |
| Spring Boot | 3.x with Spring MVC |

### 1. Clone and build the debugger

On Windows:

```powershell
git clone https://github.com/18156581728/knife4j-stream-debugger.git
Set-Location .\knife4j-stream-debugger
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

The script builds the Vue 3 UI, installs the custom Core / UI / Starter artifacts into the local Maven repository, runs the demo and consumer tests, and creates release archives under `release/4.4.0-stream.3/`.

The Windows script discovers JDK 21 and Node.js from common locations. Set `JAVA_HOME` and `NODE_HOME` if they are installed elsewhere:

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-21"
$env:NODE_HOME = "C:\path\to\node-v22.12.0"
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

### 2. Run the demo

```powershell
.\mvnw.cmd spring-boot:run
```

Open:

- Debugger: <http://localhost:8080/doc.html>
- OpenAPI document: <http://localhost:8080/v3/api-docs>
- Sample SSE endpoint: <http://localhost:8080/api/debug/stream/sse/basic>
- Sample Flux endpoint: <http://localhost:8080/api/debug/stream/flux/sse>

The demo application on port `8080` exercises ordinary responses, `SseEmitter`, Flux, timeouts, server errors and manual cancellation. A standalone consumer is available under `samples/consumer-app` and runs on port `8081`.

## Add it to a Spring Boot project

The custom artifacts currently use this Maven coordinate:

```xml
<dependency>
    <groupId>com.ji.knife4j</groupId>
    <artifactId>knife4j-openapi3-jakarta-spring-boot-starter</artifactId>
    <version>4.4.0-stream.3</version>
</dependency>
```

The starter is not yet published to Maven Central. Build this repository once with `tools/build-release.ps1` or `mvn install`, then add the dependency above. The starter transitively brings the matching custom Core, OpenAPI 3 UI and springdoc dependencies.

The JAR, POM and SHA-256 files are also attached to the [v4.4.0-stream.3 GitHub release](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.3) for inspection or manual installation.

Remove or exclude the official `com.github.xiaoymin` Knife4j starter and OpenAPI 3 UI when using this fork:

```xml
<exclusions>
    <exclusion>
        <groupId>com.github.xiaoymin</groupId>
        <artifactId>knife4j-openapi3-jakarta-spring-boot-starter</artifactId>
    </exclusion>
    <exclusion>
        <groupId>com.github.xiaoymin</groupId>
        <artifactId>knife4j-openapi3-ui</artifactId>
    </exclusion>
</exclusions>
```

Minimal configuration:

```yaml
springdoc:
  api-docs:
    path: /v3/api-docs

knife4j:
  enable: true
  setting:
    language: zh_cn

server:
  compression:
    enabled: false
```

Start the application and open `http://localhost:8080/doc.html`.

### Streaming endpoint example

Declare the media type explicitly:

```java
@GetMapping(value = "/demo/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public SseEmitter sse() {
    SseEmitter emitter = new SseEmitter(0L);
    // Send events asynchronously, then call emitter.complete().
    return emitter;
}
```

For a `Flux` endpoint in Spring MVC, add `reactor-core`. You do not need to convert the whole application to WebFlux:

```xml
<dependency>
    <groupId>io.projectreactor</groupId>
    <artifactId>reactor-core</artifactId>
</dependency>
```

To prevent proxy buffering, send:

```java
response.setHeader("Cache-Control", "no-cache");
response.setHeader("X-Accel-Buffering", "no");
```

## How it works

```text
OpenAPI catalog
      |
      v
Select an API -----> build URL / Query / Header / Body
      |
      v
fetch + ReadableStream
      |
      +---- ordinary response ----> existing JSON / text / file view
      |
      +---- streaming response
              |
              v
        StreamDetector
              |
       +------+------+
       |             |
   SSE parser   NDJSON / text parser
       |             |
       +------+------+
              |
              v
       session + bounded buffer
              |
              v
 events / content / raw / headers
```

All requests use the same transport layer. The stream branch keeps incomplete UTF-8 characters and partial event boundaries between network chunks, while the UI batches high-frequency updates and enforces a memory limit.

For APIs whose media type is ambiguous, add the OpenAPI extension:

```java
operation.addExtension("x-knife4j-stream", true);
```

## Compatibility

- Knife4j baseline: `4.4.0`
- Upstream commit: `f87ff50d2a6caa9d7216be3b7cf41ef395d25248`
- Distribution version: `4.4.0-stream.3`
- Spring Boot: `3.x`
- Spring MVC: Jakarta Servlet namespace
- Runtime JDK: `17+`
- Source build JDK: `21`
- Frontend: Vue `3.5`, Vite `6`, TypeScript `5.7`, Ant Design Vue `4`
- Browser verification: Chrome / Chromium

## Technology

- **Backend:** Java 21, Spring Boot 3.5, Spring MVC, `SseEmitter`, Project Reactor
- **Frontend:** Vue 3, TypeScript, Vite, Ant Design Vue, MarkdownIt
- **Streaming:** Fetch API, ReadableStream, TextDecoder, incremental SSE and line parsers
- **Packaging:** Maven multi-module build, custom Knife4j Core / UI / Jakarta Starter
- **Testing:** JUnit 5, Spring Boot Test, Vitest, Playwright end-to-end checks

## Source layout

```text
src/                                      Demo Spring MVC application
samples/consumer-app/                     Standalone consumer of the starter
tools/build-release.ps1                   UI + Maven build and smoke test
vendor/knife4j-4.4.0/knife4j-vue-next/    Vue 3 debugger source and tests
vendor/knife4j-4.4.0/knife4j/             Core, UI and Jakarta Starter modules
assets/readme/                            README visuals and screenshots
```

Internal requirements, design notes, handover documents, IDE state, build output and release archives are intentionally excluded from the public repository.

## Build and install from source

The starter is not published to Maven Central. You can download the artifacts from the [GitHub release](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.3), or build everything from source.

### Windows: manual build

Use JDK 21 for the Maven build and Node.js 22.12.0 for the Vue 3 frontend:

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-21"
$env:Path = "C:\path\to\node-v22.12.0;$env:JAVA_HOME\bin;$env:Path"

Set-Location .\vendor\knife4j-4.4.0\knife4j-vue-next
npm ci
npm run typecheck
npm run test
npm run build:webjar
```

This produces the UI bundle and publishes it into the Knife4j OpenAPI 3 UI module. Install the custom Core, UI and Jakarta Starter into the local Maven repository:

```powershell
Set-Location ..\knife4j
..\..\..\mvnw.cmd clean install `
  -pl knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter `
  -am -DskipTests
```

Run the command from `vendor\knife4j-4.4.0\knife4j`. The root wrapper loads the repository-level `.mvn` configuration, while Maven keeps the current directory in the vendor module where path-sensitive plugins such as Spotless expect it.

The following coordinates are now available from the local Maven repository:

```text
com.ji.knife4j:knife4j-core:4.4.0-stream.3
com.ji.knife4j:knife4j-openapi3-ui:4.4.0-stream.3
com.ji.knife4j:knife4j-openapi3-jakarta-spring-boot-starter:4.4.0-stream.3
```

### Linux or macOS

```bash
export JAVA_HOME=/path/to/jdk-21
export PATH="/path/to/node-v22.12.0/bin:$JAVA_HOME/bin:$PATH"

cd vendor/knife4j-4.4.0/knife4j-vue-next
npm ci
npm run typecheck
npm run test
npm run build:webjar

cd ../knife4j
chmod +x ../../../mvnw
../../../mvnw clean install \
  -pl knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter \
  -am -DskipTests
```

### Verify the compiled installation

Run the demo and the standalone consumer:

```powershell
Set-Location ..\..\..
.\mvnw.cmd clean test
Set-Location .\samples\consumer-app
.\mvnw.cmd clean test
```

In a consuming project, verify the dependency graph:

```powershell
.\mvnw.cmd dependency:tree |
  Select-String "knife4j|springdoc"
```

The tree should contain the custom `com.ji.knife4j` artifacts and no official `com.github.xiaoymin` Knife4j starter or UI.

## Troubleshooting

**The stream appears all at once.** Check gateway buffering, gzip compression and proxy response buffering. Send `Cache-Control: no-cache` and `X-Accel-Buffering: no`.

**The page shows the official Knife4j UI.** Run `mvn dependency:tree` and remove every official `com.github.xiaoymin` Knife4j starter or UI dependency.

**Flux returns a normal JSON result.** Verify the endpoint's media type or add `x-knife4j-stream: true` to the OpenAPI operation.

**Frontend build fails.** Use Node 22.12.0 and run `npm ci` from `vendor/knife4j-4.4.0/knife4j-vue-next`; do not reuse the historical Vue 2 dependency tree.

## Project status

This is an independent, unofficial enhancement fork. It is not affiliated with or endorsed by the Knife4j maintainers. The upstream project is [xiaoymin/knife4j](https://github.com/xiaoymin/knife4j), distributed under Apache License 2.0.

If this debugger saves you from refreshing a terminal while watching an SSE or Flux endpoint, a star helps more Spring Boot developers find it.

## License and attribution

Licensed under the [Apache License 2.0](LICENSE). The derivative work retains upstream attribution; see [NOTICE](NOTICE) and `vendor/knife4j-4.4.0/LICENSE`.

---

<a id="chinese"></a>

## 简体中文

**面向 Knife4j、Swagger / OpenAPI 3、Spring Boot 和 Spring MVC 的 SSE、Flux、NDJSON 实时接口调试工作台。**

本项目把 API 文档页面变成左右分栏的调试控制台。既可以调试普通 JSON 响应，也可以实时观察 `text/event-stream`、Project Reactor `Flux`、NDJSON、JSON Sequence 和文本流。流式内容会按事件增量显示，不需要等待连接结束。

### 项目特点

- 使用 `fetch + ReadableStream` 实时展示流式内容。
- 支持 SSE、Flux、NDJSON、JSON Sequence 和通用文本流。
- 可根据 OpenAPI 媒体类型、响应头、`x-knife4j-stream` 或手动开关识别流式接口。
- 支持主动停止、首包超时、空闲超时、异常保留和有界缓存。
- 支持网络分片、CRLF/LF、多行 `data:`、UTF-8 中文、注释和非法 JSON。
- Vue 3 左右分栏工作台支持接口搜索、Markdown 示例、事件/内容/原始流/响应头视图、复制和导出。
- 支持标准、舒适、大三档全局字号，并持久保存字号偏好。
- 请求参数按接口保存在浏览器本地，可一键清空并重新加载最新 OpenAPI 示例。
- 可打包为 Spring MVC 项目直接依赖的 Knife4j OpenAPI 3 Jakarta Starter。

### 界面截图

页面左侧配置请求，右侧实时展示流式响应。

![Knife4j 流式接口调试工作台](assets/readme/streaming.png)

![Knife4j 左右分栏 API 调试页面](assets/readme/workspace.png)

### 环境要求

| 组件 | 要求 |
| --- | --- |
| Knife4j 基线 | `4.4.0` |
| 发行版本 | `4.4.0-stream.3` |
| Java 源码构建 | JDK 21 |
| Java 运行环境 | JDK 17+ |
| Maven | 3.9.x，仓库自带 Wrapper |
| Node.js | 推荐 22.12.0 |
| npm | 10.x |
| 后端 | Spring Boot 3.x、Spring MVC、Jakarta Servlet |
| 前端 | Vue 3.5、Vite 6、TypeScript 5.7、Ant Design Vue 4 |

### 从源码编译并安装

当前 Starter 尚未发布到 Maven Central。可以通过两种方式使用：

1. 从 [v4.4.0-stream.3 Release](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.3) 下载 JAR、POM 和 SHA-256 文件后手工安装。
2. 从仓库源码编译 Vue UI 和 Maven 制品，推荐用于开发、修改和二次构建。

#### 1. 克隆仓库

```powershell
git clone https://github.com/18156581728/knife4j-stream-debugger.git
Set-Location .\knife4j-stream-debugger
```

#### 2. 配置构建环境

确认当前终端实际使用的是 JDK 21：

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-21"
$env:Path = "C:\path\to\node-v22.12.0;$env:JAVA_HOME\bin;$env:Path"

java -version
node -v
npm -v
mvn -version
```

`java -version` 必须显示 21。Demo 应用可以使用 JDK 17+ 运行，但编译定制版 Knife4j 源码需要 JDK 21。

#### 3. Windows 一键编译

发布脚本会完成前端构建、定制 Maven 制品安装、Demo 编译、后端测试和独立消费方验证：

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-21"
$env:NODE_HOME = "C:\path\to\node-v22.12.0"
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

如果 JDK 21 和 Node.js 已安装在脚本可自动发现的位置：

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

构建产物、POM 和校验文件会生成到：

```text
release/4.4.0-stream.3/
```

脚本同时会把三个定制 Maven 制品安装到本地 Maven 仓库。

#### 4. Windows 手动编译

先编译 Vue 3 前端，并把 Vite 产物同步到 Knife4j UI 模块：

```powershell
Set-Location .\vendor\knife4j-4.4.0\knife4j-vue-next
npm ci
npm run typecheck
npm run test
npm run build:webjar
```

再安装定制版 Core、OpenAPI 3 UI 和 Jakarta Starter：

```powershell
Set-Location ..\knife4j
..\..\..\mvnw.cmd clean install `
  -pl knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter `
  -am -DskipTests
```

必须从 `vendor\knife4j-4.4.0\knife4j` 目录执行 Maven。根目录 Wrapper 负责加载仓库级 `.mvn` 配置，而当前目录保持在 vendor 模块中，以满足路径敏感的 Maven 插件。

执行完成后，以下坐标会出现在本地 Maven 仓库：

```text
com.ji.knife4j:knife4j-core:4.4.0-stream.3
com.ji.knife4j:knife4j-openapi3-ui:4.4.0-stream.3
com.ji.knife4j:knife4j-openapi3-jakarta-spring-boot-starter:4.4.0-stream.3
```

#### 5. Linux 或 macOS 手动编译

```bash
export JAVA_HOME=/path/to/jdk-21
export PATH="/path/to/node-v22.12.0/bin:$JAVA_HOME/bin:$PATH"

cd vendor/knife4j-4.4.0/knife4j-vue-next
npm ci
npm run typecheck
npm run test
npm run build:webjar

cd ../knife4j
chmod +x ../../../mvnw
../../../mvnw clean install \
  -pl knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter \
  -am -DskipTests
```

#### 6. 编译并运行 Demo

返回项目根目录：

```powershell
Set-Location ..\..\..
.\mvnw.cmd clean test
.\mvnw.cmd spring-boot:run
```

访问以下地址：

- 调试页面：<http://localhost:8080/doc.html>
- OpenAPI 文档：<http://localhost:8080/v3/api-docs>
- SSE 示例：<http://localhost:8080/api/debug/stream/sse/basic>
- Flux 示例：<http://localhost:8080/api/debug/stream/flux/sse>

独立消费方工程位于 `samples/consumer-app`，默认端口为 `8081`。

### 在其他 Spring Boot 项目中接入

完成本地安装后，在业务项目中添加 Starter：

```xml
<dependency>
    <groupId>com.ji.knife4j</groupId>
    <artifactId>knife4j-openapi3-jakarta-spring-boot-starter</artifactId>
    <version>4.4.0-stream.3</version>
</dependency>
```

不需要再单独声明定制版 `knife4j-core` 或 `knife4j-openapi3-ui`，Starter 会传递引入同版本依赖。

如果项目中还有其他依赖传递引入官方 Knife4j，需要排除：

```xml
<exclusions>
    <exclusion>
        <groupId>com.github.xiaoymin</groupId>
        <artifactId>knife4j-openapi3-jakarta-spring-boot-starter</artifactId>
    </exclusion>
    <exclusion>
        <groupId>com.github.xiaoymin</groupId>
        <artifactId>knife4j-openapi3-ui</artifactId>
    </exclusion>
</exclusions>
```

最小配置：

```yaml
springdoc:
  api-docs:
    path: /v3/api-docs

knife4j:
  enable: true
  setting:
    language: zh_cn

server:
  compression:
    enabled: false
```

启动业务项目后访问 `http://localhost:8080/doc.html`。

### SSE 和 Flux 接口示例

SSE 接口应明确声明媒体类型：

```java
@GetMapping(value = "/demo/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public SseEmitter sse() {
    SseEmitter emitter = new SseEmitter(0L);
    // 异步发送事件，并在完成后调用 emitter.complete()。
    return emitter;
}
```

Spring MVC 中返回 `Flux` 时只需要增加 `reactor-core`，不需要把整个项目改成 WebFlux：

```xml
<dependency>
    <groupId>io.projectreactor</groupId>
    <artifactId>reactor-core</artifactId>
</dependency>
```

建议在流式响应中关闭代理缓冲：

```java
response.setHeader("Cache-Control", "no-cache");
response.setHeader("X-Accel-Buffering", "no");
```

媒体类型无法明确区分时，可以添加 OpenAPI 扩展：

```java
operation.addExtension("x-knife4j-stream", true);
```

### 安装检查

在业务项目中执行：

```powershell
.\mvnw.cmd dependency:tree |
  Select-String "knife4j|springdoc"
```

依赖树应满足：

- Starter、Core、UI 都来自 `com.ji.knife4j`，版本为 `4.4.0-stream.3`。
- UI 和 Core 作为 Starter 的传递依赖自动存在。
- 不存在官方 `com.github.xiaoymin` Knife4j Starter/UI。
- 只有一组兼容的 springdoc 和资源文件。

检查本地 Maven 仓库：

```powershell
Get-ChildItem "$env:USERPROFILE\.m2\repository\com\ji\knife4j"
```

### 常见问题

**编译使用了 Java 8。** 将 `JAVA_HOME` 指向 JDK 21，并在同一个终端重新执行 `java -version`。

**Spotless 找不到 `spotless_knife4j_formatter.xml`。** 进入 `vendor/knife4j-4.4.0/knife4j` 后调用根目录 Wrapper；不要在项目根目录通过 `-f` 指向 vendor POM。

**vendor 下的 Maven Wrapper 提示找不到 `.mvn`。** 使用上文的根目录 Wrapper 命令，根 `.mvn` 已包含在仓库中。

**流式内容仍然一次性出现。** 检查网关缓冲、Gzip 和代理配置，并发送 `Cache-Control: no-cache`、`X-Accel-Buffering: no`。

**页面仍是官方 Knife4j UI。** 执行 `mvn dependency:tree`，排除所有官方 `com.github.xiaoymin` Knife4j 依赖。

**Flux 被当成普通响应。** 检查接口媒体类型，或添加 `x-knife4j-stream: true`。

**前端编译失败。** 使用 Node 22.12.0，在 `vendor/knife4j-4.4.0/knife4j-vue-next` 中重新执行 `npm ci`。

### 许可证与来源说明

本项目使用 [Apache License 2.0](LICENSE)。这是一个独立的非官方增强分支，不代表 Knife4j 官方立场。上游项目为 [xiaoymin/knife4j](https://github.com/xiaoymin/knife4j)，来源和修改说明见 [NOTICE](NOTICE)。

如果这个项目对 SSE 或 Flux 接口调试有帮助，欢迎添加 Star，让更多 Spring Boot 开发者发现它。
