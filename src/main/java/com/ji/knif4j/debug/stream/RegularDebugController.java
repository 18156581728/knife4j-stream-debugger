package com.ji.knif4j.debug.stream;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/debug/regular")
@Tag(name = "普通响应回归")
public class RegularDebugController {

    @Operation(summary = "普通 JSON 一次性响应")
    @GetMapping(path = "/json", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> json() {
        return Map.of("success", true, "message", "普通 JSON", "timestamp", OffsetDateTime.now());
    }

    @Operation(summary = "嵌套普通 JSON 响应示例")
    @GetMapping(path = "/demo", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> demo() {
        return Map.of(
                "id", 1001,
                "name", "测试用户",
                "active", true,
                "roles", List.of("admin", "tester"),
                "profile", Map.of(
                        "city", "上海",
                        "score", 98,
                        "tags", List.of("前端", "接口调试")),
                "message", "这是一条普通 JSON 返回");
    }

    @Operation(summary = "校验路径参数和请求 Header 输入")
    @GetMapping(path = "/echo/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> echo(@PathVariable String id) {
        return Map.of("id", id, "message", "路径参数已接收");
    }

    @Operation(summary = "普通文本一次性响应")
    @GetMapping(path = "/text", produces = MediaType.TEXT_PLAIN_VALUE)
    public String text() {
        return "普通文本响应";
    }

    @Operation(summary = "文件下载")
    @GetMapping(path = "/file", produces = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    public ResponseEntity<byte[]> file() {
        byte[] content = "Knife4j stream debug fixture\n".getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("knife4j-debug.txt").build().toString())
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(content);
    }

    @Operation(summary = "普通 HTTP 错误响应")
    @GetMapping(path = "/error", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> error() {
        return ResponseEntity.status(HttpStatus.I_AM_A_TEAPOT)
                .body(Map.of("status", 418, "message", "regular error response"));
    }
}
