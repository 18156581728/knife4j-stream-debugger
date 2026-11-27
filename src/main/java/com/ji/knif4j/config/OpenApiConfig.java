package com.ji.knif4j.config;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI apiInfo() {
        return new OpenAPI().info(new Info()
                .title("Knife4j 流式调试工作台")
                .version("4.4.0-stream.2")
                .description("API 文档、普通请求与 SSE / Flux / NDJSON 流式调试验证"));
    }

    @Bean
    public OpenApiCustomizer streamExtensionCustomizer() {
        return openApi -> {
            if (openApi.getPaths() == null || openApi.getPaths().get("/api/debug/stream/flux/marker") == null) {
                return;
            }
            openApi.getPaths().get("/api/debug/stream/flux/marker").readOperations()
                    .forEach(operation -> operation.addExtension("x-knife4j-stream", true));
        };
    }
}
