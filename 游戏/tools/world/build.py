"""Generate world assets from the pinned local source cache."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory

from fetch import verify_cached
from fine import build_fine
from monthly import build_atmosphere_and_currents, build_ice
from ports import build_ports
from regions import build_regions, marine_source
from rivers import build_river_layer
from terrain import distances_offshore, encode_shore, lake_and_rivers, relief_classes
from topology import make_mask
from world_data import ASSETS, GRID, HERE, Assets, json_bytes, read_json


def build(destination):
    verify_cached(exclude={"noto-sans-sc.otf"})
    destination.parent.mkdir(parents=True, exist_ok=True)
    staging_root = HERE / "preview-output" if destination == ASSETS else destination.parent
    staging_root.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".world-build-", dir=staging_root) as temporary:
        staging = Path(temporary)
        generate(Assets(staging))
        destination.mkdir(exist_ok=True)
        existing_tiles = {file.name for file in (destination / "fine").glob("*.bin.gz")}
        generated_tiles = {file.name for file in (staging / "fine").glob("*.bin.gz")}
        for file in sorted(staging.rglob("*"), key=lambda file: file.name == "manifest.json"):
            if file.is_file():
                target = destination / file.relative_to(staging)
                target.parent.mkdir(exist_ok=True)
                file.replace(target)
        for filename in existing_tiles - generated_tiles:
            (destination / "fine" / filename).unlink()
    print(f'World assets written to {destination} ({GRID["width"]} × {GRID["height"]})')


def generate(assets):
    mask, applied = make_mask()
    assets.write("mask", mask.tobytes(), "gzip:u8", list(mask.shape))
    corrections = read_json(HERE / "overrides.json")
    assets.write("relief", relief_classes(mask).tobytes(), "gzip:u8", list(mask.shape))
    shore = distances_offshore(mask)
    assets.write("shore", encode_shore(shore), "gzip:u16-delta-planes", list(shore.shape))
    marine = marine_source()
    regions, directory, areas_applied = build_regions(assets, mask, marine, shore, corrections)
    reaches, rivers_applied = build_river_layer(assets, mask, corrections)
    assets.write("overrides", json_bytes(applied), "json", [len(applied)])
    changes = {"river": rivers_applied, "areas": areas_applied}
    assets.write("water-corrections", json_bytes(changes), "json", [len(rivers_applied) + len(areas_applied)])
    lake_and_rivers(assets, mask, {source_id: geometries[0] for source_id, geometries in marine[0].items()})
    build_ice(assets)
    build_atmosphere_and_currents(assets, mask)
    build_ports(assets, mask, shore, regions, directory, reaches)
    build_fine(assets, mask, reaches)
    assets.finish()


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ASSETS)
    build(parser.parse_args().out)
