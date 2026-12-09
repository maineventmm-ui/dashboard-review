"""Makes the key pair for the sealed export.

    python tools/export_key.py /safe/place/review-export.key

Writes the private key to that file (keep it off the server and out of the repo) and prints the public key,
which goes on the host as EXPORT_PUBLIC_KEY. Run it again to print the public key of an existing file."""
import base64, os, sys
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, NoEncryption, PrivateFormat, PublicFormat

path = sys.argv[1]
if os.path.exists(path):
    key = X25519PrivateKey.from_private_bytes(base64.b64decode(open(path).read().strip()))
else:
    key = X25519PrivateKey.generate()
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(base64.b64encode(key.private_bytes(Encoding.Raw, PrivateFormat.Raw, NoEncryption())).decode() + "\n")
print(base64.b64encode(key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)).decode())
