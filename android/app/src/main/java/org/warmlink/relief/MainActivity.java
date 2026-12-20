package org.warmlink.relief;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private FrameLayout content;
    private ProgressBar progress;
    private TextView offline;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private PermissionRequest camera;
    private GeolocationPermissions.Callback geo;
    private String geoOrigin;
    private Runnable onAllowed;
    private boolean busy;
    private int generation;
    private String target;
    private static final int INK = Color.rgb(15,33,62);
    private static final int ICE = Color.rgb(239,244,255);
    private LinearLayout root;
    private AppUpdates updates;
    private boolean night;
    private int ink(){return night?Color.rgb(244,243,240):INK;}
    AlertDialog.Builder dialog(){
        return night ? new AlertDialog.Builder(this,R.style.NightDialog) : new AlertDialog.Builder(this);
    }
    private void appearance(boolean dark){
        night=dark;
        getSharedPreferences("appearance", MODE_PRIVATE).edit().putBoolean("night",dark).apply();
        int bar=dark?Color.BLACK:ICE;
        content.setBackgroundColor(bar);
        if(web!=null) web.setBackgroundColor(bar);
        if(offline!=null){
            offline.setTextColor(ink());
            offline.setBackgroundColor(bar);
        }
        root.setBackgroundColor(bar);
        Window window=getWindow();
        if(Build.VERSION.SDK_INT>=30) {
            int icons=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                      WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController controller=window.getInsetsController();
            if(controller!=null) controller.setSystemBarsAppearance(dark?0:icons,icons);
            window.setNavigationBarContrastEnforced(false);
        } else {
            int icons=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if(Build.VERSION.SDK_INT>=26) icons|=View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            window.getDecorView().setSystemUiVisibility(dark?0:icons);
            window.setStatusBarColor(bar);
            if(Build.VERSION.SDK_INT>=26) window.setNavigationBarColor(bar);
        }
    }
    private int dp(int value) { return Math.round(value*getResources().getDisplayMetrics().density); }
    private void note(String s) { if (!isFinishing() && !isDestroyed()) Toast.makeText(this,s,Toast.LENGTH_LONG).show(); }
    private boolean allowed(String permission) { return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED; }
    private boolean trusted(Uri u) {
        return u!=null && "https".equals(u.getScheme()) && Uri.parse(Alerts.ORIGIN).getEncodedAuthority().equals(u.getEncodedAuthority());
    }
    private String destination(Intent i) {
        String path=i.getStringExtra("screen");
        return Alerts.ORIGIN + ("/#network".equals(path)||"/#admin".equals(path) ? path : "/");
    }
    private Button action(String name, Runnable run) {
        Button b=new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(name); b.setAllCaps(false); b.setTextColor(Color.WHITE);
        b.setTextSize(14); b.setMinWidth(0); b.setMinimumWidth(0);
        b.setPadding(dp(12),0,dp(12),0);
        b.setOnClickListener(v->run.run());
        return b;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        target=destination(getIntent());
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        updates=new AppUpdates(this);
        if (Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,in)->{
                Insets pad=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        content=new FrameLayout(this);
        content.setBackgroundColor(ICE);
        root.addView(content,new LinearLayout.LayoutParams(-1,-1));
        setContentView(root);
        appearance(getSharedPreferences("appearance",MODE_PRIVATE).getBoolean("night",false));
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(0,110,238)));
        content.addView(progress,new FrameLayout.LayoutParams(-1,dp(2),Gravity.TOP));
        offline=new TextView(this);
        offline.setGravity(Gravity.CENTER); offline.setPadding(dp(30),dp(24),dp(30),dp(24));
        offline.setBackgroundColor(night?Color.BLACK:ICE); offline.setTextColor(ink()); offline.setTextSize(18);
        offline.setVisibility(View.GONE); offline.setOnClickListener(v->load(target));
        content.addView(offline,-1,-1);
        try {
            web=new WebView(this);
            web.setBackgroundColor(night?Color.BLACK:ICE);
            content.addView(web,0,new FrameLayout.LayoutParams(-1,-1));
            WebSettings settings=web.getSettings();
            settings.setUserAgentString(settings.getUserAgentString()+" WarmLinkAndroid/"+BuildConfig.VERSION_NAME);
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setGeolocationEnabled(true);
            CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
            if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                WebViewCompat.addWebMessageListener(web,"WarmLinkPhone",Collections.singleton(Alerts.ORIGIN),
                    (view,msg,origin,main,proxy)->{
                        if (!main || !trusted(origin)) return;
                        if ("alerts".equals(msg.getData())) alerts();
                        if ("menu".equals(msg.getData())) menu();
                        if ("update".equals(msg.getData())) updates.check();
                        if ("dark".equals(msg.getData())) appearance(true);
                        if ("light".equals(msg.getData())) appearance(false);
                        if ("off".equals(msg.getData())) disable();
                    });
            } else {
                content.removeView(web); web.destroy(); web=null;
                error("Update Android System WebView before signing in.");
                return;
            }
            web.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request) {
                    Uri u=request.getUrl();
                    if (!request.isForMainFrame()) return !"https".equals(u.getScheme());
                    if (trusted(u)) return false;
                    if ("https".equals(u.getScheme()) && request.hasGesture()) {
                        try { startActivity(new Intent(Intent.ACTION_VIEW,u)); }
                        catch(ActivityNotFoundException e) { note("No app can open this link."); }
                    }
                    return true;
                }
                @Override public void onPageStarted(WebView v,String url,Bitmap icon) {
                    if (!trusted(Uri.parse(url))) { v.stopLoading(); error("External page blocked."); return; }
                    target=url;
                    progress.setVisibility(View.VISIBLE);
                }
                @Override public void onPageFinished(WebView v,String url) {
                    progress.setVisibility(View.GONE);
                    io.execute(()->CookieManager.getInstance().flush());
                }
                @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e) {
                    if (r.isForMainFrame()) error("Check your internet connection.");
                }
                @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse res) {
                    if (r.isForMainFrame()) error("The service is temporarily unavailable.");
                }
                @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail details) {
                    content.removeView(v); v.destroy(); web=null; error("The page stopped responding."); return true;
                }
            });
            web.setWebChromeClient(new WebChromeClient(){
                @Override public void onProgressChanged(WebView v,int n) {progress.setProgress(n);}
                @Override public void onPermissionRequest(PermissionRequest r) {
                    if (!trusted(r.getOrigin()) || camera!=null ||
                        !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { r.deny(); return; }
                    camera=r;
                    if (allowed(Manifest.permission.CAMERA)) cameraResult();
                    else requestPermissions(new String[]{Manifest.permission.CAMERA},21);
                }
                @Override public void onPermissionRequestCanceled(PermissionRequest r) {if(r==camera)camera=null;}
                @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb) {
                    if (!trusted(Uri.parse(origin))||geo!=null) { cb.invoke(origin,false,false); return; }
                    geoOrigin=origin; geo=cb;
                    if (allowed(Manifest.permission.ACCESS_COARSE_LOCATION)) geoResult();
                    else requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},22);
                }
                @Override public void onGeolocationPermissionsHidePrompt(){geo=null;}
            });
            load(target);
        } catch(RuntimeException unavailable) {
            web=null; error("Install or update Android System WebView and reopen WarmLink.");
        }
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }

    private void error(String text) {
        progress.setVisibility(View.GONE);
        offline.setText(text+"\n\nTap to retry");
        offline.setVisibility(View.VISIBLE);
    }
    private void load(String url) {
        if(web==null){recreate();return;}
        offline.setVisibility(View.GONE); web.loadUrl(url);
    }
    private void back() {
        if(web!=null && web.canGoBack()) web.goBack();
        else finish();
    }
    @Override public void onBackPressed(){back();}
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); setIntent(i);
        load(destination(i).replace(Alerts.ORIGIN+"/",Alerts.ORIGIN+"/?opened="+System.currentTimeMillis()));
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request==AppUpdates.PERMISSION && updates!=null) updates.resumeInstall();
    }
    @Override protected void onDestroy(){
        if(updates!=null) updates.close();
        if(web!=null) { content.removeView(web); web.destroy(); }
        io.shutdown(); super.onDestroy();
    }
    private void cameraResult(){
        if(camera==null)return;
        if(allowed(Manifest.permission.CAMERA))camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else camera.deny();
        camera=null;
    }
    private void geoResult(){
        if(geo!=null)geo.invoke(geoOrigin,allowed(Manifest.permission.ACCESS_COARSE_LOCATION),false);
        geo=null;
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if(code==21)cameraResult();
        if(code==22)geoResult();
        if(code==23){
            Runnable requested=onAllowed; onAllowed=null;
            if(Alerts.enabled(this) && requested!=null)requested.run();
            else note("Notifications are off. Choose Alerts, then Android settings.");
        }
    }
    private void menu(){
        dialog().setTitle("WarmLink")
            .setItems(new String[]{"Team workspace","Judge walkthrough","Reload page","About WarmLink","Check for updates","Android alerts"},(d,i)->{
                if(i==0)load(Alerts.ORIGIN+"/");
                if(i==1)load(Alerts.ORIGIN+"/demo#judges");
                if(i==2 && web!=null)web.reload();
                if(i==4)updates.check();
                if(i==5)alerts();
                if(i==3)dialog().setTitle("WarmLink "+BuildConfig.VERSION_NAME)
                    .setMessage("Winter relief coordination\n\nYour Android app uses the live AWS workspace. Sample shifts stay separate. A connection is required. Manage notifications in Alerts.")
                    .setPositiveButton("Done",null).show();
            }).show();
    }
    private void withPermission(Runnable next){
        if(Alerts.enabled(this)){next.run();return;}
        if(Build.VERSION.SDK_INT>=33 && !allowed(Manifest.permission.POST_NOTIFICATIONS)){
            onAllowed=next; requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},23);
        } else settings();
    }
    private void settings(){
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
    }
    private void alerts(){
        SharedPreferences p=Alerts.prefs(this);
        boolean active=p.contains("device");
        long checked=p.getLong("checked",0);
        String last=checked==0 ? "Waiting for the first check" : "Last sync · "+DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(new Date(checked));
        LinearLayout panel=new LinearLayout(this); panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20),dp(12),dp(20),dp(10));
        TextView text=new TextView(this); text.setTextColor(ink()); text.setTextSize(15);
        text.setText((active ? "Team alerts enabled\n"+last : "Sign in with an approved account to enable team alerts.")+
            "\n\nAndroid checks AWS about every 15 minutes. Battery limits or poor signal can delay alerts. Force stop pauses checks.\n\nThe sample test runs after 30 seconds. Close the app normally to try it.");
        panel.addView(text);
        ScrollView scroll=new ScrollView(this);
        scroll.addView(panel);
        AlertDialog dlg=dialog().setTitle("Android alerts").setView(scroll).setPositiveButton("Done",null).create();
        String[] names={active?"Check now":"Enable team alerts","Test in 30 seconds","Android settings",active?"Turn off team alerts":""};
        for(String name:names){
            if(name.isEmpty())continue;
            Button button=action(name,()->{
                dlg.dismiss();
                if(name.equals(names[0])) withPermission(()->{
                    if(active) {Alerts.once(this,Alerts.IMMEDIATE,0); note("Checking AWS. Reopen Alerts to see the last sync.");}
                    else enable();
                });
                else if(name.equals(names[1])) withPermission(()->{
                    Alerts.once(this,Alerts.SAMPLE,30);
                    note("Test scheduled. You can close WarmLink now.");
                });
                else if(name.equals(names[2]))settings();
                else {disable();note("Team alerts turned off on this phone.");}
            });
            button.setTextColor(ink()); button.setGravity(Gravity.CENTER_VERTICAL);
            panel.addView(button,-1,dp(48));
        }
        dlg.show();
    }
    private void disable(){
        generation++;
        String old=Alerts.clear(this);
        if(!old.isEmpty())io.execute(()->Alerts.revoke(old));
    }
    private void enable(){
        if(busy)return;
        String cookie=CookieManager.getInstance().getCookie(Alerts.ORIGIN+"/");
        if(cookie==null || !cookie.contains("__Host-wl=")){
            note("Sign in first, then enable team alerts."); return;
        }
        busy=true;
        int attempt=generation;
        note("Connecting this phone…");
        io.execute(()->{
            try{
                JSONObject result=Alerts.request(new JSONObject().put("type","androidOn"),cookie);
                String device=result.getString("device"), cursor=result.getString("cursor");
                runOnUiThread(()->{
                    busy=false;
                    if(attempt!=generation || isDestroyed()) {
                        new Thread(()->Alerts.revoke(device)).start(); return;
                    }
                    Alerts.prefs(this).edit().putString("device",device).putString("cursor",cursor).apply();
                    Alerts.schedule(this);
                    Alerts.once(this,Alerts.INITIAL,30);
                    note("Alerts on. First check in about 30 seconds. You can close WarmLink now.");
                });
            }catch(Exception e){
                runOnUiThread(()->{
                    busy=false;
                    note(e instanceof SecurityException ? "Sign in with an approved account and try again." :
                        "Could not connect. Check your sign-in, network and active devices.");
                });
            }
        });
    }
}
