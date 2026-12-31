using System;
using System.IO;
using System.IO.Compression;
using System.Windows.Forms;
using System.Reflection;
class Setup {
 [STAThread] static int Main(string[] args){
 bool verify=args.Length==1 && args[0]=="/verify";
 try{
 string version=Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
 string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Yachay",version);
 if(!verify && MessageBox.Show("Instalar Yachay "+version+" para este usuario en "+dir+" y crear accesos en Inicio y el escritorio?","Yachay",MessageBoxButtons.YesNo)!=DialogResult.Yes)return 0;
 using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Yachay.Payload"))
 using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
 if(zip.GetEntry("Yachay.exe")==null||zip.GetEntry("WebView2Loader.dll")==null||zip.Entries.Count<9)throw new InvalidDataException();
 foreach(var item in zip.Entries){
 var file=Path.GetFullPath(Path.Combine(dir,item.FullName));
 if(!file.StartsWith(dir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException();
 if(verify){using(var s=item.Open())s.CopyTo(Stream.Null);continue;}
 Directory.CreateDirectory(Path.GetDirectoryName(file));
 if(item.Name.Length>0)item.ExtractToFile(file,true);
 }
 }
 if(verify)return 0;
 dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
 foreach(var target in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}){
 dynamic link=shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(target),"Yachay.lnk"));
 link.TargetPath=Path.Combine(dir,"Yachay.exe"); link.WorkingDirectory=dir;link.Save();
 }
 MessageBox.Show("Yachay ya está disponible en Inicio.","Yachay");return 0;
 }catch(Exception e){if(!verify)MessageBox.Show(e.Message,"Yachay");return 1;}
 }
}
