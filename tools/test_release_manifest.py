import tempfile
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.exceptions import InvalidSignature
from release_manifest import sign, verify

with tempfile.TemporaryDirectory() as directory:
    artifact = Path(directory) / 'novagest.zip'
    artifact.write_bytes(b'fictional release fixture')
    key = ec.generate_private_key(ec.SECP256R1())
    manifest = sign(artifact,'1.2.0',1,key)
    assert verify(manifest,artifact,key.public_key(),'1.1.0',1)['version'] == '1.2.0'
    def rejected(fn):
        try: fn()
        except (ValueError,InvalidSignature): return
        raise AssertionError('Unexpected acceptance')
    rejected(lambda: verify(manifest,artifact,ec.generate_private_key(ec.SECP256R1()).public_key(),'1.1.0',1))
    rejected(lambda: verify(manifest,artifact,key.public_key(),'1.1.0',2))
    rejected(lambda: verify(manifest,artifact,key.public_key(),'1.3.0',1))
    assert verify(manifest,artifact,key.public_key(),'1.3.0',1,True)
    artifact.write_bytes(b'tampered')
    rejected(lambda: verify(manifest,artifact,key.public_key(),'1.1.0',1))
    manifest['manifest']['schema'] = 99
    rejected(lambda: verify(manifest,artifact,key.public_key(),'1.1.0',99))
print('OK — signed releases: trust anchor, tampering, schema compatibility and downgrade protection.')
