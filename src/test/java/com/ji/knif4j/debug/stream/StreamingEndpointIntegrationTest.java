package com.ji.knif4j.debug.stream;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StreamingEndpointIntegrationTest {

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Value("${local.server.port}")
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private StreamProbe streamProbe;

    @Test
    void openApiContainsStreamingMediaTypesAndMarkerExtension() throws Exception {
        HttpResponse<String> response = get("/v3/api-docs", HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);

        JsonNode document = objectMapper.readTree(response.body());
        JsonNode sseResponse = document.path("paths")
                .path("/api/debug/stream/sse/basic")
                .path("get")
                .path("responses")
                .path("200")
                .path("content");
        assertThat(sseResponse.has(MediaType.TEXT_EVENT_STREAM_VALUE)).isTrue();

        JsonNode markerOperation = document.path("paths")
                .path("/api/debug/stream/flux/marker")
                .path("get");
        assertThat(markerOperation.path("x-knife4j-stream").asBoolean()).isTrue();
    }

    @Test
    void sseEmitterEmitsBeforeConnectionCompletes() throws Exception {
        URI uri = uri("/api/debug/stream/sse/basic");
        HttpRequest request = HttpRequest.newBuilder(uri)
                .header(HttpHeaders.ACCEPT, MediaType.TEXT_EVENT_STREAM_VALUE)
                .GET()
                .build();
        long started = System.nanoTime();
        HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue(HttpHeaders.CONTENT_TYPE).orElse(""))
                .startsWith(MediaType.TEXT_EVENT_STREAM_VALUE);
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
            String firstData = readUntilData(reader);
            long elapsedMillis = Duration.ofNanos(System.nanoTime() - started).toMillis();
            assertThat(firstData).isEqualTo("data:event-1");
            assertThat(elapsedMillis).isLessThan(2_000);
        }
    }

    @Test
    void fluxSseEmitsBeforeConnectionCompletes() throws Exception {
        URI uri = uri("/api/debug/stream/flux/sse");
        HttpRequest request = HttpRequest.newBuilder(uri)
                .header(HttpHeaders.ACCEPT, MediaType.TEXT_EVENT_STREAM_VALUE)
                .GET()
                .build();
        long started = System.nanoTime();
        HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());

        assertThat(response.statusCode()).isEqualTo(200);
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
            String firstData = readUntilData(reader);
            long elapsedMillis = Duration.ofNanos(System.nanoTime() - started).toMillis();
            assertThat(firstData).isEqualTo("data:flux-event-1");
            assertThat(elapsedMillis).isLessThan(2_000);
        }
    }

    @Test
    void postSseReceivesJsonBodyAndAuthorizationHeaders() throws Exception {
        URI uri = uri("/api/debug/stream/sse/post");
        HttpRequest request = HttpRequest.newBuilder(uri)
                .header(HttpHeaders.ACCEPT, MediaType.TEXT_EVENT_STREAM_VALUE)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                .header("X-Debug-Token", "post-token")
                .POST(HttpRequest.BodyPublishers.ofString("{\"message\":\"你好\"}"))
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"authorization\":\"present\"");
        assertThat(response.body()).contains("\"debugToken\":\"post-token\"");
        assertThat(response.body()).contains("你好");
    }

    @Test
    void regularResponsesKeepTheirOriginalMediaTypes() throws Exception {
        HttpResponse<String> json = get("/api/debug/regular/json", HttpResponse.BodyHandlers.ofString());
        assertThat(json.statusCode()).isEqualTo(200);
        assertThat(json.body()).contains("\"success\":true");

        HttpResponse<String> text = get("/api/debug/regular/text", HttpResponse.BodyHandlers.ofString());
        assertThat(text.statusCode()).isEqualTo(200);
        assertThat(text.body()).isEqualTo("普通文本响应");

        HttpResponse<String> error = get("/api/debug/regular/error", HttpResponse.BodyHandlers.ofString());
        assertThat(error.statusCode()).isEqualTo(418);
        assertThat(error.body()).contains("regular error response");
    }

    @Test
    void clientCloseCancelsAnInfiniteStream() throws Exception {
        long cancelledBefore = streamProbe.snapshot().get("cancelledStreams");
        URI uri = uri("/api/debug/stream/sse/slow");
        HttpRequest request = HttpRequest.newBuilder(uri)
                .header(HttpHeaders.ACCEPT, MediaType.TEXT_EVENT_STREAM_VALUE)
                .GET()
                .build();
        HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
            assertThat(readUntilData(reader)).isEqualTo("data:event-1");
        }

        Thread.sleep(2_000);
        Map<String, Long> snapshot = streamProbe.snapshot();
        assertThat(snapshot.get("cancelledStreams")).isGreaterThan(cancelledBefore);
    }

    private HttpResponse<String> get(String path, HttpResponse.BodyHandler<String> handler)
            throws Exception {
        HttpRequest request = HttpRequest.newBuilder(uri(path)).GET().build();
        return httpClient.send(request, handler);
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private String readUntilData(BufferedReader reader) throws Exception {
        String line;
        while ((line = reader.readLine()) != null) {
            if (line.startsWith("data:")) {
                return line;
            }
        }
        throw new AssertionError("The stream ended before the first data event");
    }
}
