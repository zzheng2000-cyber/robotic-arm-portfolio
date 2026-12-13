[![Robotic arm control. The KUKA LBR iiwa 14 R820 during a simulated rapid reversal.](assets/kuka-replay.gif)](https://zzheng2000-cyber.github.io/robotic-arm-portfolio/)

# Robotic arm control

**[Open the interactive 3D portfolio](https://zzheng2000-cyber.github.io/robotic-arm-portfolio/)** · [Explore the Python analysis](analysis/analyze.py) · [Inspect the data](analysis)

I trained a neural network to position a seven-joint KUKA arm, then tested how well it could follow a moving target in CoppeliaSim. The hardest part was reaching each new position before the next deadline.

## Try the replay

Drag to orbit the arm, press play or scrub to a waypoint. The solid line follows the tool’s recorded motion. The dotted line shows the rest of its path. Changing playback speed leaves the simulated deadline unchanged.

| Recording | What to look for | Waypoints passed |
| --- | --- | ---: |
| Rapid reversal 02 | The arm falls behind the changing target. | 0 of 60 |
| Slow interior 12 | The same classical solver reaches every target on time. | 100 of 100 |
| Reach and retract 16 | The arm reaches some targets and misses others. | 51 of 72 |
| Chirped wave 04 | Watch the wrist at waypoint 62 with the five-correction controller, seed 302. | 1 of 72 |

## What the tests showed

The refined neural model reached **14,956 of 15,000 held-out poses** after joint limits were applied. Each successful pose had less than 5 mm of position error and less than 2° of orientation error.

In a separate study, seven controller configurations each attempted the same **160 paths** with 12,120 waypoints. One missed waypoint meant the entire path failed.

| Controller | Geometry alone | Motor replay | Feedback |
| --- | ---: | ---: | ---: |
| Damped least squares | **130** | **16** | 13 |
| Five neural corrections · Seed 301 | 91 | 15 | **15** |
| Five neural corrections · Seed 302 | 102 | 13 | 13 |
| Five neural corrections · Seed 303 | 102 | 0 | 0 |
| Early stop · Seed 301 | 94 | 6 | 9 |
| Early stop · Seed 302 | 100 | 11 | 9 |
| Early stop · Seed 303 | 102 | 0 | 0 |

The geometry test checked whether the solver found a valid pose at each step. Motor replay gave the simulated arm 50 ms to follow each command. Feedback recalculated the next command from the measured joint angles. The classical solver led the geometry test. With feedback, the neural results varied from zero to 15 complete paths across the training seeds.

![Over 50 ms the controller requested a 200.70 degree change in joint seven. The simulated joint moved 6.75 degrees.](assets/wrist.svg)

## Reproduce the results

The **Code & data** button on the [portfolio](https://zzheng2000-cyber.github.io/robotic-arm-portfolio/#method) downloads the analysis and three CSV files. Extract the ZIP and run the following command inside the extracted folder. Python 3.8 or later is sufficient.

```sh
python analyze.py
```

You can also open `index.html` from a local copy of this repository. The viewer uses the [recorded joint samples](assets/study.js) and a [JavaScript renderer](assets/arm.js). Use the arrow keys to rotate the focused model, Home to reset the view and Space to play or pause.

All results are from simulation. The 3D viewer interpolates joint angles between 50 ms samples. The rigid mesh can differ from the measured tool position by up to 4.7 mm in these examples. The tool trace and scores use the simulator measurements.

[Data definitions](analysis/README.md) · [Robot model credits and licence](assets/MODEL-LICENSE.txt)
