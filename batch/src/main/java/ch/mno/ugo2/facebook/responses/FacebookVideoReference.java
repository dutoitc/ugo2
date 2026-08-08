package ch.mno.ugo2.facebook.responses;

/**
 * Référence minimale retournée par /{pageId}/videos?type=UPLOADED.
 */
public record FacebookVideoReference(String id, Boolean published) {
}
