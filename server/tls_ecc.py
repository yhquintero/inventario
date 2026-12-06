#!/usr/bin/env python3
"""
Motor de Criptografía de Curva Elíptica (ECC) de NovaGest.

Centraliza toda la criptografía moderna de curva elíptica del ecosistema:
  1. Contextos HTTPS/TLS endurecidos con intercambio efímero ECDHE (X25519,
     secp384r1, prime256v1) y suites AEAD (AES-256-GCM y ChaCha20-Poly1305).
  2. Generación nativa de Autoridad Certificadora (CA) local y certificados
     X.509 de servidor con claves ECDSA P-256 (secp256r1) o P-384 (secp384r1),
     incluyendo SubjectAlternativeName (DNS + IP) y pin SPKI SHA-256.
  3. Firmas digitales asimétricas ECDSA P-256 (SHA-256) para:
     - Claves de licencia de nueva generación (`NG2-<payload>.<firma_ecdsa>`),
       donde el servidor del cliente solo necesita la clave pública y jamás
       puede falsificar licencias.
     - Códigos QR de cobro autenticados contra phishing / manipulación de URL.
     - Sellos criptográficos verificables en Estados Financieros emitidos.
"""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import ipaddress
import json
import os
import socket
import ssl
from pathlib import Path
from typing import Any

try:
    from cryptography import x509
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
    HAS_CRYPTOGRAPHY = True
except ImportError:  # pragma: no cover - entorno sin virtualenv instalado
    x509 = InvalidSignature = hashes = serialization = ec = ExtendedKeyUsageOID = NameOID = None  # type: ignore[assignment]
    HAS_CRYPTOGRAPHY = False

# Curvas elípticas permitidas para certificados TLS y firmas.
CURVAS_SOPORTADAS = {
    "P-256": ec.SECP256R1,
    "SECP256R1": ec.SECP256R1,
    "PRIME256V1": ec.SECP256R1,
    "P-384": ec.SECP384R1,
    "SECP384R1": ec.SECP384R1,
} if HAS_CRYPTOGRAPHY else {}

# Suites TLS 1.2 con ECDHE + AEAD (TLS 1.3 negocia automáticamente AES-GCM y ChaCha20-Poly1305).
CIPHERS_ECDHE_AEAD = (
    "ECDHE-ECDSA-AES256-GCM-SHA384:"
    "ECDHE-ECDSA-CHACHA20-POLY1305:"
    "ECDHE-ECDSA-AES128-GCM-SHA256"
)

GRUPOS_ECDHE = "X25519:secp384r1:prime256v1"


def b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def b64url_decode(text: str) -> bytes:
    clean = "".join(c for c in str(text or "") if c.isalnum() or c in "-_")
    return base64.urlsafe_b64decode(clean + "=" * (-len(clean) % 4))


def resolver_curva(nombre: str | None = None) -> ec.EllipticCurve:
    clave = (nombre or os.environ.get("SSL_ECC_CURVE") or "P-256").strip().upper()
    cls = CURVAS_SOPORTADAS.get(clave, ec.SECP256R1)
    return cls()


def spki_pin_sha256(public_key) -> str:
    """Devuelve el pin SPKI en formato estándar `sha256/<base64>` (compatible con Android y RFC 7469)."""
    der = public_key.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return "sha256/" + base64.b64encode(hashlib.sha256(der).digest()).decode("ascii")


def inspect_tls_cert(cert_path: str | Path) -> dict[str, Any]:
    """Inspecciona un certificado X.509 PEM y devuelve metadatos criptográficos."""
    ruta = Path(cert_path)
    if not ruta.is_file():
        return {"presente": False}
    try:
        cert = x509.load_pem_x509_certificate(ruta.read_bytes())
        pub = cert.public_key()
        es_ecc = isinstance(pub, ec.EllipticCurvePublicKey)
        curva = pub.curve.name if es_ecc else None
        algoritmo = f"ECDSA ({curva})" if es_ecc else pub.__class__.__name__.replace("PublicKey", "")
        expira = getattr(cert, "not_valid_after_utc", None) or cert.not_valid_after.replace(tzinfo=dt.timezone.utc)
        return {
            "presente": True,
            "esCurvaEliptica": es_ecc,
            "curva": curva,
            "algoritmo": algoritmo,
            "spkiPinSha256": spki_pin_sha256(pub),
            "expiraIso": expira.isoformat(),
            "serialHex": format(cert.serial_number, "x"),
        }
    except Exception as exc:
        return {"presente": True, "error": str(exc)[:160], "esCurvaEliptica": False}


