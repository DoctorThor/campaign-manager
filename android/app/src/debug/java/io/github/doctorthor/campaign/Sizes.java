package io.github.doctorthor.campaign;

import android.app.Activity;
import android.os.Bundle;
import android.widget.FrameLayout;

/** Test builds only: the widgets at the sizes a home screen may give it, drawn the way a home screen draws it. */
public class Sizes extends Activity {
    static final int[][] ALL = {{8, 50, 390, 60}, {8, 118, 250, 60}, {8, 186, 150, 60}, {8, 254, 390, 220}, {8, 482, 390, 135}, {8, 625, 170, 170}, {186, 625, 200, 210}}; // left, top, width and height in dp

    static final int[][] CALENDAR = {{6, 40, 400, 400}, {6, 446, 230, 210}, {242, 446, 164, 210}, {6, 662, 400, 230}};

    @Override protected void onResume() {
        super.onResume();
        float dp = getResources().getDisplayMetrics().density;
        FrameLayout all = new FrameLayout(this);
        all.setBackgroundColor(0xff777777);
        boolean cal = getIntent().hasExtra("cal");
        for (int[] s : cal ? CALENDAR : ALL) {
            FrameLayout.LayoutParams p = new FrameLayout.LayoutParams((int) (s[2] * dp), (int) (s[3] * dp));
            p.leftMargin = (int) (s[0] * dp);
            p.topMargin = (int) (s[1] * dp);
            FrameLayout f = new FrameLayout(this);
            f.addView((cal ? CalWidget.views(this, s[2], s[3]) : Widget.views(this, s[2], s[3])).apply(getApplicationContext(), f));
            all.addView(f, p);
        }
        setContentView(all);
    }
}
