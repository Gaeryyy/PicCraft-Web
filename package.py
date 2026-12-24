"""在 newweb 下构建独立前端与完整服务包，检查文件完整性。"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"


def pack(name, folder, items):
    paths = []
    for item in items:
        root = folder / item
        if not root.exists():
            raise FileNotFoundError(root)
        paths.extend([root] if root.is_file() else sorted(root.rglob("*")))
    target = DIST / name
    with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=7) as archive:
        for file in paths:
            if file.is_file() and "__pycache__" not in file.parts and file.suffix != ".pyc":
                archive.write(file, file.relative_to(folder).as_posix())
    with ZipFile(target) as archive:
        assert archive.testzip() is None
        assert ("index.html" if folder.name=="frontend" else "frontend/index.html") in archive.namelist()
        for item in archive.namelist():
            assert archive.read(item)==(folder/item).read_bytes()
    print(target.name, target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())


if __name__=="__main__":
    DIST.mkdir(exist_ok=True)
    web=ROOT/"frontend"
    pack("PicCraft-Frontend.zip",web,[p.name for p in sorted(web.iterdir())])
    pack("PicCraft-Full.zip",ROOT,["frontend","server","tests","start.cmd","README.md",
                                 "Dockerfile","compose.yaml",".dockerignore","package.py","THIRD_PARTY_NOTICES.md"])
