package ch.mno.ugo2.facebook;

import ch.mno.ugo2.facebook.responses.FacebookVideoReference;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FacebookCollectorServiceTest {

    @Test
    void excludesUnpublishedUploadAliases() {
        var selection = FacebookCollectorService.classifyUploaded(List.of(
                new FacebookVideoReference("upload-alias", false),
                new FacebookVideoReference("published-reel", true),
                new FacebookVideoReference("legacy-without-flag", null)
        ));

        assertEquals(List.of("published-reel", "legacy-without-flag"), selection.activeIds());
        assertEquals(List.of("upload-alias"), selection.inactiveIds());
    }

    @Test
    void unpublishedStateWinsForRepeatedId() {
        var selection = FacebookCollectorService.classifyUploaded(List.of(
                new FacebookVideoReference("same-id", true),
                new FacebookVideoReference("same-id", false)
        ));

        assertEquals(List.of(), selection.activeIds());
        assertEquals(List.of("same-id"), selection.inactiveIds());
    }
}
