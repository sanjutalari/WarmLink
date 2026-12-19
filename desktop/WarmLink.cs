using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
internal static class WarmLink {
    [STAThread] static void Main() {
        const string site = "https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/";
        foreach (var root in new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.LocalApplicationData }) {
            foreach (var browser in new[] { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" }) {
                string path = Path.Combine(Environment.GetFolderPath(root), browser);
                if (!File.Exists(path)) continue;
                try { Process.Start(path, "--app=" + site); return; } catch (System.ComponentModel.Win32Exception) {}
            }
        }
        try { Process.Start(site); }
        catch (Exception) { MessageBox.Show("Choose a default HTTPS browser to open WarmLink.", "WarmLink"); }
    }
}
