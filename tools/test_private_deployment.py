"""Local deployment regression; Android/Windows source checks are NOT runtime tests."""
import inspect
import os
from pathlib import Path
import sys
import tempfile
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='ng-private-') as tmp:
    os.environ['DATA_DIR']=tmp
    sys.path.insert(0,str(ROOT/'tools'))
    import license_studio as studio
    assert inspect.signature(studio.create_server).parameters['host'].default=='127.0.0.1'
    server=studio.create_server(port=0)
    try: assert server.server_address[0]=='127.0.0.1'
    finally: server.server_close()
manifest=ET.parse(ROOT/'keygen/src/main/AndroidManifest.xml').getroot()
android='{http://schemas.android.com/apk/res/android}'
assert manifest.find('application').get(android+'allowBackup')=='false'
assert not any(p.get(android+'name')=='android.permission.INTERNET' for p in manifest.findall('uses-permission'))
main=(ROOT/'keygen/src/main/java/com/novagest/keygen/MainActivity.kt').read_text()
assert 'FLAG_SECURE' in main and 'filterTouchesWhenObscured = true' in main
assert 'remember(backgroundEpoch)' in main and 'override fun onStop()' in main
assert 'Quitar el bloqueo' not in main
lock=(ROOT/'keygen/src/main/java/com/novagest/keygen/Lock.kt').read_text()
assert 'BIOMETRIC_WEAK' not in lock and '.setAllowedAuthenticators' in lock
build=(ROOT/'keygen/build.gradle.kts').read_text()
assert 'isMinifyEnabled = true' in build and 'isShrinkResources = true' in build and 'isDebuggable = false' in build
for path in ('tools/iniciar-generador-https.ps1','server/panel-control.ps1'):
    assert (ROOT/path).read_bytes().startswith(b'\xef\xbb\xbf'), path
launcher=(ROOT/'tools/iniciar-generador-https.ps1').read_text(encoding='utf-8-sig')
assert '[switch]$SoloLocal = $true' in launcher
panel=(ROOT/'server/panel-control.ps1').read_text(encoding='utf-8-sig')
assert 'SystemInformation]::HighContrast' in panel and '$boton.AccessibleName = $Texto' in panel
print('OK — private Keygen bind; manifest, release hardening, biometric guard and panel source contracts (runtime validation still required)')
