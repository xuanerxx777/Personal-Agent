"""Install the versioned Argos English-to-Chinese package for offline briefs."""
import hashlib
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve
from zipfile import ZipFile

from dotenv import load_dotenv

PACKAGE = "translate-en_zh-1_9"
CHECKSUM = "433e7c4f034d87fbe2353161e05f18646d7999452f801a4e1f0378522b9850ab"
MEMBERS = ["model/model.bin", "model/config.json", "model/shared_vocabulary.json",
           "sentencepiece.model", "README.md"]


def install():
    root = Path(__file__).resolve().parents[1]
    load_dotenv(root / ".env")
    parent = Path(os.getenv("DATA_DIR") or root / "data")
    parent.mkdir(parents=True, exist_ok=True)
    target = parent / PACKAGE
    if all((target / name).is_file() for name in MEMBERS):
        print("英译中模型已安装")
        return
    with TemporaryDirectory(dir=parent) as temp:
        archive = Path(temp) / "translation.zip"
        urlretrieve(f"https://argos-net.com/v1/{PACKAGE}.argosmodel", archive)
        with archive.open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != CHECKSUM:
                raise ValueError("翻译模型校验未通过")
        with ZipFile(archive) as package:
            for name in MEMBERS:
                package.extract(f"{PACKAGE}/{name}", temp)
        if target.exists():
            for name in MEMBERS:
                destination = target / name
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(Path(temp) / PACKAGE / name, destination)
        else:
            (Path(temp) / PACKAGE).rename(target)
    print("英译中模型已安装")


if __name__ == "__main__":
    install()
