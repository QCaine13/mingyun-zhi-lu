"""Fetch a canonical, checksum-locked snapshot of the public FAO WFS feature subset."""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from subprocess import check_output
from urllib.parse import urlencode

ENDPOINT = "https://data.apps.fao.org/map/gsrv/gsrv1/aquamaps/wfs"
QUERY = {
    "service": "WFS", "version": "2.0.0", "request": "GetFeature",
    "typeNames": "aquamaps:river_network", "outputFormat": "application/json",
    "sortBy": "hyriv_id A",
    "propertyName": "hyriv_id,next_down,main_riv,length_km,dist_dn_km,dis_av_cms,geom",
    "CQL_FILTER": "endorheic=0 AND (dis_av_cms>=5 OR (dis_av_cms>=1 AND dist_dn_km<=100))",
}
FEATURE_COUNT = 1_372_430
PAGE_SIZE = 25_000
FIELDS = ("hyriv_id", "next_down", "main_riv", "length_km", "dist_dn_km", "dis_av_cms")


def fetch_page(start):
    url = ENDPOINT + "?" + urlencode({**QUERY, "startIndex": start, "count": PAGE_SIZE})
    raw = check_output(["curl", "-fsSL", "--compressed", "--retry", "3", "--max-time", "150", url])
    page = json.loads(raw)
    if page["numberMatched"] != FEATURE_COUNT or page["numberReturned"] != min(PAGE_SIZE, FEATURE_COUNT - start):
        raise ValueError(f"FAO source edition or page size changed at {start}")
    return [[*[feature["properties"][name] for name in FIELDS], feature["geometry"]["coordinates"]]
            for feature in page["features"]]


def download_rivers(destination):
    # Limit concurrent requests and exclude transient WFS server identifiers and timestamps.
    previous = 0
    with ThreadPoolExecutor(max_workers=4) as pool, destination.open("wb") as file:
        with gzip.GzipFile(filename="", fileobj=file, mode="wb", compresslevel=6, mtime=0) as output:
            starts = range(0, FEATURE_COUNT, PAGE_SIZE)
            for first in range(0, len(starts), 4):
                for start, records in zip(starts[first:first + 4], pool.map(fetch_page, starts[first:first + 4])):
                    for record in records:
                        if record[0] <= previous:
                            raise ValueError(f'Unsorted or duplicate FAO reach ID {record[0]}')
                        previous = record[0]
                        output.write(json.dumps(record, separators=(",", ":")).encode() + b"\n")
                    print(f"FAO features {min(start + PAGE_SIZE, FEATURE_COUNT):,}/{FEATURE_COUNT:,}", flush=True)
