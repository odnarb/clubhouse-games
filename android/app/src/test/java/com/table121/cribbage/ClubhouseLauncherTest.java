package com.table121.cribbage;

import static org.junit.Assert.assertEquals;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.Test;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

public class ClubhouseLauncherTest {
    private static boolean contains(Element filter, String tag, String name) {
        NodeList children = filter.getElementsByTagName(tag);
        for (int i = 0; i < children.getLength(); i++) {
            if (name.equals(((Element) children.item(i)).getAttribute("android:name"))) return true;
        }
        return false;
    }

    @Test public void appDrawerAndPackageOpenBothResolveOnlyClubhouse() throws Exception {
        NodeList filters = DocumentBuilderFactory.newInstance().newDocumentBuilder()
            .parse(new File("src/main/AndroidManifest.xml")).getElementsByTagName("intent-filter");
        List<String> drawer = new ArrayList<>();
        List<String> open = new ArrayList<>();
        for (int i = 0; i < filters.getLength(); i++) {
            Element filter = (Element) filters.item(i);
            if (!contains(filter, "action", "android.intent.action.MAIN")) continue;
            String owner = ((Element) filter.getParentNode()).getAttribute("android:name");
            if (contains(filter, "category", "android.intent.category.LAUNCHER")) drawer.add(owner);
            if (contains(filter, "category", "android.intent.category.INFO")) open.add(owner);
        }
        assertEquals(List.of(".GameLauncher$Club"), drawer);
        assertEquals(drawer, open);
    }
}
