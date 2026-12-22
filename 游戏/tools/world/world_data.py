"""Shared source and asset layout for the deterministic world build."""
import gzip
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree

import shapefile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = HERE / ".cache"
ASSETS = ROOT / "src/content/world"
GRID = {"width": 2880, "height": 1440, "west": -180, "north": 90, "step": 0.125}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def sha256(path):
    checksum = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            checksum.update(chunk)
    return checksum.hexdigest()


def shapes(filename):
    with ZipFile(CACHE / filename) as archive:
        streams = {}
        for extension in ("shp", "shx", "dbf"):
            member, = [name for name in archive.namelist() if name.endswith("." + extension)]
            streams[extension] = io.BytesIO(archive.read(member))
    return shapefile.Reader(**streams)


def geoname(record_id, feature_class=None):
    feature = ElementTree.parse(CACHE / f"{record_id}.rdf").find("{http://www.geonames.org/ontology#}Feature")
    if feature is None or feature.get("{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about") != f"https://sws.geonames.org/{record_id}/":
        raise ValueError(f"GeoNames feature does not match record {record_id}")
    if feature_class:
        category = feature.find("{http://www.geonames.org/ontology#}featureClass")
        if category is None or not category.get("{http://www.w3.org/1999/02/22-rdf-syntax-ns#}resource", "").endswith("#" + feature_class):
            raise ValueError(f"GeoNames record {record_id} does not have class {feature_class}")
    geo = "{http://www.w3.org/2003/01/geo/wgs84_pos#}"
    lon, lat = (float(feature.findtext(geo + axis)) for axis in ("long", "lat"))
    return lon, lat


class Assets:
    def __init__(self, path):
        self.path = path
        self.path.mkdir(parents=True, exist_ok=True)
        self.manifest = {"version": 2, "grid": GRID, "layers": {}}

    def write(self, name, data, encoding, dimensions, **metadata):
        filename = name + (".json" if encoding == "json" else ".bin.gz")
        stored = data if encoding == "json" else gzip.compress(data, compresslevel=9, mtime=0)
        (self.path / filename).write_bytes(stored)
        layer = {
            "file": filename,
            "encoding": encoding,
            "dimensions": dimensions,
            "sha256": hashlib.sha256(data).hexdigest(),
            "bytes": len(data),
            "storedBytes": len(stored),
            **metadata,
        }
        self.manifest["layers"][name] = layer
        return layer

    def finish(self):
        (self.path / "manifest.json").write_bytes(json_bytes(self.manifest))
