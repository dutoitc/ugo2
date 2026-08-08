package ch.mno.ugo2.facebook;

import ch.mno.ugo2.common.AbstractClient;
import ch.mno.ugo2.facebook.responses.FacebookPostsResponse;
import ch.mno.ugo2.facebook.responses.FacebookVideoReference;
import ch.mno.ugo2.facebook.responses.InsightsResponse;
import ch.mno.ugo2.facebook.responses.VideoResponse;
import ch.mno.ugo2.util.SensitiveDataRedactor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.util.UriComponentsBuilder;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;

import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Client Graph API minimaliste et typé.
 * - Centralise la gestion des erreurs
 * - Backoff sur 429/IO
 * - Deux overloads: Class<T> et ParameterizedTypeReference<T>
 */
@Slf4j
@Component
public class FacebookClient extends AbstractClient {

    private static final String BASE = "https://graph.facebook.com";

    public FacebookClient() {
        super(WebClient.builder().build());
    }

    private Retry retrySpec() {
        return Retry.backoff(3, Duration.ofSeconds(2))
                .maxBackoff(Duration.ofSeconds(15))
                .jitter(0.2);
    }

    public Mono<FacebookPostsResponse> publishedPosts(
            String version,
            String pageId,
            String accessToken,
            Integer limit,
            String after
    ) {
        String fields = "id,created_time,permalink_url,attachments%7Bmedia_type,target,subattachments,media%7D";

        URI uri = UriComponentsBuilder
                .fromHttpUrl(BASE + "/" + version + "/" + pageId + "/published_posts")
                .queryParam("fields", fields)
                .queryParam("limit", Optional.ofNullable(limit).orElse(100))
                .queryParam("access_token", accessToken)
                .queryParamIfPresent("after", Optional.ofNullable(after))
                .build(true)
                .toUri();

        log.debug("Calling {}", SensitiveDataRedactor.redact(uri.toString()));
        return get(uri, null, FacebookPostsResponse.class).retryWhen(retrySpec());
    }

    public Mono<VideoResponse> video(String version, String videoId, String accessToken) {
        URI uri = UriComponentsBuilder.fromHttpUrl(BASE + "/" + version + "/" + videoId)
                .queryParam("fields", "id,title,description,permalink_url,created_time,length")
                .queryParam("access_token", accessToken)
                .build(true).toUri();
        log.debug("Calling {}", SensitiveDataRedactor.redact(uri.toString()));
        return get(uri, null, VideoResponse.class).retryWhen(retrySpec());
    }

    public Mono<List<FacebookVideoReference>> videosUploaded(String version, String pageId, String accessToken) {
        return fetchUploadedVideosPage(
                version,
                pageId,
                accessToken,
                null,
                new LinkedHashMap<>()
        ).map(byId -> byId.entrySet().stream()
                .map(entry -> new FacebookVideoReference(entry.getKey(), entry.getValue()))
                .toList());
    }

    private Mono<Map<String, Boolean>> fetchUploadedVideosPage(
            String version,
            String pageId,
            String accessToken,
            String after,
            Map<String, Boolean> byId
    ) {
        URI uri = UriComponentsBuilder
                .fromHttpUrl(BASE + "/" + version + "/" + pageId + "/videos")
                .queryParam("type", "UPLOADED")
                .queryParam("fields", "id,published")
                .queryParam("limit", 100)
                .queryParam("access_token", accessToken)
                .queryParamIfPresent("after", Optional.ofNullable(after))
                .build(true)
                .toUri();

        log.debug("Calling {}", SensitiveDataRedactor.redact(uri.toString()));
        return get(uri, null, Map.class)
                .retryWhen(retrySpec())
                .flatMap(json -> {
                    addUploadedVideos(json, byId);
                    String nextAfter = nextAfter(json);
                    if (nextAfter == null) return Mono.just(byId);
                    return fetchUploadedVideosPage(version, pageId, accessToken, nextAfter, byId);
                });
    }

    private static void addUploadedVideos(Map<?, ?> json, Map<String, Boolean> byId) {
        if (json == null) return;
        Object rawData = json.get("data");
        if (!(rawData instanceof List<?> data)) return;

        for (Object rawItem : data) {
            if (!(rawItem instanceof Map<?, ?> item)) continue;
            Object id = item.get("id");
            if (id == null) continue;
            Object published = item.get("published");
            String videoId = id.toString();
            Boolean publishedValue = published instanceof Boolean value ? value : null;
            if (!byId.containsKey(videoId) || Boolean.FALSE.equals(publishedValue)) {
                // Si Meta répète un ID avec des états contradictoires, false l'emporte.
                byId.put(videoId, publishedValue);
            }
        }
    }

    private static String nextAfter(Map<?, ?> json) {
        if (json == null || !(json.get("paging") instanceof Map<?, ?> paging)) return null;
        if (!(paging.get("cursors") instanceof Map<?, ?> cursors)) return null;
        Object after = cursors.get("after");
        return after == null ? null : after.toString();
    }



    public Mono<InsightsResponse> insights(String version, String videoId, String accessToken) {
        URI uri = UriComponentsBuilder.fromHttpUrl(BASE + "/" + version + "/" + videoId + "/video_insights")
                .queryParam("access_token", accessToken)
                .build(true).toUri();
        log.debug("Calling {}", SensitiveDataRedactor.redact(uri.toString()));
        return get(uri, null, InsightsResponse.class).retryWhen(retrySpec());
    }


}
