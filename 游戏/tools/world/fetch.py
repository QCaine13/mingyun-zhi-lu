"""Download checksum-locked sources into the ignored cache."""
from pathlib import Path
from subprocess import run
from tempfile import NamedTemporaryFile

from river_source import download_rivers
from world_data import CACHE, HERE, read_json, sha256


def verify(file, source):
    return file.is_file() and file.stat().st_size == source["bytes"] and sha256(file) == source["sha256"]


def sources():
    return read_json(HERE / "sources.json") + read_json(HERE / "ports.json")


def verify_cached(exclude=()):
    for source in sources():
        filename = source["file"]
        if filename not in exclude and not verify(CACHE / filename, source):
            raise ValueError(f"{filename}: run npm run world:fetch to obtain the pinned source")


def main():
    CACHE.mkdir(exist_ok=True)
    for source in sources():
        filename = source["file"]
        file = CACHE / filename
        if verify(file, source):
            print(f"VERIFIED {filename}", flush=True)
            continue

        with NamedTemporaryFile(dir=CACHE, prefix=filename + ".", suffix=".part", delete=False) as handle:
            download = Path(handle.name)
        try:
            if source.get("format") == "fao-wfs-pages":
                download_rivers(download)
            else:
                run(["curl", "--http1.1", "--fail", "--location", "--silent", "--show-error",
                     "--retry", "3", "--connect-timeout", "30", "--max-time", "600",
                     "--output", str(download), source["url"]], check=True)
            if not verify(download, source):
                raise ValueError(f"{filename}: publisher response does not match the pinned SHA-256 and size")
            download.replace(file)
            print(f"FETCHED  {filename}", flush=True)
        finally:
            download.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