def create_ecc_ssl_context(cert_path: str | Path, key_path: str | Path) -> ssl.SSLContext:
    """Construye un contexto TLS endurecido con prioridad para ECDHE + ECDSA + AEAD."""
    if not HAS_CRYPTOGRAPHY:
        raise RuntimeError("HTTPS ECC requiere cryptography; no se permite degradación silenciosa")
    cert = x509.load_pem_x509_certificate(Path(cert_path).read_bytes())
    pub = cert.public_key()
    if not isinstance(pub, ec.EllipticCurvePublicKey) or pub.curve.name not in ("secp256r1", "secp384r1"):
        raise ValueError("HTTPS requiere certificado ECC ECDSA P-256 o P-384; renueve el certificado")
    now = dt.datetime.now(dt.timezone.utc)
    start = getattr(cert, "not_valid_before_utc", None) or cert.not_valid_before.replace(tzinfo=dt.timezone.utc)
    end = getattr(cert, "not_valid_after_utc", None) or cert.not_valid_after.replace(tzinfo=dt.timezone.utc)
    if not start <= now < end:
        raise ValueError("Certificado HTTPS caducado o todavía no válido")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    # Opciones de endurecimiento contra compresión (CRIME), reutilización de clave efímera y preferencia del servidor.
    for opt_name in ("OP_NO_COMPRESSION", "OP_SINGLE_ECDH_USE", "OP_CIPHER_SERVER_PREFERENCE"):
        opt = getattr(ssl, opt_name, 0)
        if opt:
            ctx.options |= opt
    ctx.set_ciphers(CIPHERS_ECDHE_AEAD)
    # Configura grupos de curvas elípticas modernas (X25519 + NIST P-384 + NIST P-256).
    if hasattr(ctx, "set_groups"):
        try:
            ctx.set_groups(GRUPOS_ECDHE)
        except ssl.SSLError:
            pass
    elif hasattr(ctx, "set_ecdh_curve"):
        try:
            ctx.set_ecdh_curve("prime256v1")
        except ssl.SSLError:
            pass
    ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
    return ctx


def _detectar_sans_locales(extra_hosts: list[str] | None = None) -> tuple[list[str], list[ipaddress._BaseAddress]]:
    dns_names = ["localhost", "novagest.local"]
    ips: list[ipaddress._BaseAddress] = [
        ipaddress.ip_address("127.0.0.1"),
        ipaddress.ip_address("::1"),
    ]
    try:
        hn = socket.gethostname().strip()
        if hn and hn not in dns_names:
            dns_names.append(hn)
    except OSError:
        pass
    for item in extra_hosts or []:
        val = str(item or "").strip()
        if not val:
            continue
        try:
            ip_obj = ipaddress.ip_address(val)
            if ip_obj not in ips:
                ips.append(ip_obj)
        except ValueError:
            if val not in dns_names:
                dns_names.append(val)
    return dns_names, ips


