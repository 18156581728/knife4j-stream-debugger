package com.ji.knif4j.debug.stream;

import java.time.Duration;

import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import reactor.core.publisher.Flux;

@RestController
@RequestMapping("/api/debug/stream/flux")
@Tag(name = "Flux 流式调试")
public class FluxDebugController {

    private final StreamProbe probe;

    public FluxDebugController(StreamProbe probe) {
        this.probe = probe;
    }

    @Operation(summary = "每秒一个 ServerSentEvent，共五个")
    @GetMapping(path = "/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> sse() {
        return Flux.interval(Duration.ofSeconds(1))
                .take(5)
                .map(index -> ServerSentEvent.<String>builder()
                        .id(String.valueOf(index + 1))
                        .event(index % 2 == 0 ? "notice" : "message")
                        .data("flux-event-" + (index + 1))
                        .build())
                .doOnNext(ignored -> probe.emitted())
                .doOnComplete(probe::completed)
                .doOnCancel(probe::cancelled);
    }

    @Operation(summary = "以 text/event-stream 返回 Flux<String>")
    @GetMapping(path = "/text", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<String> text() {
        return Flux.interval(Duration.ofMillis(700))
                .take(5)
                .map(index -> "flux-text-" + (index + 1))
                .doOnNext(ignored -> probe.emitted())
                .doOnComplete(probe::completed)
                .doOnCancel(probe::cancelled);
    }

    @Operation(summary = "以 NDJSON 返回 Flux<String>")
    @GetMapping(path = "/ndjson", produces = "application/x-ndjson")
    public Flux<String> ndjson() {
        return Flux.interval(Duration.ofMillis(500))
                .take(5)
                .map(index -> "{\"index\":" + index + ",\"message\":\"中文行 " + index + "\"}")
                .doOnNext(ignored -> probe.emitted())
                .doOnComplete(probe::completed)
                .doOnCancel(probe::cancelled);
    }

    @Operation(summary = "输出两个元素后触发异常")
    @GetMapping(path = "/error", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<String> error() {
        return Flux.concat(
                Flux.just("before-flux-error-1", "before-flux-error-2")
                        .delayElements(Duration.ofMillis(500)),
                Flux.error(new IllegalStateException("simulated flux failure")))
                .doOnNext(ignored -> probe.emitted())
                .doOnError(ignored -> probe.cancelled());
    }

    @Operation(summary = "持续输出，用于主动停止")
    @GetMapping(path = "/cancel", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<String> cancel() {
        return Flux.interval(Duration.ofSeconds(1))
                .map(index -> "cancel-event-" + index)
                .doOnNext(ignored -> probe.emitted())
                .doOnCancel(probe::cancelled);
    }

    @Operation(summary = "普通 JSON 媒体类型，配合 x-knife4j-stream 手动开启")
    @GetMapping(path = "/marker", produces = MediaType.APPLICATION_JSON_VALUE)
    public Flux<String> marker() {
        return Flux.just("{\"frame\":1}", "{\"frame\":2}", "{\"frame\":3}")
                .delayElements(Duration.ofMillis(600))
                .doOnNext(ignored -> probe.emitted())
                .doOnComplete(probe::completed);
    }
}
