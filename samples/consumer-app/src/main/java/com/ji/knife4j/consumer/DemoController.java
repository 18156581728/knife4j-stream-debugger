package com.ji.knife4j.consumer;

import java.time.Duration;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import reactor.core.publisher.Flux;

@RestController
@RequestMapping("/demo")
@Tag(name = "Consumer demo")
public class DemoController {

    @Operation(summary = "Regular consumer response")
    @GetMapping(path = "/json", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> json() {
        return Map.of("consumer", true, "message", "only custom starter is declared");
    }

    @Operation(summary = "Consumer SseEmitter")
    @GetMapping(path = "/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter sse() {
        SseEmitter emitter = new SseEmitter(0L);
        Thread thread = new Thread(() -> {
            try {
                for (int index = 1; index <= 3; index++) {
                    emitter.send(SseEmitter.event().id(String.valueOf(index)).data("consumer-sse-" + index));
                    Thread.sleep(400);
                }
                emitter.complete();
            } catch (Exception error) {
                emitter.completeWithError(error);
            }
        }, "consumer-sse");
        thread.setDaemon(true);
        thread.start();
        return emitter;
    }

    @Operation(summary = "Consumer Flux stream")
    @GetMapping(path = "/flux", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<String> flux() {
        return Flux.interval(Duration.ofMillis(400))
                .take(3)
                .map(index -> "consumer-flux-" + index);
    }
}
