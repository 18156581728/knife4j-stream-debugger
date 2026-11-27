package com.ji.knife4j.consumer;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ConsumerApplicationIntegrationTest {

    @Value("${local.server.port}")
    private int port;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    @Test
    void customUiAndOpenApiArePackagedByStarterTransitiveDependencies() throws Exception {
        HttpResponse<String> doc = httpClient.send(
                HttpRequest.newBuilder(uri("/doc.html")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(doc.statusCode()).isEqualTo(200);
        assertThat(doc.body()).contains("webjars/");

        HttpResponse<String> api = httpClient.send(
                HttpRequest.newBuilder(uri("/v3/api-docs")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(api.statusCode()).isEqualTo(200);
        assertThat(api.body()).contains("/demo/sse", "/demo/flux", "text/event-stream");
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
