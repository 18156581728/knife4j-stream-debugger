package com.ji.knif4j.debug.stream;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/debug/stream/probe")
public class StreamProbeController {

    private final StreamProbe probe;

    public StreamProbeController(StreamProbe probe) {
        this.probe = probe;
    }

    @GetMapping
    public Map<String, Long> snapshot() {
        return probe.snapshot();
    }
}
