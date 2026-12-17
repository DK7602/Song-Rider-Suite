package com.songridersuite.widget;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

/** Settings: a live preview, "Add to Home screen", the skin, and which Song Rider Suite site to open. */
public class MainActivity extends Activity {
    private FrameLayout preview;
    private TextView skinNow;
    private TextView opensIn;
    private Spinner skinPick;
    private boolean ready;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(20);
        col.setPadding(pad, pad, pad, pad);

        col.addView(text("Song Rider Suite widget", 24, true));
        col.addView(text("Open Chord Rider, Baby DAW, Song Rider, Track Master or Scale Rider straight from your Home screen.", 15, false));

        preview = new FrameLayout(this);
        col.addView(preview, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(170)));
        ((LinearLayout.LayoutParams) preview.getLayoutParams()).setMargins(0, dp(16), 0, dp(12));

        Button add = new Button(this);
        add.setText("Add the widget to your Home screen");
        add.setOnClickListener(v -> addWidget());
        col.addView(add);
        col.addView(text("Or touch and hold an empty spot on your Home screen, tap Widgets and pick Song Rider Suite.", 14, false));

        col.addView(heading("Skin"));
        skinNow = text("", 15, false);
        col.addView(skinNow);
        Button match = new Button(this);
        match.setText("Match my app's skin");
        match.setOnClickListener(v -> OpenActivity.open(this, Suite.pageUrl(this, "crp")));
        col.addView(match);
        col.addView(text("Opens Song Rider Suite. If your skin there is different, tap Match at the top of the page.", 14, false));
        col.addView(text("Or pick one here:", 14, false));
        skinPick = new Spinner(this);
        String[] names = new String[Suite.SKINS.length];
        for (int i = 0; i < names.length; i++) names[i] = Suite.SKINS[i][1];
        ArrayAdapter<String> ad = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, names);
        ad.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        skinPick.setAdapter(ad);
        skinPick.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> p, View v, int pos, long id) {
                if (!ready) return;
                Suite.setSkin(MainActivity.this, Suite.SKINS[pos][0]);
                refresh();
            }
            @Override public void onNothingSelected(AdapterView<?> p) {}
        });
        col.addView(skinPick);

        col.addView(heading("Opens"));
        RadioGroup sites = new RadioGroup(this);
        RadioButton claude = radio("Claude version (song-rider-suite-claude)");
        RadioButton main = radio("Main version (song-rider-suite)");
        RadioButton other = radio("Another address");
        sites.addView(claude);
        sites.addView(main);
        sites.addView(other);
        col.addView(sites);
        EditText address = new EditText(this);
        address.setHint("https://…");
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_DONE);
        col.addView(address);
        String site = Suite.site(this);
        if (site.equals(Suite.DEFAULT_SITE)) sites.check(claude.getId());
        else if (site.equals(Suite.MAIN_SITE)) sites.check(main.getId());
        else { sites.check(other.getId()); address.setText(site); }
        address.setEnabled(other.isChecked());
        sites.setOnCheckedChangeListener((g, id) -> {
            address.setEnabled(id == other.getId());
            if (id == claude.getId()) saveSite(Suite.DEFAULT_SITE);
            else if (id == main.getId()) saveSite(Suite.MAIN_SITE);
            else if (address.getText().length() > 0) saveSite(address.getText().toString());
        });
        address.setOnEditorActionListener((v, a, e) -> { saveSite(address.getText().toString()); return false; });
        address.setOnFocusChangeListener((v, has) -> { if (!has && other.isChecked() && address.getText().length() > 0) saveSite(address.getText().toString()); });
        opensIn = text("", 15, false);
        col.addView(opensIn);

        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true); // keep clear of the status and navigation bars (drawn edge to edge on Android 15)
        scroll.addView(col);
        setContentView(scroll);
        refresh();
        ready = true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh(); // the suite may have sent a new skin while we were away
    }

    private void refresh() {
        String skin = Suite.skin(this);
        skinNow.setText("The widget follows the skin you pick in Song Rider Suite. Now showing: " + Suite.skinName(skin) + ".");
        for (int i = 0; i < Suite.SKINS.length; i++) if (Suite.SKINS[i][0].equals(skin) && skinPick.getSelectedItemPosition() != i) skinPick.setSelection(i);
        showOpensIn();
        preview.removeAllViews();
        preview.addView(SuiteWidget.views(this).apply(this, preview));
        SuiteWidget.updateAll(this);
    }

    private void saveSite(String site) {
        Suite.setSite(this, site);
        SuiteWidget.updateAll(this);
        showOpensIn();
        Toast.makeText(this, "Widget opens " + Suite.site(this), Toast.LENGTH_SHORT).show();
    }

    /** Says whether taps open the installed Song Rider Suite app or only the website in a browser. */
    private void showOpensIn() {
        android.content.pm.ResolveInfo app = OpenActivity.bestApp(getPackageManager(), Suite.pageUrl(this, "crp"));
        if (OpenActivity.isInstalledApp(app)) {
            opensIn.setText("Taps open your installed app: " + app.loadLabel(getPackageManager()) + ".");
        } else {
            String browser = app != null ? app.loadLabel(getPackageManager()).toString() : "your browser";
            opensIn.setText("Taps open the website in " + browser + ", because Song Rider Suite isn't installed as an app for this "
                + "address. To open the app instead: open the site in Chrome, tap \u22ee, then Install app (or Add to Home screen, then Install).");
        }
    }

    private void addWidget() {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (m != null && m.isRequestPinAppWidgetSupported()) {
            m.requestPinAppWidget(new ComponentName(this, SuiteWidget.class), null, null);
        } else {
            Toast.makeText(this, "Touch and hold your Home screen, tap Widgets, then pick Song Rider Suite.", Toast.LENGTH_LONG).show();
        }
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(4), 0, dp(4));
        return t;
    }

    private TextView heading(String s) {
        TextView t = text(s, 19, true);
        t.setPadding(0, dp(22), 0, dp(4));
        return t;
    }

    private RadioButton radio(String s) {
        RadioButton r = new RadioButton(this);
        r.setId(View.generateViewId());
        r.setText(s);
        return r;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
