#!/usr/bin/env python3
"""Checks the manual Android release flow is gated, signed, and attested safely."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
workflow = (ROOT / ".github/workflows/android-play-release.yml").read_text(encoding="utf-8")
gradle = (ROOT / "app/build.gradle.kts").read_text(encoding="utf-8")
docs = (ROOT / "docs/PLAY_STORE_FICHA.md").read_text(encoding="utf-8")

assert "workflow_dispatch:" in workflow and "push:" not in workflow, "release signing must be manual-only"
assert "inputs.confirm == 'BUILD'" in workflow, "manual build must require an explicit confirmation"
assert "environment: google-play-release" in workflow, "release secrets must be scoped to a protected environment"
for permission in ("contents: read", "id-token: write", "attestations: write"):
    assert permission in workflow
assert "contents: write" not in workflow, "workflow must not gain write access to repository contents"
assert "cancel-in-progress: false" in workflow, "do not cancel an active protected release build"
for name in (
    "NOVAGEST_UPLOAD_KEYSTORE_BASE64",
    "NOVAGEST_UPLOAD_STORE_PASSWORD",
    "NOVAGEST_UPLOAD_KEY_PASSWORD",
):
    assert name in workflow and name in docs, f"missing documented environment secret {name}"
assert "printf '%s' \"$KEYSTORE_B64\" | base64 --decode" in workflow
assert "unset KEYSTORE_B64" in workflow
assert "NOVAGEST_REQUIRE_RELEASE_SIGNING: \"1\"" in workflow
assert "jarsigner -verify" in workflow
for action in (
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "actions/setup-java@d1374f8ac74474200d16ef8ecee22c7ae7a51880",
    "gradle/actions/setup-gradle@8da46b539cd8fe6ab27ca75128919a18d757604c",
    "actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6",
    "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9",
):
    assert action in workflow, f"release workflow action must be pinned to an immutable commit: {action}"
assert "subject-path: ${{ env.AAB_PATH }}" in workflow and "app-release.aab" in workflow
assert "NOVAGEST_REQUIRE_RELEASE_SIGNING" in gradle and "uploadSigningValues.all" in gradle
assert "NOVAGEST_UPLOAD_STORE_PASSWORD" in gradle and "NOVAGEST_UPLOAD_KEY_PASSWORD" in gradle
print("OK — release Android manual, con entorno de secretos, validación de firma y atestación de procedencia")
