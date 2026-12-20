package org.warmlink.relief;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Only the fixed WarmLink repository can offer updates. Nothing in the
 * page can specify an APK, an intent, a package name or an install URL. */
final class AppUpdates {
    static final int PERMISSION=87;
    private static final String REPO="sanjutalari/WarmLink";
    private static final String RELEASE="https://github.com/"+REPO+"/releases/";
    private final Activity host;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private File ready;
    private boolean busy;
    AppUpdates(Activity host){this.host=host;}
    void close(){worker.shutdownNow();}
    private boolean alive(){return !host.isFinishing() && !host.isDestroyed();}
    private void result(Runnable action){
        host.runOnUiThread(()->{busy=false;if(alive())action.run();});
    }
    private void message(String title,String body){
        if(alive())new AlertDialog.Builder(host).setTitle(title).setMessage(body)
            .setPositiveButton("Done",null).show();
    }
    private void failed(){
        result(()->new AlertDialog.Builder(host).setTitle("Update unavailable")
            .setMessage("Could not verify a release. Your app has not changed. Check your connection or try again later.")
            .setNegativeButton("Close",null)
            .setPositiveButton("Release page",(d,i)->{
                try{host.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(RELEASE+"latest")));}
                catch(RuntimeException e){message("No browser","Open the WarmLink releases page on GitHub.");}
            }).show());
    }
    private AlertDialog progress(String text){
        AlertDialog dlg=new AlertDialog.Builder(host).setTitle("WarmLink "+BuildConfig.VERSION_NAME)
            .setMessage(text).setCancelable(false).create();
        dlg.show();
        return dlg;
    }
    // Never forward credentials or accept HTTP or an arbitrary redirect host.
    private static long fetch(String link,OutputStream dest,long limit,MessageDigest sha)throws Exception{
        URL url=new URL(link);
        for(int step=0;step<4;step++){
            if(!"https".equals(url.getProtocol()) || url.getUserInfo()!=null ||
               (url.getPort()!=-1 && url.getPort()!=443) ||
               !Arrays.asList("api.github.com","github.com","release-assets.githubusercontent.com",
                              "objects.githubusercontent.com").contains(url.getHost()))
                throw new IOException();
            HttpsURLConnection con=(HttpsURLConnection)url.openConnection();
            try {
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(10000);con.setReadTimeout(15000);
                con.setRequestProperty("User-Agent","WarmLink-Android/"+BuildConfig.VERSION_NAME);
                int code=con.getResponseCode();
                if(code==301 || code==302 || code==303 || code==307 || code==308){
                    url=new URL(url,con.getHeaderField("Location"));continue;
                }
                if(code!=200)throw new IOException();
                try(InputStream in=con.getInputStream()){
                    byte[] buf=new byte[32768];long size=0;int n;
                    while((n=in.read(buf))!=-1){
                        size+=n;
                        if(size>limit || Thread.currentThread().isInterrupted())throw new IOException();
                        dest.write(buf,0,n);
                        if(sha!=null)sha.update(buf,0,n);
                    }
                    return size;
                }
            }finally{con.disconnect();}
        }
        throw new IOException();
    }
    void check(){
        if(busy || !alive())return;
        busy=true;
        AlertDialog dlg=progress("Checking for a signed update…");
        worker.execute(()->{
            try{
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                fetch("https://api.github.com/repos/"+REPO+"/releases/latest",bytes,524288,null);
                JSONObject release=new JSONObject(bytes.toString("UTF-8"));
                String tag=release.getString("tag_name");
                if(!tag.matches("v[0-9]{1,3}\\.[0-9]{1,2}\\.[0-9]{1,2}") ||
                   release.getBoolean("draft") || release.getBoolean("prerelease"))throw new IOException();
                String version=tag.substring(1);
                String[] v=version.split("\\.");
                int code=Integer.parseInt(v[0])*10000+Integer.parseInt(v[1])*100+Integer.parseInt(v[2]);
                if(code<=BuildConfig.VERSION_CODE){
                    result(()->{dlg.dismiss();message("You're up to date","Installed version "+BuildConfig.VERSION_NAME);});
                    return;
                }
                String file="WarmLink-Android-"+version+".apk";
                JSONArray assets=release.getJSONArray("assets");
                for(int i=0;i<assets.length();i++){
                    JSONObject asset=assets.getJSONObject(i);
                    if(!file.equals(asset.getString("name")))continue;
                    long size=asset.getLong("size");
                    String digest=asset.getString("digest");
                    if(size<1 || size>52428800 || !digest.matches("sha256:[a-f0-9]{64}"))throw new IOException();
                    result(()->{
                        dlg.dismiss();
                        new AlertDialog.Builder(host).setTitle("WarmLink "+version+" available")
                            .setMessage(String.format(Locale.US,"Download %.1f MB from WarmLink on GitHub? Android will ask before installing.",size/1048576.0))
                            .setNegativeButton("Later",null)
                            .setPositiveButton("Download",(d,k)->download(version,code,file,size,digest)).show();
                    });
                    return;
                }
                throw new IOException();
            }catch(Exception e){host.runOnUiThread(()->{if(alive())dlg.dismiss();});failed();}
        });
    }
    private void download(String version,int code,String file,long size,String digest){
        if(busy || !alive())return;
        busy=true;
        AlertDialog dlg=progress("Downloading and checking the app signature…");
        worker.execute(()->{
            File dir=new File(host.getCacheDir(),"updates");
            File apk=new File(dir,"WarmLink-"+version+".apk");
            try {
                if(!dir.isDirectory() && !dir.mkdirs())throw new IOException();
                MessageDigest sha=MessageDigest.getInstance("SHA-256");
                try(OutputStream out=new FileOutputStream(apk)){
                    if(fetch(RELEASE+"download/v"+version+"/"+file,out,size,sha)!=size)throw new IOException();
                }
                StringBuilder hex=new StringBuilder("sha256:");
                for(byte part:sha.digest())hex.append(String.format(Locale.US,"%02x",part&255));
                if(!digest.contentEquals(hex))throw new IOException();
                PackageManager pm=host.getPackageManager();
                int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
                PackageInfo current=pm.getPackageInfo(host.getPackageName(),flags);
                PackageInfo next=pm.getPackageArchiveInfo(apk.getPath(),flags);
                if(next==null || !host.getPackageName().equals(next.packageName) ||
                    !version.equals(next.versionName) || next.versionCode!=code ||
                    next.versionCode<=current.versionCode)throw new IOException();
                android.content.pm.Signature[] installed=Build.VERSION.SDK_INT>=28?
                    current.signingInfo.getApkContentsSigners():current.signatures;
                android.content.pm.Signature[] received=Build.VERSION.SDK_INT>=28?
                    next.signingInfo.getApkContentsSigners():next.signatures;
                if(installed==null || installed.length==0 || !Arrays.equals(installed,received))throw new IOException();
                result(()->{
                    dlg.dismiss();ready=apk;
                    if(Build.VERSION.SDK_INT>=26 && !pm.canRequestPackageInstalls()){
                        new AlertDialog.Builder(host).setTitle("Allow this update")
                            .setMessage("Android requires permission for WarmLink to open its signed updates. You can revoke it after installation.")
                            .setNegativeButton("Cancel",null)
                            .setPositiveButton("Settings",(d,k)->{
                                try{host.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:"+host.getPackageName())),PERMISSION);}
                                catch(RuntimeException e){message("Settings unavailable","Use Android settings to manage app installs.");}
                            }).show();
                    }else resumeInstall();
                });
            }catch(Exception e){
                apk.delete();
                host.runOnUiThread(()->{if(alive())dlg.dismiss();});
                failed();
            }
        });
    }
    void resumeInstall(){
        if(ready==null || !alive())return;
        if(Build.VERSION.SDK_INT>=26 && !host.getPackageManager().canRequestPackageInstalls()){
            message("Update paused","Permission was not granted. Check again whenever you’re ready.");return;
        }
        try{
            Uri uri=FileProvider.getUriForFile(host,host.getPackageName()+".updates",ready);
            host.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(RuntimeException e){message("Cannot open installer","Check Android settings and try again.");}
    }
}
