# Knife4j Stream Debugger

[![SSE](https://img.shields.io/badge/SSE-Server--Sent_Events-176b5b?style=flat-square)](#supported-streams)
[![Flux](https://img.shields.io/badge/Project_Reactor-Flux-6db33f?style=flat-square)](#supported-streams)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.x-85ea2d?style=flat-square)](#compatibility)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?style=flat-square)](#technology)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue?style=flat-square)](LICENSE)
[![Build](https://github.com/18156581728/knife4j-stream-debugger/actions/workflows/ci.yml/badge.svg)](https://github.com/18156581728/knife4j-stream-debugger/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/18156581728/knife4j-stream-debugger?style=flat-square)](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.2)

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

The script builds the Vue 3 UI, installs the custom Core / UI / Starter artifacts into the local Maven repository, runs the demo and consumer tests, and creates release archives under `release/4.4.0-stream.2/`.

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
    <version>4.4.0-stream.2</version>
</dependency>
```

The starter is not yet published to Maven Central. Build this repository once with `tools/build-release.ps1` or `mvn install`, then add the dependency above. The starter transitively brings the matching custom Core, OpenAPI 3 UI and springdoc dependencies.

The JAR, POM and SHA-256 files are also attached to the [v4.4.0-stream.2 GitHub release](https://github.com/18156581728/knife4j-stream-debugger/releases/tag/v4.4.0-stream.2) for inspection or manual installation.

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
- Distribution version: `4.4.0-stream.2`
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

## Build and test manually

Build the frontend:

```powershell
Set-Location .\vendor\knife4j-4.4.0\knife4j-vue-next
npm ci
npm run check
npm run build:webjar
```

Install the custom Maven artifacts:

```powershell
Set-Location ..\knife4j
.\mvnw.cmd clean install `
  -pl knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter `
  -am -DskipTests
```

Run all verification projects:

```powershell
Set-Location ..\..\..
.\mvnw.cmd clean test
Set-Location .\samples\consumer-app
.\mvnw.cmd clean test
```

For a Linux or macOS shell, use `./mvnw` in place of `.\mvnw.cmd` and set `JAVA_HOME` to a JDK 21 installation before building the custom modules.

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
