"""Opens a sealed export with the private key.

    python tools/open_export.py review-export.key export.txt review.json"""
import base64, gzip, json, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


def open_sealed(private_b64, sealed_b64):
    key = X25519PrivateKey.from_private_bytes(base64.b64decode(private_b64.strip()))
    pub = key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    raw = base64.b64decode(sealed_b64.strip())
    once_pub, nonce, body = raw[:32], raw[32:44], raw[44:]
    k = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"dashboard-review export 1" + once_pub + pub).derive(key.exchange(X25519PublicKey.from_public_bytes(once_pub)))
    return json.loads(gzip.decompress(ChaCha20Poly1305(k).decrypt(nonce, body, None)))


if __name__ == "__main__":
    doc = open_sealed(open(sys.argv[1]).read(), open(sys.argv[2]).read())
    json.dump(doc, open(sys.argv[3], "w"), indent=1)
    print(len(doc["people"]), "people,", len(doc["marks"]), "with grades,", sum(len(v.get("list", [])) for v in doc["pins"].values()), "comments")
