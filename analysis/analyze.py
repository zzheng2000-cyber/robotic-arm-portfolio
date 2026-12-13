"""Recount the KUKA simulation benchmarks from the three included CSVs."""
from collections import defaultdict
import csv
from pathlib import Path


def read(name):
    with Path(__file__).with_name(name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def pose_success():
    rows = read("poses.csv")
    total = sum(int(r["count"]) for r in rows)
    passed = sum(int(r["count"]) for r in rows
                 if r["position_under_5mm"] == r["orientation_under_2deg"] == "1")
    print(f"Single poses   {passed:,} / {total:,}  ({passed/total:.2%})")


def completed_paths():
    trials = defaultdict(dict)
    for row in read("paths.csv"):
        paths = trials[row["method"]]
        if row["path"] in paths:
            raise ValueError("Duplicate controller and path")
        paths[row["path"]] = row

    modes = ("kinematic", "replay", "feedback")
    print("Controller   Kinematic  Replay  Feedback")
    for method, paths in trials.items():
        if paths.keys() != trials["DLS"].keys() or len(paths) != 160:
            raise ValueError("Path sets differ")
        if sum(int(r["waypoints"]) for r in paths.values()) != 12120:
            raise ValueError("Unexpected waypoint count")
        counts = [sum(int(r[mode + "_misses"]) == 0 for r in paths.values())
                  for mode in modes]
        print(f"{method:12} {counts[0]:9} {counts[1]:7} {counts[2]:9}")


def wrist_change():
    # Signed joint travel between deadlines, without wrapping at 180 degrees.
    trace = {int(r["waypoint"]): r for r in read("wrist.csv")}
    for key in ("command_deg", "simulated_deg"):
        delta = float(trace[62][key]) - float(trace[61][key])
        print(f"Joint 7, waypoints 61 to 62   {key:14} {delta:+.2f} degrees")


if __name__ == "__main__":
    pose_success()
    completed_paths()
    wrist_change()
