package com.table121.cribbage;

import static org.junit.Assert.*;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class ClubhouseUpdateTest {
    private static final ClubhouseUpdate.Build BUILD = new ClubhouseUpdate.Build("next", 2, 3,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "2026-11-23T00:00:00Z");

    @Test public void verifiesBothExpectedLengthAndShaBeforeAcceptingStream() throws Exception {
        assertArrayEquals(new byte[] {97, 98, 99}, copy("abc"));
        assertThrows(ClubhouseUpdate.Problem.class, () -> copy("ab"));
        assertThrows(ClubhouseUpdate.Problem.class, () -> copy("abcd"));
        assertThrows(ClubhouseUpdate.Problem.class, () -> copy("xbc"));
    }

    @Test public void onlyANewerUnseenBuildGeneratesAnUpdateNotification() {
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 0, 0, 0));
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 51, 0, 0));
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 52, 0, 0));
        assertTrue(ClubhouseUpdateJob.shouldPost(52, 53, 0, 0));
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 53, 53, 0));
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 53, 0, 53));
        assertFalse(ClubhouseUpdateJob.shouldPost(52, 53, 54, 0));
        assertTrue(ClubhouseUpdateJob.shouldPost(52, 54, 53, 53));
    }

    private static byte[] copy(String bytes) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ClubhouseUpdate.copyVerified(new ByteArrayInputStream(bytes.getBytes(StandardCharsets.US_ASCII)), output, BUILD);
        return output.toByteArray();
    }
}
