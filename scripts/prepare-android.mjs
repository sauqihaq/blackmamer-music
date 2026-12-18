import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const root = 'src-tauri/gen/android/app/src/main';
const manifest = root + '/AndroidManifest.xml';
let xml = readFileSync(manifest, 'utf8');
for (const permission of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'WAKE_LOCK']) {
  const name = 'android.permission.' + permission;
  if (!xml.includes('"' + name + '"')) {
    xml = xml.replace('<application', '<uses-permission android:name="' + name + '" />\n    <application');
  }
}
if (!xml.includes('".PlaybackService"')) {
  xml = xml.replace('</application>', '    <service android:name=".PlaybackService" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>');
}
if (!xml.includes('".PlaybackService"')) throw Error('Cannot configure Android playback');
writeFileSync(manifest, xml);
for (const file of ['MainActivity.kt', 'PlaybackService.kt']) {
  copyFileSync('src-tauri/mobile/android/' + file, root + '/java/com/blackmamer/music/' + file);
}
