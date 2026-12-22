"""Resample regular climate layers with periodic longitude and bounded latitude."""
from netCDF4 import Dataset
import numpy as np

from world_data import CACHE

ATMOSPHERE = {"width": 180, "height": 90, "west": -180, "north": 90, "step": 2}
SURFACE_CURRENT = {"width": 360, "height": 180, "west": -180, "north": 90, "step": 1}


def resample_global(data, lon, lat, grid):
    x = grid["west"] + (np.arange(grid["width"]) + 0.5) * grid["step"]
    y = grid["north"] - (np.arange(grid["height"]) + 0.5) * grid["step"]
    # Source axes have positive east coordinates and run north to south.
    east = np.array([[np.interp(x, lon, row, period=360) for row in month] for month in data])
    return np.array([[np.interp(y, lat[::-1], col[::-1]) for col in month.T] for month in east]).transpose(0, 2, 1)


def reanalysis(filename, variable, grid=ATMOSPHERE):
    with Dataset(CACHE / filename) as dataset:
        source = np.ma.squeeze(dataset[variable][:]).filled(np.nan)
        if not np.isfinite(source).all():
            raise ValueError(f"Unavailable values in {filename}")
        return resample_global(source, dataset["lon"][:], dataset["lat"][:], grid)


def build_ice(assets):
    fraction = reanalysis("icec.sfc.nc", "icec")
    ice = np.rint(np.clip(fraction, 0, 1) * 100).astype("uint8")
    assets.write("ice", ice.tobytes(), "gzip:u8", list(ice.shape), grid=ATMOSPHERE, scale=0.01)


def doldrums(wind, sea):
    """Locate the weak, converging part of the tropical ocean winds in each longitude."""
    latitudes = ATMOSPHERE["north"] - (np.arange(ATMOSPHERE["height"]) + 0.5) * ATMOSPHERE["step"]
    rows = np.flatnonzero(np.abs(latitudes) <= 17)
    # A three-column window prevents one pixel's coast or local breeze dominating the trace.
    coverage = sea + np.roll(sea, 1, 1).astype(int) + np.roll(sea, -1, 1).astype(int)
    weighted = wind * sea[None, :, :, None]
    total = weighted + np.roll(weighted, 1, 2) + np.roll(weighted, -1, 2)
    smooth = total / np.maximum(1, coverage)[None, :, :, None]
    speed = np.linalg.norm(smooth[:, rows], axis=3)
    northward = smooth[..., 1]
    convergence = northward[:, rows + 1] - northward[:, rows - 1]
    valid = (coverage[rows] >= 2) & (coverage[rows + 1] > 0) & (coverage[rows - 1] > 0)
    score = np.where(valid, speed - 0.45 * convergence + 0.02 * np.abs(latitudes[rows, None]), np.inf)
    indices = np.argmin(score, axis=1)
    return np.where(np.isfinite(score.min(axis=1)), latitudes[rows[indices]], np.nan)


def vector_to_i8(values, scale):
    bins = np.rint(np.where(np.isfinite(values), values, 0) / scale)
    if np.any(np.abs(bins) > 127):
        raise ValueError(f"Climate sample exceeds signed byte scale {scale}")
    return np.where(np.isfinite(values), bins, -128).astype("int8")


def drifter_currents():
    result = np.full((12, 180, 360, 2), np.nan)
    with Dataset(CACHE / "drifter_monthlymeans.nc") as source:
        if (not np.array_equal(source["Time"][:], np.arange(12))
                or not np.array_equal(source["Lon"][:], -179.875 + np.arange(1440) * 0.25)
                or not np.array_equal(source["Lat"][:], -72.875 + np.arange(632) * 0.25)):
            raise ValueError("Unexpected drifter product sample axes")
        for month in range(12):
            east, north, east_error, north_error = [
                source[name][month].filled(np.nan).T for name in ("U", "V", "eU", "eV")
            ]
            # Laurindo et al. (2017), §3.1.4: formal errors underestimate actual errors by about twofold.
            # Retain directions with speed above the adjusted combined error. NaNs fail the comparison.
            supported = np.hypot(east, north) > 2 * np.hypot(east_error, north_error)
            # Aggregate the sixteen native 0.25° cells within each 1° footprint.
            counts = supported.reshape(158, 4, 360, 4).sum(axis=(1, 3))
            for component, values in enumerate((east, north)):
                sums = np.where(supported, values, 0).reshape(158, 4, 360, 4).sum(axis=(1, 3))
                means = np.divide(sums, counts, out=np.full_like(sums, np.nan), where=counts > 0)
                # NOAA spans 72.5°S to 84.5°N in the target grid. Store northern rows first.
                result[month, 5:163, :, component] = means[::-1]
    return result


def build_atmosphere_and_currents(assets, mask):
    from topology import SEA

    u = reanalysis("uwnd.10m.nc", "uwnd")
    v = reanalysis("vwnd.10m.nc", "vwnd")
    wind = np.stack((u, v), axis=3)
    encoded = vector_to_i8(wind, 0.125)
    assets.write("wind", encoded.tobytes(), "gzip:i8", list(wind.shape), grid=ATMOSPHERE, scale=0.125)

    height, width = mask.shape
    columns = ((np.arange(ATMOSPHERE["width"]) + 0.5) * width / ATMOSPHERE["width"]).astype(int)
    rows = ((np.arange(ATMOSPHERE["height"]) + 0.5) * height / ATMOSPHERE["height"]).astype(int)
    weak = doldrums(wind, mask[np.ix_(rows, columns)] == SEA)
    encoded = vector_to_i8(weak, 0.25)
    assets.write("doldrums", encoded.tobytes(), "gzip:i8", list(weak.shape), grid=ATMOSPHERE, scale=0.25)

    currents = drifter_currents()
    encoded = vector_to_i8(currents, 0.02)
    assets.write("currents", encoded.tobytes(), "gzip:i8", list(currents.shape), grid=SURFACE_CURRENT, scale=0.02)