def ensure_ecc_tls_cert(
    certs_dir: str | Path,
    extra_hosts: list[str] | None = None,
    curve_name: str = "P-256",
    days: int = 825,
) -> dict[str, str]:
    """Genera (o reutiliza si sigue vigente) una CA raíz y certificado TLS con ECDSA P-256/P-384."""
    carpeta = Path(certs_dir)
    carpeta.mkdir(parents=True, exist_ok=True)
    ca_key_path = carpeta / "novagest-ecc-ca.key"
    ca_crt_path = carpeta / "novagest-ecc-ca.crt"
    srv_key_path = carpeta / "novagest-ecc.key"
    srv_crt_path = carpeta / "novagest-ecc.crt"

    ahora = dt.datetime.now(dt.timezone.utc)
    curva = resolver_curva(curve_name)

    # 1. Autoridad Certificadora (CA) local de Curva Elíptica
    if ca_key_path.is_file() and ca_crt_path.is_file():
        ca_key = serialization.load_pem_private_key(ca_key_path.read_bytes(), password=None)
        ca_cert = x509.load_pem_x509_certificate(ca_crt_path.read_bytes())
    else:
        ca_key = ec.generate_private_key(curva)
        ca_subject = x509.Name([
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "NovaGest Security ECC"),
            x509.NameAttribute(NameOID.COMMON_NAME, "NovaGest Local ECC Root CA"),
        ])
        ca_cert = (
            x509.CertificateBuilder()
            .subject_name(ca_subject)
            .issuer_name(ca_subject)
            .public_key(ca_key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(ahora - dt.timedelta(minutes=5))
            .not_valid_after(ahora + dt.timedelta(days=3650))
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
            .add_extension(
                x509.KeyUsage(
                    digital_signature=True, content_commitment=False, key_encipherment=False,
                    data_encipherment=False, key_agreement=False, key_cert_sign=True,
                    crl_sign=True, encipher_only=False, decipher_only=False,
                ),
                critical=True,
            )
            .sign(private_key=ca_key, algorithm=hashes.SHA256())
        )
        ca_key_path.write_bytes(
            ca_key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
        )
        ca_crt_path.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))
        try:
            os.chmod(ca_key_path, 0o600)
        except OSError:
            pass

    # 2. Certificado hoja del servidor firmado con ECDSA
    regenerar = True
    if srv_key_path.is_file() and srv_crt_path.is_file():
        info = inspect_tls_cert(srv_crt_path)
        if info.get("esCurvaEliptica"):
            try:
                exp = dt.datetime.fromisoformat(info["expiraIso"])
                if exp - ahora > dt.timedelta(days=14):
                    regenerar = False
            except Exception:
                regenerar = True

    if regenerar:
        srv_key = ec.generate_private_key(curva)
        dns_names, ips = _detectar_sans_locales(extra_hosts)
        san_entries = [x509.DNSName(d) for d in dns_names] + [x509.IPAddress(i) for i in ips]
        subject = x509.Name([
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "NovaGest"),
            x509.NameAttribute(NameOID.COMMON_NAME, dns_names[0]),
        ])
        srv_cert = (
            x509.CertificateBuilder()
            .subject_name(subject)
            .issuer_name(ca_cert.subject)
            .public_key(srv_key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(ahora - dt.timedelta(minutes=5))
            .not_valid_after(ahora + dt.timedelta(days=max(1, min(days, 825))))
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.SubjectAlternativeName(san_entries), critical=False)
            .add_extension(
                x509.KeyUsage(
                    digital_signature=True, content_commitment=False, key_encipherment=False,
                    data_encipherment=False, key_agreement=True, key_cert_sign=False,
                    crl_sign=False, encipher_only=False, decipher_only=False,
                ),
                critical=True,
            )
            .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .sign(private_key=ca_key, algorithm=hashes.SHA256())
        )
        srv_key_path.write_bytes(
            srv_key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
        )
        # Cadena completa (servidor + CA local) para validación limpia en clientes.
        srv_crt_path.write_bytes(
            srv_cert.public_bytes(serialization.Encoding.PEM)
            + ca_cert.public_bytes(serialization.Encoding.PEM)
        )
        try:
            os.chmod(srv_key_path, 0o600)
        except OSError:
            pass

    meta = inspect_tls_cert(srv_crt_path)
    return {
        "cert": str(srv_crt_path),
        "key": str(srv_key_path),
        "ca_cert": str(ca_crt_path),
        "curve": meta.get("curva") or "secp256r1",
        "spki_pin": meta.get("spkiPinSha256") or "",
    }


# ======================================================================
# Firmas digitales asimétricas ECDSA P-256 (Licencias, QR y Estados Financieros)
# ======================================================================

