#!/usr/bin/env python3
"""Sign/verify an update artifact. Does not download, extract or install anything."""
import argparse
import base64
import hashlib
import json
import re
from pathlib import Path
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

DOMAIN = b'NOVAGEST-RELEASE-V1\x00'


def canonical(data):
    return DOMAIN + json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()


def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d+\.\d+\.\d+', value):
        raise ValueError('Use a numeric version: major.minor.patch')
    return tuple(map(int, value.split('.')))


def artifact_info(path):
    digest = hashlib.sha256()
    size = 0
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            size += len(chunk)
            digest.update(chunk)
    return {'name': path.name, 'size': size, 'sha256': digest.hexdigest()}


def sign(artifact, version, schema, private_key):
    version_tuple(version)
    if type(schema) is not int or schema < 1:
        raise ValueError('Schema revision must be a positive integer')
    if not isinstance(private_key, ec.EllipticCurvePrivateKey) or private_key.curve.name != 'secp256r1':
        raise ValueError('A dedicated ECDSA P-256 release key is required')
    data = {'format': 1, 'product': 'NovaGest', 'version': version, 'schema': schema, 'artifact': artifact_info(artifact)}
    signature = private_key.sign(canonical(data), ec.ECDSA(hashes.SHA256()))
    return {'manifest': data, 'signature': base64.b64encode(signature).decode('ascii')}


def verify(envelope, artifact, public_key, current_version, schema, allow_rollback=False):
    if not isinstance(public_key, ec.EllipticCurvePublicKey) or public_key.curve.name != 'secp256r1':
        raise ValueError('Trusted release public key must be ECDSA P-256')
    data = envelope['manifest']
    public_key.verify(base64.b64decode(envelope['signature'], validate=True), canonical(data), ec.ECDSA(hashes.SHA256()))
    if data['format'] != 1 or data['product'] != 'NovaGest' or type(data['schema']) is not int or data['schema'] != schema:
        raise ValueError('Unsupported format/product or incompatible schema revision')
    if version_tuple(data['version']) <= version_tuple(current_version) and not allow_rollback:
        raise ValueError('Downgrade or reinstall blocked; explicit rollback authorization required')
    if data['artifact'] != artifact_info(artifact):
        raise ValueError('Artifact name, size or digest does not match the signed manifest')
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['sign', 'verify'])
    parser.add_argument('--artifact', type=Path, required=True)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--key', type=Path, required=True, help='Private PEM for sign; trusted public PEM for verify')
    parser.add_argument('--version', required=True, help='Release version for sign; installed version for verify')
    parser.add_argument('--schema', type=int, required=True, help='Operator-maintained compatible schema revision')
    parser.add_argument('--allow-rollback', action='store_true')
    args = parser.parse_args()
    if args.mode == 'sign':
        key = serialization.load_pem_private_key(args.key.read_bytes(), password=None)
        data = sign(args.artifact, args.version, args.schema, key)
        # Never overwrite an existing manifest silently.
        with args.manifest.open('x', encoding='utf8') as stream:
            json.dump(data, stream, indent=2)
        print('Signed manifest created; protect the private release key.')
    else:
        key = serialization.load_pem_public_key(args.key.read_bytes())
        result = verify(json.loads(args.manifest.read_text()), args.artifact, key, args.version, args.schema, args.allow_rollback)
        print(f"VERIFIED {result['version']}: artifact signature and declared compatibility. Nothing installed.")


if __name__ == '__main__':
    main()
