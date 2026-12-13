# KUKA iiwa simulation results

Run `python analyze.py` in this folder with Python 3.8 or later. The script reads the included files and prints the numbers shown in the portfolio. It requires no external packages, simulator or network connection.

## Single targets

`poses.csv` groups the 15,000 held-out CoppeliaSim evaluations of the refined neural model by whether they met two strict conditions. A 1 in each of the first two columns means the position error was below 5 mm and the orientation error was below 2°. The original test evaluated predictions after projecting them into joint limits. A total of 106 raw predictions exceeded a joint limit before this step.

## Complete paths

`paths.csv` contains one row for each controller and path in a separate 160-path study. Each controller received the same 12,120 waypoints in eight families. A path passed when every waypoint met both pose tolerances with legal joints. The three miss counts cover these conditions.

* **Kinematics** checks the joint configuration directly in CoppeliaSim without stepping the physics engine.
* **Replay** sends the recorded commands to a simulated arm with motor limits, gravity and no payload. Each waypoint gets 50 ms.
* **Feedback** uses the measured simulated joints to compute the next command at the same interval.

DLS means damped least squares. Fixed five applies five neural corrections and uses DLS when needed. Early stop returns the first passing state, from zero to five corrections, with the same DLS fallback. The numbers 301, 302 and 303 identify training seeds. Results from one seed need not generalise to another.

## Wrist example

`wrist.csv` reports the requested and simulated seventh joint angles in degrees at the start and each deadline of `stop-chirped_wave-04` for `fixed_302` in replay mode. The reported jump is a signed difference along the joint axis. These are software simulation results. The model has not been validated against a physical arm.
