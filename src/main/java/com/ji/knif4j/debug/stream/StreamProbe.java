package com.ji.knif4j.debug.stream;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.stereotype.Component;

@Component
public class StreamProbe {

    private final AtomicLong emittedEvents = new AtomicLong();
    private final AtomicLong completedStreams = new AtomicLong();
    private final AtomicLong cancelledStreams = new AtomicLong();

    public void emitted() {
        emittedEvents.incrementAndGet();
    }

    public void completed() {
        completedStreams.incrementAndGet();
    }

    public void cancelled() {
        cancelledStreams.incrementAndGet();
    }

    public Map<String, Long> snapshot() {
        Map<String, Long> result = new LinkedHashMap<>();
        result.put("emittedEvents", emittedEvents.get());
        result.put("completedStreams", completedStreams.get());
        result.put("cancelledStreams", cancelledStreams.get());
        return result;
    }
}
