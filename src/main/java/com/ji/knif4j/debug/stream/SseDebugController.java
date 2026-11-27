package com.ji.knif4j.debug.stream;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping(path = "/api/debug/stream/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
@Tag(name = "SseEmitter 流式调试")
public class SseDebugController {

    private final ThreadPoolTaskExecutor executor;
    private final StreamProbe probe;

    public SseDebugController(@Qualifier("streamTaskExecutor") ThreadPoolTaskExecutor executor,
            StreamProbe probe) {
        this.executor = executor;
        this.probe = probe;
    }

    @Operation(summary = "每秒发送一条普通消息，共五条")
    @GetMapping("/basic")
    public SseEmitter basic(HttpServletResponse response) {
        return start(response, 5, 1_000, false, false);
    }

    @Operation(summary = "发送带 event、id、多行 data 和中文的 SSE")
    @GetMapping("/rich")
    public SseEmitter rich(HttpServletResponse response) {
        SseEmitter emitter = begin(response, 0);
        AtomicBoolean closed = new AtomicBoolean();
        Runnable close = () -> finish(closed, emitter);
        emitter.onCompletion(close);
        emitter.onError(error -> {
            if (closed.compareAndSet(false, true)) {
                probe.cancelled();
            }
        });
        emitter.onTimeout(close);
        executor.execute(() -> {
            try {
                sendComment(emitter, "heartbeat");
                send(emitter, SseEmitter.event()
                        .id("rich-1")
                        .name("notice")
                        .reconnectTime(2_000)
                        .data("第一行：中文与 emoji 🚀", MediaType.TEXT_PLAIN));
                Thread.sleep(500);
                send(emitter, SseEmitter.event()
                        .id("rich-2")
                        .name("multi-line")
                        .data("line-1\nline-2\n中文内容", MediaType.TEXT_PLAIN));
                send(emitter, SseEmitter.event()
                        .id("rich-3")
                        .data("{\"valid\":true,\"message\":\"结构化数据\"}", MediaType.APPLICATION_JSON));
                send(emitter, SseEmitter.event()
                        .id("rich-4")
                        .data("{not-valid-json}", MediaType.APPLICATION_JSON));
                sendComment(emitter, "heartbeat");
                complete(closed, emitter);
            } catch (Exception error) {
                fail(closed, emitter, error);
            }
        });
        return emitter;
    }

    @Operation(summary = "校验 POST JSON、Authorization 与自定义 Header")
    @PostMapping(path = "/post", consumes = MediaType.APPLICATION_JSON_VALUE)
    public SseEmitter post(@RequestBody Map<String, Object> body,
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @RequestHeader(name = "X-Debug-Token", required = false) String debugToken,
            HttpServletResponse response) {
        SseEmitter emitter = begin(response, 0);
        AtomicBoolean closed = new AtomicBoolean();
        emitter.onCompletion(() -> finish(closed, emitter));
        emitter.onTimeout(() -> finish(closed, emitter));
        emitter.onError(error -> {
            if (closed.compareAndSet(false, true)) {
                probe.cancelled();
            }
        });
        executor.execute(() -> {
            try {
                send(emitter, SseEmitter.event().id("post-1").name("request")
                        .data(Map.of(
                                "body", body,
                                "authorization", authorization == null ? "" : "present",
                                "debugToken", debugToken == null ? "" : debugToken),
                                MediaType.APPLICATION_JSON));
                Thread.sleep(500);
                send(emitter, SseEmitter.event().id("post-2").name("done")
                        .data("认证请求体已验证", MediaType.TEXT_PLAIN));
                complete(closed, emitter);
            } catch (Exception error) {
                fail(closed, emitter, error);
            }
        });
        return emitter;
    }

    @Operation(summary = "发送两条后抛出服务端异常")
    @GetMapping("/error")
    public SseEmitter error(HttpServletResponse response) {
        SseEmitter emitter = begin(response, 0);
        AtomicBoolean closed = new AtomicBoolean();
        emitter.onCompletion(() -> finish(closed, emitter));
        emitter.onError(error -> finishError(closed));
        executor.execute(() -> {
            try {
                send(emitter, SseEmitter.event().id("error-1").data("before-error-1", MediaType.TEXT_PLAIN));
                Thread.sleep(500);
                send(emitter, SseEmitter.event().id("error-2").data("before-error-2", MediaType.TEXT_PLAIN));
                Thread.sleep(500);
                completeWithError(closed, emitter, new IllegalStateException("simulated stream failure"));
            } catch (Exception error) {
                fail(closed, emitter, error);
            }
        });
        return emitter;
    }

    @Operation(summary = "持续发送，用于主动停止")
    @GetMapping("/slow")
    public SseEmitter slow(HttpServletResponse response) {
        return start(response, Integer.MAX_VALUE, 1_000, false, true);
    }

    @Operation(summary = "长空闲后继续发送，用于空闲超时")
    @GetMapping("/long")
    public SseEmitter longIdle(HttpServletResponse response) {
        SseEmitter emitter = begin(response, 0);
        AtomicBoolean closed = new AtomicBoolean();
        emitter.onCompletion(() -> finish(closed, emitter));
        emitter.onTimeout(() -> finish(closed, emitter));
        emitter.onError(error -> finishError(closed));
        executor.execute(() -> {
            try {
                send(emitter, SseEmitter.event().id("long-1").data("before-idle", MediaType.TEXT_PLAIN));
                Thread.sleep(Duration.ofSeconds(8).toMillis());
                send(emitter, SseEmitter.event().id("long-2").data("after-idle", MediaType.TEXT_PLAIN));
                complete(closed, emitter);
            } catch (Exception error) {
                fail(closed, emitter, error);
            }
        });
        return emitter;
    }

    private SseEmitter start(HttpServletResponse response, int eventCount, long intervalMillis,
            boolean rich, boolean trackCancel) {
        SseEmitter emitter = begin(response, 0);
        AtomicBoolean closed = new AtomicBoolean();
        emitter.onCompletion(() -> finish(closed, emitter));
        emitter.onTimeout(() -> finish(closed, emitter));
        emitter.onError(error -> finishError(closed));
        executor.execute(() -> {
            try {
                for (int index = 1; index <= eventCount; index++) {
                    SseEmitter.SseEventBuilder event = SseEmitter.event()
                            .id(String.valueOf(index))
                            .name(rich ? "notice" : "message")
                            .data(rich
                                    ? Map.of("index", index, "content", "中文事件 " + index,
                                            "emoji", "🚀")
                                    : "event-" + index,
                                    rich ? MediaType.APPLICATION_JSON : MediaType.TEXT_PLAIN);
                    send(emitter, event);
                    if (index < eventCount) {
                        Thread.sleep(intervalMillis);
                    }
                }
                complete(closed, emitter);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                fail(closed, emitter, interrupted);
            } catch (Exception error) {
                if (trackCancel) {
                    probe.cancelled();
                }
                fail(closed, emitter, error);
            }
        });
        return emitter;
    }

    private SseEmitter begin(HttpServletResponse response, long timeoutMillis) {
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Accel-Buffering", "no");
        return new SseEmitter(timeoutMillis);
    }

    private void send(SseEmitter emitter, SseEmitter.SseEventBuilder event) throws IOException {
        emitter.send(event);
        probe.emitted();
    }

    private void sendComment(SseEmitter emitter, String comment) throws IOException {
        emitter.send(SseEmitter.event().comment(comment));
    }

    private void complete(AtomicBoolean closed, SseEmitter emitter) {
        if (closed.compareAndSet(false, true)) {
            probe.completed();
            emitter.complete();
        }
    }

    private void completeWithError(AtomicBoolean closed, SseEmitter emitter, Throwable error) {
        if (closed.compareAndSet(false, true)) {
            emitter.completeWithError(error);
        }
    }

    private void fail(AtomicBoolean closed, SseEmitter emitter, Throwable error) {
        if (closed.compareAndSet(false, true)) {
            probe.cancelled();
            emitter.completeWithError(error);
        }
    }

    private void finish(AtomicBoolean closed, SseEmitter emitter) {
        if (closed.compareAndSet(false, true)) {
            probe.completed();
        }
    }

    private void finishError(AtomicBoolean closed) {
        if (closed.compareAndSet(false, true)) {
            probe.cancelled();
        }
    }
}
