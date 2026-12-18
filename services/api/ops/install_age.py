"""Build-time only: install the approved Linux age binary by archive checksum."""

import argparse
import hashlib
import io
import os
import platform
import tarfile
import urllib.request
from pathlib import Path

ASSETS = {
    "amd64": "cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10",
    "arm64": "6b8dc4333c53a5a57c9e5834e3a48f92605d7154014cd07269ff3327db5d37f4",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    parser.add_argument(
        "--include-keygen",
        action="store_true",
        help="Disposable test images only; runtime needs age alone",
    )
    args = parser.parse_args()
    architecture = {"x86_64": "amd64", "aarch64": "arm64"}.get(platform.machine())
    if platform.system() != "Linux" or architecture not in ASSETS:
        raise SystemExit("Only approved Linux build architectures are supported.")
    url = (
        "https://github.com/FiloSottile/age/releases/download/v1.3.2/"
        f"age-v1.3.2-linux-{architecture}.tar.gz"
    )
    with urllib.request.urlopen(url, timeout=30) as response:
        data = response.read(30 * 1024 * 1024 + 1)
    if hashlib.sha256(data).hexdigest() != ASSETS[architecture]:
        raise SystemExit("Encryption archive checksum mismatch.")
    path = Path(args.output).absolute()
    if any(p.is_symlink() for p in [path, *path.parents]):
        raise SystemExit("Linked encryption install paths are refused.")
    path.parent.mkdir(parents=True, exist_ok=True)
    hashes = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as bundle:
        for name in ["age"] + (["age-keygen"] if args.include_keygen else []):
            member = bundle.getmember("age/" + name)
            if not member.isfile() or member.size > 30 * 1024 * 1024:
                raise SystemExit("Unexpected encryption archive contents.")
            binary = bundle.extractfile(member).read()
            target = path if name == "age" else path.with_name("age-keygen")
            fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o755)
            with os.fdopen(fd, "wb") as stream:
                stream.write(binary)
                stream.flush()
                os.fsync(stream.fileno())
            hashes[name] = hashlib.sha256(binary).hexdigest()
    import json

    print(json.dumps(hashes))


if __name__ == "__main__":
    main()