def ensure_ecc_signing_keypair(data_dir: str | Path, prefix: str = "novagest-ecc-sign") -> tuple[ec.EllipticCurvePrivateKey | None, ec.EllipticCurvePublicKey]:
    """Carga o genera un par de claves ECDSA P-256 para firmas verificables.

    - Si se define `<PREFIX>_PUBLIC_KEY` sin clave privada (despliegue en cliente),
      devuelve `(None, public_key)` para que el servidor verifique firmas sin poseer
      jamás la clave privada emisora.
    - Si existe clave privada en entorno o en `data_dir`, devuelve `(priv, pub)`.
    """
    env_prefix = prefix.upper().replace("-", "_")
    priv_pem_env = (os.environ.get(f"{env_prefix}_PRIVATE_KEY") or "").strip()
    pub_pem_env = (os.environ.get(f"{env_prefix}_PUBLIC_KEY") or "").strip()

    if priv_pem_env:
        priv = serialization.load_pem_private_key(priv_pem_env.encode("utf-8"), password=None)
        if not isinstance(priv, ec.EllipticCurvePrivateKey):
            raise TypeError("La clave privada configurada no es de curva elíptica (ECDSA).")
        return priv, priv.public_key()

    if pub_pem_env:
        pub = serialization.load_pem_public_key(pub_pem_env.encode("utf-8"))
        if not isinstance(pub, ec.EllipticCurvePublicKey):
            raise TypeError("La clave pública configurada no es de curva elíptica (ECDSA).")
        return None, pub

    carpeta = Path(data_dir)
    carpeta.mkdir(parents=True, exist_ok=True)
    priv_path = carpeta / f"{prefix}.key"
    pub_path = carpeta / f"{prefix}.pub"

    if priv_path.is_file():
        priv = serialization.load_pem_private_key(priv_path.read_bytes(), password=None)
        if not isinstance(priv, ec.EllipticCurvePrivateKey):
            raise TypeError("El archivo de clave privada no es ECDSA.")
        pub = priv.public_key()
        if not pub_path.is_file():
            pub_path.write_bytes(
                pub.public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
            )
        return priv, pub

    if pub_path.is_file():
        pub = serialization.load_pem_public_key(pub_path.read_bytes())
        if not isinstance(pub, ec.EllipticCurvePublicKey):
            raise TypeError("El archivo de clave pública no es ECDSA.")
        return None, pub

    priv = ec.generate_private_key(ec.SECP256R1())
    pub = priv.public_key()
    priv_bytes = priv.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    pub_bytes = pub.public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    try:
        with open(priv_path, "xb") as fh:
            fh.write(priv_bytes)
        os.chmod(priv_path, 0o600)
        pub_path.write_bytes(pub_bytes)
    except FileExistsError:
        return ensure_ecc_signing_keypair(data_dir, prefix)
    return priv, pub


def public_key_jwk_p256(pub: ec.EllipticCurvePublicKey) -> dict[str, str]:
    """Exporta la clave pública ECDSA P-256 en formato JWK estándar (para WebCrypto en el navegador)."""
    nums = pub.public_numbers()
    return {
        "kty": "EC",
        "crv": "P-256",
        "x": b64url_encode(nums.x.to_bytes(32, "big")),
        "y": b64url_encode(nums.y.to_bytes(32, "big")),
        "ext": True,
    }


def ecdsa_sign_token(payload: dict[str, Any], priv: ec.EllipticCurvePrivateKey, domain: str = "") -> str:
    """Firma un diccionario JSON de forma canónica con ECDSA P-256 (formato IEEE P1363 r||s de 64 bytes para WebCrypto)."""
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

    body_bytes = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    b64 = b64url_encode(body_bytes)
    signing_input = f"{domain}:{b64}".encode("ascii") if domain else b64.encode("ascii")
    der_sig = priv.sign(signing_input, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der_sig)
    raw_sig = r.to_bytes(32, "big") + s.to_bytes(32, "big")
    return f"{b64}.{b64url_encode(raw_sig)}"


def ecdsa_verify_token(token: str, pub: ec.EllipticCurvePublicKey, domain: str = "") -> dict[str, Any] | None:
    """Verifica un token firmado con ECDSA P-256 (acepta tanto firma raw IEEE P1363 de 64 bytes como DER)."""
    from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

    if not token or "." not in token:
        return None
    try:
        b64, sig_b64 = token.strip().rsplit(".", 1)
        sig_bytes = b64url_decode(sig_b64)
        if len(sig_bytes) == 64:
            r = int.from_bytes(sig_bytes[:32], "big")
            s = int.from_bytes(sig_bytes[32:], "big")
            der_sig = encode_dss_signature(r, s)
        else:
            der_sig = sig_bytes
        signing_input = f"{domain}:{b64}".encode("ascii") if domain else b64.encode("ascii")
        pub.verify(der_sig, signing_input, ec.ECDSA(hashes.SHA256()))
        data = json.loads(b64url_decode(b64).decode("utf-8"))
        return data if isinstance(data, dict) else None
    except (InvalidSignature, ValueError, TypeError, json.JSONDecodeError):
        return None
