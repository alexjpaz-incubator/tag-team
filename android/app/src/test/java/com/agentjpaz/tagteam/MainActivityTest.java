package com.agentjpaz.tagteam;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

@RunWith(RobolectricTestRunner.class)
public class MainActivityTest {
    private static final String APP = BuildConfig.BASE_URL;

    @Test
    public void onlyTheAppsOwnAddressCounts() {
        assertTrue(MainActivity.isApp(Uri.parse(APP + "/#/print")));
        assertFalse(MainActivity.isApp(Uri.parse(APP.replace("https:", "http:") + "/")));
        assertFalse(MainActivity.isApp(Uri.parse("https://example.com/#/print")));
        assertFalse(MainActivity.isApp(Uri.parse("https://example.com/?" + APP)));
        assertFalse(MainActivity.isApp(Uri.parse("javascript:alert(1)")));
    }

    @Test
    public void anIntentOpensOnlyPagesOfTheApp() {
        assertEquals(APP + "/#/print", MainActivity.pageOf(new Intent(Intent.ACTION_VIEW, Uri.parse(APP + "/#/print"))));
        assertNull(MainActivity.pageOf(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/"))));
        assertNull(MainActivity.pageOf(new Intent(Intent.ACTION_MAIN)));
    }

    @Test
    public void pagesPrintOnLetterPaperEdgeToEdge() {
        PrintAttributes paper = MainActivity.letter();
        assertEquals(PrintAttributes.MediaSize.NA_LETTER, paper.getMediaSize());
        assertEquals(PrintAttributes.Margins.NO_MARGINS, paper.getMinMargins());
        assertEquals(PrintAttributes.COLOR_MODE_COLOR, paper.getColorMode());
    }

    @Test
    public void aPrintJobGetsATidyName() {
        assertEquals("Tag Team, Badge, wide", MainActivity.jobName("Tag Team, Badge, wide", "Labels"));
        assertEquals("a b", MainActivity.jobName(" a/\\:b\n", "Labels"));
        assertEquals("Labels", MainActivity.jobName(null, "Labels"));
        assertEquals("Labels", MainActivity.jobName(" // ", "Labels"));
        assertEquals(60, MainActivity.jobName("x".repeat(200), "Labels").length());
    }
}
